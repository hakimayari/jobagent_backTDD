---
name: hexagonal-backend
description: Apply or extend the JobAgent backend using its hexagonal architecture, keeping business rules independent from NestJS, TypeORM, PostgreSQL, Gemini, and Tavily.
---

# JobAgent backend: architecture hexagonale

Use this skill when adding or changing backend behavior, integrations, persistence, HTTP routes, or scheduled work.

## Layers

- `backend/src/domain/`: framework-free business types and rules.
- `backend/src/application/`: application services/use cases and port interfaces.
- `backend/src/adapters/inbound/`: entry points such as NestJS HTTP controllers and cron jobs.
- `backend/src/adapters/outbound/`: implementations for TypeORM/PostgreSQL, Tavily search, and Gemini extraction.
- `backend/src/app.module.ts`: composition root; connect port tokens to adapter providers here.

Dependencies point inward: adapters may depend on application ports and domain types; application code may depend on ports and domain types; the domain must not import NestJS, TypeORM, Gemini, Tavily, or HTTP code.

## Adding a feature

1. Define or reuse domain types in `domain/`.
2. Express required external capabilities as interfaces in `application/ports/`.
3. Implement the behavior in an application use case/service using those interfaces.
4. Add or update an inbound adapter only to translate its protocol into the application call.
5. Add an outbound adapter for each required external system, then register it in `app.module.ts` using an injection token.
6. Test the application behavior with in-memory port doubles; test protocol or database behavior separately when it needs integration coverage.

For example, search execution receives a `JobFinderPort` and repositories in `SearchApplicationService`. `JobResearchService` composes the `JobSearchPort` and `JobExtractionPort`; `TavilySearchAdapter` and `GeminiJobExtractor` implement those external ports.

## Keep responsibilities in the right layer

- Keep request validation and HTTP status codes in the HTTP adapter.
- Keep orchestration, deduplication policy, and lifecycle decisions in application code.
- Keep SQL, TypeORM entities, and row/domain mapping in persistence adapters.
- Keep Tavily HTTP requests and response mapping in its adapter; keep Gemini prompts, SDK calls, response parsing, and provider-specific safety filters in its adapter.
- Keep cron timing in the scheduler adapter; delegate the work to the application service.
- Do not pass TypeORM entities outside persistence adapters. Return domain objects instead.
- Avoid importing Nest decorators into application classes. Use explicit tokens in `application/ports/injection-tokens.ts` for runtime DI.

## Common mistakes

**Wrong:** inject `Repository<JobEntity>` into a controller or application service.

**Right:** inject the application service into the controller; inject a `JobRepositoryPort` into the application service; keep the TypeORM repository inside `TypeOrmJobRepository`.

**Wrong:** put the daily schedule expression or Gemini/Tavily SDK response types in a domain model.

**Right:** keep scheduling and vendor details in their outbound/inbound adapters, translating values at the boundary.

Preserve existing HTTP paths and response shapes unless the task explicitly asks for an API change. Keep database uniqueness constraints as a final safeguard even when the application also filters duplicate results.
