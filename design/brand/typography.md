# Typography

| Role | Typeface | Loaded as | Where it's set |
| --- | --- | --- | --- |
| Interface and headings | [Inter](https://rsms.me/inter/) | Variable (all weights) | `next/font/google` in `apps/web/src/app/layout.tsx` (`--font-inter`) |
| Code, SQL, ids | [JetBrains Mono](https://www.jetbrains.com/lp/mono/) | Variable (all weights) | same file (`--font-jetbrains-mono`) |

Both are open-source (SIL Open Font License).

- The wordmark is Inter SemiBold (600), tight letter-spacing (-0.5 at 34px).
- Headings use 600; body text 400; captions and labels 500 at small sizes.
- Use the mono face for anything a user might copy into a terminal or a SQL
  client: table and column names, SQL, connection strings.

The SVGs in `design/` name Inter with system fallbacks. PNG exports use the
fonts installed on the machine that runs `pnpm design:export`, so install
Inter first when exporting for real use.
