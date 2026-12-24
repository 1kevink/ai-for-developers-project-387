import { Hono } from "hono";

type EventType = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
};

type CreateEventTypeRequest = {
  title: string;
  description: string;
  durationMinutes: number;
};

type Slot = {
  start: string;
  end: string;
};

type Booking = {
  id: string;
  eventTypeId: string;
  start: string;
  end: string;
  guestName: string;
  guestEmail: string;
  guestNote: string;
};

type CreateBookingRequest = {
  eventTypeId: string;
  start: string;
  guestName: string;
  guestEmail: string;
  guestNote: string;
};

type Meeting = Booking & {
  eventType: {
    id: string;
    title: string;
    durationMinutes: number;
  };
};

const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000;
const BOOKING_WINDOW_DAYS = 14;
const WORKDAY_START_MINUTES = 9 * 60;
const WORKDAY_END_MINUTES = 18 * 60;

const eventTypes: EventType[] = [];
const bookings: Booking[] = [];
let clockNow = () => new Date();

export function resetEventTypes() {
  eventTypes.length = 0;
}

export function resetBookings() {
  bookings.length = 0;
}

export function setClock(now: () => Date) {
  clockNow = now;
}

export function resetClock() {
  clockNow = () => new Date();
}

function validationError(message: string) {
  return { code: "validation_error" as const, message };
}

function slotConflict(message: string) {
  return { code: "slot_conflict" as const, message };
}

function intervalsOverlap(start1: string, end1: string, start2: string, end2: string) {
  return Date.parse(start1) < Date.parse(end2) && Date.parse(start2) < Date.parse(end1);
}

function overlapsExistingBooking(start: string, end: string) {
  return bookings.some((booking) => intervalsOverlap(start, end, booking.start, booking.end));
}

