<div align="center">

# TaskFlow

### REST API для Kanban-системы управления задачами

Учебный проект по дисциплине «Разработка серверных приложений» · Вариант 9

![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.3-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0.3-6BA539?logo=swagger&logoColor=white)

</div>

TaskFlow помогает команде вести задачи на досках: руководитель добавляет участников, настраивает статусы и назначает исполнителей, а исполнитель обновляет статус своей задачи и фиксирует потраченное время. Репозиторий содержит серверное приложение, миграцию PostgreSQL, контракт API, тесты и материалы лабораторных работ.

## Содержание

- [Возможности и роли](#возможности-и-роли)
- [Лабораторные работы](#лабораторные-работы)
- [Устройство проекта](#устройство-проекта)
- [Запуск](#запуск)
- [Проверки](#проверки)
- [Документация](#документация)

## Возможности и роли

| Руководитель доски | Исполнитель доски |
|---|---|
| Создаёт доску и управляет её участниками и статусами | Просматривает назначенные ему задачи |
| Создаёт задачи, назначает исполнителей и сроки | Меняет статус назначенной задачи |
| Просматривает записи времени по задачам | Добавляет записи о затраченном времени |

Роль задаётся для участия в конкретной доске. Поэтому один пользователь может быть руководителем в одном проекте и исполнителем в другом.

## Лабораторные работы

В таблице показано, где в проекте находятся артефакты каждого задания. Отчёты в `reports/` — Markdown-материалы; перед сдачей проверь титульные данные и приложи требуемые преподавателем скриншоты.

| № | Тема и результат в TaskFlow | Отчёт |
|---:|---|---|
| 1 | Архитектура, роли и модель данных — [описание](ARCHITECTURE.md), [C4](docs/c4-container.png), [ERD](docs/erd.png) | [Лабораторная 1](reports/lab-01.md) |
| 2 | REST-контракт и Swagger UI — [OpenAPI](docs/openapi.yaml), `/docs` при запущенном сервере | [Лабораторная 2](reports/lab-02.md) |
| 3 | Слои приложения — [domain](src/domain), [application](src/application), [HTTP](src/http), [infrastructure](src/infrastructure) | [Лабораторная 3](reports/lab-03.md) |
| 4 | Контейнеризация — [Dockerfile](Dockerfile), [.dockerignore](.dockerignore) | [Лабораторная 4](reports/lab-04.md) |
| 5 | PostgreSQL, схема и миграции — [SQL](migrations), [мигратор](scripts/migrate.js), [Compose](docker-compose.yml) | [Лабораторная 5](reports/lab-05.md) |
| 6 | Доступ к данным и Repository — [репозитории](src/infrastructure/repositories.js), [интеграционные тесты](test/integration) | [Лабораторная 6](reports/lab-06.md) |
| 7 | Бизнес-правила и CRUD — [сервисы](src/application/services.js), [unit-тесты правил](test/unit/task-service.test.js) | [Лабораторная 7](reports/lab-07.md) |
| 8 | Валидация и единый формат ошибок — [валидация](src/http/validation.js), [middleware](src/http/middleware.js) | [Лабораторная 8](reports/lab-08.md) |
| 9 | Аутентификация и разграничение доступа — `/auth/register`, `/auth/login`, роли участников доски | [Лабораторная 9](reports/lab-09.md) |
| 10 | Интеграционные сценарии, логи и readiness — [тесты](test), [`GET /health`](src/app.js) | [Лабораторная 10](reports/lab-10.md) |

Полная карта артефактов и вопросы к защите: [лабораторные и защита](docs/labs-and-defense.md). Краткие ответы: [контрольные вопросы](docs/defense-answers.md).

## Устройство проекта

```mermaid
flowchart LR
    client["Клиент"] -->|"HTTP / JSON"| api["TaskFlow API<br/>Node.js · Express"]
    api -->|"параметризованный SQL"| db[("PostgreSQL 17")]
    migrate["Мигратор"] -->|"SQL-миграции"| db
```

При запуске Compose сначала проверяет готовность PostgreSQL, затем применяет миграции и запускает API. Данные базы хранятся в Docker volume.

<details>
<summary>Открыть диаграммы архитектуры и данных</summary>

**C4 Container**

![Контейнерная архитектура TaskFlow](docs/c4-container.png)

Исходник: [docs/c4-container.puml](docs/c4-container.puml).

**ERD**

![Сущности и связи базы данных TaskFlow](docs/erd.png)

Исходник: [docs/erd.puml](docs/erd.puml).

</details>

<details>
<summary>Структура репозитория</summary>

```text
taskflow/
├── docs/                 # OpenAPI, C4/ERD-диаграммы, подготовка к защите
├── migrations/           # SQL up/down миграции
├── reports/              # материалы лабораторных 1–10
├── scripts/              # мигратор и проверки OpenAPI/Compose
├── src/
│   ├── application/      # сценарии и бизнес-правила
│   ├── domain/           # модели предметной области и ошибки
│   ├── http/             # маршруты, валидация и middleware
│   └── infrastructure/   # PostgreSQL и репозитории
├── test/
│   ├── integration/      # сценарии с PostgreSQL
│   └── unit/             # изолированные проверки
├── ARCHITECTURE.md
├── Dockerfile
└── docker-compose.yml
```

</details>

## Запуск

Нужны Node.js и Docker Desktop с Docker Compose. В корне проекта выполни:

```bash
npm ci
cp .env.example .env
```

В `.env` задай `JWT_SECRET` длиной не менее 32 символов, затем запусти:

```bash
docker compose up --build -d
docker compose ps
curl -i http://localhost:3000/health
```

После запуска API доступно по адресу `http://localhost:3000`, интерактивная документация — [`/docs`](http://localhost:3000/docs). Для остановки контейнеров используй `docker compose down`; чтобы также удалить данные локальной базы, `docker compose down -v`.

## Проверки

Подтверждённые результаты локального запуска проекта:

| Проверка | Результат |
|---|---|
| Unit-тесты `npm test` | 14 пройдено, 0 ошибок |
| Интеграционные тесты на отдельной PostgreSQL `npm run test:integration` | 9 пройдено, 0 ошибок |
| `npm run openapi:check` | OpenAPI 3.0.3 валиден, описано 11 путей |
| `npm run compose:check` | Compose-файл разобран; описаны `db`, `migrate` и `app` |
| Docker Compose | PostgreSQL и API перешли в состояние `healthy`; миграция `000001_init_schema` применена |
| `GET /health` | 200 при доступной БД; 503 при остановленной БД; 200 после её восстановления |

Интеграционные тесты запускай только на отдельной тестовой базе данных. Пример:

```bash
docker compose exec db createdb -U taskflow taskflow_test
DATABASE_URL=postgres://taskflow:taskflow_dev@localhost:5432/taskflow_test npm run db:up
TEST_DATABASE_URL=postgres://taskflow:taskflow_dev@localhost:5432/taskflow_test npm run test:integration
```

Дополнительные команды: `npm run db:up`, `npm run db:down`, `npm run openapi:check`, `npm run compose:check`.

## Документация

- [Архитектура и модель базы данных](ARCHITECTURE.md)
- [C4: контейнеры](docs/c4-container.png) · [исходник](docs/c4-container.puml)
- [ERD: сущности и связи](docs/erd.png) · [исходник](docs/erd.puml)
- [Контракт OpenAPI](docs/openapi.yaml)
- [Карта лабораторных и темы защиты](docs/labs-and-defense.md)
- [Краткие ответы на контрольные вопросы](docs/defense-answers.md)
- [Чек-лист перед сдачей](docs/submission-checklist.md)
- [Индекс отчётов](reports/README.md)
