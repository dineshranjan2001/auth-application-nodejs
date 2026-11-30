# Authentication API

A backend authentication application built with **Node.js, Express 5, PostgreSQL, and Prisma ORM 7**. This guide explains how to clone the repository, configure a local development environment, prepare the database, and run the application.

## Contents

- [Authentication API](#authentication-api)
  - [Contents](#contents)
  - [Technology stack](#technology-stack)
  - [Prerequisites](#prerequisites)
  - [Clone the repository](#clone-the-repository)
  - [Install dependencies](#install-dependencies)
  - [Configure environment variables](#configure-environment-variables)
  - [Prepare PostgreSQL](#prepare-postgresql)
  - [Configure and generate Prisma Client](#configure-and-generate-prisma-client)
  - [Run database migrations](#run-database-migrations)
    - [Situation A: The repository already contains migration files](#situation-a-the-repository-already-contains-migration-files)
    - [Situation B: You are creating the first migration](#situation-b-you-are-creating-the-first-migration)
  - [Seed the database](#seed-the-database)
  - [Run the application](#run-the-application)
  - [Available npm scripts](#available-npm-scripts)
    - [Important notes about the scripts](#important-notes-about-the-scripts)
  - [API base URLs](#api-base-urls)
  - [Prisma Studio](#prisma-studio)
  - [Troubleshooting](#troubleshooting)
    - [1. Database connection error](#1-database-connection-error)
    - [2. Prisma Client or generated-client import error](#2-prisma-client-or-generated-client-import-error)
    - [3. Prisma cannot find its configuration](#3-prisma-cannot-find-its-configuration)
    - [4. Port already in use](#4-port-already-in-use)
    - [5. CORS error from the frontend](#5-cors-error-from-the-frontend)
    - [6. Seed command does not run](#6-seed-command-does-not-run)
  - [Production notes](#production-notes)
  - [Quick setup checklist](#quick-setup-checklist)

## Technology stack

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express 5 | HTTP server and API framework |
| PostgreSQL | Relational database |
| Prisma ORM 7 | Database access, schema management, and migrations |
| `@prisma/adapter-pg` | PostgreSQL adapter for Prisma 7 |
| `pg` | PostgreSQL driver |
| `jsonwebtoken` | JWT access-token signing and verification |
| `bcrypt` | Password hashing |
| `cookie-parser` | Reading cookies from incoming requests |
| `cors` | Cross-origin request configuration |
| `helmet` | Security-related HTTP headers |
| `express-rate-limit` | Request rate limiting |
| `dotenv` | Loading environment variables |

## Prerequisites

Install the following before setting up the project:

1. **Node.js** — use a supported LTS version compatible with the project.
2. **npm** — installed with Node.js.
3. **PostgreSQL** — install and start a local PostgreSQL server, or use an accessible PostgreSQL instance.
4. **Git** — to clone the repository.

Check your installations:

```bash
node --version
npm --version
git --version
```

## Clone the repository

Clone the repository and move into the project directory:

```bash
git clone <REPOSITORY_URL>
cd auth-project
```

Replace `<REPOSITORY_URL>` with the repository's actual Git URL. If the cloned directory has a different name, use that directory name in the `cd` command.

## Install dependencies

Install the dependencies declared in `package.json`:

```bash
npm install
```

If the repository contains a committed `package-lock.json`, `npm ci` is also suitable for a clean, reproducible installation:

```bash
npm ci
```

Use either `npm install` or `npm ci`; you do not need to run both.

## Configure environment variables

Create a `.env` file in the project root, alongside `package.json`.

Example development configuration:

```env
NODE_ENV=development
PORT=8000

FRONTEND_URL=http://localhost:5173

DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/auth_project?schema=public"

JWT_ACCESS_SECRET=replace_with_a_long_random_secret
JWT_ACCESS_EXPIRES_IN=10m

REFRESH_TOKEN_EXPIRES_IN=30d
```

Update the values to match your local environment:

| Variable | Description |
|---|---|
| `NODE_ENV` | Runtime environment, normally `development` locally |
| `PORT` | Port on which the Express server listens |
| `FRONTEND_URL` | Exact frontend origin allowed by CORS |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | Secret used to sign and verify access tokens |
| `JWT_ACCESS_EXPIRES_IN` | Access-token lifetime |
| `REFRESH_TOKEN_EXPIRES_IN` | Refresh-token lifetime, if used by the application |

The PostgreSQL URL format is:

```text
postgresql://USERNAME:PASSWORD@HOST:PORT/DATABASE_NAME?schema=public
```

For a local PostgreSQL installation, the default port is commonly `5432`. Use the username, password, host, port, and database name configured on your machine.

Generate a strong, private JWT secret. Do not use the example value in a real environment.

> **Important:** Never commit `.env` to Git. Ensure `.env` is listed in `.gitignore`. Share required variable names with developers, not real secret values.

The variables above reflect the configuration described in this guide. If the application code references additional environment variables, add those to your local `.env` as well.

## Prepare PostgreSQL

Create a database for the application. For example, using `psql`:

```sql
CREATE DATABASE auth_project;
```

You can also create the database using pgAdmin or another PostgreSQL client.

Make sure the database name and credentials in `DATABASE_URL` match the database you created.

## Configure and generate Prisma Client

This project uses Prisma 7 with the PostgreSQL driver adapter.

The repository should contain:

- `prisma/schema.prisma` — Prisma generator, datasource, and application models.
- A Prisma configuration file in the project root — database URL and migration configuration.
- `src/config/prisma.js` — Prisma Client initialization using `@prisma/adapter-pg`.

A typical Prisma schema configuration is:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}

datasource db {
  provider = "postgresql"
}
```

The Prisma configuration file should load environment variables and provide the database URL. A typical `prisma.config.ts` looks like this:

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // Keep the seed command here if the project has a seed script:
    // seed: "node prisma/seed.js",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
```

Use the actual configuration filename already present in the repository. If the project uses a custom filename rather than Prisma's default `prisma.config.ts`, make sure the Prisma CLI commands in your environment point to that configuration file.

Generate the Prisma Client:

```bash
npm run db:generate
```

Run this command after installing dependencies and whenever the Prisma schema changes in a way that requires a regenerated client.

## Run database migrations

There are two common situations.

### Situation A: The repository already contains migration files

If `prisma/migrations/` is committed with the repository, apply the existing migrations to your local database:

```bash
npx prisma migrate dev
```

This applies pending development migrations. It does not require creating a new migration just because another developer cloned the project.

### Situation B: You are creating the first migration

If this is a new database schema and no initial migration exists yet, create and apply one:

```bash
npm run db:sync -- init
```

The `db:sync` script in this project's `package.json` runs `prisma migrate dev` and then `prisma generate`. The name after `--` is passed as the migration name.

For later schema changes, use a meaningful migration name, for example:

```bash
npm run db:sync -- add_user_sessions
```

Commit the resulting migration files so other developers can apply the same schema changes.

> Do not create a new `init` migration every time you clone the project. If migration files already exist, use Situation A.

## Seed the database

If the repository includes `prisma/seed.js` and the Prisma configuration declares the seed command under `migrations.seed`, run:

```bash
npm run db:seed
```

This runs the configured Prisma seed command. If the project does not yet have a seed script configured, this step can be skipped.

Run migrations before seeding so the required tables exist.

## Run the application

Start the development server with Nodemon:

```bash
npm run dev
```

Start the application without Nodemon:

```bash
npm start
```

The server uses the `PORT` environment variable. With the example configuration, it should be available at:

```text
http://localhost:8000
```

Check the terminal output for startup errors. If the application performs a database connection check during startup, confirm that the database connection succeeds before testing the APIs.

## Available npm scripts

These commands are based on the scripts currently defined in this project's `package.json`.

| Command | Description |
|---|---|
| `npm start` | Starts the application using Node.js |
| `npm run dev` | Starts the application using Nodemon |
| `npm run prisma:init` | Initializes Prisma configuration; normally only needed when setting up Prisma for the first time |
| `npm run prisma:studio` | Opens Prisma Studio |
| `npm run db:reset` | Resets the development database and reapplies migrations; existing data can be deleted |
| `npm run db:generate` | Generates Prisma Client |
| `npm run db:seed` | Runs the configured Prisma seed command |
| `npm run db:sync -- <migration_name>` | Creates/applies a development migration and then generates Prisma Client |

For example:

```bash
npm run db:sync -- add_refresh_token_table
```

### Important notes about the scripts

- `prisma:init` is an initialization command, not a routine command to run after every clone. Do not use it to overwrite an existing Prisma setup.
- `db:reset` is destructive. Use it only when you intentionally want to reset the local development database.
- The current `package.json` does not define a separate `db:deploy` script. For deployment, use the appropriate Prisma production migration command, such as `npx prisma migrate deploy`, with the production database configuration.
- `npm test` is currently a placeholder that exits with an error because no test suite has been configured yet.

## API base URLs

With `PORT=8000`, the API base URL is:

```text
http://localhost:8000
```

The authentication route prefix is:

```text
http://localhost:8000/api/v1/auth
```

The authentication endpoints described by the current project documentation are:

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Register a user |
| `POST` | `/api/v1/auth/login` | Log in |
| `POST` | `/api/v1/auth/refresh` | Refresh/rotate tokens |
| `POST` | `/api/v1/auth/logout` | Log out the current session |
| `POST` | `/api/v1/auth/logout-all` | Log out all sessions |

The actual available endpoints are determined by the routes implemented in the repository. Use the route files as the source of truth if they differ from this table.

## Prisma Studio

To inspect the local database through Prisma Studio, run:

```bash
npm run prisma:studio
```

Prisma Studio normally opens in your browser and provides a visual interface for viewing and editing database records.

Stop the Studio process with `Ctrl + C`.

## Troubleshooting

### 1. Database connection error

Check that:

- PostgreSQL is running.
- The database exists.
- `DATABASE_URL` has the correct username, password, host, port, and database name.
- The `.env` file is in the project root.
- The database user has permission to access the database.

### 2. Prisma Client or generated-client import error

Run:

```bash
npm run db:generate
```

Also confirm that the generator `output` path in `prisma/schema.prisma` matches the import path used in `src/config/prisma.js`.

### 3. Prisma cannot find its configuration

Confirm the Prisma configuration file is in the expected location and that the CLI is using the correct filename. If the repository uses a custom config filename, pass it using Prisma's `--config` option or update the npm scripts accordingly.

### 4. Port already in use

Change `PORT` in `.env` to an available port, then restart the server.

### 5. CORS error from the frontend

Set `FRONTEND_URL` to the frontend's exact origin, including the correct protocol and port. When using cookie-based authentication, the frontend request must also be configured to send credentials.

### 6. Seed command does not run

Check that:

- The seed file exists at the path configured in the Prisma configuration.
- The seed command is configured under `migrations.seed`.
- Database migrations have been applied.
- The seed script uses the current Prisma schema field names.

## Production notes

Before deploying:

- Set `NODE_ENV=production`.
- Use a production PostgreSQL database.
- Store secrets in the deployment platform's secret manager.
- Use HTTPS.
- Configure CORS with the exact trusted frontend origin.
- Configure refresh-token cookies with appropriate `HttpOnly`, `Secure`, and `SameSite` settings.
- Apply migrations with `prisma migrate deploy`, not `migrate dev`.
- Use `npm ci` when installing from a committed lockfile.
- Configure graceful shutdown for the HTTP server, Prisma Client, and database connection pool.
- Review rate limits and logging for the production environment.
- Never commit `.env`, credentials, private keys, or production tokens.

---

## Quick setup checklist

For a developer setting up the project for the first time:

```bash
# 1. Clone the repository
git clone <REPOSITORY_URL>
cd auth-project

# 2. Install dependencies
npm install

# 3. Create and configure .env
#    Set DATABASE_URL, PORT, FRONTEND_URL and JWT settings.

# 4. Generate Prisma Client
npm run db:generate

# 5. Apply migrations already committed to the repository
npx prisma migrate dev

# 6. Seed the database, if a seed script is configured
npm run db:seed

# 7. Start the development server
npm run dev
```

If the repository does not contain migration files yet, create the initial migration instead of running step 5:

```bash
npm run db:sync -- init
```

**You are ready to develop once the server starts successfully and connects to your local PostgreSQL database.**
