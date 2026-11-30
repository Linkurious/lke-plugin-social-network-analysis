<!-- omit in toc -->
# Social Network Analysis

This official plugin, maintained by the Linkurious team, runs social network analysis algorithms on the active visualization to identify relevant nodes or communities.

![Home Page](doc-assets/home-page.png)

<!-- auto generated with https://marketplace.visualstudio.com/items?itemName=yzhang.markdown-all-in-one -->
<!-- omit in toc -->
## Table of contents
- [How to use](#how-to-use)
- [Custom APIs](#custom-apis)
- [Limitations](#limitations)
- [Licensing](#licensing)

## How to use

Social Network Analysis runs on the nodes and edges currently loaded in the active visualization, not on the entire datasource.

The results of the algorithms will be stored in temporary properties (`sna:centrality` or `sna:communityId` based on the type of category of the algorithm) that can be used by standard Linkurious Enterprise features such as the [design](https://doc.linkurious.com/user-manual/latest/design/) and [node grouping](https://doc.linkurious.com/user-manual/latest/nodegrouping/).

The clustering algorithms are:
* `Leiden Community Detection` groups nodes into densely connected communities by assigns each node a community ID.

The four node centrality measures are:
* `Node Betweenness Centrality`: highlights nodes that occur on many shortest paths between other nodes, indicating potential bridges in the graph.
* `Node Closeness Centrality`: ranks nodes by how short their paths are to other reachable nodes; higher scores indicate nodes that are closer to the rest of the graph.
* `Node Degree`: ranks nodes by the number of direct connections they have.
* `Page Rank`: estimates node importance from incoming connections, giving more influence to links from highly ranked nodes.

At any time it is possible to clear the results of the Social Network Analysis by using the `Clear results` action.

## Custom APIs

N/A

## Limitations

* The computed results will not be persisted in the visualization.
* To define grouping rules based on the communityId, it's required to manually change the schema to add the `sna:communityId` property on all the types.
* The image export will not take into account the automatically created styles.

## Licensing

The `Social Network Analysis` is licensed under the Apache License, Version 2.0. See [LICENSE](/LICENSE) for the full license text.
