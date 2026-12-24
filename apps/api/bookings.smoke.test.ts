import { serve } from "@hono/node-server";
import { createBooking, createEventType, listSlots } from "@call-calendar/sdk";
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

async function createEventTypeWithDuration(
  baseUrl: string,
  durationMinutes: number,
  title: string,
) {
  const created = await createEventType({
    baseUrl,
    body: {
      title,
      description: "Короткий звонок, чтобы обсудить задачу.",
      durationMinutes,
    },
  });
  expect(created.data?.id).toEqual(expect.any(String));
  return created.data!.id;
}

async function createThirtyMinuteType(baseUrl: string) {
  return createEventTypeWithDuration(baseUrl, 30, "Знакомство");
}

test("POST /bookings создаёт бронирование на свободный слот и возвращает 201", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const created = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "Anna@Example.com",
      guestNote: "Нужен созвон по задаче.",
    },
  });

  expect(created.error).toBeUndefined();
  expect(created.response?.status).toBe(201);
  expect(created.data).toEqual({
    id: expect.any(String),
    eventTypeId,
    start: "2026-12-23T10:30:00+03:00",
    end: "2026-12-23T11:00:00+03:00",
    guestName: "Анна",
    guestEmail: "Anna@Example.com",
    guestNote: "Нужен созвон по задаче.",
  });
  expect(created.data?.id.length).toBeGreaterThan(0);
});

test("POST /bookings без guestNote возвращает пустую строку", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const created = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });

  expect(created.error).toBeUndefined();
  expect(created.response?.status).toBe(201);
  expect(created.data?.guestNote).toBe("");
});

test("POST /bookings обрезает имя и края email, сохраняя регистр email", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const created = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "  Анна  ",
      guestEmail: "  Anna@Example.com  ",
    },
  });

  expect(created.response?.status).toBe(201);
  expect(created.data?.guestName).toBe("Анна");
  expect(created.data?.guestEmail).toBe("Anna@Example.com");
});

test.each([
  {
    name: "пустое имя",
    body: {
      guestName: "   ",
      guestEmail: "anna@example.com",
    },
  },
  {
    name: "имя длиннее 100 символов",
    body: {
      guestName: "а".repeat(101),
      guestEmail: "anna@example.com",
    },
  },
  {
    name: "email без формы адреса",
    body: {
      guestName: "Анна",
      guestEmail: "not-an-email",
    },
  },
  {
    name: "email длиннее 254 символов",
    body: {
      guestName: "Анна",
      guestEmail: `${"a".repeat(243)}@example.com`,
    },
  },
])(
  "POST /bookings с плохими контактами ($name) возвращает 400 validation_error",
  async ({ body }) => {
    const baseUrl = await apiBaseUrl();
    setClock(() => new Date("2026-12-23T10:00:00+03:00"));
    const eventTypeId = await createThirtyMinuteType(baseUrl);

    const created = await createBooking({
      baseUrl,
      body: {
        eventTypeId,
        start: "2026-12-23T10:30:00+03:00",
        ...body,
      },
    });

    expect(created.data).toBeUndefined();
    expect(created.response?.status).toBe(400);
    expect(created.error).toEqual({
      code: "validation_error",
      message: expect.any(String),
    });
    expect(created.error?.message.length).toBeGreaterThan(0);
  },
);

test("POST /bookings с неизвестным типом события возвращает 400 validation_error", async () => {
  const created = await createBooking({
    baseUrl: await apiBaseUrl(),
    body: {
      eventTypeId: "missing-type",
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });

  expect(created.data).toBeUndefined();
  expect(created.response?.status).toBe(400);
  expect(created.error).toEqual({
    code: "validation_error",
    message: expect.any(String),
  });
});

test.each([
  {
    name: "время вне сетки",
    start: "2026-12-23T10:15:00+03:00",
  },
  {
    name: "время вне окна записи",
    start: "2027-01-06T10:30:00+03:00",
  },
  {
    name: "время вне рабочих часов",
    start: "2026-12-23T18:00:00+03:00",
  },
  {
    name: "время в выходной",
    start: "2026-12-26T10:30:00+03:00",
  },
  {
    name: "уже начавшийся слот",
    start: "2026-12-23T09:30:00+03:00",
  },
])("POST /bookings с $name возвращает 400 validation_error", async ({ start }) => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const created = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start,
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });

  expect(created.data).toBeUndefined();
  expect(created.response?.status).toBe(400);
  expect(created.error).toEqual({
    code: "validation_error",
    message: expect.any(String),
  });
});

