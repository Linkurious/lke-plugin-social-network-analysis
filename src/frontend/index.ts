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

function init(urlParams: URLSearchParams) {
  // Demo on how to use the rest client in the frontend
  const restClient = new RestClient({baseUrl: '../..'});

  void helper
    .runLongTask(() => {
      void restClient.auth.getCurrentUser().then((data) => {
        if (data.isSuccess()) {
          console.log(
            `Logged as ${data.body.username} (${data.body.email}), user #${data.body.id}`
          );
        } else {
          console.log(`Error ${data.body.key}: ${data.body.message}`);
        }
      });
    })
    .then(() => {
      void helper.showPopup(
        'info',
        `URL Params: ${urlParams.toString()}\nparam1: ${
          urlParams.get('param1') || 'n/a'
        }\nparam2: ${urlParams.get('param2') || 'n/a'}`
      );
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
  void helper.runLongTask(() => {
    fetch(`api/authorize`)
      .then(async (response) => {
        if (response.status === 204) {
          await Promise.resolve(init(urlParams));
        } else {
          void helper.showPopup(
            'error',
            "You don't have access to this plugin. Please contact your administrator.",
            true
          );
        }
      })
      .catch((error) => {
        void helper.showPopup(
          'error',
          error instanceof Error ? error.message : JSON.stringify(error),
          true
        );
      });
  });
});
