# AGENTS.md

Rules for AI coding agents working on Agreg. `CLAUDE.md` imports this file, so
every tool reads the same rules.

## What Agreg is

A personal feed that aggregates videos from the creators I follow (YouTube for
now, more sources later), rebuilt from scratch on AWS to learn cloud
engineering. npm workspaces monorepo, Node >= 24, TypeScript everywhere.

- `infra/` AWS CDK app, one stack per concern (`HealthStack`, `StorageStack`,
  `WorkersStack`, `AuthStack`, `ApiStack`, `WebStack`), suffixed by stage.
- `apps/api/` Lambda code (HTTP handlers and SQS workers).
- `apps/web/` Vite + React SPA, shadcn/ui, served by S3 + CloudFront.
- `shared/` types and HTTP request body schemas shared by api and web.

## Who writes what

- **I write `infra/` by hand.** Do not write or edit CDK code unless I ask.
  Explain, review and give guides instead.
- Agents write the API logic, the frontend and the tests.
- Never commit. Leave changes uncommitted so I review the diff.
- Never run `cdk deploy` or anything that changes the AWS account.

## API architecture (`apps/api/src`)

Each domain or sub-domain (`feed`, `progress`, `library`, `youtube/sync`, ...)
has layer folders, created only when they hold a file.

- `domain/` pure logic, no I/O, no AWS SDK.
- `application/` use cases, one function per file.
- `infrastructure/` DynamoDB, Google, SQS, SSM, EventBridge.
- `entrypoints/` `xxx-handler.ts` for HTTP, `xxx-worker.ts` for SQS.

Imports only go down (entrypoints, application, infrastructure, domain). ESLint
`no-restricted-imports` enforces it. All DynamoDB keys live in
`common/infrastructure/table-keys.ts`.

## Code style

- Clean, not over-engineered. DDD-lite with plain functions. No classes, ports
  or interfaces for the sake of it.
- kebab-case file names. No invented folders (`rules/`, `clients/`, `utils/`).
- `type` over `interface`, `import type` for types.
- Use `fetch` for Google APIs, no `googleapis` library.

## Validation with Zod

Parse what we did not write: Google responses, SQS and EventBridge messages,
HTTP request bodies, cursors, Lambda env. Do not parse DynamoDB rows we wrote,
outgoing responses, or API responses in the web. Schema and type share a name
(`z.infer`), the schema sits next to its only parser. Only HTTP request body
schemas go in `shared/`, and the web imports types only, never `zod`.

## Frontend (`apps/web/src`)

- Use shadcn components as much as possible, minimal custom CSS or Tailwind
  tricks. Add components with the shadcn CLI into `components/ui/`.
- One folder per feature in `features/`, source-specific code in `sources/`.
- Keep the model source-agnostic (Source, Connection, Creator, Item,
  Collection) so Spotify or others can plug in later.

## Secrets

No Secrets Manager, no paid KMS keys. Secrets live in SSM Parameter Store
SecureString under `/agreg/<stage>/...`; Lambdas read them at runtime. Never put
a secret in code, in `.env.example`, or in a test fixture.

## Check your work

- `npm run check` (prettier, eslint, typecheck), then `npm test`.
- API tests live in `apps/api/test/unit`, mirroring `src`.
- Before writing CDK examples, read the relevant README in
  `node_modules/aws-cdk-lib/<module>/README.md` (headings first, then only the
  sections you need).
