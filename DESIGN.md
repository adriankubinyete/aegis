---
name: Aegis
description: Visual identity of Aegis, the company's identity provider. Mark "Escudo Δ" (a shield with a delta), palette "Azul-noite + Ciano".
colors:
  # brand
  brand: "#1E3A8A"        # azul-noite: shield, hero, app icon, primary button
  accent: "#22D3EE"       # ciano: the Δ, the dot in "aegis.", status, focus (dark surfaces only)
  ink: "#090F22"          # text on light, the shield's night blue family
  graphite: "#0B0B0D"     # dark background (neutral: the brand blue stays on buttons, links and focus)
  paper: "#EEF3FB"        # light background, text on dark
  white: "#FFFFFF"
  # dark scheme
  dark-background: "{colors.graphite}"
  dark-surface: "#18181B"
  dark-surface-2: "#232328"
  dark-foreground: "#EDEDF0"
  dark-muted-foreground: "#9A9AA5"
  dark-border: "#35353D"
  dark-link: "#8FB0FF"
  dark-ring: "{colors.accent}"
  dark-destructive: "#FF7A6E"
  dark-success: "#86EFAC"
  dark-warning: "#FBBF24"
  # light scheme
  light-background: "{colors.paper}"
  light-surface: "{colors.white}"
  light-surface-2: "#E3EAF6"
  light-foreground: "{colors.ink}"
  light-muted-foreground: "#4A5160"
  light-border: "#D5DBE7"
  light-link: "{colors.brand}"
  light-ring: "{colors.brand}"
  light-destructive: "#B4231A"
  light-success: "#166534"
  light-warning: "#854D0E"
  # solid danger button (console spec)
  danger-solid-dark: "#A3302A"
  danger-solid-light: "#C0392B"
typography:
  display:
    fontFamily: Space Grotesk
    fontWeight: 700
    fontSize: 56px
    lineHeight: 1.02
    letterSpacing: -0.03em
  headline:
    fontFamily: Space Grotesk
    fontWeight: 700
    fontSize: 32px
    lineHeight: 1.1
    letterSpacing: -0.02em
  title:
    fontFamily: Inter
    fontWeight: 600
    fontSize: 20px
    lineHeight: 1.3
    letterSpacing: -0.01em
  body:
    fontFamily: Inter
    fontWeight: 400
    fontSize: 14px
    lineHeight: 1.5
  body-lg:
    fontFamily: Inter
    fontWeight: 400
    fontSize: 16px
    lineHeight: 1.5
  label:
    fontFamily: Inter
    fontWeight: 500
    fontSize: 13px
    lineHeight: 1.4
  code:
    fontFamily: JetBrains Mono
    fontWeight: 400
    fontSize: 13px
    lineHeight: 1.5
  eyebrow:
    fontFamily: JetBrains Mono
    fontWeight: 500
    fontSize: 11px
    lineHeight: 1
    letterSpacing: 0.08em
    textTransform: uppercase
  wordmark:
    fontFamily: Space Grotesk
    fontWeight: 700
    letterSpacing: -0.03em
    textTransform: lowercase
rounded:
  none: 0px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: 10px 16px
    typography: "{typography.label}"
  button-secondary:
    backgroundColor: transparent
    borderColor: "{colors.light-border}"
    textColor: "{colors.light-foreground}"
    rounded: "{rounded.md}"
    padding: 10px 16px
  button-danger:
    backgroundColor: "{colors.danger-solid-light}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
  input:
    backgroundColor: "{colors.light-surface}"
    borderColor: "{colors.light-border}"
    focusRing: "0 0 0 3px {colors.light-ring} at 20%"
    rounded: "{rounded.md}"
    padding: 9px 12px
  card:
    backgroundColor: "{colors.light-surface}"
    borderColor: "{colors.light-border}"
    rounded: "{rounded.lg}"
    padding: 16px
  badge:
    rounded: "{rounded.full}"
    padding: 2px 8px
    typography: "{typography.label}"
---

# Aegis design

Aegis is the company's identity provider. Its look has to earn trust on the login page every user sees, stay out of the way in the admin console, and stay legible as a 16 px favicon. The identity is the **Escudo Δ**: a shield with a delta inside it, in azul-noite (night blue) with ciano (cyan) as the spark.

Tokens live in the front matter above. The prose below explains them and holds the rules that tokens cannot express.

