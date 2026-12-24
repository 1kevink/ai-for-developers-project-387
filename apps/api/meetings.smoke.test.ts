import { serve } from "@hono/node-server";
import { createBooking, createEventType, listMeetings } from "@call-calendar/sdk";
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

test("GET /meetings возвращает 200 и пустой список встреч через SDK", async () => {
  const { data, error, response } = await listMeetings({
    baseUrl: await apiBaseUrl(),
  });

  expect(error).toBeUndefined();
  expect(response?.status).toBe(200);
  expect(data).toEqual([]);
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
  return created.data!;
}

test("GET /meetings возвращает созданное бронирование как встречу", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventType = await createThirtyMinuteType(baseUrl);

  const created = await createBooking({
    baseUrl,
    body: {
      eventTypeId: eventType.id,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "Anna@Example.com",
      guestNote: "Нужен созвон по задаче.",
    },
  });
  expect(created.response?.status).toBe(201);

  const listed = await listMeetings({ baseUrl });

  expect(listed.error).toBeUndefined();
  expect(listed.response?.status).toBe(200);
  expect(listed.data).toEqual([
    {
      id: created.data!.id,
      eventTypeId: eventType.id,
      start: "2026-12-23T10:30:00+03:00",
      end: "2026-12-23T11:00:00+03:00",
      guestName: "Анна",
      guestEmail: "Anna@Example.com",
      guestNote: "Нужен созвон по задаче.",
      eventType: {
        id: eventType.id,
        title: "Знакомство",
        durationMinutes: 30,
      },
    },
  ]);
});

test("GET /meetings возвращает встречи по возрастанию start", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventType = await createThirtyMinuteType(baseUrl);

  const later = await createBooking({
    baseUrl,
    body: {
      eventTypeId: eventType.id,
      start: "2026-12-23T11:00:00+03:00",
      guestName: "Борис",
      guestEmail: "boris@example.com",
    },
  });
  const earlier = await createBooking({
    baseUrl,
    body: {
      eventTypeId: eventType.id,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  expect(later.response?.status).toBe(201);
  expect(earlier.response?.status).toBe(201);

  const listed = await listMeetings({ baseUrl });

  expect(listed.response?.status).toBe(200);
  expect(listed.data?.map((meeting) => meeting.start)).toEqual([
    "2026-12-23T10:30:00+03:00",
    "2026-12-23T11:00:00+03:00",
  ]);
  expect(listed.data?.map((meeting) => meeting.guestName)).toEqual(["Анна", "Борис"]);
});

test("GET /meetings не возвращает бронирование, которое уже закончилось", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventType = await createThirtyMinuteType(baseUrl);

  const finished = await createBooking({
    baseUrl,
    body: {
      eventTypeId: eventType.id,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  const upcoming = await createBooking({
    baseUrl,
    body: {
      eventTypeId: eventType.id,
      start: "2026-12-23T11:00:00+03:00",
      guestName: "Борис",
      guestEmail: "boris@example.com",
    },
  });
  expect(finished.response?.status).toBe(201);
  expect(upcoming.response?.status).toBe(201);

  setClock(() => new Date("2026-12-23T11:00:00+03:00"));

  const listed = await listMeetings({ baseUrl });

  expect(listed.response?.status).toBe(200);
  expect(listed.data).toEqual([
    {
      id: upcoming.data!.id,
      eventTypeId: eventType.id,
      start: "2026-12-23T11:00:00+03:00",
      end: "2026-12-23T11:30:00+03:00",
      guestName: "Борис",
      guestEmail: "boris@example.com",
      guestNote: "",
      eventType: {
        id: eventType.id,
        title: "Знакомство",
        durationMinutes: 30,
      },
    },
  ]);
});

test("GET /meetings возвращает предстоящие встречи всех типов событий", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const intro = await createThirtyMinuteType(baseUrl);
  const consultCreated = await createEventType({
    baseUrl,
    body: {
      title: "Консультация",
      description: "Разбор текущего проекта.",
      durationMinutes: 60,
    },
  });
  expect(consultCreated.data?.id).toEqual(expect.any(String));
  const consult = consultCreated.data!;

  const later = await createBooking({
    baseUrl,
    body: {
      eventTypeId: consult.id,
      start: "2026-12-23T11:00:00+03:00",
      guestName: "Борис",
      guestEmail: "boris@example.com",
      guestNote: "Нужен разбор.",
    },
  });
  const earlier = await createBooking({
    baseUrl,
    body: {
      eventTypeId: intro.id,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  expect(later.response?.status).toBe(201);
  expect(earlier.response?.status).toBe(201);

  const listed = await listMeetings({ baseUrl });

  expect(listed.response?.status).toBe(200);
  expect(listed.data?.map((meeting) => meeting.eventType.title)).toEqual([
    "Знакомство",
    "Консультация",
  ]);
  expect(listed.data?.[0]?.eventType).toEqual({
    id: intro.id,
    title: "Знакомство",
    durationMinutes: 30,
  });
  expect(listed.data?.[1]?.eventType).toEqual({
    id: consult.id,
    title: "Консультация",
    durationMinutes: 60,
  });
});
