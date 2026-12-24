import { serve } from "@hono/node-server";
import { health } from "@call-calendar/sdk";
import { afterAll, expect, test } from "vitest";

import app from "./src/app.ts";

const server = serve({
  fetch: app.fetch,
  port: 0,
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
});

test("starts the API and returns GET /health through the SDK", async () => {
  if (!server.listening) {
    await new Promise<void>((resolve) => {
      server.once("listening", () => {
        resolve();
      });
    });
  }

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("expected the API to listen on a TCP port");
  }

  const { data, error, response } = await health({
    baseUrl: `http://127.0.0.1:${address.port}`,
  });

  expect(error).toBeUndefined();
  expect(response?.status).toBe(200);
  expect(data).toEqual({ status: "ok" });
});
