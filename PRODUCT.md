# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML, CSS and vanilla JavaScript as an installable PWA (manifest + service worker), deployed on GitHub Pages from a public repository. No build step. Data in Supabase (Postgres + Auth with email and password), chosen by the owner so phone and computer show the same data; row-level security limits every row to its owner. Connection details arrive through a one-time setup link, not the repository.

## Users

Several people, each with their own account and their own budget; the first is the owner, who runs the household budget for himself and his kids, in Argentina. Owner-only features (a relative's separate money, monthly relative payments) are hidden for other users. He checks it on his phone in the supermarket aisle, at checkout or right after paying, and at night when reviewing the month. Spanish (rioplatense) only.

## Product Purpose

A personal spending monitor for one credit-card cycle at a time. It answers three questions at a glance: how much can I still spend until the statement closes, am I drifting off budget in any category, and how much of my salary is left after fixed payments. Success: every purchase logged in under ten seconds, and the card always paid in full.

## Positioning

Built around the Argentine credit-card cycle (cierre / vencimiento): a cash reserve ("resguardo") set aside for the next statement, installments already committed ("cuotas"), a weekly supermarket cap tied to bank promotion days, fixed monthly payments from the account, and reimbursements from another person.

## Operating Context

- Pays with a Visa credit card and MODO QR; tracks Visa, MODO, debit and cash.
- Categories per cycle: supermarket (weekly cap), fuel, delivery, utilities, holidays and unexpected costs.
- Fixed monthly account payments (for example a mortgage that adjusts by UVA, and rent), a net salary, and a mid-year/year-end bonus (SAC).

## Capabilities and Constraints

- Log expenses (date, category, amount, payment method, note), incomes (salary, SAC, reimbursement, other) and mark fixed payments as paid with the real amount.
- No personal figures in the repository: the plan is loaded after sign-in (setup link or Ajustes form) and stored in Supabase.
- Reads offline from the last cached copy; writes need a connection. JSON backup download.
- Undecided: automatic roll-over between cycles.

## Brand Commitments

Looks like a standard personal-finance app, played straight (chosen by the owner over custom visual worlds). Craft bar: mainstream Argentine wallet and bank apps. Name: "Mis gastos".

## Evidence on Hand

No testimonials or third-party claims exist and none may be invented.

## Product Principles

1. The amount still available is the first thing on screen.
2. Logging a purchase is one thumb, one screen.
3. Drift is shown before it becomes debt: warn on pace, not only on overrun.
4. Data is visible only to its owner.

## Accessibility & Inclusion

One-handed use in store lighting and at night: large tap targets, high contrast in light and dark, numeric keypad for amounts.
