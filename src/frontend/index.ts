import {categorical16} from '@linkurious/ogma-styles/colors';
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
    centralityRule?: StyleRule<LkNodeData, LkEdgeData>;
    communityRule?: StyleRule<LkNodeData, LkEdgeData>;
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

  function getRule(ruleType: keyof NonNullable<SocialNetworkAnalysisMetaData['sna']>) {
    const sna = ogma.sna;
    const rule = sna?.[ruleType];
    if (sna && rule && ogma.styles.getRuleList().includes(rule)) {
      return rule;
    }
    return undefined;
  }

  async function destroyRule(ruleType: keyof NonNullable<SocialNetworkAnalysisMetaData['sna']>) {
    const sna = ogma.sna;
    const rule = sna?.[ruleType];
    if (sna && rule && ogma.styles.getRuleList().includes(rule)) {
      sna[ruleType] = undefined;
      try {
        await rule.destroy();
      } catch {
        // Ignore errors during rule destruction
      }
    }
  }

  async function refreshCentralityStyles() {
    await destroyRule('communityRule');

    const centralityRule = getRule('centralityRule');
    if (centralityRule) {
      await centralityRule.refresh();
    } else {
      const nodes = ogma.getNodes();
      const values = nodes.getData(centralityProp) as number[];

      ogma.sna = {
        centralityRule: ogma.styles.addRule(
          P({
            nodeAttributes: {
              radius: function (node) {
                return node?.getData(centralityProp) as number | undefined;
              },
              color: ogma.rules.slices({
                field: centralityProp,
                values: ['#0e379d', '#1e5fbd', '#3a86ff', '#ffbe0b', '#fb5607', '#ff006e'],
                stops: {min: Math.min(...values), max: Math.max(...values)}
              })
            }
          })
        )
      };
    }

    await ogma.layouts.force({
      edgeStrength: 0,
      charge: 0,
      gravity: 0,
      elasticity: 0.02
    });
  }

  async function refreshCommunityStyles() {
    await destroyRule('centralityRule');

    const communityRule = getRule('communityRule');
    if (communityRule) {
      await communityRule.refresh();
    } else {
      ogma.sna = {
        communityRule: ogma.styles.addRule(
          P({
            nodeAttributes: {
              radius: 10,
              color: (n) => {
                const cid = n.getData(communityProp) as number | undefined;
                if (cid === undefined) {
                  return undefined;
                }
                return categorical16[cid % categorical16.length];
              }
            },
            edgeAttributes: {
              color: (e) => {
                const cid = e.getSource().getData(communityProp) as number | undefined;
                if (cid === undefined) {
                  return undefined;
                }
                return categorical16[cid % categorical16.length];
              }
            }
          })
        )
      };
    }

    await ogma.layouts.force({
      edgeStrength: 0,
      charge: 0,
      gravity: 0,
      elasticity: 0.02
    });
  }

  const algo = urlParams.get('algo') as Algo;

  const defaultSize = 5;
  const nodes = ogma.getNodes();
  switch (algo) {
    case 'reset':
      nodes.setData(centralityProp, Array(nodes.size).fill(undefined));
      nodes.setData(communityProp, Array(nodes.size).fill(undefined));
      await destroyRule('communityRule');
      await destroyRule('centralityRule');
      break;
    case 'pagerank':
      nodes.setData(
        centralityProp,
        pagerank({nodes: nodes}).map((v) => defaultSize + v * 500)
      );
      await refreshCentralityStyles();
      break;
    case 'closeness':
      nodes.setData(
        centralityProp,
        closeness({nodes: nodes}).map((v) => v * 10)
      );
      await refreshCentralityStyles();
      break;
    case 'degree': {
      const maxDegree = Math.max(...nodes.getDegree());
      nodes.setData(
        centralityProp,
        nodes.getDegree().map((d) => (d / maxDegree + 1) * defaultSize)
      );
      await refreshCentralityStyles();
      break;
    }
    case 'betweenness':
      nodes.setData(
        centralityProp,
        ogma.algorithms.betweenness({nodes: nodes}).map((v) => defaultSize + v * 100)
      );
      await refreshCentralityStyles();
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

      await refreshCommunityStyles();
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
