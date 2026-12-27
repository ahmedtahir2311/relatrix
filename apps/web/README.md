# @relatrix/web

The web app and the public pages: Next.js 16, React, Tailwind CSS, TanStack Query.

```bash
pnpm dev:web      # from the repository root: http://localhost:3000
```

It needs the API, unless you turn on the demo mode, which answers from sample
data in the browser (`src/mocks`):

```bash
NEXT_PUBLIC_ENABLE_MOCKS=true NEXT_PUBLIC_API_URL=/api pnpm dev:web
```

[`.env.example`](.env.example) explains the settings. They are compiled into the
pages, so a change needs a new build.

- Folders and import rules: [AGENTS.md](../../AGENTS.md), "apps/web layout"
- Before changing Next.js code: [AGENTS.md](AGENTS.md) in this folder
- Hosting: [deploying](../../docs/guides/deploying.md)
