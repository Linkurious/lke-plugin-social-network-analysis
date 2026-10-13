/**
 * Leiden community detection algorithm.
 *
 * Reference: Traag, V.A., Waltman, L. & van Eck, N.J. (2019).
 * "From Louvain to Leiden: guaranteeing well-connected communities."
 * Scientific Reports 9, 5233. https://doi.org/10.1038/s41598-019-41695-z
 */

import type {EdgeList, NodeId, NodeList} from '@linkurious/ogma-linkurious-parser';
import Alea from 'alea';

export interface LeidenOptions {
  /** Resolution parameter γ — higher values yield more/smaller communities. */
  resolution?: number;
  /** Number of random restarts; best partition is returned. */
  nIterations?: number;
  /** Seed for reproducible results. */
  seed?: number;
}

export type CommunityMap = Map<number, number>; // nodeIndex → communityId

// ---------------------------------------------------------------------------
// Internal graph representation — CSR (Compressed Sparse Row), undirected
// neighbors of node u: neighbors[offsets[u] .. offsets[u+1])
// ---------------------------------------------------------------------------
interface InternalGraph {
  n: number;
  totalWeight: number;
  offsets: Int32Array; // length n+1
  neighbors: Int32Array;
  weights: Float64Array;
  degree: Float64Array;
}

function buildInternalGraph(
  nodeCount: number,
  edges: Array<{source: number; target: number; weight?: number}>
): InternalGraph {
  const degCount = new Int32Array(nodeCount);
  const degree = new Float64Array(nodeCount);
  let totalWeight = 0;

  for (const {source, target, weight = 1} of edges) {
    if (source === target) {
      continue;
    }
    degCount[source]++;
    degCount[target]++;
    degree[source] += weight;
    degree[target] += weight;
    totalWeight += weight;
  }

  const offsets = new Int32Array(nodeCount + 1);
  for (let u = 0; u < nodeCount; u++) {
    offsets[u + 1] = offsets[u] + degCount[u];
  }

  const neighbors = new Int32Array(offsets[nodeCount]);
  const weights = new Float64Array(offsets[nodeCount]);
  const cursor = offsets.slice(0, nodeCount); // write cursors, one per node

  for (const {source, target, weight = 1} of edges) {
    if (source === target) {
      continue;
    }
    neighbors[cursor[source]] = target;
    weights[cursor[source]++] = weight;
    neighbors[cursor[target]] = source;
    weights[cursor[target]++] = weight;
  }

  return {
    n: nodeCount,
    totalWeight: totalWeight,
    offsets: offsets,
    neighbors: neighbors,
    weights: weights,
    degree: degree
  };
}

// ---------------------------------------------------------------------------
// Modularity gain when moving node u into community c, given the pre-computed
// sum of edge weights from u into c.
// ΔQ = [ e(u,c)/m ] - γ * [ k_u * k_c / (2m)^2 ]
// ---------------------------------------------------------------------------
function modularityGain(
  edgesFromNodeToCommunity: number,
  nodeDegree: number,
  communityDegree: number,
  totalWeight: number,
  resolution: number
): number {
  const m2 = 2 * totalWeight;
  return (
    edgesFromNodeToCommunity / totalWeight - (resolution * nodeDegree * communityDegree) / (m2 * m2)
  );
}

// ---------------------------------------------------------------------------
// Phase 1 – local moving (greedy node reassignment)
// Returns true if any node moved.
// ---------------------------------------------------------------------------
function localMovingPhase(
  graph: InternalGraph,
  communityOf: Int32Array,
  communityWeight: Float64Array,
  resolution: number,
  rand: () => number
): boolean {
  const {n, offsets, neighbors, weights, degree, totalWeight} = graph;

  const order = Array.from({length: n}, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  let moved = false;
  // Reused across nodes to avoid per-node allocation
  const edgesToCommunity = new Map<number, number>();

  for (const u of order) {
    const currentCommunity = communityOf[u];
    communityWeight[currentCommunity] -= degree[u];

    // Single pass over neighbours: accumulate weights per community
    edgesToCommunity.clear();
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      const c = communityOf[neighbors[j]];
      edgesToCommunity.set(c, (edgesToCommunity.get(c) ?? 0) + weights[j]);
    }

    const nodeDegree = degree[u];
    let bestGain = modularityGain(
      edgesToCommunity.get(currentCommunity) ?? 0,
      nodeDegree,
      communityWeight[currentCommunity],
      totalWeight,
      resolution
    );
    let bestCommunity = currentCommunity;

    for (const [c, edgesToC] of edgesToCommunity) {
      if (c === currentCommunity) {
        continue;
      }
      const gain = modularityGain(
        edgesToC,
        nodeDegree,
        communityWeight[c],
        totalWeight,
        resolution
      );
      if (gain > bestGain) {
        bestGain = gain;
        bestCommunity = c;
      }
    }

    communityOf[u] = bestCommunity;
    communityWeight[bestCommunity] += degree[u];
    if (bestCommunity !== currentCommunity) {
      moved = true;
    }
  }
  return moved;
}

