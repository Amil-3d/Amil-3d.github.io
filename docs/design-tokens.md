# Design tokens

The brand: **blueprint on black, with circuit-board details** (Dec 2026). Written down so the panel, the phone
page and the study workbooks match the portfolio. The source of truth is the top of `portfolio.css`. If you change
a value there, change it here too.

The look in one line: a board drawing on black. True black, faint perfboard dots, thin rules, small radii,
sentence-case labels, mono only for numbers, and one green. The green is his and never changes:
`#2fd968` on black, `#007a31` on white, `#00c24a` in the logo's dot.

The logo is the "a." with his name beside it, mainly on black: white letter, green dot. The curved cut in the "a" is
a gap that shows the background, never a colour. Leave the cut out below about 24 px.

What it avoids, because readers (and the review in `docs/ui-review.md`) call these out as template tells: all-caps
mono labels, "— " in front of labels, arrows on buttons, a single coloured word in a headline, fade-ups on every
block, glow, gradients and shadows.

## Colors

Dark is the default. Light is a choice.

| Token | Role | Dark (default) | Light |
|---|---|---|---|
| `--bg` | Page background | `#000000` | `#f7f8fa` |
| `--surface` | Cards, inputs | `#0c0e0d` | `#ffffff` |
| `--surface-2` | Hover fill | `#131614` | `#eef0f3` |
| `--text` | Body text and headings | `#ecede8` | `#14161a` |
| `--muted` | Labels, secondary text, captions | `#9a9f99` | `#5d636d` |
| `--accent` | Main button, links, active nav, numbers, focus ring, the trace | `#2fd968` | `#007a31` |
| `--danger` | Errors, destructive buttons | `#ff7a45` | `#c2410c` |

Supporting colors:

| Token | Role | Dark | Light |
|---|---|---|---|
| `--line` | Rules: the sheet frame, section dividers, button borders | `#3a403c` | `#c9cdd4` |
| `--control` | Outlines of buttons, filters and slideshow bars on the public pages | `#666b67` | `#868c95` |
| `--hair` | Faint rules between rows | `#1f2321` | `#e1e4e9` |
| `--accent-soft` | Tinted background behind accent content | `#0d2617` | `#e3f1e6` |
| `--on-accent` | Text on a solid green fill | `#03140a` | `#ffffff` |
| `--on-bad` | Text on a solid orange fill (phone app; `--p-on-bad` in the panel) | `#000000` | `#ffffff` |
| `--grid` | Perfboard dots, 24 px apart | `rgba(236,237,232,.11)` | `rgba(20,22,26,.14)` |
| `--trace` | The hero's board trace | `rgba(47,217,104,.55)` | `rgba(0,122,49,.45)` |

Contrast against `--bg`:

| Color | Dark | Light |
|---|---|---|
| text | 17.8:1 | 17.0:1 |
| muted | 7.8:1 | 5.7:1 |
| accent | 11.2:1 | 5.2:1 |
| danger | 8.1:1 | 4.9:1 |
| on-accent on accent | 10.1:1 | 5.5:1 |
| on-bad on danger | 8.1:1 | 5.2:1 |

Every pair passes WCAG AA for small text.

Main button: solid `--accent` with `--on-accent` text; on hover it brightens a little. Other buttons: transparent
with a `--control` border; on hover the fill becomes `--surface-2`. Colour change only: no wipe, no lift, no arrow.

## Light and dark

The page is black unless he picked light. The theme button (a half-filled circle icon) saves the choice in
`localStorage` under the key `theme`, with the value `light` or `dark`. The panel, the phone page and the
workbook frame read the same key, so one choice carries across the whole site. The system setting is not used.

```css
:root{ /* dark values */ }
:root[data-theme="light"]{ /* light values */ }
```

## Fonts

| Token | Family | Used for |
|---|---|---|
| `--sans` | Space Grotesk 400/500/600/700, then system-ui | Body, headings, labels, buttons, nav |
| `--mono` | JetBrains Mono 400/500/600, then ui-monospace | Numbers only: key facts, counts, times, course codes, code |

Google Fonts link:
`https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@400;500;600;700&display=swap`

Type scale: six steps, as variables at the top of `portfolio.css`.

