/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, test } from "vitest";

import App from "./App.tsx";

function renderApp(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

test("гость открывает главную страницу и видит приглашение записаться", () => {
  renderApp();

  expect(screen.getByRole("heading", { name: "Календарь звонков" })).toBeInTheDocument();
  expect(
    screen.getByText("Выберите удобное время и запишитесь на звонок. Регистрация не нужна."),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Записаться" })).toBeInTheDocument();
  expect(screen.getByText("Что доступно прямо сейчас")).toBeInTheDocument();
  expect(screen.getByText("Здесь будет доступное время для записи.")).toBeInTheDocument();
  expect(screen.queryByText("Статус API:")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /тип/i })).not.toBeInTheDocument();
  expect(document.querySelector('a[href^="/owner"]')).toBeNull();
});

test("гость переходит с главной страницы на страницу записи", async () => {
  const user = userEvent.setup();
  renderApp();

  await user.click(screen.getByRole("link", { name: "Записаться" }));

  expect(screen.getByRole("heading", { name: "Запись на звонок" })).toBeInTheDocument();
  expect(await screen.findByText("Запись пока недоступна.")).toBeInTheDocument();
});

test("гость возвращается со страницы записи на главную страницу", async () => {
  const user = userEvent.setup();
  renderApp("/booking");

  expect(screen.getByRole("heading", { name: "Запись на звонок" })).toBeInTheDocument();

  await user.click(screen.getByRole("link", { name: "На главную" }));

  expect(screen.getByRole("heading", { name: "Календарь звонков" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Записаться" })).toBeInTheDocument();
});