// ---------------------------------------------------------------------------
// Phase 2 – refinement (sub-partition each community independently)
// Ensures every resulting community is internally well-connected.
// ---------------------------------------------------------------------------
function refinementPhase(
  graph: InternalGraph,
  communityOf: Int32Array,
  resolution: number,
  rand: () => number
): Int32Array {
  const {n, offsets, neighbors, weights, degree, totalWeight} = graph;
  const refined = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    refined[i] = i;
  }

  const subCommWeight = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    subCommWeight[i] = degree[i];
  }

  const communities = new Map<number, number[]>();
  for (let u = 0; u < n; u++) {
    const c = communityOf[u];
    if (!communities.has(c)) {
      communities.set(c, []);
    }
    communities.get(c)!.push(u);
  }

  const edgesToSub = new Map<number, number>();

  for (const [, members] of communities) {
    if (members.length <= 1) {
      continue;
    }
    const memberSet = new Set(members);

    for (let i = members.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [members[i], members[j]] = [members[j], members[i]];
    }

    for (const u of members) {
      const currentSub = refined[u];
      subCommWeight[currentSub] -= degree[u];

      // Single pass: accumulate weights to intra-community sub-communities
      edgesToSub.clear();
      for (let j = offsets[u]; j < offsets[u + 1]; j++) {
        const v = neighbors[j];
        if (!memberSet.has(v)) {
          continue;
        }
        const s = refined[v];
        if (s === currentSub) {
          continue;
        }
        edgesToSub.set(s, (edgesToSub.get(s) ?? 0) + weights[j]);
      }

      const nodeDegree = degree[u];
      let bestGain = 0; // only move if strictly beneficial
      let bestSub = currentSub;

      for (const [s, edgesToS] of edgesToSub) {
        const gain = modularityGain(
          edgesToS,
          nodeDegree,
          subCommWeight[s],
          totalWeight,
          resolution
        );
        if (gain > bestGain) {
          bestGain = gain;
          bestSub = s;
        }
      }

      refined[u] = bestSub;
      subCommWeight[bestSub] += degree[u];
    }
  }

  return refined;
}

// ---------------------------------------------------------------------------
// Phase 3 – aggregation: build a coarsened graph
// ---------------------------------------------------------------------------
function aggregateGraph(
  graph: InternalGraph,
  partition: Int32Array
): {coarse: InternalGraph; superNodeOf: Int32Array} {
  const {n, offsets, neighbors, weights} = graph;

  const labelMap = new Map<number, number>();
  for (let u = 0; u < n; u++) {
    if (!labelMap.has(partition[u])) {
      labelMap.set(partition[u], labelMap.size);
    }
  }
  const k = labelMap.size;
  const superNodeOf = new Int32Array(n);
  for (let u = 0; u < n; u++) {
    superNodeOf[u] = labelMap.get(partition[u])!;
  }

  const edgeMap = new Map<string, number>();
  for (let u = 0; u < n; u++) {
    const su = superNodeOf[u];
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      const v = neighbors[j];
      if (u >= v) {
        continue;
      }
      const sv = superNodeOf[v];
      if (su === sv) {
        continue;
      }
      const key = su < sv ? `${su},${sv}` : `${sv},${su}`;
      edgeMap.set(key, (edgeMap.get(key) ?? 0) + weights[j]);
    }
  }

  const coarseEdges: Array<{source: number; target: number; weight: number}> = [];
  for (const [key, w] of edgeMap) {
    const [s, t] = key.split(',').map(Number);
    coarseEdges.push({source: s, target: t, weight: w});
  }

  return {coarse: buildInternalGraph(k, coarseEdges), superNodeOf: superNodeOf};
}

