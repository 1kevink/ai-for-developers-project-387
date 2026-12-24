/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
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

const introType = {
  id: "intro",
  title: "Знакомство",
  description: "Короткий звонок, чтобы обсудить задачу.",
  durationMinutes: 30,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test("гость видит свободные слоты выбранного типа события", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/event-types/intro/slots")) {
      return jsonResponse([
        { start: "2026-12-23T10:30:00+03:00", end: "2026-12-23T11:00:00+03:00" },
        { start: "2026-12-23T11:00:00+03:00", end: "2026-12-23T11:30:00+03:00" },
      ]);
    }
    if (url.includes("/event-types/intro")) {
      return jsonResponse(introType);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderSlotsPage();

  expect(await screen.findByRole("heading", { name: "Знакомство" })).toBeInTheDocument();
  expect(screen.getByText("2026-12-23 10:30–11:00")).toBeInTheDocument();
  expect(screen.getByText("2026-12-23 11:00–11:30")).toBeInTheDocument();
  expect(screen.queryByText("Свободных слотов нет.")).not.toBeInTheDocument();
});

test("гость видит, что свободных слотов нет, если слотов нет", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/event-types/intro/slots")) {
      return jsonResponse([]);
    }
    if (url.includes("/event-types/intro")) {
      return jsonResponse(introType);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderSlotsPage();

  expect(await screen.findByText("Свободных слотов нет.")).toBeInTheDocument();
});

test("гость видит, что тип события не найден, если ссылка ведёт на неизвестный тип", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/event-types/missing")) {
      return jsonResponse(
        {
          code: "validation_error",
          message: "Тип события не найден.",
        },
        400,
      );
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderSlotsPage("missing");

  expect(await screen.findByText("Тип события не найден.")).toBeInTheDocument();
  expect(screen.queryByText("Свободных слотов нет.")).not.toBeInTheDocument();
});
