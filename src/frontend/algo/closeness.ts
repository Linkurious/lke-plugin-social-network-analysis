import { Node, NodeId, NodeList } from '@linkurious/ogma-linkurious-parser';

// code is adapted from https://github.com/anvaka/ngraph.centrality/ MIT License

export function closeness({
  nodes,
  oriented = false
}: {
  nodes: NodeList;
  oriented?: boolean;
}) {
  const Q: Node[] = [];
  // list of predecessors on shortest paths from source
  // distance from source
  const dist = new Map<NodeId, number>();

  const centrality = nodes.getId().reduce((acc, id) => {
    acc.set(id, 0);
    return acc;
  }, new Map<NodeId, number>());

  nodes.forEach(node => {
    singleSourceShortestPath(node);

    const currentNode = node.getId();
    // Add all distances for node to array, excluding -1s
    const distances = Array.from(dist.keys())
      .map(key => dist.get(key)!)
      .filter(val => val !== -1);
    // Set number of reachable nodes
    const reachableNodesTotal = distances.length;
    // Compute sum of all distances for node
    const totalDistance = distances.reduce((a, b) => a + b, 0);
    if (totalDistance > 0)
      centrality.set(currentNode, (reachableNodesTotal - 1) / totalDistance);
    else centrality.set(currentNode, 0);
  });

  function singleSourceShortestPath(source: Node) {
    nodes.getId().forEach(id => dist.set(id, -1));
    dist.set(source.getId(), 0);

    Q.push(source);

    while (Q.length) {
      const v = Q.shift()!;
      v.getAdjacentNodes({ direction: oriented ? 'out' : 'both' }).forEach(
        node => {
          const w = node.getId();
          if (dist.get(w) === -1) {
            // Node w is found for the first time
            dist.set(w, dist.get(v.getId())! + 1);
            Q.push(node);
          }
        }
      );
    }
  }
  return nodes.getId().map(id => centrality.get(id)!);
}