## Overview

- **Mood**: calm, technical, exact. A security product with an engineer's voice, not a bank and not a toy.
- **Two surfaces**: the IdP pages (`apps/aegis-idp/src/views/*.eta`: login, step-up, recovery, invitations) and the console (`apps/aegis-console`). They share the palette and the mark; the console also has the `cgit` style (below).
- **Sign-in**: on the way to an application, the application leads (its icon and name) and "Login pelo aegis" signs below the card. **One footer only**: a page that shows the account of the session at the bottom (step-up, choice of organization) has the Aegis logo above and no signature. The sign-in to Aegis itself is split on wide screens, with the form in a column of 25% (360 px at least): the logo over a moving background (`static/hero.js`: ready-made components of React Bits and `@paper-design/shaders`, in the brand blues, with a hidden picker in the corner) and the form; below 900 px it is the card with the logo above.
- **Cyan is rare**: it appears in small points (the Δ, the dot in "aegis.", a status dot, the focus ring on dark). When cyan starts to cover large areas, the design loses the sobriety of the night blue.

## The mark

The mark is a shield (the aegis was Athena's shield, which gives the name) with a closed triangle, Δ, where a keyhole would be. Delta is the sign of change: every token rotated, every access reviewed. On a 48 × 48 grid:

| Element | Geometry |
| --- | --- |
| Shield | `M24 4 40 10v12c0 10-7 18-16 22C15 40 8 32 8 22V10Z` |
| Δ (outline) | `M24 14 31 29H17Z`, stroke 3 |
| Δ (solid, 32 px and below) | `M24 11 34 32H14Z`, filled |

The logo is the shield plus the wordmark **aegis.**: Space Grotesk 700, lowercase, tracking -3%, a final dot in the accent color. The gap between shield and name is 1/4 of the shield height; the middle of the name's x-height aligns with the middle of the shield.

| Variant | Shield | Δ | Name | Dot | Use on |
| --- | --- | --- | --- | --- | --- |
| Light | brand | white outline | ink | brand | light backgrounds (default) |
| Dark | brand | cyan outline | paper | cyan | dark backgrounds |
| White | white, Δ cut out | none | white | white | photos, brand-colored areas |
| App icon | white outline on a brand square | solid cyan | none | none | PWA, Apple touch icon, repo avatar |
| Favicon | brand | solid white | none | none | browser tab, 16 to 48 px |

The finished files (SVG, PNG, ICO, manifest, Open Graph image) live in the brand package `aegis-marca`. The wordmark is converted to outlines there. They are not in this repo yet; when they come in, they go to `docs/brand/` and the favicon set to each app's public folder.

## Colors

Four colors make the brand: **brand** `#1E3A8A`, **accent** `#22D3EE`, **ink** `#090F22`, **paper** `#EEF3FB`. The dark scheme sits on a neutral **graphite** `#0B0B0D` rather than on ink: a navy background tinted the whole console, so the blue is kept for buttons, links and focus. Every UI token is derived from them for a light and a dark scheme (front matter, `light-*` and `dark-*`).

Contrast (WCAG 2; body text needs 4.5:1):

| Pair | Ratio | Use |
| --- | --- | --- |
| white on brand | 10.4:1 | primary button, hero text |
| accent on graphite | 10.9:1 | accent on dark |
| accent on brand | 5.7:1 | Δ and dot on the brand color |
| brand on paper | 9.3:1 | links and headings, light |
| ink on paper | 17.1:1 | body text, light |
| dark-link on graphite | 9.2:1 | links, dark |
| dark-muted-foreground on graphite | 7.1:1 | secondary text, dark |
| light-muted-foreground on paper | 7.2:1 | secondary text, light |
| accent on white | 1.8:1 | **never**: on light, the accent role goes to brand |

Rules:

- Cyan only on graphite, dark surfaces or brand. On a light surface the accent role is taken by brand.
- Brand on graphite is 1.9:1: on dark, never use brand for text or thin lines. Use it for filled areas (buttons, the shield) only.
- Status colors (destructive, success, warning) are for state, never decoration. Pair each one with an icon or a word, not with color alone.

### Mapping to the console

The console derives every token from four base colors (`apps/aegis-console/src/theme.ts`, `Base`). The Aegis identity is the `aegis` preset:

| `Base` field | Value |
| --- | --- |
| `bgDark` | `#0B0B0D` (graphite) |
| `bgLight` | `#EEF3FB` (paper) |
| `c10` (primary, links, active tab) | `#1E3A8A` (brand) |
| `c30` (hover blocks, row tint) | open question: `#22D3EE` (accent) or a calmer light blue |

Keep the preset id `aegis`: ids are stored in each browser. The CSS defaults in `src/styles.css` must match the preset so the page is right with no JS.

## Typography

| Family | Weights | Role |
| --- | --- | --- |
| Space Grotesk | 500 to 700 | wordmark, display and headline, large numbers |
| Inter | 400 to 600 | all interface text, forms, body |
| JetBrains Mono | 400 to 700 | code, ids, tokens, `client_id`, eyebrows; all text in the `cgit` style |

- All three are on Google Fonts under the SIL Open Font License.
- The IdP pages may keep the system font stack for speed; the wordmark is an SVG, so it never needs the font.
- Eyebrows (small labels above a heading) are JetBrains Mono, uppercase, +8% tracking, muted color.
- Numbers in tables and counters use tabular figures (`font-variant-numeric: tabular-nums`).

## Layout

- 4 px base unit; spacing steps in the front matter.
- IdP pages: one centered card, `min(100%, 400px)` wide, the light or dark logo above it. After the sign-in, a card starts with a 48 px tile (icon, picture or letter) and, beside it, a title and a text of one line each. Choices are one small card each (tile, name, one line). Each way to confirm has one main action, and one link below the card, "Usar outro método", which leads back to the choice. The account ("Conectado como") sits at the bottom of the window. **End screens** (signed out, a link or an invitation that is not valid, an unknown application) have nothing to fill in or choose, so they have no card and no icon: the logo, a short line, a title, one sentence and at most one plain link. An error shows by its field, not in a toast.
- Console: a sidebar plus content (see `docs/superpowers/specs/2026-12-14-console-layout-design.md`); content uses the full width (settings pages: see "Settings group"); tables scroll horizontally inside their own box on narrow screens.
- Gaps in a group are equal, or the gap between groups is at least 4 times the gap inside them (the 6-digit code: 6 px and 24 px). A small difference looks like a mistake.
- Spacing is semantic: things that belong together sit closer. A title and its description: 4 px. A section header and its content: 16 px. Sections: 40 px. A create or edit action sits on its section title row, never on its own line above the content.
- Touch targets are at least 40 px tall (44 px on the IdP pages at phone width).

## Elevation and depth

Flat by default. Depth comes from surface color steps (`background` → `surface` → `surface-2`) and a 1 px border, not from shadows. The steps must be easy to see: a border that is almost the color of its surface looks uneven on many monitors (the top edge fades, the lines in a list seem to have different widths), even when every line is exactly 1 px. The only shadows: a 1 px hairline under the IdP card (`0 1px 2px #0000000d`) and popovers/dialogs (`0 8px 24px #0000002e`). No gradients, no glow.

## Motion and loading

Things appear; they do not pop. Motion is short and quiet, and only tells what changed.

- **Enter**: fade in plus 4 px of upward travel, 180 ms, `cubic-bezier(0.2, 0, 0, 1)` (`.animate-enter` in the console). Used on every page change, on every table, and on content that replaces a skeleton.
- **Pages**: the blocks of a page (header, cards, sections) follow each other in, 40 ms apart, the first 7 only.
- **Lists**: the first 12 rows of a table follow each other in, 18 ms apart. Never more: a long cascade feels slow.
- **Names**: our keyframes are `aegis-enter`, never `enter`: tw-animate-css (shadcn) ships its own `enter`, which would win and move nothing.
- **Hover and state**: color only, 100 ms (`transition-colors duration-100`). No movement, no scaling on hover.
- **Overlays** (menus, selects, popovers, dialogs, sheets, toasts): the library's open and close animations; nothing extra.
- **Loading**: a skeleton in the shape of what is coming (a table, a page header with a card, a few lines), never a "Carregando..." text alone. The skeleton waits 150 ms before it shows, so a fast answer never flashes it; screen readers still hear "Carregando ...". A button that sends a request shows a spinner and is disabled while it runs.
- **Off**: `prefers-reduced-motion` and the `cgit` style turn every animation off (the cgit loading spinner is the one exception: a still spinner reads as frozen).
- **New screens** follow the same rules: no element appears without the enter animation, and no data area waits without a skeleton.

## Shapes

- Corners: inputs and buttons `md` (8 px), cards `lg` (12 px), dialogs `xl` (16 px), badges and avatars `full`.
- The shield is the only angular-curved shape. Do not echo it in UI chrome (no shield-shaped buttons or cards).
- `cgit` style: every corner is 0.

## Components

- **Primary button**: brand fill, white text. One per view. Disabled while its request runs.
- **Secondary button**: transparent, 1 px border, foreground text.
- **Danger button**: solid, `danger-solid-dark` / `danger-solid-light`, white text. Deleting asks the user to type the name.
- **Input**: surface fill, 1 px border; focus = border in ring color plus a 3 px ring at 20% opacity. Every text input has a `maxLength` equal to its zod `.max()` (see `CLAUDE.md`).
- **Card** (`components/ui/card.tsx`, after the shadcn Card): surface fill, 1 px border, `lg` corners, 16 px padding. A line under the title and between rows, edge to edge; a row shows a `surface-2` block on hover. Never build a card by hand: use `Card`, or `cardClass` for a surface with its own layout.
- **Settings group** (`components/settings.tsx`): for options a person changes, not for data (tables, metrics). The title and description stay outside the box, on the same left edge as the row text; the pages of "Conta" (profile, security, appearance) are one centered column, two thirds of the content area from 1024 px (the whole width below), never wider than 1600 px, the same on all of them (`accountColumn`, `SettingsPage`); inside a tab of another page, the rows have the same width on the left. The line between rows is inset 16 px. A row has a hover only when the whole row opens something: a `surface-2` block from edge to edge, and the lines above and below it go away. Otherwise its button, select or switch sits on the right. The state is a dot and a text.
- **Badge**: pill, tinted background of its status color, text in the status color. The dot means a state (Ativo, Suspenso); a label that is not a state (an event: Criado, Excluído) has no dot (`dot={false}`).
- **Technical names**: where people trace things (the audit), show the keys as recorded (`auth.login`, `orgRole`) in monospace; translate only the grouping (the kind of resource).
- **Locked control**: a control the person may not use is hidden when it is an action (a button, a menu item) and shown disabled when it shows a state (a switch, a value), with a padlock whose tooltip names the missing permission ("Você não tem a permissão de mudar papéis (members.roles:manage)."), never a role: roles grant permissions and can change. Never disable without saying why.
- **Main page header** (`PageHeader`): every main page has a title and a one-line description under it. The page's actions ("+ Novo …", "Exportar") sit on the right, aligned with the top of the title, in the small button size: an action never outweighs the title. The exception is Perfil: the page is the person's badge, and the name on it is the title.
- **Detail page**: a header band (avatar, name, status, actions) with tabs on its bottom line (`PageBand`, `bandTab`); each tab has a count when it lists things.
- **Search**: `/` focuses the search on any screen that shows exactly one (each tab counts on its own, since hidden tabs are not on the page).
- **Focus ring after a click**: never. `<html data-modality>` tracks the last input (pointer or keyboard); after pointer use no focus ring is drawn anywhere, whatever a component does with focus.
- **Focus**: always visible on keyboard focus (`:focus-visible`), ring color per scheme. Never remove an outline without replacing it.

### The `cgit` style

The console's second look keeps the palette and changes the shape: all text in JetBrains Mono, square corners, no animation or transition, zebra tables. Hover is a block in the `c30` color with dark, underlined text; primary and danger only underline. Badges become `[text]` in their status color; the help button becomes `[?]`. Details are in the console layout spec.

## Do's and don'ts

Do:

- Leave clear space around the logo of at least half the shield height.
- Use the light logo on light backgrounds, the dark logo on dark, the white logo on photos or brand areas.
- Keep the minimum sizes: shield 16 px, horizontal logo 24 px tall.
- Prefer SVG; PNG only where SVG is not accepted.

Don't:

- Put cyan on a light background.
- Stretch, rotate or recolor the mark outside the variants above, change the wordmark font or drop its dot.
- Add shadows, gradients or outlines to the mark.
- Use the Δ alone, without the shield, as the logo.
- Use emoji as icons; use lucide icons (console) or inline stroke SVG (IdP).
