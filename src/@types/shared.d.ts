import type { Ogma } from '@linkurious/ogma-linkurious-parser';
import type { LkEdgeData, LkNodeData } from '@linkurious/rest-client';

export interface IModuleParent extends Window {
  ogma: Ogma<LkNodeData, LkEdgeData>;
}
