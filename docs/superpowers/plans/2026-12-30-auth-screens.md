# Auth Screens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the second factor optional unless something demands it, and redesign the step-up, organization, invitation, recovery codes and message screens.

**Architecture:** The pages stay server-rendered Eta templates with the shared CSS in `layout.eta` and small scripts in `src/static`. The policy change removes "has access to Aegis" from the two places that decide it. Icons that need no public route travel as `data:` URLs.

**Tech Stack:** Bun, Fastify, Prisma, Eta, zod.

**Spec:** `docs/superpowers/specs/2026-12-30-auth-screens-design.md`

## Global Constraints

- Page text in pt-BR; API, code and docs in English (the README is pt-BR in the tables, as it is today).
- Use the text of "Page copy" and update the tests that check the old text.
- Render every name and email with `<%= %>`, never `<%~ %>`.
- Group gap at least 4 times the inner gap: 6px and 24px on the 6-digit code.
- `/orgs/:id/icon` stays private. No new table or column.
- Commits: `type: descricao` in Portuguese, bullets, footer `(generated with claude)`, no co-author. Never add `bun.lock` (not ours).
- Run one test file at a time. Paths below are relative to `apps/aegis-idp` unless they start with `docs/`, `README.md` or `apps/`.

## Shared header

Every changed screen uses one left-aligned header: a 48px tile (13px radius, icon, image or initial), then the title (18px) and the text (14px) beside it. **The title and the text take one line each** in the 400px card, with the texts below. Card padding 26px 24px 24px. Up to 430px wide: page padding 12px, card 20px 18px, tile 44px, title 16.5px, text 13px, so they still take one line at 360px. The passkey wait uses it too, with the pulse around the tile. It replaces the centered `.head` only on these screens; the sign-in, forgotten password, new password form and add a passkey keep theirs.

The approved look is the prototype of 2026-12-30 (14 screens).

## Page layout

- The logo and the card are centered. The account ("Conectado como") sits at the bottom of the window, 28px from the edge. On a short window it follows the content, 28px below, and never covers it.
- The secondary link ("Usar outro método", "Usar um código de recuperação") is outside the card, 20px below it. This also holds for the passkey wait, whose card keeps one full-width button.
- The page does not scroll when the content fits.

## End screens

Rule (goes into `DESIGN.md`): a screen with nothing to fill in or choose has no card. Everything else has one. End screens: signed out, signed out of one app, password link not valid, invitation not valid, unknown application.

The logo, a 32px by 2px line, the title (24px, 21px on phones), one line of text (14.5px) and at most one plain link in `--link` (13px, the look of "Usar outro método"). All centered, no icon.

## Page copy (exact)

Tone: formal and direct. Say what happened, then what to do. No slang, no jokes, no blame.

| Screen                    | Title                        | Text                                       | Actions                                                                                                                 |
| ------------------------- | ---------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Step-up                   | Confirme sua identidade      | Selecione um método de verificação.        | Usar um código de recuperação                                                                                           |
| Authenticator app         | Aplicativo autenticador      | Insira o código de 6 dígitos.              | Verificar                                                                                                               |
| Recovery code             | Código de recuperação        | Insira um dos seus códigos.                | Verificar; Usar outro método                                                                                            |
| Set up a factor           | Verificação em duas etapas   | Selecione um método para configurar.       |                                                                                                                         |
| Set up the app            | Aplicativo autenticador      | Escaneie o QR code com o aplicativo.       | Confirmar e continuar; Usar outro método                                                                                |
| Organization              | Selecione uma organização    | para continuar em <app>                    |                                                                                                                         |
| Invitation                | Convite para <company>       | <email>, como <role>                       | Criar conta e entrar                                                                                                    |
| Recovery codes            | Códigos de Recuperação       | Eles não serão exibidos novamente.         | Copiar; Baixar; Já salvei os códigos. Warning: "Você ainda não copiou nem baixou os códigos." with Continuar sem salvar |
| Signed out                | Sessão encerrada             | Você saiu da sua conta com segurança.      | Entrar novamente                                                                                                        |
| Signed out of one app     | Sessão encerrada             | Você saiu de <app>.                        | Entrar novamente                                                                                                        |
| Password link not valid   | Link inválido ou expirado    | Este link não pode mais ser utilizado.     | Solicitar novo link                                                                                                     |
| Invitation not valid      | Convite inválido ou expirado | Solicite um novo convite à sua empresa.    |                                                                                                                         |
| Unknown application (400) | Requisição inválida          | Não foi possível identificar o aplicativo. |                                                                                                                         |
| Account footer            |                              | Conectado como <email>                     | Trocar de conta                                                                                                         |

Method names: "Chave de acesso" (Biometria, PIN ou chave física) and "Aplicativo autenticador" (Código de 6 dígitos).

Passkey, waiting: "Confirme no seu dispositivo" / "Biometria, PIN ou chave física." / "Solicitar novamente". Not confirmed: "Chave de acesso não confirmada" / "O pedido foi cancelado ou o tempo expirou." / "Tentar novamente".

