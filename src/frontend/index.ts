/*
 * You can import a whole script if you need it to be executed in your app
 * but you are not using it directly (e.g. to import some libraries from npm)
 */
import 'bootstrap';
/*
 * You can also import styles sheets, they will be boundled in a css file
 */
import 'bootstrap/dist/css/bootstrap.min.css';

import {RestClient} from '@linkurious/rest-client';

import * as helper from './helper';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function init(urlParams: URLSearchParams) {
  // Demo how to use the rest client in the frontend
  const restClient = new RestClient({baseUrl: '../..'});

  // Run a new long task to add an additional level of message
  await helper.runLongTask(null, async (updater) => {
    // Simulate a long init task to see the spinner
    updater.update('Reading user...');
    await helper.delay(1000);
    await restClient.auth.getCurrentUser().then((data) => {
      if (data.isSuccess()) {
        console.log(`Logged as ${data.body.username} (${data.body.email}), user #${data.body.id}`);
      } else {
        console.log(`Error ${data.body.key}: ${data.body.message}`);
      }
    });

    void helper
      .showPopin(
        'info',
        `URL Params: ${urlParams.toString()}\nparam1: ${
          urlParams.get('param1') || 'n/a'
        }\nparam2: ${urlParams.get('param2') || 'n/a'}`
      )
      .then(async () => {
        // Demo how to provide updates of nested tasks
        await helper.runLongTask({counter: 0}, async (updater) => {
          updater.update(`Message at lv.${updater.nestLevel}`);
          const intervalLV1 = setInterval(() => {
            updater.data.counter++;
            updater.update(`Message at lv.${updater.nestLevel} - ${updater.data.counter}`);
          }, 100);
          await helper.runLongTask({counter: 0}, async (updater) => {
            updater.update(`Message at lv.${updater.nestLevel}`);
            const intervalLV2 = setInterval(() => {
              updater.data.counter++;
              updater.update(`Message at lv.${updater.nestLevel} - ${updater.data.counter}`);
            }, 200);
            await helper.runLongTask({counter: 0}, async (updater) => {
              updater.update(`Message at lv.${updater.nestLevel}`);
              await helper.delay(3000);
            });
            clearInterval(intervalLV2);
            await helper.delay(2000);
          });
          clearInterval(intervalLV1);
          await helper.delay(2000);
        });
      });
  });
}

declare global {
  interface Window {
    helper: unknown;
  }
}

window.addEventListener('load', () => {
  const urlParams = new URLSearchParams(location.search);
  window.helper = helper;
  void helper.runLongTask(
    null,
    async (updater) => {
      updater.update('App initialization...');
      await fetch(`api/authorize`)
        .then(async (response) => {
          if (response.status === 204) {
            await Promise.resolve(init(urlParams));
          } else {
            // Not awaiting let the spinner stop after the popin is displayed
            void helper.showPopin(
              'error',
              "You don't have access to this plugin. Please contact your administrator.",
              true
            );
          }
        })
        .catch((error) => {
          // Not awaiting let the spinner stop after the popin is displayed
          void helper.showPopin(
            'error',
            error instanceof Error ? error.message : JSON.stringify(error),
            true
          );
        });
    },
    true
  );
});