| Token | Size | Used for |
|---|---|---|
| `--fs-1` | 13px | Labels (`.m`, sentence case, in `--muted` or `--accent`), captions, key-fact labels |
| `--fs-2` | 16px | Body (line-height 1.6) |
| `--fs-3` | 18px | Lede, About text, project brief |
| `--fs-4` | 21px | Card and row titles, contact values, previous/next |
| `--fs-5` | clamp(26px, 2.6vw, 34px) | Section headings (`.sh`), key-fact values, the home closing line |
| `--fs-6` | clamp(38px, 4.6vw, 60px) | h1 on every page |

Title-block labels are 12px over a 14px/600 value, and buttons are sans 15px/600. Headings are weight 600,
letter-spacing -.015em to -.04em (tighter as they get larger), one colour.

## Radius

| Token | Value | Used for |
|---|---|---|
| `--radius` | `8px` | Cards, photos, thumbnails, the carousel |
| `--radius-sm` | `6px` | Buttons, inputs, the theme button |

Filter chips and status pills are fully round. Cards take `--radius`. There are no shadows: depth comes
from 1px rules, `--line` for card edges and major dividers and `--hair` between rows.

## Spacing

A 4px base:

| Token | Value |
|---|---|
| `--s1` | 4px |
| `--s2` | 8px |
| `--s3` | 12px |
| `--s4` | 16px |
| `--s5` | 24px |
| `--s6` | 32px |
| `--s7` | 48px |
| `--s8` | 64px |

Layout:

- Every page uses the phone app's shell (Dec 16): a sticky title bar across the top, and the sections as tabs,
  an icon over a word. Under 700px the tabs sit along the bottom (60px plus the home bar); from 700px they are a
  78px rail down the left with the active tab marked by a 3px `--accent` bar. The content is a column of cards,
  at most 1180px wide on the portfolio, with 14px gaps.
- Desktop uses the width: the home project index is two columns of cards (photo left) from 1000px, the project
  page keeps its gallery beside the notes, About sets its skills in two columns.
- Tab icons are 24px line drawings (stroke 1.8, square caps) used as CSS masks so they take the text colour. The
  panel's icons are files in `icons/`, because its Content-Security-Policy blocks `data:` images.
- Panels use 28 to 40px padding on desktop and 16 to 24px on phones.
- Gutters inside lists are 16px, and gaps between columns are 20px.

## Pieces worth copying

- **Board trace (the one signature):** on the home hero, a 2px `--trace` line runs down the left from the
  eyebrow to the buttons with 45 degree jogs, a ring via at the headline and solid pads at both ends. It draws
  once on load (1.6s on `--ease`) and is static under reduced motion. Drawn by `trace()` in `portfolio.js`;
  hidden at 620px and under.
