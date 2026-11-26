/**
 * Leiden community detection algorithm.
 *
 * Reference: Traag, V.A., Waltman, L. & van Eck, N.J. (2019).
 * "From Louvain to Leiden: guaranteeing well-connected communities."
 * Scientific Reports 9, 5233. https://doi.org/10.1038/s41598-019-41695-z
 *
 * The quality function is the generalised modularity
 *   Q_γ = 1/(2m) Σ_ij [ A_ij − γ k_i k_j / (2m) ] δ(c_i, c_j)
 * and the moving gain of node u joining community C (u excluded from C) is
 *   ΔQ_γ ∝ k_{u,C} − γ k_u K_C / (2m)
 */

import type {Edge, EdgeList, NodeId, NodeList} from '@linkurious/ogma-linkurious-parser';
import Alea from 'alea';

export interface LeidenOptions {
  /** Resolution parameter γ — higher values yield more/smaller communities. */
  resolution?: number;
  /** Number of random restarts; best partition is returned. */
  nIterations?: number;
  /** Seed for reproducible results. */
  seed?: number;
  /**
   * Randomness θ of the refinement phase. Lower values make the refinement
   * greedier, higher values explore more partitions.
   */
  randomness?: number;
  /** Edge weight accessor. Edges with a non-positive weight are ignored. */
  weight?: (edge: Edge) => number;
}

export interface LeidenResult {
  /** communityId for each node, keyed by NodeId. Id 0 is the largest community. */
  communities: Map<NodeId, number>;
  /** Number of communities found */
  communityCount: number;
  /** Standard modularity (γ = 1) of the returned partition */
  modularity: number;
}

export interface WeightedEdge {
  source: number;
  target: number;
  weight?: number;
}

// ---------------------------------------------------------------------------
// Internal graph representation — CSR (Compressed Sparse Row), undirected.
// Neighbours of node u: neighbors[offsets[u] .. offsets[u+1]).
// Self-loops are kept out of the adjacency lists in `selfLoop` (weight counted
// once) but contribute 2·w to `degree`. This keeps aggregated graphs exact:
// degrees and total weight are preserved by aggregation.
// ---------------------------------------------------------------------------
interface InternalGraph {
  n: number;
  /** m — sum of all edge weights, self-loops included */
  totalWeight: number;
  offsets: Int32Array;
  neighbors: Int32Array;
  weights: Float64Array;
  selfLoop: Float64Array;
  degree: Float64Array;
}

function buildInternalGraph(
  n: number,
  sources: ArrayLike<number>,
  targets: ArrayLike<number>,
  edgeWeights: ArrayLike<number>,
  selfLoop: Float64Array = new Float64Array(n)
): InternalGraph {
  const count = new Int32Array(n);
  const degree = new Float64Array(n);
  let totalWeight = 0;

  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    const t = targets[i];
    const w = edgeWeights[i];
    if (s === t) {
      selfLoop[s] += w;
      continue;
    }
    count[s]++;
    count[t]++;
    degree[s] += w;
    degree[t] += w;
    totalWeight += w;
  }
  for (let u = 0; u < n; u++) {
    degree[u] += 2 * selfLoop[u];
    totalWeight += selfLoop[u];
  }

  const offsets = new Int32Array(n + 1);
  for (let u = 0; u < n; u++) {
    offsets[u + 1] = offsets[u] + count[u];
  }

  const neighbors = new Int32Array(offsets[n]);
  const weights = new Float64Array(offsets[n]);
  const cursor = offsets.slice(0, n);
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    const t = targets[i];
    if (s === t) {
      continue;
    }
    const w = edgeWeights[i];
    neighbors[cursor[s]] = t;
    weights[cursor[s]++] = w;
    neighbors[cursor[t]] = s;
    weights[cursor[t]++] = w;
  }

  return {
    n: n,
    totalWeight: totalWeight,
    offsets: offsets,
    neighbors: neighbors,
    weights: weights,
    selfLoop: selfLoop,
    degree: degree
  };
}

function shuffled(n: number, rand: () => number): Int32Array {
  const order = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    order[i] = i;
  }
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  return order;
}

/** Relabel in place to 0..k-1 (in order of first appearance); returns k. */
function compact(labels: Int32Array): number {
  const remap = new Map<number, number>();
  for (let i = 0; i < labels.length; i++) {
    let c = remap.get(labels[i]);
    if (c === undefined) {
      c = remap.size;
      remap.set(labels[i], c);
    }
    labels[i] = c;
  }
  return remap.size;
}

