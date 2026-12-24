/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";

import App from "./App.tsx";

function renderSlotsPage(eventTypeId = "intro") {
  return render(
    <MemoryRouter initialEntries={[`/booking/${eventTypeId}`]}>
      <App />
    </MemoryRouter>,
  );
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function requestUrl(input: RequestInfo | URL) {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit) {
  if (init?.method !== undefined) {
    return init.method.toUpperCase();
  }
  if (typeof input !== "string" && !(input instanceof URL)) {
    return input.method.toUpperCase();
  }
  return "GET";
}

async function requestJson(input: RequestInfo | URL, init?: RequestInit) {
  if (typeof init?.body === "string") {
    return JSON.parse(init.body) as unknown;
  }
  if (typeof input !== "string" && !(input instanceof URL)) {
    return (await input.json()) as unknown;
  }
  return {};
}

const introType = {
  id: "intro",
  title: "Знакомство",
  description: "Короткий звонок, чтобы обсудить задачу.",
  durationMinutes: 30,
};

const slots = [
  { start: "2026-12-23T10:30:00+03:00", end: "2026-12-23T11:00:00+03:00" },
  { start: "2026-12-23T11:00:00+03:00", end: "2026-12-23T11:30:00+03:00" },
];

function stubSlotsApi(onBook?: (body: unknown) => Response) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    const method = requestMethod(input, init);
    if (url.includes("/event-types/intro/slots")) {
      return jsonResponse(slots);
    }
    if (url.includes("/event-types/intro")) {
      return jsonResponse(introType);
    }
    if (url.includes("/bookings") && method === "POST") {
      const body = await requestJson(input, init);
      return onBook?.(body) ?? jsonResponse({ code: "validation_error", message: "нет" }, 400);
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("кнопка записи активна, когда выбран слот и заполнены имя с email", async () => {
  const user = userEvent.setup();
  stubSlotsApi();
  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  const submit = screen.getByRole("button", { name: "Записаться" });
  expect(submit).toBeDisabled();

  await user.click(screen.getByRole("button", { name: "2026-12-23 10:30–11:00" }));
  expect(submit).toBeDisabled();

  await user.type(screen.getByLabelText("Имя"), "Анна");
  expect(submit).toBeDisabled();

  await user.type(screen.getByLabelText("Email"), "anna@example.com");
  expect(submit).toBeEnabled();
});

test("после успешного бронирования с непустой заметкой страница подтверждения показывает тип, время, имя и сохранённую заметку", async () => {
  const user = userEvent.setup();
  const guestNote = "Нужен созвон по задаче.";
  stubSlotsApi((body) => {
    const request = body as {
      eventTypeId: string;
      start: string;
      guestName: string;
      guestEmail: string;
      guestNote?: string;
    };
    return jsonResponse(
      {
        id: "booking-1",
        eventTypeId: request.eventTypeId,
        start: request.start,
        end: "2026-12-23T11:00:00+03:00",
        guestName: request.guestName,
        guestEmail: request.guestEmail,
        guestNote: request.guestNote ?? "",
      },
      201,
    );
  });
  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "2026-12-23 10:30–11:00" }));
  await user.type(screen.getByLabelText("Имя"), "Анна");
  await user.type(screen.getByLabelText("Email"), "anna@example.com");
  await user.type(screen.getByLabelText("Заметка"), guestNote);
  await user.click(screen.getByRole("button", { name: "Записаться" }));

  expect(await screen.findByText("Знакомство")).toBeInTheDocument();
  expect(screen.getByText("2026-12-23 10:30–11:00")).toBeInTheDocument();
  expect(screen.getByText("Анна")).toBeInTheDocument();
  expect(screen.getByText(guestNote)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/");
});

test("страница подтверждения показывает сохранённую заметку из ответа бронирования, а не черновик формы", async () => {
  const user = userEvent.setup();
  const draftNote = "Черновик из формы";
  const savedNote = "Сохранённая заметка из ответа";
  stubSlotsApi(() =>
    jsonResponse(
      {
        id: "booking-1",
        eventTypeId: "intro",
        start: "2026-12-23T10:30:00+03:00",
        end: "2026-12-23T11:00:00+03:00",
        guestName: "Анна",
        guestEmail: "anna@example.com",
        guestNote: savedNote,
      },
      201,
    ),
  );
  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "2026-12-23 10:30–11:00" }));
  await user.type(screen.getByLabelText("Имя"), "Анна");
  await user.type(screen.getByLabelText("Email"), "anna@example.com");
  await user.type(screen.getByLabelText("Заметка"), draftNote);
  await user.click(screen.getByRole("button", { name: "Записаться" }));

  expect(await screen.findByRole("heading", { name: "Бронирование создано" })).toBeInTheDocument();
  expect(screen.getByText(savedNote)).toBeInTheDocument();
  expect(screen.queryByText(draftNote)).not.toBeInTheDocument();
});

