# CLAUDE.md

Read this before changing anything here. This repo is public, so it only says what the site needs.

## What this is

1. Amil's engineering portfolio, a static site on GitHub Pages. No build step: a merge to `main` is live in
   about a minute.
2. It is also the front end of his texting assistant ("Assistant"): `assistant.html` (project page and
   view-only dashboard), `panel.html` (the control panel) and `phone.html` (the phone app).
3. Those pages hold no data and no keys. After the login (`assistant-login.js`) they fetch everything from the
   bot, which lives in the private repo `Amil-3d/assistant-bot`.
4. The bot has two hosts: the home server (`https://matebook.tail0e9189.ts.net`, the live one) and Render
   (`https://nia-bot-uvyk.onrender.com`, a suspended fallback). Only one answers at a time. `HOSTS` in
   `assistant-login.js` and `assistant.js` lists both, MateBook first; the pages remember the one that
   answered and try the other when it doesn't.

For how the bot, the home server, deploys, failover and the local models work, read
`docs/infrastructure.md` in `Amil-3d/assistant-bot` (private; agents with access to that repo should read it
before touching panel features). The README here explains every page and file.

## How the panel talks to the bot

- Reads: `GET /panel/<view>` and `/dash/public`, `/dash/private` on the bot, behind `login.py` there.
- Every button: `Panel.press()` → `POST /panel/do/<name>`, so the bot logs every press. Never call the bot any
  other way.
- A new panel feature is usually two PRs: the route or button in the bot repo, the page here.
- Everything from the bot is put on the page as text (`textContent`), never as HTML.

## Rules

- **No keys, phone numbers, email addresses, private links or personal data** in this repo, ever.
- **Content-Security-Policy:** every page's `<meta>` CSP lists both bot hosts in `connect-src` (and
  `frame-src` on the panel and phone). Adding or changing a bot host means changing `HOSTS` and every CSP line
  together. Only Amil merges a CSP change.
- **Merges:** Amil merges PRs himself unless he said otherwise for that PR. The one exception: the bot itself
  may squash merge a panel-only PR on his texted yes (`site_change.py` in the bot repo). It refuses anything
  that removes a file or touches the CSP line.
- **Check every edited `.js` file parses** before opening a PR (`node --check file.js`). One stray quote once
  blanked the whole panel.
- **Look:** follow `docs/design-tokens.md` (green on black, no gradients, glow or all-caps labels);
  `docs/ui-review.md` is the last review. Phone first for `phone.html`, desk first for `panel.html`.
- Workbooks run only in the bot's sealed frame, never inside a panel page.
- Keep the README's file list up to date in the same PR when you add or rename a file.