function communityDegrees(graph: InternalGraph, partition: Int32Array) {
  const result = new Float64Array(graph.n);
  for (let u = 0; u < graph.n; u++) {
    result[partition[u]] += graph.degree[u];
  }
  return result;
}

// ---------------------------------------------------------------------------
// Phase 1 – fast local moving. Nodes are visited from a queue; when a node
// moves, its neighbours outside the new community are queued again.
// Returns true if any node moved.
// ---------------------------------------------------------------------------
function localMovingPhase(
  graph: InternalGraph,
  partition: Int32Array,
  communityDegree: Float64Array,
  resolution: number,
  rand: () => number
): boolean {
  const {n, offsets, neighbors, weights, degree, totalWeight} = graph;
  const scale = resolution / (2 * totalWeight);

  // Circular queue: every node is in it at most once, so capacity n suffices
  const queue = shuffled(n, rand);
  const queued = new Uint8Array(n).fill(1);
  let head = 0;
  let pending = n;

  // linkWeight[c] = weight from the current node to community c (reset after use)
  const linkWeight = new Float64Array(n);
  const touched: number[] = [];
  let moved = false;

  while (pending > 0) {
    const u = queue[head];
    head = (head + 1) % n;
    pending--;
    queued[u] = 0;

    const current = partition[u];
    const ku = degree[u];

    touched.length = 0;
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      const c = partition[neighbors[j]];
      if (linkWeight[c] === 0) {
        touched.push(c);
      }
      linkWeight[c] += weights[j];
    }

    communityDegree[current] -= ku;
    let best = current;
    let bestGain = linkWeight[current] - scale * ku * communityDegree[current];
    for (const c of touched) {
      if (c === current) {
        continue;
      }
      const gain = linkWeight[c] - scale * ku * communityDegree[c];
      if (gain > bestGain) {
        bestGain = gain;
        best = c;
      }
    }
    communityDegree[best] += ku;

    for (const c of touched) {
      linkWeight[c] = 0;
    }

    if (best === current) {
      continue;
    }
    partition[u] = best;
    moved = true;
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      const v = neighbors[j];
      if (partition[v] !== best && !queued[v]) {
        queued[v] = 1;
        queue[(head + pending) % n] = v;
        pending++;
      }
    }
  }
  return moved;
}

// ---------------------------------------------------------------------------
// Phase 2 – refinement. Starting from singletons, merge nodes inside each
// community of `partition`. Only singleton nodes that are well connected to
// their community may move, and only into well-connected sub-communities,
// chosen at random with probability ∝ exp(ΔQ/θ). This is what guarantees
// connected communities, unlike Louvain.
// ---------------------------------------------------------------------------
function refinementPhase(
  graph: InternalGraph,
  partition: Int32Array,
  communityDegree: Float64Array,
  resolution: number,
  randomness: number,
  rand: () => number
): Int32Array {
  const {n, offsets, neighbors, weights, degree, totalWeight} = graph;
  const scale = resolution / (2 * totalWeight);

  const refined = new Int32Array(n);
  const subSize = new Int32Array(n).fill(1);
  const subDegree = degree.slice();
  // Weight between a sub-community and the rest of its parent community
  const subCut = new Float64Array(n);
  for (let u = 0; u < n; u++) {
    refined[u] = u;
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      if (partition[neighbors[j]] === partition[u]) {
        subCut[u] += weights[j];
      }
    }
  }

  const linkWeight = new Float64Array(n);
  const touched: number[] = [];
  const candidates: number[] = [];
  const gains: number[] = [];

  for (const v of shuffled(n, rand)) {
    if (subSize[refined[v]] !== 1) {
      continue;
    } // already merged

    const kv = degree[v];
    const parentDegree = communityDegree[partition[v]];
    if (subCut[v] < scale * kv * (parentDegree - kv)) {
      continue;
    }

    touched.length = 0;
    for (let j = offsets[v]; j < offsets[v + 1]; j++) {
      const w = neighbors[j];
      if (partition[w] !== partition[v]) {
        continue;
      }
      const s = refined[w];
      if (linkWeight[s] === 0) {
        touched.push(s);
      }
      linkWeight[s] += weights[j];
    }

    candidates.length = 0;
    gains.length = 0;
    let maxGain = 0; // staying a singleton has ΔQ = 0
    for (const s of touched) {
      const ks = subDegree[s];
      if (subCut[s] < scale * ks * (parentDegree - ks)) {
        continue;
      }
      const gain = linkWeight[s] - scale * kv * ks;
      if (gain < 0) {
        continue;
      }
      candidates.push(s);
      gains.push(gain);
      if (gain > maxGain) {
        maxGain = gain;
      }
    }

    if (candidates.length > 0) {
      // Gains are normalised by m so that θ is independent of graph size.
      // Subtracting maxGain keeps the exponentials in range.
      const temperature = randomness * totalWeight;
      const stayWeight =
        temperature === 0 ? (maxGain === 0 ? 1 : 0) : Math.exp(-maxGain / temperature);
      let sum = stayWeight;
      const probs = gains.map((g) => {
        const p =
          temperature === 0 ? (g === maxGain ? 1 : 0) : Math.exp((g - maxGain) / temperature);
        sum += p;
        return p;
      });

      let r = rand() * sum - stayWeight;
      let chosen = -1;
      for (let i = 0; i < probs.length && r >= 0; i++) {
        r -= probs[i];
        if (r < 0) {
          chosen = candidates[i];
        }
      }

      if (chosen >= 0) {
        subCut[chosen] += subCut[v] - 2 * linkWeight[chosen];
        subDegree[chosen] += kv;
        subSize[chosen]++;
        subSize[v]--;
        refined[v] = chosen;
      }
    }

    for (const s of touched) {
      linkWeight[s] = 0;
    }
  }

  return refined;
}

