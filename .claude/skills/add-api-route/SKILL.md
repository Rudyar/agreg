---
name: add-api-route
description: Add a new HTTP route or SQS worker to apps/api following the layered architecture. Use when a feature needs a new endpoint or queue consumer.
---

# Add an API route or worker

1. Pick the domain folder in `apps/api/src` (or create one). Only create the
   layer folders you actually fill.
2. Domain first: pure types and rules in `domain/`, with unit tests in
   `apps/api/test/unit/<domain>/domain/`.
3. Add new DynamoDB keys to `common/infrastructure/table-keys.ts`, then the
   repository functions in `infrastructure/`.
4. Write the use case in `application/`, one exported function per file.
5. Write the entrypoint in `entrypoints/` (`xxx-handler.ts` for HTTP,
   `xxx-worker.ts` for SQS). Parse the body, path, query or message with Zod
   (request body schemas go in `shared/` if the web sends them).
6. Read the Lambda env through a small `config.ts` parsed with Zod.
7. Test the handler in `apps/api/test/unit/<domain>/entrypoints/`.
8. Run `npm run check` and `npm test`.
9. Do not write the CDK. Give me the infra needed (route, Lambda, env vars,
   grants) as a short list I can implement in `infra/lib/api/`.