// ---------------------------------------------------------------------------
// One full Leiden pass (phases 1–3 repeated until stable)
// ---------------------------------------------------------------------------
function runLeiden(graph: InternalGraph, resolution: number, rand: () => number): Int32Array {
  const {n} = graph;

  // Initial partition: each node in its own community
  let communityOf = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    communityOf[i] = i;
  }

  const communityWeight = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    communityWeight[i] = graph.degree[i];
  }

  // Mapping from current-graph node index back to original node indices
  let nodeMap: Int32Array = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    nodeMap[i] = i;
  }

  let currentGraph = graph;
  const finalPartition = communityOf.slice();

  for (;;) {
    // Phase 1
    let changed = false;
    do {
      changed = localMovingPhase(currentGraph, communityOf, communityWeight, resolution, rand);
    } while (changed);

    // Propagate communityOf back to the original nodes via nodeMap
    for (let i = 0; i < nodeMap.length; i++) {
      finalPartition[nodeMap[i]] = communityOf[i];
    }

    // Check if all nodes are already in distinct communities (fully converged)
    const communitySet = new Set(Array.from(communityOf));
    if (communitySet.size === currentGraph.n) {
      break;
    }

    // Phase 2
    const refined = refinementPhase(currentGraph, communityOf, resolution, rand);

    // Phase 3
    const {coarse, superNodeOf} = aggregateGraph(currentGraph, refined);

    // Build new nodeMap: coarse node → original node (representative)
    const newNodeMap = new Int32Array(coarse.n);
    for (let i = 0; i < nodeMap.length; i++) {
      newNodeMap[superNodeOf[i]] = nodeMap[i];
    }

    // Inherit community labels for the coarse graph
    const newCommunityOf = new Int32Array(coarse.n);
    for (let i = 0; i < nodeMap.length; i++) {
      newCommunityOf[superNodeOf[i]] = communityOf[i];
    }

    // Re-remap community labels to 0..k-1 for the coarse graph
    const remapCoarse = new Map<number, number>();
    for (let i = 0; i < coarse.n; i++) {
      const c = newCommunityOf[i];
      if (!remapCoarse.has(c)) {
        remapCoarse.set(c, remapCoarse.size);
      }
      newCommunityOf[i] = remapCoarse.get(c)!;
    }

    const newCommunityWeight = new Float64Array(coarse.n);
    for (let i = 0; i < coarse.n; i++) {
      newCommunityWeight[newCommunityOf[i]] += coarse.degree[i];
    }

    currentGraph = coarse;
    communityOf = newCommunityOf;
    Object.assign(communityWeight, newCommunityWeight);
    nodeMap = newNodeMap;

    if (coarse.n === 1) {
      break;
    }
  }

  // Normalise labels to 0..k-1
  const labelRemap = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const c = finalPartition[i];
    if (!labelRemap.has(c)) {
      labelRemap.set(c, labelRemap.size);
    }
    finalPartition[i] = labelRemap.get(c)!;
  }

  return finalPartition;
}

// ---------------------------------------------------------------------------
// Compute modularity Q of a partition
// ---------------------------------------------------------------------------
function computeModularity(graph: InternalGraph, partition: Int32Array): number {
  const {n, offsets, neighbors, weights, degree, totalWeight} = graph;
  let Q = 0;
  for (let u = 0; u < n; u++) {
    for (let j = offsets[u]; j < offsets[u + 1]; j++) {
      const v = neighbors[j];
      if (partition[u] === partition[v]) {
        Q += weights[j] - (degree[u] * degree[v]) / (2 * totalWeight);
      }
    }
  }
  return Q / (2 * totalWeight);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface LeidenResult {
  /** communityId for each node, keyed by NodeId */
  communities: Map<NodeId, number>;
  /** Number of communities found */
  communityCount: number;
  /** Final modularity score */
  modularity: number;
}

/**
 * Run the Leiden community detection algorithm.
 */
export function leiden(
  nodes: NodeList,
  edges: EdgeList,
  options: LeidenOptions = {}
): LeidenResult {
  const {resolution = 1, nIterations = 10, seed = 42} = options;

  const idToIndex = new Map<NodeId, number>();
  nodes.forEach((n, i) => idToIndex.set(n.getId(), i));
  const edgeInput = edges.toArray().map((e) => ({
    source: idToIndex.get(e.getSource().getId())!,
    target: idToIndex.get(e.getTarget().getId())!
  }));

  const graph = buildInternalGraph(nodes.size, edgeInput);

  let bestPartition: Int32Array | null = null;
  let bestModularity = -Infinity;
  const rand = Alea(seed);
  const getRandom = () => rand.next();

  for (let iter = 0; iter < nIterations; iter++) {
    const partition = runLeiden(graph, resolution, getRandom);
    const Q = computeModularity(graph, partition);
    if (Q > bestModularity) {
      bestModularity = Q;
      bestPartition = partition;
    }
  }

  const communities = new Map<NodeId, number>();
  nodes.getId().forEach((id, i) => communities.set(id, bestPartition![i]));
  const communityCount = new Set(communities.values()).size;

  return {communities: communities, communityCount: communityCount, modularity: bestModularity};
}