test("после успешного бронирования без заметки страница подтверждения показывает тип, время, имя и ссылку «На главную» без блока заметки", async () => {
  const user = userEvent.setup();
  stubSlotsApi((body) => {
    const request = body as {
      eventTypeId: string;
      start: string;
      guestName: string;
      guestEmail: string;
      guestNote?: string;
    };
    return jsonResponse(
      {
        id: "booking-1",
        eventTypeId: request.eventTypeId,
        start: request.start,
        end: "2026-12-23T11:00:00+03:00",
        guestName: request.guestName,
        guestEmail: request.guestEmail,
        guestNote: request.guestNote ?? "",
      },
      201,
    );
  });
  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "2026-12-23 10:30–11:00" }));
  await user.type(screen.getByLabelText("Имя"), "Анна");
  await user.type(screen.getByLabelText("Email"), "anna@example.com");
  await user.click(screen.getByRole("button", { name: "Записаться" }));

  expect(await screen.findByRole("heading", { name: "Бронирование создано" })).toBeInTheDocument();
  expect(screen.getByText("Знакомство")).toBeInTheDocument();
  expect(screen.getByText("2026-12-23 10:30–11:00")).toBeInTheDocument();
  expect(screen.getByText("Анна")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/");
  expect(screen.queryByLabelText("Заметка")).not.toBeInTheDocument();
  expect(screen.getAllByRole("paragraph").map((paragraph) => paragraph.textContent)).toEqual([
    "Знакомство",
    "2026-12-23 10:30–11:00",
    "Анна",
  ]);
});

test("после 409 с непустой заметкой гость остаётся на странице слотов, видит что время занято и может выбрать другой слот", async () => {
  const user = userEvent.setup();
  const guestNote = "Нужен созвон по задаче.";
  let listedSlots = slots;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    const method = requestMethod(input, init);
    if (url.includes("/event-types/intro/slots")) {
      return jsonResponse(listedSlots);
    }
    if (url.includes("/event-types/intro")) {
      return jsonResponse(introType);
    }
    if (url.includes("/bookings") && method === "POST") {
      listedSlots = [{ start: "2026-12-23T11:00:00+03:00", end: "2026-12-23T11:30:00+03:00" }];
      return jsonResponse(
        {
          code: "slot_conflict",
          message: "Это время уже занято.",
        },
        409,
      );
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
  });
  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "2026-12-23 10:30–11:00" }));
  await user.type(screen.getByLabelText("Имя"), "Анна");
  await user.type(screen.getByLabelText("Email"), "anna@example.com");
  await user.type(screen.getByLabelText("Заметка"), guestNote);
  await user.click(screen.getByRole("button", { name: "Записаться" }));

  expect(await screen.findByText("Это время уже занято.")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Записаться" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Бронирование создано" })).not.toBeInTheDocument();
  expect(
    screen.queryByText(guestNote, { ignore: "script, style, textarea" }),
  ).not.toBeInTheDocument();

  expect(await screen.findByRole("button", { name: "2026-12-23 11:00–11:30" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "2026-12-23 10:30–11:00" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "2026-12-23 11:00–11:30" }));
  expect(screen.getByRole("button", { name: "Записаться" })).toBeEnabled();
});

test("после 409 на последний свободный слот с непустой заметкой гость видит, что время занято, даже если слотов больше нет", async () => {
  const user = userEvent.setup();
  const guestNote = "Нужен созвон по задаче.";
  const lastSlot = { start: "2026-12-23T10:30:00+03:00", end: "2026-12-23T11:00:00+03:00" };
  let listedSlots = [lastSlot];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    const method = requestMethod(input, init);
    if (url.includes("/event-types/intro/slots")) {
      return jsonResponse(listedSlots);
    }
    if (url.includes("/event-types/intro")) {
      return jsonResponse(introType);
    }
    if (url.includes("/bookings") && method === "POST") {
      listedSlots = [];
      return jsonResponse(
        {
          code: "slot_conflict",
          message: "Это время уже занято.",
        },
        409,
      );
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
  });
  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "2026-12-23 10:30–11:00" }));
  await user.type(screen.getByLabelText("Имя"), "Анна");
  await user.type(screen.getByLabelText("Email"), "anna@example.com");
  await user.type(screen.getByLabelText("Заметка"), guestNote);
  await user.click(screen.getByRole("button", { name: "Записаться" }));

  expect(await screen.findByText("Это время уже занято.")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Бронирование создано" })).not.toBeInTheDocument();
  expect(
    screen.queryByText(guestNote, { ignore: "script, style, textarea" }),
  ).not.toBeInTheDocument();
});

test("со страницы подтверждения нельзя повторно отправить ту же форму", async () => {
  const user = userEvent.setup();
  let bookingPosts = 0;
  stubSlotsApi((body) => {
    bookingPosts += 1;
    const request = body as {
      eventTypeId: string;
      start: string;
      guestName: string;
      guestEmail: string;
    };
    return jsonResponse(
      {
        id: "booking-1",
        eventTypeId: request.eventTypeId,
        start: request.start,
        end: "2026-12-23T11:00:00+03:00",
        guestName: request.guestName,
        guestEmail: request.guestEmail,
        guestNote: "",
      },
      201,
    );
  });
  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "2026-12-23 10:30–11:00" }));
  await user.type(screen.getByLabelText("Имя"), "Анна");
  await user.type(screen.getByLabelText("Email"), "anna@example.com");
  await user.click(screen.getByRole("button", { name: "Записаться" }));

  expect(await screen.findByRole("link", { name: "На главную" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Записаться" })).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Имя")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  expect(bookingPosts).toBe(1);
});
