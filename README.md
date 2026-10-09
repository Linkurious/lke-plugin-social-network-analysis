<!-- omit in toc -->
# Data Hook

Not official [Linkurious Enterprise plugin](https://doc.linkurious.com/admin-manual/latest/plugins/) demoing how to add some hooks on the data to perform transformation (decrypt properties in this demo).

Full demo available on [drive](https://drive.google.com/drive/folders/1OAQ7DdQc9fzeJci7Af82wgcVDsxd-Hm8?usp=drive_link).

![Home Page](doc-assets/home-page.png)

<!-- auto generated with https://marketplace.visualstudio.com/items?itemName=yzhang.markdown-all-in-one -->
<!-- omit in toc -->
## Table of contents
- [How to use](#how-to-use)
- [Licensing](#licensing)

## How to use

The plugin will add some handlers to the Ogma object of the visualization.

For being able to achieve the goal, the plugin needs to be called via a custom action like the following:
```
{{baseURL}}plugins/data-hook/
```
If that's not the case, you will receive errors about the impossibility to use the plugin.

Once the plugin is opened, it will automatically transform the data for all the data already present in the visualization.
When new data are added (e.g. via the search bar, expansion or queries), the data are automatically transformed as far as the tab with the plugin is still open.

The plugin UI has an handy interface to simulate data encryption / decryption, helpful for troubleshooting of for computing the encrypted version of a string to be used in the search bar.

## Licensing

The `Data Hook` is licensed under the Apache License, Version 2.0. See [LICENSE](/LICENSE) for the full license text.
