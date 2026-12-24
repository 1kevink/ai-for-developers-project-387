import { serve } from "@hono/node-server";
import { createEventType, listEventTypes } from "@call-calendar/sdk";
import { afterAll, beforeEach, expect, test } from "vitest";

import app, { resetEventTypes } from "./src/app.ts";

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

beforeEach(() => {
  resetEventTypes();
});

async function apiBaseUrl() {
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

  return `http://127.0.0.1:${address.port}`;
}

test("GET /event-types возвращает пустой список типов событий через SDK", async () => {
  const { data, error, response } = await listEventTypes({
    baseUrl: await apiBaseUrl(),
  });

  expect(error).toBeUndefined();
  expect(response?.status).toBe(200);
  expect(data).toEqual([]);
});

test("POST /event-types создаёт тип события, который затем виден в GET /event-types", async () => {
  const baseUrl = await apiBaseUrl();

  const created = await createEventType({
    baseUrl,
    body: {
      title: "Знакомство",
      description: "Короткий звонок, чтобы обсудить задачу.",
      durationMinutes: 30,
    },
  });

  expect(created.error).toBeUndefined();
  expect(created.response?.status).toBe(201);
  expect(created.data).toEqual({
    id: expect.any(String),
    title: "Знакомство",
    description: "Короткий звонок, чтобы обсудить задачу.",
    durationMinutes: 30,
  });
  expect(created.data?.id.length).toBeGreaterThan(0);

  const listed = await listEventTypes({ baseUrl });

  expect(listed.error).toBeUndefined();
  expect(listed.response?.status).toBe(200);
  expect(listed.data).toEqual([created.data]);
});

test("POST /event-types с пустым title возвращает 400 validation_error", async () => {
  const created = await createEventType({
    baseUrl: await apiBaseUrl(),
    body: {
      title: "",
      description: "Короткий звонок.",
      durationMinutes: 30,
    },
  });

  expect(created.data).toBeUndefined();
  expect(created.response?.status).toBe(400);
  expect(created.error).toEqual({
    code: "validation_error",
    message: expect.any(String),
  });
  expect(created.error?.message.length).toBeGreaterThan(0);

  const listed = await listEventTypes({ baseUrl: await apiBaseUrl() });
  expect(listed.data).toEqual([]);
});

test("POST /event-types принимает пустое описание", async () => {
  const created = await createEventType({
    baseUrl: await apiBaseUrl(),
    body: {
      title: "Знакомство",
      description: "",
      durationMinutes: 30,
    },
  });

  expect(created.error).toBeUndefined();
  expect(created.response?.status).toBe(201);
  expect(created.data?.description).toBe("");
});

test.each([
  {
    name: "title длиннее 100 символов",
    body: { title: "а".repeat(101), description: "", durationMinutes: 30 },
  },
  {
    name: "description длиннее 1000 символов",
    body: { title: "Знакомство", description: "а".repeat(1001), durationMinutes: 30 },
  },
  {
    name: "durationMinutes меньше 5",
    body: { title: "Знакомство", description: "", durationMinutes: 4 },
  },
  {
    name: "durationMinutes больше 480",
    body: { title: "Знакомство", description: "", durationMinutes: 481 },
  },
  {
    name: "durationMinutes не целое",
    body: { title: "Знакомство", description: "", durationMinutes: 30.5 },
  },
])("POST /event-types с невалидным $name возвращает 400 validation_error", async ({ body }) => {
  const created = await createEventType({
    baseUrl: await apiBaseUrl(),
    body,
  });

  expect(created.data).toBeUndefined();
  expect(created.response?.status).toBe(400);
  expect(created.error).toEqual({
    code: "validation_error",
    message: expect.any(String),
  });
});
