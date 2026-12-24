/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";

import App from "./App.tsx";

function renderOwnerPage() {
  return render(
    <MemoryRouter initialEntries={["/owner/event-types"]}>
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

afterEach(() => {
  vi.unstubAllGlobals();
});

test("владелец открывает страницу типов событий по прямому адресу", async () => {
  renderOwnerPage();

  expect(await screen.findByRole("heading", { name: "Типы событий" })).toBeInTheDocument();
  expect(screen.getByLabelText("Название")).toBeInTheDocument();
  expect(screen.getByLabelText("Описание")).toBeInTheDocument();
  expect(screen.getByLabelText("Длительность")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Создать тип события" })).toBeInTheDocument();
});

test("владелец создаёт тип события, форма очищается и тип появляется в списке", async () => {
  const user = userEvent.setup();
  const created = {
    id: "intro",
    title: "Знакомство",
    description: "Короткий звонок, чтобы обсудить задачу.",
    durationMinutes: 30,
  };
  let stored: (typeof created)[] = [];

  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    const method = requestMethod(input, init);
    if (!url.includes("/event-types")) {
      throw new Error(`unexpected fetch: ${url}`);
    }
    if (method === "GET") {
      return jsonResponse(stored);
    }
    if (method === "POST") {
      stored = [created];
      return jsonResponse(created, 201);
    }
    throw new Error(`unexpected ${method} ${url}`);
  });

  renderOwnerPage();

  expect(await screen.findByRole("heading", { name: "Типы событий" })).toBeInTheDocument();

  await user.type(screen.getByLabelText("Название"), "Знакомство");
  await user.type(screen.getByLabelText("Описание"), "Короткий звонок, чтобы обсудить задачу.");
  await user.type(screen.getByLabelText("Длительность"), "30");
  await user.click(screen.getByRole("button", { name: "Создать тип события" }));

  expect(await screen.findByRole("heading", { level: 2, name: "Знакомство" })).toBeInTheDocument();
  expect(screen.getByText("Короткий звонок, чтобы обсудить задачу.")).toBeInTheDocument();
  expect(screen.getByText("30 мин")).toBeInTheDocument();
  expect(screen.getByLabelText("Название")).toHaveValue("");
  expect(screen.getByLabelText("Описание")).toHaveValue("");
  expect(screen.getByLabelText("Длительность")).toHaveValue("");
});

test("при ошибке данных владелец видит сообщение и может исправить поля", async () => {
  const user = userEvent.setup();

  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    const method = requestMethod(input, init);
    if (!url.includes("/event-types")) {
      throw new Error(`unexpected fetch: ${url}`);
    }
    if (method === "GET") {
      return jsonResponse([]);
    }
    if (method === "POST") {
      return jsonResponse(
        {
          code: "validation_error",
          message: "Название должно быть непустой строкой до 100 символов.",
        },
        400,
      );
    }
    throw new Error(`unexpected ${method} ${url}`);
  });

  renderOwnerPage();

  expect(await screen.findByRole("heading", { name: "Типы событий" })).toBeInTheDocument();

  await user.type(screen.getByLabelText("Длительность"), "30");
  await user.click(screen.getByRole("button", { name: "Создать тип события" }));

  expect(
    await screen.findByText("Название должно быть непустой строкой до 100 символов."),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Длительность")).toHaveValue("30");

  await user.type(screen.getByLabelText("Название"), "Знакомство");
  expect(screen.getByLabelText("Название")).toHaveValue("Знакомство");
});

test("владелец видит уже созданные типы событий на странице типов событий", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/event-types")) {
      return jsonResponse([
        {
          id: "intro",
          title: "Знакомство",
          description: "Короткий звонок, чтобы обсудить задачу.",
          durationMinutes: 30,
        },
      ]);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderOwnerPage();

  expect(await screen.findByRole("heading", { level: 2, name: "Знакомство" })).toBeInTheDocument();
  expect(screen.getByText("Короткий звонок, чтобы обсудить задачу.")).toBeInTheDocument();
  expect(screen.getByText("30 мин")).toBeInTheDocument();
});