function parseCreateEventTypeRequest(body: unknown): CreateEventTypeRequest | { error: string } {
  if (body === null || typeof body !== "object") {
    return { error: "Тело запроса должно быть объектом." };
  }

  const { title, description, durationMinutes } = body as Record<string, unknown>;

  if (typeof title !== "string" || title.length < 1 || title.length > 100) {
    return { error: "Название должно быть непустой строкой до 100 символов." };
  }

  if (typeof description !== "string" || description.length > 1000) {
    return { error: "Описание должно быть строкой до 1000 символов." };
  }

  if (
    typeof durationMinutes !== "number" ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 5 ||
    durationMinutes > 480
  ) {
    return { error: "Длительность должна быть целым числом от 5 до 480 минут." };
  }

  return { title, description, durationMinutes };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseCreateBookingRequest(body: unknown): CreateBookingRequest | { error: string } {
  if (body === null || typeof body !== "object") {
    return { error: "Тело запроса должно быть объектом." };
  }

  const { eventTypeId, start, guestName, guestEmail, guestNote } = body as Record<string, unknown>;

  if (typeof eventTypeId !== "string" || eventTypeId.length < 1) {
    return { error: "Нужен идентификатор типа события." };
  }

  if (typeof start !== "string" || Number.isNaN(Date.parse(start))) {
    return { error: "Начало слота должно быть датой и временем." };
  }

  if (typeof guestName !== "string") {
    return { error: "Имя гостя должно быть непустой строкой до 100 символов." };
  }
  const trimmedName = guestName.trim();
  if (trimmedName.length < 1 || trimmedName.length > 100) {
    return { error: "Имя гостя должно быть непустой строкой до 100 символов." };
  }

  if (typeof guestEmail !== "string") {
    return {
      error: "Email гостя должен быть похож на адрес почты и быть не длиннее 254 символов.",
    };
  }
  const trimmedEmail = guestEmail.trim();
  if (trimmedEmail.length < 1 || trimmedEmail.length > 254 || !EMAIL_PATTERN.test(trimmedEmail)) {
    return {
      error: "Email гостя должен быть похож на адрес почты и быть не длиннее 254 символов.",
    };
  }

  if (guestNote === undefined) {
    return {
      eventTypeId,
      start,
      guestName: trimmedName,
      guestEmail: trimmedEmail,
      guestNote: "",
    };
  }

  if (typeof guestNote !== "string" || guestNote.length > 1000) {
    return { error: "Заметка должна быть строкой до 1000 символов." };
  }

  return {
    eventTypeId,
    start,
    guestName: trimmedName,
    guestEmail: trimmedEmail,
    guestNote: guestNote.length === 0 ? "" : guestNote,
  };
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function moscowDateParts(instant: Date) {
  const shifted = new Date(instant.getTime() + MOSCOW_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
}

function addCalendarDays(year: number, month: number, day: number, days: number) {
  const shifted = new Date(Date.UTC(year, month, day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

function moscowInstant(year: number, month: number, day: number, minutesFromMidnight: number) {
  const hours = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;
  return new Date(Date.UTC(year, month, day, hours, minutes) - MOSCOW_OFFSET_MS);
}

function formatMoscow(year: number, month: number, day: number, minutesFromMidnight: number) {
  const hours = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;
  return `${year}-${pad(month + 1)}-${pad(day)}T${pad(hours)}:${pad(minutes)}:00+03:00`;
}

function listGridSlots(durationMinutes: number): Slot[] {
  const now = clockNow();
  const today = moscowDateParts(now);
  const slots: Slot[] = [];

  for (let offset = 0; offset < BOOKING_WINDOW_DAYS; offset += 1) {
    const date = addCalendarDays(today.year, today.month, today.day, offset);
    if (date.weekday === 0 || date.weekday === 6) {
      continue;
    }

    for (
      let startMinutes = WORKDAY_START_MINUTES;
      startMinutes + durationMinutes <= WORKDAY_END_MINUTES;
      startMinutes += durationMinutes
    ) {
      const startInstant = moscowInstant(date.year, date.month, date.day, startMinutes);
      if (startInstant.getTime() <= now.getTime()) {
        continue;
      }

      slots.push({
        start: formatMoscow(date.year, date.month, date.day, startMinutes),
        end: formatMoscow(date.year, date.month, date.day, startMinutes + durationMinutes),
      });
    }
  }

  return slots;
}

function listFreeSlots(durationMinutes: number): Slot[] {
  return listGridSlots(durationMinutes).filter(
    (slot) => !overlapsExistingBooking(slot.start, slot.end),
  );
}

const app = new Hono();

app.get("/health", (c) => {
  return c.json({ status: "ok" as const });
});

app.get("/event-types", (c) => {
  return c.json(eventTypes);
});

app.get("/event-types/:eventTypeId", (c) => {
  const eventType = eventTypes.find((item) => item.id === c.req.param("eventTypeId"));
  if (eventType === undefined) {
    return c.json(validationError("Тип события не найден."), 400);
  }
  return c.json(eventType);
});

app.get("/event-types/:eventTypeId/slots", (c) => {
  const eventType = eventTypes.find((item) => item.id === c.req.param("eventTypeId"));
  if (eventType === undefined) {
    return c.json(validationError("Тип события не найден."), 400);
  }
  return c.json(listFreeSlots(eventType.durationMinutes));
});

app.post("/event-types", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(validationError("Тело запроса должно быть JSON."), 400);
  }

  const parsed = parseCreateEventTypeRequest(body);
  if ("error" in parsed) {
    return c.json(validationError(parsed.error), 400);
  }

  const eventType: EventType = {
    id: crypto.randomUUID(),
    title: parsed.title,
    description: parsed.description,
    durationMinutes: parsed.durationMinutes,
  };
  eventTypes.push(eventType);
  return c.json(eventType, 201);
});

app.post("/bookings", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(validationError("Тело запроса должно быть JSON."), 400);
  }

  const parsed = parseCreateBookingRequest(body);
  if ("error" in parsed) {
    return c.json(validationError(parsed.error), 400);
  }

  const eventType = eventTypes.find((item) => item.id === parsed.eventTypeId);
  if (eventType === undefined) {
    return c.json(validationError("Тип события не найден."), 400);
  }

  const slot = listGridSlots(eventType.durationMinutes).find(
    (item) => Date.parse(item.start) === Date.parse(parsed.start),
  );
  if (slot === undefined) {
    return c.json(validationError("Выбранное время недоступно для записи."), 400);
  }

  if (overlapsExistingBooking(slot.start, slot.end)) {
    return c.json(slotConflict("Это время уже занято."), 409);
  }

  const booking: Booking = {
    id: crypto.randomUUID(),
    eventTypeId: eventType.id,
    start: slot.start,
    end: slot.end,
    guestName: parsed.guestName,
    guestEmail: parsed.guestEmail,
    guestNote: parsed.guestNote,
  };
  bookings.push(booking);
  return c.json(booking, 201);
});

app.get("/meetings", (c) => {
  const now = clockNow();
  const meetings: Meeting[] = [];
  for (const booking of bookings) {
    if (Date.parse(booking.end) <= now.getTime()) {
      continue;
    }
    const eventType = eventTypes.find((item) => item.id === booking.eventTypeId);
    if (eventType === undefined) {
      continue;
    }
    meetings.push({
      ...booking,
      eventType: {
        id: eventType.id,
        title: eventType.title,
        durationMinutes: eventType.durationMinutes,
      },
    });
  }
  meetings.sort((left, right) => Date.parse(left.start) - Date.parse(right.start));
  return c.json(meetings);
});

export default app;
