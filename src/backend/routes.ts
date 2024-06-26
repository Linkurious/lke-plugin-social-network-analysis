import {PluginRouteOptions} from '@linkurious/rest-client';
import express = require('express');

import {PluginConfig} from '../@types/plugin';

import {loggerFormatter, parseLinkuriousAPI} from './shared';
import {PluginError, UnauthorizedPluginError} from './exceptions';

/**
 * Validate the plugin configuration parameters and add eventual default values.
 * Terminate the plugin in case of errors.
 */
function validateParameters(config: Partial<PluginConfig>): void {
  if (config.optionalParam === null || config.optionalParam === undefined) {
    config.optionalParam = 'default value';
  }
  if (config.mandatoryParam === null || config.mandatoryParam === undefined) {
    console.error('Missing mandatory parameter `mandatoryParam`.');
    // process.exit(1);
  }
}

export = function configureRoutes(options: PluginRouteOptions<PluginConfig>): void {
  console.log = loggerFormatter(console.log);
  console.warn = loggerFormatter(console.warn);
  console.info = loggerFormatter(console.info);
  console.error = loggerFormatter(console.error);
  console.debug = loggerFormatter(console.debug);

  validateParameters(options.configuration);

  options.router.use(express.json());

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
          res.status(e.getHttpResponseCode()).json({error: e.name, message: e.message});
        }
        if (e instanceof Error) {
          res.status(500).json({error: e.name, message: e.message});
        } else {
          res.status(500).json(JSON.stringify(e));
        }
      });
    };
  }

  options.router.use(
    respond(async (req, res, next) => {
      const restClient = options.getRestClient(req);
      /*
       * Check Securities or other custom code which should be executed for every call
       */
      await parseLinkuriousAPI(restClient.auth.getCurrentUser(), (body) => {
        if (!body.groups.find((g) => g.name === 'admin')) {
          throw new UnauthorizedPluginError(['admin']);
        }
      });
      next();
    })
  );

  /**
   * Validate the user access rights
   */
  options.router.get(
    '/authorize',
    // It does anything because the whole logic is in a middleware
    respond((req, res) => {
      res.sendStatus(204);
    })
  );

  options.router.get(
    '/get-config',
    respond(async (req, res) => {
      // send response
      const user = await options.getRestClient(req).auth.getCurrentUser();
      if (user.isSuccess()) {
        console.log(user.body.email);
      }

      res.json(options.configuration);
    })
  );
};
