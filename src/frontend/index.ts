import {RestClient, type LkEdgeData, type LkNodeData} from '@linkurious/rest-client';

import type {Ogma, StyleRule} from '../@types/ogma';

import {closeness} from './algo/closeness';
import {leiden} from './algo/leiden';
import {pagerank} from './algo/pagerangk';
import * as helper from './helper';
import {P} from './utils';
helper.expose({helper: helper});

const centralityProp = 'properties.sna:centrality';
const communityProp = 'properties.sna:communityId';

interface SocialNetworkAnalysisMetaData {
  sna?: {
    centralityRule: StyleRule<LkNodeData, LkEdgeData>;
  };
}

type Algo = 'reset' | 'betweenness' | 'closeness' | 'degree' | 'pagerank' | 'leiden';

async function init(urlParams: URLSearchParams) {
  const restClient = new RestClient({baseUrl: '../..'});
  const ogma = restClient.frontend.getOgma() as Ogma<LkNodeData, LkEdgeData> &
    SocialNetworkAnalysisMetaData;

  if (!ogma) {
    throw new Error('Ogma instance not found');
  }

  async function updateNodeColors() {
    const nodes = ogma.getNodes();
    const values = nodes.getData(centralityProp) as number[];
    await ogma.sna?.centralityRule.update(
      P({
        fullOverwrite: false,
        nodeAttributes: {
          color: ogma.rules.slices({
            field: centralityProp,
            values: ['#0e379d', '#1e5fbd', '#3a86ff', '#ffbe0b', '#fb5607', '#ff006e'],
            stops: {min: Math.min(...values), max: Math.max(...values)}
          })
        }
      })
    );
    return ogma.layouts.force({
      edgeStrength: 0,
      charge: 0,
      gravity: 0,
      elasticity: 0.02
    });
  }

  function getCentralityRule() {
    if (
      ogma.sna &&
      ogma.styles.getRuleList().findIndex((r) => r === ogma.sna?.centralityRule) > -1
    ) {
      return ogma.sna.centralityRule;
    }
    return undefined;
  }

  async function refreshStyles() {
    const centralityRule = getCentralityRule();
    if (centralityRule) {
      await centralityRule.refresh();
    } else {
      ogma.sna = {
        centralityRule: ogma.styles.addRule(
          P({
            nodeAttributes: {
              radius: function (node) {
                return node?.getData(centralityProp) as number | undefined;
              }
            }
          })
        )
      };
    }

    await updateNodeColors();
  }

  const algo = urlParams.get('algo') as Algo;

  const defaultSize = 5;
  const nodes = ogma.getNodes();
  switch (algo) {
    case 'reset':
      nodes.setData(centralityProp, Array(nodes.size).fill(undefined));
      nodes.setData(communityProp, Array(nodes.size).fill(undefined));
      await ogma.sna?.centralityRule.destroy();
      break;
    case 'pagerank':
      nodes.setData(
        centralityProp,
        pagerank({nodes: nodes}).map((v) => defaultSize + v * 500)
      );
      await refreshStyles();
      break;
    case 'closeness':
      nodes.setData(
        centralityProp,
        closeness({nodes: nodes}).map((v) => v * 10)
      );
      await refreshStyles();
      break;
    case 'degree': {
      const maxDegree = Math.max(...nodes.getDegree());
      nodes.setData(
        centralityProp,
        nodes.getDegree().map((d) => (d / maxDegree + 1) * defaultSize)
      );
      await refreshStyles();
      break;
    }
    case 'betweenness':
      nodes.setData(
        centralityProp,
        ogma.algorithms.betweenness({nodes: nodes}).map((v) => defaultSize + v * 100)
      );
      await refreshStyles();
      break;
    case 'leiden': {
      const edges = ogma.getEdges();

      console.time('Leiden detection');
      const result = leiden(nodes, edges, {
        resolution: 1,
        nIterations: 5
      });
      console.timeEnd('Leiden detection');

      nodes.forEach((node) => {
        const cid = result.communities.get(node.getId())!;
        node.setData(communityProp, cid);
      });
      break;
    }
    default:
      throw new Error(`Unknown algorithm: ${String(algo)}`);
  }

  restClient.frontend.closeModal();
}

window.addEventListener('load', () => {
  const urlParams = new URLSearchParams(location.search);

  void helper.runLongTask(
    null,
    async (updater) => {
      updater.update('Computing...');
      await init(urlParams);
    },
    {hideApp: true, defaultErrorHandler: true}
  );
});
