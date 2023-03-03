<!-- omit in toc -->
# LKE Plugin Template

Template of [Linkurious Enterprise plugin](https://doc.linkurious.com/admin-manual/latest/plugins/), containing basic structure and scripts.

![Home Page](doc-assets/home-page.png)

<!-- auto generated with https://marketplace.visualstudio.com/items?itemName=yzhang.markdown-all-in-one -->
<!-- omit in toc -->
## Table of contents
- [Structure](#structure)
- [Customized Structure](#customized-structure)
  - [Javascript](#javascript)
  - [Custom frameworks](#custom-frameworks)
- [Template helpers](#template-helpers)
  - [Backend](#backend)
  - [Frontend](#frontend)
- [NPM package file](#npm-package-file)
  - [General process](#general-process)
  - [Scripts](#scripts)
  - [VS Code Configuration](#vs-code-configuration)
- [Licensing](#licensing)

## Structure

The project should be completely developed in TypeScript without any pure js code to improve the code quality
(also avoid as much as possible to use `any` or `unknown` types).

If for any reason you need to work in JS, follow [this](#customized-structure).

The project is structured as following:
- `backend`: transpiled js from `src/backend` that will be shipped in the plugin package
- `frontend`: transpiled js from `src/frontend` that will NOT be shipped in the plugin package (it's for type checking only)
- `node_modules`: node.js modules, only `bundledDependencies` will be shipped in the plugin
- `public`: public folder shipped in the plugin
- `public/bundles`: browserified version of the `src/frontend` and any css imported in the code
- `src`: main container folder for source codes
  - `backend`: folder for backend code
    - `routes.ts`: main file to handle api routes, this is the entry point of the plugin
  - `frontend`: folder for frontend project
    - `index.ts`: main file to handle the frontend code
- `manifest.json`: the plugin manifest
- `lke-plugin-<pluginname>.lke`: plugin package **name managed trough npm scripts**. It will contain: `backend`, `public`, `manifest.json`, `LICENSE` and all the npm production dependencies

The proposed structure will allow to define some shared code in either `backend` or `frontend` and be reused by the other component.

## Customized Structure

### Javascript

If you want to work in pure javascript (not recommended):
* Delete the `src` folder
* Delete the `tsconfig.json` file
* Delete the contents of the `build` script in the `package.json`
* Adjust the the `clean` script in the `package.json` and the `.gitignore` accordingly

### Custom frameworks

If you need to use custom frameworks for the front end:
* Adjust the `tsconfig.json` to include only `src/backend`
* Create a new `tsconfig.json` in the `src/frontend`
* Adjust the scripts to output the relevant transpiled code in the `public` folder

## Template helpers

To easily handle answers from LKE Rest Client, it's possible to use `parseLinkuriousAPI` and automatically parse the results or errors.

### Backend

It is possible to easily handle async functions and errors in the express.js router by using the `respond` helper function.

### Frontend

It is possible to show a loading spinner for long async actinos by calling the `runLongTask` function who will take care of starting and stopping the spinner.
It is possible to call multiple nested functions, the system will hide the spinner when all the calls are terminated.

It is possible to to show info or errors popup by calling `showPopup`. It will return a Promise that can be ignored or used to execute code after the popup is closed (manually by the user or automatically by a new popup).

## NPM package file

### General process

1. Install as `production` dependencies everything needed for the plugin
2. Install as `dev` dependencies all the extra tool (e.g. TypeScript, eslint, etc.)
3. Set the `bundledDependencies` with the names of the backend dependencies to be included

### Scripts

- `clean`: deletes everything created by the build / deploy process
- `lint`: runs the lint on all source files (need to be run before any commit)
- `build`: builds the project and creates the plugin package
- `deploy`: copies the file into an LKE installation folder (based on the `.npmrc` configs) and deploy it
   - `postdeploy`: uses LKE APIs to restart the plugins
- `build-deploy`: execute all steps to deploy the latest changes (the only command to run in most of the use cases)

### VS Code Configuration
To debug the plugin, create the following settings
- `.vscode/launch.json`
   ```json
   {
       // Use IntelliSense to learn about possible attributes.
       // Hover to view descriptions of existing attributes.
       // For more information, visit: https://go.microsoft.com/fwlink/?linkid=830387
       "version": "0.2.0",
       "configurations": [
           {
               "type": "node",
               "request": "attach",
               "name": "Debug Plugin backend",
               "port": 9229,
               "restart": true,
               "localRoot": "${workspaceFolder}",
               "remoteRoot": "data/.pluginCache/plugin-template",
               "skipFiles": [
                   "<node_internals>/**"
               ]
           },
           {
               "type": "chrome",
               "request": "launch",
               "name": "Debug Plugin frontend",
               "url": "http://localhost:3000/plugins/plugin-template",
               "webRoot": "${workspaceFolder}/public"
           }
       ]
   }
   ```

In case you need to automatize the deployment (e.g. in case of test scripts) you can use the following
- `.vscode/launch.json`
   ```json
   {
       // Use IntelliSense to learn about possible attributes.
       // Hover to view descriptions of existing attributes.
       // For more information, visit: https://go.microsoft.com/fwlink/?linkid=830387
       "version": "0.2.0",
       "configurations": [
           {
               "name": "Debug Test",
               "program": "${workspaceFolder}/tests/index.js",
               "preLaunchTask": "build",
               "request": "launch",
               "skipFiles": [
                   "<node_internals>/**"
               ],
               "type": "pwa-node"
           }
        ]
   }
   ```

- `.vscode/tasks.json`
   ```json
   {
       "version": "2.0.0",
       "tasks": [
           {
               "label": "build",
               "command": "npm",
               "args": [
                   "run",
                   "build"
               ],
               "type": "shell",
               "group": "build",
               "presentation": {
                   "reveal": "always",
               }
           }
       ]
   }
   ```

## Licensing

The `LKE Plugin Template` is licensed under the Apache License, Version 2.0. See [LICENSE](/LICENSE) for the full license text.
