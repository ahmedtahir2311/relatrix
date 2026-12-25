# design

Relatrix's brand and design assets. SVG files are the sources; everything in
an `exports/` folder is generated from them by `pnpm design:export`.

```
design/
├── brand/
│   ├── logo/
│   │   ├── relatrix-mark.svg            the badge: use wherever there's room for one square
│   │   ├── relatrix-mark-mono.svg       one colour (currentColor), for photos and print
│   │   ├── relatrix-logo-on-dark.svg    badge + wordmark, light text
│   │   ├── relatrix-logo-on-light.svg   badge + wordmark, dark text
│   │   └── exports/                     PNGs of the above
│   ├── colors.md                        the palette, from apps/web/src/app/globals.css
│   └── typography.md                    the typefaces, and how they are used
├── icons/
│   ├── app-icon-square.svg              full-bleed square; phones round the corners
│   └── exports/                         favicon.ico, icon-192/512.png, apple-icon.png
├── social/
│   ├── og-image.svg                     1200×630 link preview card
│   └── exports/og-image.png
├── illustrations/                       empty states, onboarding, marketing art
├── screenshots/                         product screenshots for the README and docs
├── mockups/                             exported UI designs (PNG/PDF) and links to source files
└── export.mjs                           renders the SVGs and updates the web app's icons
```

## The mark

Two tables joined by a relationship, on the indigo-to-violet badge the app
already used. It works down to 16px. Keep clear space of at least a quarter
of its width around it, and don't recolour, stretch or rotate it. On busy
backgrounds, use `relatrix-mark-mono.svg` in white.

## Exporting

```bash
pnpm design:export
```

This writes every `exports/` folder, then copies into the web app:

| From | To | Used as |
| --- | --- | --- |
| `icons/exports/favicon.ico` | `apps/web/src/app/favicon.ico` | Browser tab icon |
| `brand/logo/relatrix-mark.svg` | `apps/web/src/app/icon.svg` | Icon for browsers that take SVG |
| `icons/exports/apple-icon.png` | `apps/web/src/app/apple-icon.png` | iOS home screen |
| `social/exports/og-image.png` | `apps/web/src/app/opengraph-image.png` | Card shown when a page is shared |
| `brand/logo/relatrix-mark.svg` | `apps/web/public/brand/relatrix-mark.svg` | Sidebar logo |

Next.js writes the `<link>` tags for the files in `src/app` itself. Edit the
sources here, never the copies in `apps/web`.

## Adding assets

- Name files in lowercase with hyphens: `empty-state-schemas.svg`,
  `schema-editor-2026-12.png`.
- Prefer SVG. For raster images, keep the largest size you have and let
  pages scale it down.
- Screenshots: crop to the app window, 2× resolution, and no real users'
  data.
- For files kept in a design tool (Figma and the like), put a link and a
  PNG export in `mockups/`, not the tool's own file.
- Commit only what you have the right to use. Note the source and licence of
  anything not made for Relatrix next to the file.
