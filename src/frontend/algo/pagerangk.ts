import type {NodeId, NodeList} from '@linkurious/ogma-linkurious-parser';

// code is adapted from https://github.com/anvaka/ngraph.pagerank/ MIT License

interface NodeData {
  id: NodeId;
  rank: number;
  prevRank: number;
  indegree: number;
  outdegree: number;
  neighbors: NodeData[];
}

const nodeData = (initialRank: number, id: NodeId): NodeData => ({
  id: id,
  rank: initialRank,
  prevRank: initialRank,
  indegree: 0,
  outdegree: 0,
  neighbors: []
});

export function pagerank({
  nodes,
  internalJumpProbability = 0.85,
  epsilon = 0.005
}: {
  nodes: NodeList;
  internalJumpProbability?: number;
  epsilon?: number;
}) {
  let done = false; // when done is true, the algorithm is converged
  let distance = 0; // distance between two eigenvectors in adjacent timesteps
  let leakedRank = 0; // we account leaked rank to solve spider traps and dead ends

  const nodesCount = nodes.size;
  const nodesData = initializeNodes(nodes);

  let currentRank;
  let node: NodeData;

  do {
    leakedRank = 0;
    for (let j = 0; j < nodesCount; j++) {
      node = nodesData[j];
      currentRank = 0;
      if (node.indegree === 0) {
        node.rank = 0;
      } else {
        const neighbors = node.neighbors;
        for (let i = 0; i < neighbors.length; i++) {
          currentRank += neighbors[i].prevRank / neighbors[i].outdegree;
        }
        node.rank = internalJumpProbability * currentRank;
        leakedRank += node.rank;
      }
    }
    // now reinsert the leaked PageRank and compute distance:
    leakedRank = (1 - leakedRank) / nodesCount;

    distance = 0;
    for (let j = 0; j < nodesCount; j++) {
      node = nodesData[j];
      currentRank = node.rank + leakedRank;
      distance += Math.abs(currentRank - node.prevRank);
      node.prevRank = currentRank; // set up for the next iteration
    }
    done = distance < epsilon;
  } while (!done);

  const idToRank = new Map<NodeId, number>();
  for (let j = 0; j < nodesCount; j++) {
    node = nodesData[j];
    idToRank.set(node.id, node.prevRank);
  }

  return nodes.map((node) => {
    const id = node.getId();
    return idToRank.get(id)!;
  });
}

function initializeNodes(nodes: NodeList) {
  const nodesCount = nodes.size;
  const initialRank = 1 / nodesCount;
  const idToNumber = new Map<NodeId, number>();

  const nodesData = nodes.getId().map((id, i) => {
    idToNumber.set(id, i);
    return nodeData(initialRank, id);
  });

  nodes.forEach((node) => {
    const id = node.getId();
    const data = nodesData[idToNumber.get(id)!];
    let inDegree = 0;
    let outDegree = 0;
    const neighbors = data.neighbors;

    node.getAdjacentEdges().forEach((edge) => {
      const source = edge.getSource();
      const target = edge.getTarget();

      if (source === node) {
        outDegree += 1;
      } else if (target === node) {
        inDegree += 1;
        neighbors.push(nodesData[idToNumber.get(source.getId())!]);
      }
    });
    data.indegree = inDegree;
    data.outdegree = outDegree;
  });

  return nodesData;
}
