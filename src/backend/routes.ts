import { PluginConfig, PluginRouteOptions } from "../@types/plugin";
import { parseLinkuriousAPI } from "./shared";
import express from "express";

export = function configureRoutes(options: PluginRouteOptions<PluginConfig>): void {

    options.router.use(express.json());

    options.router.use(async (req, res, next) => {
        const restClient = options.getRestClient(req);
        try {
            /*
             * Check Securities or other custom code which should be executed for every call
             */
            await parseLinkuriousAPI(
                restClient.auth.getCurrentUser(),
                body => {
                    if (!body.groups.find(g => g.name === "admin"))
                        throw new Error("Unauthorized");
                }
            );
            next();
        }
        catch (e) {
            console.log(e);
            res.contentType("application/json");
            if (e instanceof Error)
                res.status(500).json({ "error": e.name, "message": e.message });
            else
                res.status(500).json(JSON.stringify(e));
        }
    });

    options.router.get("/get-config", (_req, res) => {
        try {
            // send response
            res.json(options.configuration);
        } catch (e) {
            // handle errors
            res.status(500).json({ "error": JSON.stringify(e) });
        }
    });

};
