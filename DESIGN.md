# Design

Standard personal-finance app, played straight. Operate mode: the tool disappears into the task.

## Color (light / dark)

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | #f2f4f7 | #0c111b | Page ground |
| `--panel` | #ffffff | #161d2a | Cards, inputs, tab bar |
| `--line` | #e4e7ec | #242d3d | Dividers, input borders |
| `--track` | #e9edf2 | #263042 | Empty progress tracks, hover |
| `--ink` / `--ink-2` | #101828 / #5b6576 | #eef1f6 / #9aa5b8 | Text / secondary text |
| `--accent` | #1f5eff | #6f9bff | Primary actions, selection, progress fill |
| `--ok`, `--warn`, `--bad` (+ `-bg`) | green / amber / red | lighter tints | State only: on pace, ahead of pace, over budget |

Strategy: Restrained. Semantic colors never decorate.

## Type

System stack (`-apple-system, Segoe UI, Roboto…`), tabular numerals everywhere. Scale: 0.75 / 0.8125 / 0.9375 / 1 / 1.0625 / 1.375 / 1.75rem, display amount clamp(2.25rem, 10vw, 3rem) at 700.

## Shape and space

Cards 16px radius with a soft two-layer shadow; inputs and buttons 12px; chips and the Cargar tab pill fully rounded. Gutter max(16px, safe-area). Sections 20px apart, 10px inside.

## Components

- Summary card: label, display amount, per-day line, resguardo progress bar.
- Category row: name + state pill, spent / budget / remaining, bar with a pace tick (expected spend today).
- List rows: initial avatar, two-line detail, amount, two-tap delete.
- Chips (radio) for category, payment method and income type.
- Bottom tab bar: Hoy, Mes, Cargar (accent pill), Cuenta, Ajustes. Icons drawn inline, 1.8 stroke.
- Toast for confirmations; inline error text under forms.

## Motion

Progress fills ease out over 0.5s; buttons scale to 0.98 on press. Nothing else moves; reduced motion removes all transitions.
