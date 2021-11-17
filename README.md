<!-- omit in toc -->
# LKE Plugin Template

<!-- omit in toc -->
## Table of contents
- [Structure](#structure)
- [NPM package file](#npm-package-file)
  - [General process](#general-process)
  - [Scripts](#scripts)
  - [VS Code Configuration](#vs-code-configuration)
- [Licensing](#licensing)

## Structure

The project should be completely developed in TypeScript without any pure js code to improve the code quality
(also avoid as much as possible to use `any` or `unknown` types).

The project is structured as following:
- `dist`: temporary folder created during the building process
  - `backend`: transpiled js from `src/backend`
  - `buildcache`: tsbuilinfo files of the three projects
  - `node_modules`: local installation of production only dependencies to allow the `npm pack` command to include dependencies
  - `public`: copy of `index.html` and `assets` folder from `src/public`
  - `public/index.js`: browserified version of the `src/public` (through `dist/public_tmp`)
  - `public_tmp`: transpiled js from `src/public` (not used in the final release)
  - `PluginName-x.y.z.lke`: plugin package **name managed trough npm scripts**. It will contain: `manifest.json`, `backend`, `public`, and all the npm production dependencies
  - `manifest.json`: the final manifest build starting from the `src/manifest-template.json`
- `src`: main container folder for source codes
  - `backend`: folder for backend code
    - `routes.ts`: main file to handle api routes, this is the entry point of the plugin
  - `public`: folder for frontend code and assets
    - `assets`: folder structure automatically created after the `npm install` call
  - `manifest-template.json`: template of manifest, use npm variables to customize it


## NPM package file

### General process

1. Install as `production` dependencies only the one used in the `backend` part of the project (also include them in the `bundledDependencies` to be packaged)
1. Install as `dev` dependencies all the front end libraries
   - Create a dedicated script `deploy-lib:PKG-NAME` to copy the relevant files of the package into `public/js/libs` and `public/css/libs`
1. Install as `dev` dependencies all the extra tool (e.g. TypeScript, eslint, etc.)

### Scripts

- `clean`: delete everything created by the build / deploy process
- `lint`: run the lint on all source files
- `copy-assets:xxx`: copy all the relevant assests (html, js, css, etc.) for the library `xxx` (to be manually created as needed); `copy-assets:main` is copying the root of the project
   - `copy-assets`: run all the `copy-assets:xxx` scripts
- `build:xxx`: run the build for section `xxx`
   - `build`: run the lint and all the `build:xxx` scripts
- `deploy`: create the package and move the file into an LKE installation folder
   - `postdeploy`: uses LKE APIs to restart the plugins
- `build-deploy`: execute all steps to deploy the latest version (the only command to run in most of the use cases)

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
               "remoteRoot": "data/.pluginCache/lke-plugin-template",
               "skipFiles": [
                   "<node_internals>/**"
               ]
           },
           {
               "type": "chrome",
               "request": "launch",
               "name": "Debug Plugin frontend",
               "url": "http://localhost:3000/plugins/lke-plugin-template",
               "webRoot": "${workspaceFolder}"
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