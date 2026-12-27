# Adding a feature

From contract to screen, for a new endpoint and the UI that uses it. The
example adds `PATCH /schemas/:id/tables/:tableId/archive`; swap in your own.

## 1. Contract (`packages/contracts`)

Describe the request and the response first. Both apps compile against
this.

```ts
// packages/contracts/src/schemas.ts
export const archiveTableSchema = z.object({ reason: z.string().max(200).optional() });
export type ArchiveTableRequest = z.input<typeof archiveTableSchema>;   // what the client sends
export type ArchiveTableDto = z.output<typeof archiveTableSchema>;      // what the API receives
```

- Responses are plain interfaces: dates are ISO strings, empty fields `null`.
- A new database enum gets its value list here (`DATA_TYPES`, ...), and the
  Drizzle schema builds the enum from it.
- Add a test to `contracts.spec.ts` for any rule that matters for security
  or for the forms' messages.

`pnpm dev` rebuilds the package on change. When running one app's script
directly, run `pnpm --filter @relatrix/contracts --filter @relatrix/engine build` first.

## 2. API (`apps/api/src/modules/<module>`)

- **Controller:** declare the return type from the contracts package, check
  ids with `ParseUUIDPipe` and the body with
  `new ZodValidationPipe(archiveTableSchema)`.
- **Service:** check ownership first (`assertOwnership`), scope the write to
  the parent, and throw `NotFoundException` when no row matched.
- **Presenter:** build the response field by field.
- **Another module's code:** import it from that module's `index.ts` only.
- **Database change:** see [database-changes.md](database-changes.md).
- **Public route:** add `@Public()` and a `@Throttle` limit.

Work through the [security checklist](../security/security-model.md#checklist-for-new-code).

## 3. Web (`apps/web/src/features/<feature>`)

- `api/`: the call, typed with `ArchiveTableRequest` and the response type.
- `hooks/`: a TanStack Query mutation that invalidates the affected queries.
- `components/`: the UI. Validate forms with the contract's schema so the
  messages match the API's.
- `index.ts`: export what routes or other features need. Code outside the
  feature imports only `@/features/<feature>`.
- `src/mocks/handlers.ts`: add the route, validating the body with
  `parseBody(request, archiveTableSchema)`, so the app works with mocks on.

## 4. Check

```bash
pnpm typecheck && pnpm lint && pnpm test
```

`pnpm lint` also enforces the import boundaries in both apps.
