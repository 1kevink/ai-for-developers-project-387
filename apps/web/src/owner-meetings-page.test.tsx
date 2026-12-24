/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, test, vi } from "vitest";

import App from "./App.tsx";

function renderOwnerMeetingsPage() {
  return render(
    <MemoryRouter initialEntries={["/owner/meetings"]}>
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

test("владелец открывает страницу встреч по прямому адресу", async () => {
  renderOwnerMeetingsPage();

  expect(await screen.findByRole("heading", { name: "Встречи" })).toBeInTheDocument();
});

test("владелец видит пустое состояние, если предстоящих встреч нет", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/meetings")) {
      return jsonResponse([]);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderOwnerMeetingsPage();

  expect(await screen.findByRole("heading", { name: "Встречи" })).toBeInTheDocument();
  expect(await screen.findByText("Предстоящих встреч нет.")).toBeInTheDocument();
  expect(screen.queryByText(/\d+ мин/)).not.toBeInTheDocument();
});

test("владелец видит список предстоящих встреч: время, тип, имя, email и заметку", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/meetings")) {
      return jsonResponse([
        {
          id: "meeting-1",
          eventTypeId: "intro",
          start: "2026-12-23T10:30:00+03:00",
          end: "2026-12-23T11:00:00+03:00",
          guestName: "Анна",
          guestEmail: "Anna@Example.com",
          guestNote: "Нужен созвон по задаче.",
          eventType: {
            id: "intro",
            title: "Знакомство",
            durationMinutes: 30,
          },
        },
      ]);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderOwnerMeetingsPage();

  expect(await screen.findByRole("heading", { name: "Встречи" })).toBeInTheDocument();
  expect(await screen.findByText("2026-12-23 10:30–11:00")).toBeInTheDocument();
  expect(screen.getByText("Знакомство")).toBeInTheDocument();
  expect(screen.getByText("Анна")).toBeInTheDocument();
  expect(screen.getByText("Anna@Example.com")).toBeInTheDocument();
  expect(screen.getByText("Нужен созвон по задаче.")).toBeInTheDocument();
  expect(screen.getByText("30 мин")).toBeInTheDocument();
  const meeting = screen.getByRole("listitem");
  expect(meeting).toHaveTextContent("2026-12-23 10:30–11:00");
  expect(meeting).toHaveTextContent("30 мин");
  expect(screen.queryByText("Предстоящих встреч нет.")).not.toBeInTheDocument();
});

test("владелец видит длительность каждой встречи из типа события", async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url.includes("/meetings")) {
      return jsonResponse([
        {
          id: "meeting-1",
          eventTypeId: "intro",
          start: "2026-12-23T10:30:00+03:00",
          end: "2026-12-23T11:00:00+03:00",
          guestName: "Анна",
          guestEmail: "anna@example.com",
          guestNote: "",
          eventType: {
            id: "intro",
            title: "Знакомство",
            durationMinutes: 30,
          },
        },
        {
          id: "meeting-2",
          eventTypeId: "consult",
          start: "2026-12-23T12:00:00+03:00",
          end: "2026-12-23T13:00:00+03:00",
          guestName: "Борис",
          guestEmail: "boris@example.com",
          guestNote: "",
          eventType: {
            id: "consult",
            title: "Консультация",
            durationMinutes: 60,
          },
        },
      ]);
    }
    throw new Error(`unexpected fetch: ${url}`);
  });

  renderOwnerMeetingsPage();

  const [firstMeeting, secondMeeting] = await screen.findAllByRole("listitem");
  expect(firstMeeting).toHaveTextContent("2026-12-23 10:30–11:00");
  expect(firstMeeting).toHaveTextContent("30 мин");
  expect(secondMeeting).toHaveTextContent("2026-12-23 12:00–13:00");
  expect(secondMeeting).toHaveTextContent("60 мин");
});

test("гостевая навигация не ссылается на страницу встреч", () => {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <App />
    </MemoryRouter>,
  );

  expect(screen.getByRole("link", { name: "Главная" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /встреч/i })).not.toBeInTheDocument();
  expect(document.querySelector('a[href="/owner/meetings"]')).toBeNull();
  expect(document.querySelector('a[href^="/owner"]')).toBeNull();
});
