import { expect, test } from "@playwright/test";

const eventTypeTitle = "Знакомство";
const guestName = "Анна";
const guestEmail = "anna@example.com";
const guestNote = "Нужен созвон по задаче.";

test("гость записывается на свободный слот, владелец видит встречу", async ({ page }) => {
  await page.goto("/owner/event-types");
  await page.getByLabel("Название").fill(eventTypeTitle);
  await page.getByLabel("Описание").fill("Короткий звонок, чтобы обсудить задачу.");
  await page.getByLabel("Длительность").fill("30");
  await page.getByRole("button", { name: "Создать тип события" }).click();
  await expect(page.getByRole("heading", { name: eventTypeTitle })).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "Записаться" }).click();
  await expect(page.getByRole("heading", { name: "Запись на звонок" })).toBeVisible();
  await page.getByRole("link", { name: eventTypeTitle }).click();
  await expect(page.getByRole("heading", { name: eventTypeTitle })).toBeVisible();

  const slotButton = page
    .getByRole("button", { name: /\d{4}-\d{2}-\d{2} \d{2}:\d{2}–\d{2}:\d{2}/ })
    .first();
  await expect(slotButton).toBeVisible();
  const slotLabel = (await slotButton.textContent())?.trim() ?? "";
  expect(slotLabel.length).toBeGreaterThan(0);
  await slotButton.click();

  await page.getByLabel("Имя").fill(guestName);
  await page.getByLabel("Email").fill(guestEmail);
  await page.getByLabel("Заметка").fill(guestNote);
  await page.getByRole("button", { name: "Записаться" }).click();

  await expect(page.getByRole("heading", { name: "Бронирование создано" })).toBeVisible();
  await expect(page.getByText(eventTypeTitle)).toBeVisible();
  await expect(page.getByText(slotLabel)).toBeVisible();
  await expect(page.getByText(guestName)).toBeVisible();
  await expect(page.getByText(guestNote)).toBeVisible();
  await expect(page.getByRole("link", { name: "На главную" })).toBeVisible();

  await page.goto("/owner/meetings");
  await expect(page.getByRole("heading", { name: "Встречи" })).toBeVisible();
  await expect(page.getByText(eventTypeTitle)).toBeVisible();
  await expect(page.getByText(slotLabel)).toBeVisible();
  await expect(page.getByText(guestName)).toBeVisible();
  await expect(page.getByText(guestEmail)).toBeVisible();
});