## Review Focus

1. A recovery code pasted with dashes, spaces or lower case is accepted (Task 2).
2. Deleting in the middle of the recovery code does not move the caret or bring a dash back (Task 2).
3. An account with only the authenticator app gets the code at once, and "Usar outro método" returns to it (Task 2).
4. "Trocar de conta" keeps the way back to the application (Tasks 2 and 3).
5. A company with no icon, or with HTML in its name, shows an escaped initial and name (Task 3).

---

### Task 1: The second factor is optional

**Files:**

- Modify: `src/organizations/service.ts` (`needsSecondFactor`), `src/organizations/contract.ts:48`, `src/oidc/service.ts` (`mfaPolicy`, the `hasAegisAccess` dependency), `src/app.ts:164`
- Modify text: `src/common/docs.ts`, `src/auth/schemas.ts:53`, `docs/security.md`, `docs/operations.md:66`, `README.md:40`
- Regenerate: `packages/contracts` (`bun run generate`)
- Test: `test/passkeys.test.ts`, `test/totp.test.ts`, and every file that fails for the old rule

**Interfaces:**

- Produces: `needsSecondFactor(userId): Promise<boolean>` is true only for an active member of an active organization with `requireMfa`.

- [ ] **Step 1: Write the failing tests** in `test/passkeys.test.ts`, with a staff user who has no factor:
  - "access to Aegis alone does not demand a second factor": `GET /admin/session` gives `mfa.required === false`; `GET /admin/apps` gives 200; `POST /login` redirects to `return_to`, not to `/login/stepup`; `/authorize` returns a code.
  - "an application, acr_values or a company still demands one": three `/authorize` calls (`requireMfa` app, `acr_values=urn:aegis:acr:mfa`, `requireMfa` org) end at `/login/stepup`.
- [ ] **Step 2:** Run `bun test test/passkeys.test.ts`. Expected: the first test fails with `required: true`.
- [ ] **Step 3:** Remove the access check from `needsSecondFactor` and from `mfaPolicy`, and the unused `hasAegisAccess` of the OIDC service. Keep `hasAegisAccess` in `app.ts` for `STAFF_ALLOWED_IPS` and account activation.
- [ ] **Step 4:** Run each file that has `mfa_required` or `required: true` (`passkeys`, `totp`, `recovery`, `google`, `hardening`, `sites`, `account-links`). Where a test used access to Aegis only as a way to demand a factor, give its user an enrolled factor or a `requireMfa` organization. Do not delete a check that a user with a factor is still asked. Expected: PASS.
- [ ] **Step 5:** Update the texts and regenerate the contracts. In `docs/operations.md`, setting up a factor for `root` becomes a recommendation.
- [ ] **Step 6:** Commit `feat: torna o segundo fator opcional para quem acessa o aegis`.

### Task 2: Step-up, account footer and recovery code field

**Files:**

- Create: `src/views/account.eta`, `src/static/recovery-code.js`
- Modify: `src/views/layout.eta`, `src/views/stepup.eta`, `src/static/page.js`, `src/auth/routes.ts` (`/login/stepup`), `DESIGN.md` at the root
- Test: `test/stepup-page.test.ts` (new), `test/recovery-code.test.ts` (new), `test/passkeys.test.ts:123`

**Interfaces:**

- Produces: `it.account: { email: string; switchUrl: string } | undefined`. The layout includes `account.eta` at the bottom of the page when it is set. One footer only: with `account`, a page on the way to an application shows the Aegis logo above the card and no "Login pelo aegis" below it (step-up and organization). An application with its own color keeps its own icon and name above.
- Produces CSS: `.cards` (list, 8px gap), `.card-row` (`button` or `a`: 12px radius, `--soft` background), `.tile` (38px, 9px radius; an icon, an `img` or a letter).
- Produces: `formatRecoveryCode(value: string): string` in `recovery-code.js`, with no DOM access.

- [ ] **Step 1: Write the failing tests.**
  - `formatRecoveryCode`: `""` → `""`; `"ab12"` → `"AB12"`; `"ab12c"` → `"AB12-C"`; `" ab12 cd34-ef56 "` → `"AB12-CD34-EF56"`; more than 12 characters are cut.
  - Page with passkey, app and recovery codes: two `card-row` buttons, one link `data-show-view="recovery"`, the email, `Trocar de conta` with `href="/login?return_to=..."` that keeps the original `return_to`, and no `Entrar com outra conta`.
  - Page with app and recovery codes only: the `totp` view is visible, and the recovery view goes back to `totp`.
