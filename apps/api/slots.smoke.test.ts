import { serve } from "@hono/node-server";
import { createBooking, createEventType, getEventType, listSlots } from "@call-calendar/sdk";
import { afterAll, beforeEach, expect, test } from "vitest";

import app, { resetBookings, resetClock, resetEventTypes, setClock } from "./src/app.ts";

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
  resetBookings();
  resetClock();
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

test("GET /event-types/{eventTypeId} возвращает 200 и тип события", async () => {
  const baseUrl = await apiBaseUrl();

  const created = await createEventType({
    baseUrl,
    body: {
      title: "Знакомство",
      description: "Короткий звонок, чтобы обсудить задачу.",
      durationMinutes: 30,
    },
  });

  expect(created.data?.id).toEqual(expect.any(String));

  const fetched = await getEventType({
    baseUrl,
    path: { eventTypeId: created.data!.id },
  });

  expect(fetched.error).toBeUndefined();
  expect(fetched.response?.status).toBe(200);
  expect(fetched.data).toEqual(created.data);
});

test("GET /event-types/{eventTypeId} с неизвестным id возвращает 400 validation_error", async () => {
  const fetched = await getEventType({
    baseUrl: await apiBaseUrl(),
    path: { eventTypeId: "missing-type" },
  });

  expect(fetched.data).toBeUndefined();
  expect(fetched.response?.status).toBe(400);
  expect(fetched.error).toEqual({
    code: "validation_error",
    message: expect.any(String),
  });
  expect(fetched.error?.message.length).toBeGreaterThan(0);
});

async function createThirtyMinuteType(baseUrl: string) {
  const created = await createEventType({
    baseUrl,
    body: {
      title: "Знакомство",
      description: "Короткий звонок, чтобы обсудить задачу.",
      durationMinutes: 30,
    },
  });
  expect(created.data?.id).toEqual(expect.any(String));
  return created.data!.id;
}

test("GET /event-types/{eventTypeId}/slots возвращает свободные слоты окна по возрастанию start", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId },
  });

  expect(listed.error).toBeUndefined();
  expect(listed.response?.status).toBe(200);
  expect(listed.data?.length).toBeGreaterThan(0);
  expect(listed.data?.[0]).toEqual({
    start: "2026-12-23T10:30:00+03:00",
    end: "2026-12-23T11:00:00+03:00",
  });
  const starts = listed.data?.map((slot) => slot.start) ?? [];
  expect(starts).toEqual([...starts].sort());
});

test("GET /event-types/{eventTypeId}/slots не отдаёт слоты, которые уже начались", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:30:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId },
  });

  expect(listed.response?.status).toBe(200);
  expect(listed.data?.some((slot) => slot.start === "2026-12-23T10:30:00+03:00")).toBe(false);
  expect(listed.data?.[0]).toEqual({
    start: "2026-12-23T11:00:00+03:00",
    end: "2026-12-23T11:30:00+03:00",
  });
});

test("GET /event-types/{eventTypeId}/slots держит окно записи в 14 календарных дней", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId },
  });

  const starts = listed.data?.map((slot) => slot.start) ?? [];
  expect(starts.some((start) => start.startsWith("2027-01-05T"))).toBe(true);
  expect(starts.some((start) => start.startsWith("2027-01-06T"))).toBe(false);
  expect(listed.data?.at(-1)).toEqual({
    start: "2027-01-05T17:30:00+03:00",
    end: "2027-01-05T18:00:00+03:00",
  });
});

test("GET /event-types/{eventTypeId}/slots не отдаёт слоты в субботу и воскресенье", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId },
  });

  const starts = listed.data?.map((slot) => slot.start) ?? [];
  expect(starts.some((start) => start.startsWith("2026-12-26T"))).toBe(false);
  expect(starts.some((start) => start.startsWith("2026-12-27T"))).toBe(false);
  expect(starts.some((start) => start.startsWith("2026-12-25T"))).toBe(true);
  expect(starts.some((start) => start.startsWith("2026-12-28T"))).toBe(true);
});

