import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";

import api from "./app.js";

const API_PATHS = ["/health", "/event-types", "/bookings", "/meetings"];

function isApiRequest(pathname: string) {
  return API_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function resolveWebDist() {
  if (process.env.WEB_DIST !== undefined && process.env.WEB_DIST.length > 0) {
    return process.env.WEB_DIST;
  }

  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/dist");
}

const webDist = resolveWebDist();
const app = new Hono();

app.all("*", async (c, next) => {
  if (isApiRequest(c.req.path)) {
    return api.fetch(c.req.raw);
  }
  await next();
});

if (existsSync(webDist)) {
  app.use("/*", serveStatic({ root: webDist }));
  app.get("*", serveStatic({ path: path.join(webDist, "index.html") }));
}

const port = Number(process.env.PORT ?? 3000);

serve(
  {
    fetch: app.fetch,
    hostname: "0.0.0.0",
    port,
  },
  (info) => {
    console.log(`Server is running on http://0.0.0.0:${info.port}`);
  },
);
