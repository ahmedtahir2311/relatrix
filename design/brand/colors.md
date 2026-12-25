# Colours

The app's colours are defined once, as CSS variables in
`apps/web/src/app/globals.css`; that file is the source of truth. This page
lists them for design work. Relatrix is dark-first: the canvas is near-black,
the accent is indigo.

## Brand

| Name | Hex | Use |
| --- | --- | --- |
| Indigo (primary) | `#6366f1` | Selection, focus rings, bars, the logo gradient start |
| Indigo, strong (`--primary-strong`) | `#5b5ee6` | Solid buttons: white text on it passes 4.5:1 |
| Indigo, hover (`--primary-hover`) | `#4f52d6` | Solid buttons under the pointer |
| Indigo, light (`--brand`) | `#8b90fa` | Indigo text, links and icons on dark surfaces |
| Violet (accent-2) | `#8b5cf6` | The logo gradient end, secondary highlights |

Logo gradient: `#6366f1` → `#8b5cf6`, top-left to bottom-right.

## Surfaces

| Token | Hex | Use |
| --- | --- | --- |
| `--background` | `#0b0d12` | Page background |
| `--panel` / `--card` | `#11141b` | Cards, panels, popovers |
| `--panel-2` / `--secondary` / `--muted` | `#161a23` | Raised areas, hovered rows |
| `--panel-3` / `--input` | `#1d2230` | Inputs, deepest nesting |
| `--sidebar` | `#0e1118` | Sidebar |
| `--border` | `#232836` | Borders and dividers |

## Text

| Token | Hex | Use |
| --- | --- | --- |
| `--foreground` | `#e6e8ee` | Body text |
| `--muted-foreground` | `#8a91a3` | Secondary text, captions |

## Status

| Token | Hex | Use |
| --- | --- | --- |
| `--success` | `#22c55e` | Completed jobs, valid states |
| `--warn` | `#f59e0b` | Warnings |
| `--danger` / `--destructive` | `#ef4444` | Errors, destructive actions |
| `--danger-soft` | `#f87171` | Error text on a red tint |
| `--info` | `#5aa2e6` | Informational notes |

Charts use, in order: `#6366f1`, `#8b5cf6`, `#22c55e`, `#f59e0b`, `#ef4444`.

When a colour changes, change `globals.css` first, then this table and any
SVG in `design/` that uses it.