- [ ] **Step 2:** Run both files. Expected: FAIL (module and classes do not exist).
- [ ] **Step 3:** `layout.eta`: `a.btn` becomes `display:flex; align-items:center; justify-content:center`; add the CSS above; the 6-digit grid becomes `repeat(3,1fr) 12px repeat(3,1fr)` with `gap:6px`; remove `.rows`, `.row` and `.code.long`; keep the `cgit` style square and flat. Softer focus on every text field and code box: border `color-mix(in srgb,var(--link) 70%,var(--card))`, ring 3px of `--link` at 10%, caret 1.5px. The border keeps at least 3:1 against the card in both themes. Buttons keep the current ring.
- [ ] **Step 4:** `stepup.eta`: cards for the ways, also when enrolling. Keep every `data-*` attribute that the scripts read. The recovery code is a link in both the choice and the app view. The recovery input has `maxlength="64"`, so a paste with spaces is not cut before it is formatted.
- [ ] **Step 5:** `page.js`: format the recovery input on `input`, keep the caret by counting the characters before it, and submit once when 12 characters are in. Clear the error as the 6-digit code does.
- [ ] **Step 6:** The route passes `account` with the email of `s.userId`. Add the spacing rule and the one-footer rule to `DESIGN.md` (it now says that the signature is always below the card).
- [ ] **Step 7:** Run both new files, `passkeys`, `totp`, `recovery` and `brand`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: redesenha a confirmacao em duas etapas`.

### Task 3: Organization choice and invitation

**Files:**

- Modify: `src/common/images.ts`, `src/oidc/routes.ts` (picker), `src/views/picker.eta`, `src/invitations/service.ts` (`preview`), `src/invitations/schemas.ts`, `src/views/invite.eta`, `src/static/invite.js`
- Regenerate: `packages/contracts`
- Test: `test/flow.test.ts`, `test/invitations.test.ts`

**Interfaces:**

- Consumes: `it.account`, `.cards`, `.card-row`, `.tile` from Task 2; `orgs.icon(orgId)`, which exists.
- Produces: `imageDataUrl(img: StoredImage | null): string | null` in `images.ts`; `orgIcon: string | null` in `previewResponse`, described as a `data:` URL.

- [ ] **Step 1: Write the failing tests.**
  - Picker: `card-row` links, `Dono` and `Membro`, the email, `Trocar de conta` back to the same `/authorize`; an organization with an icon has `src="data:image/png;base64,`, one without shows its initial; a name with `<b>` is escaped.
  - Preview: `orgIcon` starts with `data:image/png;base64,` with an icon and is `null` without one. `GET /orgs/:id/icon` with no session is still 401.
- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3:** Implement. The picker loads an icon only when `orgIconUpdatedAt` is set. `invite.js` sets the image with `src` and the initial with `textContent`; the heading is the one of the copy table. The tile is hidden while loading and when the invitation is not valid.
- [ ] **Step 4:** Regenerate the contracts and run both files. Expected: PASS.
- [ ] **Step 5:** Commit `feat: mostra a empresa no convite e na escolha de organizacao`.

### Task 4: Recovery codes, messages and expired link

**Files:**

- Modify: `src/views/recovery.eta`, `src/static/recovery.js`, `src/views/invite.eta`, `src/static/invite.js`, `src/views/message.eta`, `src/oidc/routes.ts` (three `message.eta` calls), `src/views/layout.eta`, `src/views/password.eta`, `src/static/password.js`
- Test: `test/central-logout.test.ts`, `test/flow.test.ts`

**Interfaces:**

- Produces: `message.eta` takes `{ title, message, action?: { href, label } }`.

- [ ] **Step 1: Write the failing tests:** a full sign-out shows `Entrar novamente` with `href="/login"`; leaving only an integrated application links to the origin of that application, and has no button when it has none; an unknown application (400) does not.
- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3:** `message.eta` becomes the end screen (see "End screens"), with the optional link. The invalid link of `password.eta` and the invalid invitation of `invite.eta` use it too: `password.js` and `invite.js` hide the card and show it. Leaving one application links to its origin.
- [ ] **Step 4:** Recovery codes: two columns of centered monospace codes (400 weight, 14.5px, muted dashes) in one block with the `--bg` background and 12px radius, no box per code. "Copiar" and "Baixar" side by side below, then the primary button. No checkbox and no locked button. A click on a code copies it, with the dashes. The primary button continues at once after copy all or download; else the first click shows the warning and changes its label, and the second continues. If the codes cannot be made, the button only continues.
- [ ] **Step 5:** `password.js`: an invalid link shows the title, text and button of the copy table.
- [ ] **Step 6:** Run both files. Expected: PASS.
- [ ] **Step 7:** Commit `feat: melhora os codigos de recuperacao e as telas de aviso`.

### Task 5: Check by eye

- [ ] **Step 1:** Run the type check and the linter of the repository. Expected: no error from these changes.
- [ ] **Step 2:** Screenshot every changed screen in dark, light, `cgit`, an application with its own color, and 360px wide. Measure, do not only look: title, text and card lines of one line at 1280px and 360px, tile centered on them (2px), button text centered (1.5px), no overflow. Focus visible.
- [ ] **Step 3:** Show the screenshots to the user. Do not push or open a PR.