// ---------------------------------------------------------------------------
// Phase 3 – aggregation: each refined community becomes a node of a coarser
// graph. Intra-community weight becomes a self-loop so degrees are preserved.
// ---------------------------------------------------------------------------
function aggregateGraph(
  graph: InternalGraph,
  refined: Int32Array
): {coarse: InternalGraph; superNodeOf: Int32Array} {
  const {n, offsets, neighbors, weights} = graph;

  const superNodeOf = refined.slice();
  const k = compact(superNodeOf);

  const selfLoop = new Float64Array(k);
  const edgeMap = new Map<number, number>();
  for (let u = 0; u < n; u++) {
    const su = superNodeOf[u];
    selfLoop[su] += graph.selfLoop[u];
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      const v = neighbors[j];
      if (u > v) {
        continue;
      } // each undirected edge once
      const sv = superNodeOf[v];
      if (su === sv) {
        selfLoop[su] += weights[j];
      } else {
        const key = su < sv ? su * k + sv : sv * k + su;
        edgeMap.set(key, (edgeMap.get(key) ?? 0) + weights[j]);
      }
    }
  }

  const sources: number[] = [];
  const targets: number[] = [];
  const edgeWeights: number[] = [];
  for (const [key, w] of edgeMap) {
    sources.push(Math.floor(key / k));
    targets.push(key % k);
    edgeWeights.push(w);
  }

  return {
    coarse: buildInternalGraph(k, sources, targets, edgeWeights, selfLoop),
    superNodeOf: superNodeOf
  };
}

// ---------------------------------------------------------------------------
// One full Leiden run: move → refine → aggregate until nothing can merge.
// ---------------------------------------------------------------------------
function runLeiden(
  graph: InternalGraph,
  resolution: number,
  randomness: number,
  rand: () => number
): Int32Array {
  // currentNodeOf[v] = node of the current (aggregated) graph containing original node v
  const currentNodeOf = new Int32Array(graph.n);
  for (let i = 0; i < graph.n; i++) {
    currentNodeOf[i] = i;
  }

  let current = graph;
  let partition = new Int32Array(graph.n);
  for (let i = 0; i < graph.n; i++) {
    partition[i] = i;
  }

  for (;;) {
    const communityDegree = communityDegrees(current, partition);
    localMovingPhase(current, partition, communityDegree, resolution, rand);
    compact(partition);

    const refined = refinementPhase(
      current,
      partition,
      communityDegrees(current, partition),
      resolution,
      randomness,
      rand
    );
    const {coarse, superNodeOf} = aggregateGraph(current, refined);
    if (coarse.n === current.n) {
      break;
    } // nothing merged: partition is final

    // The coarse graph starts from the *unrefined* partition
    const coarsePartition = new Int32Array(coarse.n);
    for (let u = 0; u < current.n; u++) {
      coarsePartition[superNodeOf[u]] = partition[u];
    }
    for (let v = 0; v < currentNodeOf.length; v++) {
      currentNodeOf[v] = superNodeOf[currentNodeOf[v]];
    }
    current = coarse;
    partition = coarsePartition;
  }

  const result = new Int32Array(graph.n);
  for (let v = 0; v < graph.n; v++) {
    result[v] = partition[currentNodeOf[v]];
  }
  return result;
}

