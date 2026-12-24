# Календарь звонков

Каркас монорепозитория: Hono API, Vite/React + shadcn/ui, контракт TypeSpec.

## Устройство

- `apps/api` — Hono, маршрут `GET /health`
- `apps/web` — Vite/React, страница каркаса вызывает API через SDK
- `packages/contract` — TypeSpec, источник истины; из него собирается `openapi.yaml`
- `packages/sdk` — клиент, сгенерированный из OpenAPI

Сгенерированные `packages/contract/openapi.yaml` и `packages/sdk/src` руками не править. После изменения контракта: `mise run generate`.

## Команды

- `mise run setup` — инструменты и `pnpm install`
- `mise run dev` — daemons `api` и `web`
- `mise daemons` / `mise daemons stop` — статус и остановка
- `mise run generate` — TypeSpec → OpenAPI → SDK
- `mise run check` — generate, сверка сгенерированных файлов, lint, format, typecheck, API-тесты и браузерный сценарий Playwright против живых API и веба

Локальные git-хуки: `hk`. На commit — быстрые проверки, полный `mise run check` гоняется в GitHub Actions.

## Коммиты

Только Conventional Commits: `feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `perf:`, `test:`, `build:`, `ci:`, `chore:`, `revert:`.

Коммит реализации ссылается на тикет, который он закрывает, например `feat: запись на свободный слот (#12)`.

## CI

`.github/workflows/hexlet-check.yml` не удалять и не переименовывать.

Агент в GitHub Actions: `.github/workflows/grok.yml`. Команды вызова: `/grok` и `/oc`.

Независимое авторевью: `.github/workflows/grok-review.yml`. Критерии календаря: `REVIEW.md`. Авторевью код не меняет.

Коммиты реализации и правок pull request оформляют Conventional Commits и ссылаются на тикет.

## Agent skills

Набор инженерных скиллов лежит в `.agents/skills/`. Вызов: имя скилла или файл `@.agents/skills/<name>/SKILL.md`.

### Issue tracker

Issues live as GitHub Issues in `1kevink/ai-for-developers-project-387`. See `docs/agents/issue-tracker.md`.

### Previous project

The original specification and decisions stay in the first repository. New issues for this repo go to `1kevink/ai-for-developers-project-387`.

- Specification: https://github.com/1kevink/ai-for-developers-project-386/issues/9
- Decision map: https://github.com/1kevink/ai-for-developers-project-386/issues/1
- Glossary copied from the first project: `GLOSSARY.md`
- ADR copied from the first project: `docs/adr/0001-no-authentication.md`

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: glossary in `GLOSSARY.md`, decisions in `docs/adr/`. See `docs/agents/domain.md`.
