import { RestClient } from "@linkurious/rest-client";
import { Router, Request } from "express";

interface PluginBaseConfig {
    // path without any /
    basePath: string;
    debugPort?: number;
}

export interface PluginConfig extends PluginBaseConfig {
    // Your custom configurations
    myconfig?: string;
}

export interface PluginRouteOptions<CustomPluginConfig extends PluginConfig> {
    router: Router;
    configuration: CustomPluginConfig;
    getRestClient: (req: Request) => RestClient;
}
