/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";

import App from "./App.tsx";

function renderBookingPage() {
  return render(
    <MemoryRouter initialEntries={["/booking"]}>
      <App />
    </MemoryRouter>,
  );
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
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

afterEach(() => {
  vi.unstubAllGlobals();
});

test("гость видит, что запись пока недоступна, если типов событий нет", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/event-types")) {
      return jsonResponse([]);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderBookingPage();

  expect(screen.getByRole("heading", { name: "Запись на звонок" })).toBeInTheDocument();
  expect(await screen.findByText("Запись пока недоступна.")).toBeInTheDocument();
  expect(screen.queryByText("Запись появится позже.")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /\/owner/ })).not.toBeInTheDocument();
  expect(document.querySelector('a[href^="/owner"]')).toBeNull();
});

test("гость видит типы событий: название, описание и длительность", async () => {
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
        {
          id: "consult",
          title: "Консультация",
          description: "Разбор текущего проекта.",
          durationMinutes: 60,
        },
      ]);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderBookingPage();

  const titles = await screen.findAllByRole("heading", { level: 2 });
  expect(titles.map((title) => title.textContent)).toEqual(["Знакомство", "Консультация"]);
  expect(screen.getByText("Короткий звонок, чтобы обсудить задачу.")).toBeInTheDocument();
  expect(screen.getByText("Разбор текущего проекта.")).toBeInTheDocument();
  expect(screen.getByText("30 мин")).toBeInTheDocument();
  expect(screen.getByText("60 мин")).toBeInTheDocument();
  expect(screen.queryByText("Запись пока недоступна.")).not.toBeInTheDocument();
});

test("гость выбирает тип события и открывает страницу слотов", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/event-types") && !url.includes("/slots")) {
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

  renderBookingPage();

  const typeLink = await screen.findByRole("link", { name: /Знакомство/ });
  expect(typeLink).toHaveAttribute("href", "/booking/intro");
});
