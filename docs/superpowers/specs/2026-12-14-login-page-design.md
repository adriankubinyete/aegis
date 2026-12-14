# IdP sign-in pages: refined card, password first

Status: design, waiting for approval. 2026-12-14. Mockups: `.superpowers/brainstorm/` (login-directions, login-order).

## Why

The sign-in page (`src/views/login.eta`) looks unfinished, and its order puts the passkey button first, so a user with no passkey has to skip past a button they cannot use. It also cannot sign in the seed owner `root`: the field is `type="email"`, so the browser blocks the value.

## Decisions (picked in the mockups)

- **Style A, refined card**, order **1, password first**:

  ```
          [A] Aegis
  +-----------------------------+
  | Sign in                     |
  | to continue to Demo App A   |
  | Email or username           |
  | [__________________]        |
  | Password                    |
  | [__________________]        |
  | [        Sign in        ]   |  primary
  | ----------- or -----------  |
  | [ Sign in with a passkey ]  |  outlined
  +-----------------------------+
  ```
- **Field**: "Email or username", `type="text"`, `autocomplete="username"`, `autocapitalize="none"`, `spellcheck="false"`, `maxlength="254"` (unchanged API limit).
- **Subtitle** "to continue to <app name>" when `return_to` is `/authorize?...client_id=X` and X is a known application; otherwise "to continue to Aegis". The name is rendered as text (Eta `<%= %>`), never HTML.
- **Shared layout** (`layout.eta`): step-up, invite and recovery-code pages get the same look (logo above the card, typography, inputs with focus ring, primary/outlined buttons, "or" divider with lines, inline errors). Their content and order do not change.
- **Dark mode** follows the system (`prefers-color-scheme`).
- **Abuse basics** (CLAUDE.md): the password submit button is disabled while the form posts (external script: CSP forbids inline); passkey button already is.
- No emoji, no "Secured by" footer.

## Approaches considered

|            |                                       |                                                     |
| ---------- | ------------------------------------- | --------------------------------------------------- |
| A (picked) | refined card                          | familiar, light, works for end users of client apps |
| B          | split screen with brand panel         | more "product", heavier, needs a mobile variant     |
| C          | console cgit style (mono, flat, dark) | liked; see open question                            |

Orders considered: 1 password first (picked), 2 email first then method (two steps, must not reveal which emails exist), 3 passkey only in browser autofill (WebAuthn conditional UI; not every browser).

## Later

Decided: later (2026-12-14). Style C was liked too. Option: the pages show C when the visitor picked `cgit` in the console (the console saves `aegis.appearance` in localStorage, same origin in production), with the preset colors; A for everyone else. Adds one small external boot script. In dev the console runs on another port, so dev always shows A. Not in this change.

## Left to the builder

- Logo mark: a simple "A" square in the accent color (no image asset).
- Colors: the console's "aegis" preset (`#1d4ed8` accent, `#a5b4fc` soft), neutrals from zinc.
- Tests: login page renders the new label and field type, app name in the subtitle from `return_to`, unknown or invalid client falls back to "Aegis", the app name is escaped.
