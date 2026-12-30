# Auth screens, second round, and an optional second factor

Status: approved by the user on 2026-12-30, with the second factor made optional. Asked on 2026-12-30, after a review of all the sign-in screens.

**Why:** the step-up list looks bad, some buttons have crooked text, and whoever has access to Aegis is forced to set up a second factor at the first sign-in.

## Decided by the user

- **Step-up:** separate cards (icon tile, title, one line). The recovery code is a link below, not a card.
- **Account footer:** at the bottom of the window, "Conectado como <email>" and "Trocar de conta". It replaces "Entrar com outra conta".
- **Recovery code entry:** one field that adds the dashes itself (`XXXX-XXXX-XXXX`). No boxes.
- **6-digit code:** keeps its boxes, 3 + 3, with no dash.
- **Spacing rule:** gaps are equal, or the group gap is at least 4 times the inner gap (6px and 24px here). It goes into `DESIGN.md`.
- **Set up a second factor:** the same cards.
- **Choose an organization:** the same cards, with the icon or initial, the name and the role.
- **Invitation:** shows the icon or initial of the company.
- **Recovery codes list:** two columns in one block instead of ten boxes, and a warning instead of the checkbox.
- **End screens** (signed out, link or invitation not valid, unknown application): no card, no icon, one plain link.
- **Not changed:** sign-in, password confirmation, forgotten password, new password form, add a passkey.

The exact texts and sizes are in the plan (`docs/superpowers/plans/2026-12-30-auth-screens.md`), which follows the approved prototype.

## Crooked buttons

`a.btn` is `display:block` with a `min-height`, so its text sits at the top. It becomes a centered flex box in `layout.eta`. This fixes every link that looks like a button.

## The second factor becomes optional

Decided by the user on 2026-12-30, instead of a 30-day limit: "deixa 2f opcional, ai se um app obrigar, o usuario se vira pra configurar".

- Access to Aegis alone no longer demands a second factor.
- Still demanded when the application has `requireMfa`, when it asks for a level in `acr_values`, or when the company turned `requireMfa` on (off by default).
- Who has a factor still confirms with it at each sign-in.
- No "Configurar depois": the setup screen only shows when something demands it.
- Risk, accepted: a stolen password of an Aegis administrator with no factor is enough to enter the console.

## Server data

- The step-up and organization pages receive the email of the session.
- The organization page and the invitation preview receive the icon as data. `/orgs/:id/icon` stays private.
- The recovery endpoint does not change its limits.

## Approaches compared

- **Step-up:** one main button (bad with few methods), cards (chosen), code first (crowded).
- **Recovery code:** 12 boxes in a wider card (tight on phones), one row per group (tall), one field (chosen).
- **Second factor:** a 30-day limit (a new column and exceptions), optional unless demanded (chosen).

## Checks

- Tests: access to Aegis with no factor enters with the password; application, `acr_values` and company still demand one; an enrolled factor is still asked; the account footer.
- By eye: dark, light, `cgit` style, an application with its own color, and a 360px phone.

## Left to the builder

Exact icons and the split into commits.
