import { PluginRouteOptions } from '@linkurious/rest-client';
import bodyParser from 'body-parser';
import type * as express from 'express';

import { PluginConfig } from '../@types/plugin';

import { PluginError } from './exceptions';
import { loggerFormatter } from './shared';

/**
 * Validate the plugin configuration parameters and add eventual default values.
 * Terminate the plugin in case of errors.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function validateParameters(config: Partial<PluginConfig>): void { }

export = function configureRoutes(options: PluginRouteOptions<PluginConfig>): void {
  console.log = loggerFormatter(console.log);
  console.warn = loggerFormatter(console.warn);
  console.info = loggerFormatter(console.info);
  console.error = loggerFormatter(console.error);
  console.debug = loggerFormatter(console.debug);

  validateParameters(options.configuration);

  options.router.use(bodyParser.json());

  function respond(
    promiseFunction: (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => Promise<void> | void
  ): express.RequestHandler {
    return (req, res, next) => {
      Promise.resolve(promiseFunction(req, res, next)).catch((e) => {
        if (e instanceof PluginError) {
          res.status(e.getHttpResponseCode()).json({ error: e.name, message: e.message });
        }
        if (e instanceof Error) {
          res.status(500).json({ error: e.name, message: e.message });
        } else {
          res.status(500).json(JSON.stringify(e));
        }
      });
    };
  }

  /**
   * Validate the user access rights
   */
  options.router.get(
    '/authorize',
    // It does anything because the whole logic is in a middleware (no authorization required for this plugin)
    respond((req, res) => {
      res.sendStatus(204);
    })
  );

  options.parentProcess?.postMetadata({
    actions: [
      {
        name: 'Clear results',
        urlTemplate: '/?algo=reset#linkurious-modal',
        access: '*'
      },
      {
        name: 'Leiden Community Detection',
        urlTemplate: '/?algo=leiden#linkurious-modal',
        access: '*'
      },
      {
        name: 'Node Betweenness Centrality',
        urlTemplate: '/?algo=betweenness#linkurious-modal',
        access: '*'
      },
      {
        name: 'Node Closeness Centrality',
        urlTemplate: '/?algo=closeness#linkurious-modal',
        access: '*'
      },
      {
        name: 'Node Degree',
        urlTemplate: '/?algo=degree#linkurious-modal',
        access: '*'
      },
      {
        name: 'Page Rank',
        urlTemplate: '/?algo=pagerank#linkurious-modal',
        access: '*'
      }
    ]
  });
};