test("GET /event-types/{eventTypeId}/slots строит сетку по длительности типа и допускает конец в 18:00", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T08:00:00+03:00"));

  const hourly = await createEventType({
    baseUrl,
    body: {
      title: "Консультация",
      description: "",
      durationMinutes: 60,
    },
  });
  expect(hourly.data?.id).toEqual(expect.any(String));

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId: hourly.data!.id },
  });

  const today = listed.data?.filter((slot) => slot.start.startsWith("2026-12-23T")) ?? [];
  expect(today.map((slot) => slot.start)).toEqual([
    "2026-12-23T09:00:00+03:00",
    "2026-12-23T10:00:00+03:00",
    "2026-12-23T11:00:00+03:00",
    "2026-12-23T12:00:00+03:00",
    "2026-12-23T13:00:00+03:00",
    "2026-12-23T14:00:00+03:00",
    "2026-12-23T15:00:00+03:00",
    "2026-12-23T16:00:00+03:00",
    "2026-12-23T17:00:00+03:00",
  ]);
  expect(today.at(-1)).toEqual({
    start: "2026-12-23T17:00:00+03:00",
    end: "2026-12-23T18:00:00+03:00",
  });
});

test("GET /event-types/{eventTypeId}/slots не делает слот из остатка короче длительности", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T08:00:00+03:00"));

  const created = await createEventType({
    baseUrl,
    body: {
      title: "Разбор",
      description: "",
      durationMinutes: 50,
    },
  });
  expect(created.data?.id).toEqual(expect.any(String));

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId: created.data!.id },
  });

  const today = listed.data?.filter((slot) => slot.start.startsWith("2026-12-23T")) ?? [];
  expect(today.map((slot) => slot.start)).toEqual([
    "2026-12-23T09:00:00+03:00",
    "2026-12-23T09:50:00+03:00",
    "2026-12-23T10:40:00+03:00",
    "2026-12-23T11:30:00+03:00",
    "2026-12-23T12:20:00+03:00",
    "2026-12-23T13:10:00+03:00",
    "2026-12-23T14:00:00+03:00",
    "2026-12-23T14:50:00+03:00",
    "2026-12-23T15:40:00+03:00",
    "2026-12-23T16:30:00+03:00",
  ]);
  expect(today.at(-1)?.end).toBe("2026-12-23T17:20:00+03:00");
});

test("GET /event-types/{eventTypeId}/slots скрывает слоты, пересекающиеся с бронью того же типа", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const booked = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  expect(booked.response?.status).toBe(201);

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId },
  });

  const starts = listed.data?.map((slot) => slot.start) ?? [];
  expect(listed.response?.status).toBe(200);
  expect(starts).not.toContain("2026-12-23T10:30:00+03:00");
  expect(starts).toContain("2026-12-23T11:00:00+03:00");
});

test("GET /event-types/{eventTypeId}/slots скрывает слоты, пересекающиеся с бронью другого типа", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T08:00:00+03:00"));

  const hourly = await createEventType({
    baseUrl,
    body: {
      title: "Консультация",
      description: "",
      durationMinutes: 60,
    },
  });
  expect(hourly.data?.id).toEqual(expect.any(String));
  const halfHourId = await createThirtyMinuteType(baseUrl);

  const booked = await createBooking({
    baseUrl,
    body: {
      eventTypeId: hourly.data!.id,
      start: "2026-12-23T10:00:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  expect(booked.response?.status).toBe(201);

  const listed = await listSlots({
    baseUrl,
    path: { eventTypeId: halfHourId },
  });

  const starts = listed.data?.map((slot) => slot.start) ?? [];
  expect(listed.response?.status).toBe(200);
  expect(starts).not.toContain("2026-12-23T10:00:00+03:00");
  expect(starts).not.toContain("2026-12-23T10:30:00+03:00");
  expect(starts).toContain("2026-12-23T09:30:00+03:00");
  expect(starts).toContain("2026-12-23T11:00:00+03:00");
});

test("GET /event-types/{eventTypeId}/slots с неизвестным id возвращает 400 validation_error", async () => {
  const listed = await listSlots({
    baseUrl: await apiBaseUrl(),
    path: { eventTypeId: "missing-type" },
  });

  expect(listed.data).toBeUndefined();
  expect(listed.response?.status).toBe(400);
  expect(listed.error).toEqual({
    code: "validation_error",
    message: expect.any(String),
  });
});