test("POST /bookings на уже занятый слот возвращает 409 slot_conflict и не создаёт бронь", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const first = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  expect(first.response?.status).toBe(201);

  const second = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Борис",
      guestEmail: "boris@example.com",
    },
  });

  expect(second.data).toBeUndefined();
  expect(second.response?.status).toBe(409);
  expect(second.error).toEqual({
    code: "slot_conflict",
    message: expect.any(String),
  });
  expect(second.error?.message.length).toBeGreaterThan(0);
});

test("POST /bookings на примыкающий слот после 10:00–11:00 возвращает 201", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T08:00:00+03:00"));
  const hourlyTypeId = await createEventTypeWithDuration(baseUrl, 60, "Консультация");
  const halfHourTypeId = await createThirtyMinuteType(baseUrl);

  const first = await createBooking({
    baseUrl,
    body: {
      eventTypeId: hourlyTypeId,
      start: "2026-12-23T10:00:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  expect(first.response?.status).toBe(201);
  expect(first.data?.end).toBe("2026-12-23T11:00:00+03:00");

  const adjacent = await createBooking({
    baseUrl,
    body: {
      eventTypeId: halfHourTypeId,
      start: "2026-12-23T11:00:00+03:00",
      guestName: "Борис",
      guestEmail: "boris@example.com",
    },
  });

  expect(adjacent.error).toBeUndefined();
  expect(adjacent.response?.status).toBe(201);
  expect(adjacent.data?.start).toBe("2026-12-23T11:00:00+03:00");
  expect(adjacent.data?.end).toBe("2026-12-23T11:30:00+03:00");
});

test("POST /bookings с частичным пересечением разных длительностей возвращает 409 slot_conflict", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T08:00:00+03:00"));
  const hourlyTypeId = await createEventTypeWithDuration(baseUrl, 60, "Консультация");
  const halfHourTypeId = await createThirtyMinuteType(baseUrl);

  const first = await createBooking({
    baseUrl,
    body: {
      eventTypeId: hourlyTypeId,
      start: "2026-12-23T10:00:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  expect(first.response?.status).toBe(201);

  const overlapping = await createBooking({
    baseUrl,
    body: {
      eventTypeId: halfHourTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Борис",
      guestEmail: "boris@example.com",
    },
  });

  expect(overlapping.data).toBeUndefined();
  expect(overlapping.response?.status).toBe(409);
  expect(overlapping.error).toEqual({
    code: "slot_conflict",
    message: expect.any(String),
  });

  const remaining = await listSlots({
    baseUrl,
    path: { eventTypeId: halfHourTypeId },
  });
  expect(remaining.data?.some((slot) => slot.start === "2026-12-23T10:30:00+03:00")).toBe(false);
  expect(remaining.data?.some((slot) => slot.start === "2026-12-23T11:00:00+03:00")).toBe(true);
});

test("два параллельных POST /bookings на пересекающиеся слоты дают один 201 и один 409", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);
  const start = "2026-12-23T10:30:00+03:00";

  const [first, second] = await Promise.all([
    createBooking({
      baseUrl,
      body: {
        eventTypeId,
        start,
        guestName: "Анна",
        guestEmail: "anna@example.com",
      },
    }),
    createBooking({
      baseUrl,
      body: {
        eventTypeId,
        start,
        guestName: "Борис",
        guestEmail: "boris@example.com",
      },
    }),
  ]);

  const statuses = [first.response?.status, second.response?.status].sort();
  expect(statuses).toEqual([201, 409]);

  const winner = first.response?.status === 201 ? first : second;
  const loser = first.response?.status === 409 ? first : second;
  expect(winner.data?.start).toBe(start);
  expect(loser.data).toBeUndefined();
  expect(loser.error).toEqual({
    code: "slot_conflict",
    message: expect.any(String),
  });

  const retry = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start,
      guestName: "Вера",
      guestEmail: "vera@example.com",
    },
  });
  expect(retry.response?.status).toBe(409);

  const adjacent = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T11:00:00+03:00",
      guestName: "Вера",
      guestEmail: "vera@example.com",
    },
  });
  expect(adjacent.response?.status).toBe(201);
});

test("POST /bookings позволяет тому же email занять другой свободный слот", async () => {
  const baseUrl = await apiBaseUrl();
  setClock(() => new Date("2026-12-23T10:00:00+03:00"));
  const eventTypeId = await createThirtyMinuteType(baseUrl);

  const first = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T10:30:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });
  const second = await createBooking({
    baseUrl,
    body: {
      eventTypeId,
      start: "2026-12-23T11:00:00+03:00",
      guestName: "Анна",
      guestEmail: "anna@example.com",
    },
  });

  expect(first.response?.status).toBe(201);
  expect(second.response?.status).toBe(201);
  expect(second.data?.start).toBe("2026-12-23T11:00:00+03:00");
});
