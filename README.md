# Календарь звонков (продолжение)

[![hexlet-check](https://github.com/1kevink/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/1kevink/ai-for-developers-project-387/actions)

Интегрируйте работу агентов в GitHub проект

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Как это должно работать: https://files.hexlet.app/a/2ipc5m

Приложение перенесено из первого проекта: https://github.com/1kevink/ai-for-developers-project-386

Исходная спецификация: https://github.com/1kevink/ai-for-developers-project-386/issues/9  
Карта решений: https://github.com/1kevink/ai-for-developers-project-386/issues/1

## Стек

- TypeScript, pnpm workspace
- Hono API
- Vite + React + shadcn/ui
- TypeSpec → OpenAPI → SDK
- mise, hk, Oxlint, oxfmt, Vitest

## Установка

Поставьте [mise](https://mise.jdx.dev/getting-started.html), затем:

```bash
git clone https://github.com/1kevink/ai-for-developers-project-387.git
cd ai-for-developers-project-387
mise install
mise run setup
```

## Использование

```bash
mise run dev
```

Фронтенд: http://127.0.0.1:5173  
API: http://127.0.0.1:3000/health

Остановить процессы: `mise daemons stop`.

Проверки локально и в CI:

```bash
mise run check
```

Контракт обновляется командой `mise run generate`.

## Docker

Образ собирается из корневого `Dockerfile`. Контейнер сам запускает приложение и слушает порт из переменной `PORT`.

```bash
docker build -t call-calendar .
docker run --rm -e PORT=10000 -p 10000:10000 call-calendar
```

Приложение: http://127.0.0.1:10000

## Продакшен

Публичная ссылка из предыдущего проекта: https://call-calendar-7bml.onrender.com

Бесплатный сервис Render засыпает после 15 минут простоя. Первый запрос после паузы может занять больше времени.

Типы событий, слоты и бронирования хранятся в памяти процесса. После перезапуска контейнера или нового деплоя данные сбрасываются.

Если ссылка недоступна, приложение можно запустить локально:

```bash
mise install
mise run setup
mise run dev
```

или через Docker:

```bash
docker build -t call-calendar .
docker run --rm -e PORT=10000 -p 10000:10000 call-calendar
```

## Агент в GitHub

Воркфлоу `.github/workflows/grok.yml` запускает Grok CLI в GitHub Actions. Отличие от курса: агент — Grok CLI, ключ модели лежит в секрете `XAI_API_KEY`. Сценарии те же: ответ на комментарий, чтение issue, отправка ветки и pull request.

| Поле         | Значение                                                                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Событие      | `issue_comment` и `pull_request_review_comment` с `types: [created]`                                                                                                 |
| Команды      | `/grok` и `/oc` в тексте комментария                                                                                                                                 |
| Кто вызывает | владелец репозитория; комментарии ботов пропускаются                                                                                                                 |
| Модель       | `grok-4.6`                                                                                                                                                           |
| Назначение   | выполнить задачу из комментария: ответить по issue или PR, при необходимости открыть ветку и pull request                                                            |
| Результат    | комментарий агента в issue или pull request; прогон во вкладке [Actions → grok](https://github.com/1kevink/ai-for-developers-project-387/actions/workflows/grok.yml) |

Пример вызова: `/oc explain this issue` или `/grok explain this issue`.

CLI ставится закреплённой версией `2.0.25` и запускается командой `grok --prompt-file … --always-approve --sandbox ci --model grok-4.6`. На раннере копируются скиллы первого проекта из `.agents/skills/` в `~/.agents/skills/` и `~/.grok/skills/`; настройки трекера лежат в `docs/agents/`. В `~/.grok/config.toml` задаётся `preferred_method = "api_key"`, чтобы CLI брал ключ из секрета `XAI_API_KEY`. Комментарии агент публикует через `GITHUB_TOKEN`, ветку и pull request отправляет токеном из секрета `AGENT_GITHUB_TOKEN`. Профиль sandbox `ci` в `.grok/sandbox.toml` ограничивает запись каталогом репозитория, `/tmp` и `~/.grok/`.

На pull request действует предел в 3 допущенных запроса `/oc` или `/grok`, включая общий комментарий, комментарий к строке diff, отмену, таймаут и Re-run. Задание `budget` считает попытки по истории Actions токеном `GITHUB_TOKEN` с правом `actions: read` до вызова модели. После исчерпания задание `report` без модели пишет причину `limit_exhausted`, последний SHA и ссылку на логи. Другие причины: `timeout`, `infra`, `agent_failed`. Для обычного issue предел не действует.

## Авторевью pull request

Воркфлоу `.github/workflows/grok-review.yml` запускает отдельный Grok CLI на событии `pull_request`. Это не сессия реализации: агент читает `REVIEW.md`, спецификацию, тикеты, diff и статусы CI и оставляет замечания. Код не меняет. Исправления человек поручает командой `/oc`.

| Поле             | Значение                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Событие          | `pull_request` с `types: [opened, synchronize, reopened, ready_for_review]`                                                                                                                     |
| Кто запускает    | автор `OWNER`, `MEMBER` или `COLLABORATOR`; только ветки этого репозитория                                                                                                                      |
| Что пропускается | черновики и pull request из fork; `pull_request_target` не используется                                                                                                                         |
| Модель           | `grok-4.6`                                                                                                                                                                                      |
| Назначение       | независимое ревью по `REVIEW.md`: сверка со спецификацией и согласованием, поиск подтверждённых дефектов                                                                                        |
| Ограничения      | job `timeout-minutes: 25`, шаг ревью `timeout-minutes: 15`, `concurrency` отменяет устаревшее ревью того же PR                                                                                  |
| Права            | `contents`, `issues`, `actions`, `checks`, `statuses`: read; `pull-requests: write` для комментария                                                                                             |
| Песочница        | `--sandbox ci`, правки запрещены `--deny Edit`                                                                                                                                                  |
| Результат        | комментарий «Авторевью» в pull request с проверенным SHA; прогон во вкладке [Actions → grok-review](https://github.com/1kevink/ai-for-developers-project-387/actions/workflows/grok-review.yml) |

Критерии календаря лежат в `REVIEW.md`. Шаблон описания pull request — `.github/pull_request_template.md`.

## Проверки pull request

Воркфлоу `.github/workflows/check.yml` на `pull_request` проверяет точный head SHA автора, а не временный merge-коммит. В артефакте Actions сохраняются `checked-sha.txt`, Playwright trace и скриншоты. После нового push проверку повторяют и сверяют SHA артефакта с текущим head.

## Автотриаж новых обращений

Воркфлоу `.github/workflows/grok-triage.yml` запускает тот же Grok CLI, когда открывают issue. У события `issues` нет комментария с командой, поэтому инструкция разбора лежит в тексте запроса, который воркфлоу передаёт агенту.

| Поле             | Значение                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Событие          | `issues` с `types: [opened]`                                                                                                                                                                |
| Кто запускает    | автор `OWNER`, `MEMBER` или `COLLABORATOR`; issues ботов пропускаются                                                                                                                       |
| Что пропускается | спецификации и тикеты с метками `ready-for-agent` или `ready-for-human` из `docs/agents/triage-labels.md`; issues, созданные `GITHUB_TOKEN`, сами не запускают воркфлоу                     |
| Модель           | `grok-4.6`                                                                                                                                                                                  |
| Назначение       | предварительный разбор по скиллу `triage`: что уже умеет приложение, вопросы если данных не хватает, метки `needs-triage` или `needs-info`. Код не меняет, спецификацию и тикеты не создаёт |
| Ограничения      | job `timeout-minutes: 15`, шаг агента `timeout-minutes: 7`, один параллельный прогон (`concurrency: grok-triage`)                                                                           |
| Права            | `contents: read`, `issues: write`; шаг агента получает `GH_TOKEN` из `GITHUB_TOKEN`                                                                                                         |
| Результат        | комментарий агента в новом issue; прогон во вкладке [Actions → grok-triage](https://github.com/1kevink/ai-for-developers-project-387/actions/workflows/grok-triage.yml)                     |

## Аудит по расписанию

Воркфлоу `.github/workflows/grok-audit.yml` раз в сутки снимает Lighthouse-отчёт живого приложения и передаёт его Grok CLI. У расписания нет комментария с командой, поэтому инструкция агенту лежит в тексте запроса. Код агент не меняет: права на ветку и pull request, а с ними секрет `AGENT_GITHUB_TOKEN`, этому сценарию не выдаются.

| Поле             | Значение                                                                                                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Событие          | `schedule` ежедневно в 06:17 `Europe/Moscow` (`cron: "17 6 * * *"`) и `workflow_dispatch` для ручной проверки                                                                                                                 |
| Частота          | не чаще одного запуска в сутки                                                                                                                                                                                                |
| Адрес приложения | переменная репозитория `APP_URL`                                                                                                                                                                                              |
| Модель           | `grok-4.6`                                                                                                                                                                                                                    |
| Назначение       | сохранить отчёт, разобрать находки, найти уже существующие задачи и создать issue только по новой находке. Если находок нет, вывод сохраняется без нового issue. Учебный отчёт включается входом `educational`                |
| Ограничения      | job `timeout-minutes: 25`, шаг Lighthouse `timeout-minutes: 8`, шаг агента `timeout-minutes: 8`, один параллельный аудит (`concurrency: grok-audit`)                                                                          |
| Права            | `contents: read`, `issues: write`; шаг агента получает `GH_TOKEN` из `GITHUB_TOKEN`                                                                                                                                           |
| Результат        | артефакты `audit-report` и `audit-agent-output`, вывод в журнале issue и Summary прогона; прогон во вкладке [Actions → grok-audit](https://github.com/1kevink/ai-for-developers-project-387/actions/workflows/grok-audit.yml) |

Отчёты пишутся в каталог `.audit/`, он указан в `.gitignore` и в коммиты не попадает. Срок хранения артефактов ограничен, поэтому агент дублирует вывод в issue или комментарии и ставит ссылку на прогон. Новая задача остаётся входящим обращением: решение брать ли находку в работу принимает человек.

Для сдачи достаточно успешного ручного запуска из основной ветки. GitHub может задержать или пропустить запуск по расписанию и не гарантирует старт в указанную минуту.

Ручной запуск из `main` без учебного отчёта: [прогон 51570127800](https://github.com/1kevink/ai-for-developers-project-387/actions/runs/51570127800). Lighthouse снял отчёт с https://call-calendar-7bml.onrender.com. Агент сохранил вывод в [журнале аудита](https://github.com/1kevink/ai-for-developers-project-387/issues/14) и создал issue по находке: [SEO: нет meta description, /robots.txt отдаёт HTML приложения](https://github.com/1kevink/ai-for-developers-project-387/issues/15). Performance в этом прогоне был 0.98, Accessibility и Best Practices — 1, SEO — 0.82. Учебный отчёт не понадобился: находка взята из живого аудита.

Повторный запуск с теми же данными: [прогон 51570796259](https://github.com/1kevink/ai-for-developers-project-387/actions/runs/51570796259). Агент нашёл issue #15 и комментарий в журнале, сравнил находку и доказательство без новой ссылки на прогон и не создал дубль issue и не повторил тот же комментарий. Вывод повторного прогона остался в артефакте `audit-agent-output` и в Summary.

Где лежит результат:

- исходный отчёт: артефакт `audit-report` прогона (`lighthouse-report.json`, `lighthouse-summary.json`);
- вывод агента: артефакт `audit-agent-output`, Summary прогона, комментарий в журнале #14;
- задача по находке: issue #15 с меткой `needs-triage`.

### Выводы о работе агента

У расписания нет комментария, поэтому постановку пришлось целиком положить в запрос агенту: сохранить вывод, искать дубли по находке и доказательству, создавать issue только по новой находке. Без явного правила «игнорировать ссылку на новый прогон» повторный запуск легко превратился бы в новый комментарий с тем же текстом.

В настройках репозитория задал `APP_URL` на прежний адрес Render. Перед Lighthouse воркфлоу будит страницу: бесплатный сервис засыпает, и первый запрос без прогрева мог бы испортить отчёт. Права оставил как у автотриажа: `contents: read` и `issues: write`, без `AGENT_GITHUB_TOKEN`.

Агент сам отсёк шум: оценки около 1.0, `llms.txt` и необязательные файлы для агентов не стали задачами. Два бинарных провала SEO он собрал в одно входящее issue. Решение брать эту находку в работу остаётся за человеком.

## MCP Render

Конфигурация лежит в `.cursor/mcp.json` и указывает на `https://mcp.render.com/mcp`. Ключи и токены в репозиторий не записываются.

1. Откройте этот репозиторий в Cursor.
2. Перейдите в настройки MCP и включите сервер `render`.
3. Нажмите Authenticate и завершите вход в Render через браузер (OAuth). Данные сессии остаются у Cursor и в Git не попадают.
4. Если нужен API-ключ вместо OAuth, задайте его в переменной окружения `RENDER_API_KEY` и не коммитьте значение.

Запасной вариант — Railway MCP: `https://mcp.railway.com`, вход тоже через OAuth.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