- **Test-point pads:** a section heading (`.sh`) starts with a 9px `--accent` ring, like a pad on a board.
- **Perfboard background:** a 1px `--grid` dot every 24px, offset 12px.
- **Title bar:** the name (or the panel area's name) in 24px/600, with the discipline and school as quiet text on
  the right from 900px. It sticks to the top. The panel's views sit under it as round chips, filled when open.
- **Index card:** a rounded thumbnail, a green mono number, a title, muted text and one mono fact under a hair
  rule. On phones it becomes a row: thumbnail beside the title, text under it.
- **Spec table:** a muted label column about 96px wide, values on the right, `--hair` rules between rows.
- **Key facts strip:** bordered cells under a page header, each one value in mono `--fs-5`/600 in `--accent`
  over a `--fs-1` `--muted` label.
- **Filter chips:** sans 14px round buttons with a `--hair` border; the active one is a `--text` fill.
- **Focus:** a 2px `--accent` outline with a 2px offset.
- **Motion:** about .15s for colour hovers. The featured photos and each project's gallery sit on a looping ring
  you can drag (it moves on by itself every 6 seconds on the home page), and a crosshair with an X/Y readout follows
  the mouse over the featured photo. motion.js adds the tap dip on buttons, filter chips and project cards, and the
  project cards rise in when the list draws. Nothing rises in on scroll, and the theme switches instantly. Everything
  that moves stops under `prefers-reduced-motion`.



## Where it is used

- The portfolio pages: `portfolio.css`.
- The Assistant page (`assistant.html`): `portfolio.css` plus `assistant.css`, in the same shell, with its sections as cards.
- The control panel: the first block of `panel.css` holds the same values under `--p-` names
  (`--p-bg`, `--p-surface`, `--p-line` is hair, `--p-rule` and `--p-line-strong` are line, `--p-ink-3` is muted).
- The phone page: the first block of `phone.css`. `pulse.css` reads either set.
- The study workbooks: `look.css` in the study kit (data repo) carries the same values with light under
  `[data-theme="light"]`.

## The panel and the phone app: style.css (Dec 25)

`style.css` loads last on `panel.html` and `phone.html` and wins over the other stylesheets. The portfolio does not
load it. Use these values in a new screen instead of a new color, size or timing.

| Value | What it is for |
|---|---|
| `--s1` to `--s7` | Spacing: 4, 8, 12, 16, 24, 32, 48px |
| `--p-fs-1` to `--p-fs-6` | Panel type in Clean: 12, 13, 14, 16, 22, 32px. The app keeps `--fs-xs` to `--fs-2xl`. Tab names on a phone are 11px, the smallest text allowed |
| `--p-radius`, `--p-radius-small`, `--round` | Cards; fields and boxes inside a card; buttons, chips and pills |
| `--p-surface`, `--p-surface-2` | A card; a pressed or raised fill |
| `--fill`, `--fill-soft` | A quiet button, chip or pill; a box inside a card. Both are mixed from the text color, so they show on any surface |
| `--control` | The outline of a field, checkbox or switch, 3:1 or better |
| `--warn`, `--p-bad`, `--p-accent` | Soon; a problem; on, go or good |
| `--t-fast`, `--t-base`, `--t-slow` | .12s for color and presses; .2s for menus and notes; .3s for sheets and pages |
| `--ease-out`, `--ease-in`, `--ease-spring` | Arriving; leaving; knobs, checks and the tab pill only |

- Every text color is 4.5:1 or better on the page, on a card and on a raised fill, in all four themes. In light, the
  problem color is `#b93c0a` and the warning color is `#8a5300`; the portfolio keeps its own.
- In Clean a card is a filled surface with no outline and no colored stripe. Board keeps its thin lines and stripes.
- A deadline is red under 6 hours and amber under a day, on Home and in the Now view alike.
- Motion moves only transform, scale, opacity and clip-path (a meter's fill also changes width). The status dot's
  ring moves only while the assistant is working or something is wrong. Under reduced motion nothing moves.

## Print

Under `@media print` the tokens switch to black on white, and the nav, buttons, filters and thumbnails are hidden,
so a project page prints as one clean sheet.

## The Clean look (Dec 16)

A second look over the same layout, picked in the phone app's More menu (Look), the panel's Look button in the
tools, the portfolio footer, or a link with `?look=clean` (`?look=board` goes back). `look.js` keeps it in
localStorage as `look` and sets `data-look="clean"` on `<html>` before the page draws; `look.css`, loaded last on
every page, holds all of it behind that attribute. It changes only the surface: flat black or white, no
perfboard dots or board trace, borderless cards (a faint edge in light), the device's system font everywhere
(numbers too, with tabular figures), bigger bold titles and numbers, round buttons, and the active tab in
`--accent` with no bar. Same green, same tabs, same features.

### Clean is the default, and its third color (Dec 16)
- Clean is now the look a new visit gets. Board is still one press away (footer, More in the phone app, the Look button in the panel, Settings > Switches) and is remembered once picked.
- Clean is green, black and white. A third color, magenta (green's complement, `#e05bc4`, `#a3218c` in light), can be switched on or off: Third color under More in the phone app, Settings > Switches in the panel, "Magenta on/off" in the portfolio footer. Warnings keep their yellow and problems their red either way. Kept as localStorage `third` (on unless switched off); `?third=off` in a link works too.
- Green keeps the main jobs: the main button, the open tab, links, money going up. Magenta is kept to two touches on purpose: the chip, sub tab or filter that's on (a soft tint with magenta text and edge), and a faint wash on the top card. Tokens: `--accent-2`, `--accent-2-soft`, `--accent-2-line`.