// ---------------------------------------------------------------------------
// Generalised modularity of a partition (γ = 1 gives standard modularity)
// ---------------------------------------------------------------------------
function computeModularity(graph: InternalGraph, partition: Int32Array, resolution = 1): number {
  const {n, offsets, neighbors, weights, degree, selfLoop, totalWeight} = graph;
  const internal = new Float64Array(n); // 2 × intra-community weight
  const total = new Float64Array(n);
  for (let u = 0; u < n; u++) {
    const c = partition[u];
    total[c] += degree[u];
    internal[c] += 2 * selfLoop[u];
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      if (partition[neighbors[j]] === c) {
        internal[c] += weights[j];
      }
    }
  }
  const m2 = 2 * totalWeight;
  let q = 0;
  for (let c = 0; c < n; c++) {
    q += internal[c] / m2 - resolution * (total[c] / m2) ** 2;
  }
  return q;
}

/** Relabel so that community 0 is the largest. */
function sortBySize(partition: Int32Array): number {
  const k = compact(partition);
  const sizes = new Array<number>(k).fill(0);
  for (const c of partition) {
    sizes[c]++;
  }
  const rank = new Int32Array(k);
  sizes
    .map((size, c) => [size, c])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .forEach(([, c], i) => {
      rank[c] = i;
    });
  for (let i = 0; i < partition.length; i++) {
    partition[i] = rank[partition[i]];
  }
  return k;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Leiden on a plain index-based graph (no Ogma dependency).
 * Returns the community of each node, in node order.
 */
export function leidenIndexed(
  nodeCount: number,
  edges: WeightedEdge[],
  options: Omit<LeidenOptions, 'weight'> = {}
): {partition: Int32Array; communityCount: number; modularity: number} {
  const {resolution = 1, nIterations = 10, seed = 42, randomness = 0.01} = options;

  const valid = edges.filter((e) => (e.weight ?? 1) > 0);
  const graph = buildInternalGraph(
    nodeCount,
    valid.map((e) => e.source),
    valid.map((e) => e.target),
    valid.map((e) => e.weight ?? 1)
  );

  // Without edges every node is its own community
  if (graph.totalWeight === 0) {
    const partition = new Int32Array(nodeCount).map((_, i) => i);
    return {partition: partition, communityCount: nodeCount, modularity: 0};
  }

  const alea = Alea(seed);
  const rand = () => alea.next();

  let best: Int32Array | null = null;
  let bestQuality = -Infinity;
  for (let i = 0; i < Math.max(1, nIterations); i++) {
    const partition = runLeiden(graph, resolution, randomness, rand);
    const quality = computeModularity(graph, partition, resolution);
    if (quality > bestQuality) {
      bestQuality = quality;
      best = partition;
    }
  }

  const partition = best!;
  const communityCount = sortBySize(partition);
  return {
    partition: partition,
    communityCount: communityCount,
    modularity: computeModularity(graph, partition)
  };
}

/**
 * Run the Leiden community detection algorithm on an Ogma graph.
 * Edge direction is ignored; parallel edges add up.
 */
export function leiden(
  nodes: NodeList,
  edges: EdgeList,
  options: LeidenOptions = {}
): LeidenResult {
  const {weight, ...rest} = options;

  const ids = nodes.getId();
  const idToIndex = new Map<NodeId, number>();
  ids.forEach((id, i) => idToIndex.set(id, i));

  const edgeInput: WeightedEdge[] = [];
  edges.forEach((edge) => {
    const source = idToIndex.get(edge.getSource().getId());
    const target = idToIndex.get(edge.getTarget().getId());
    // Skip edges leaving the given node set
    if (source === undefined || target === undefined) {
      return;
    }
    edgeInput.push({source: source, target: target, weight: weight ? weight(edge) : 1});
  });

  const {partition, communityCount, modularity} = leidenIndexed(ids.length, edgeInput, rest);

  const communities = new Map<NodeId, number>();
  ids.forEach((id, i) => communities.set(id, partition[i]));
  return {communities: communities, communityCount: communityCount, modularity: modularity};
}
