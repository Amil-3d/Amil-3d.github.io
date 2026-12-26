# Amil Dhookie — engineering portfolio

Static site, hosted on GitHub Pages at <https://amil-3d.github.io>

It is a project portfolio: a home page with a featured-project figure and the project index, one page per project, plus About and Contact pages.

## Adding or editing a project

1. Open <https://amil-3d.github.io/editor.html>
2. Add/edit/reorder projects, click **Generate JSON**, then **Copy**
3. Open `projects.json` in this repo on github.com, click the pencil, select all, paste, **Commit changes**

The site updates about a minute after the commit.

## Adding photos

1. Open `img/` in this repo on github.com and go into the project's subfolder (or create one)
2. **Add file → Upload files**, drag the photos in, commit
3. In the editor, add a line per photo to that project's **Photos** box:
   `img/your-folder/your-photo.jpg | what the photo shows`

The first photo is the project's thumbnail in the index and the first photo on its project page; the rest
become thumbnails under it. Clicking a photo on the project page opens a full-size viewer with arrow-key
navigation. Keep photos under ~1 MB each; landscape crops best.

## Adding a video

Put the `.mp4` and a poster frame in `video/`, then fill the three video fields in the editor
(file, poster, label). The video is the second slide on that project's page and plays inline. Keep videos web-sized — 1280 px long edge, faststart enabled.

## Adding a 3D model

1. In Fusion, export the part as STEP, STL or 3MF (a Bambu Studio project file works too)
2. Open `models/` in this repo on github.com, **Add file → Upload files**, drag it in, commit
3. About a minute later it is on <https://amil-3d.github.io/models.html>, titled after its file name

GitHub takes files up to 25 MB this way. STL and 3MF open fastest; STEP keeps the parts' colours but needs about 3 MB more
the first time. The page has no download button, but the repo is
public, so anyone can get a file from it. Only upload what may be shared.

Two extras, both optional:

- `models/models.json` gives a file a title, a line of text and its place in the order:
  `{ "file": "part.step", "title": "Wing rib", "about": "What it is." }`. Add `"up": "y"` if it lies on its side.
- To show a model on a project's page, list it in that project's **3D models** box in the editor:
  `models/part.step | what it is`. The page gets a "See it in 3D" button.

The three `sample-` files are made up. They only show while there is no real model, and can be deleted.

## Card options

- **Featured** — the project's first photo joins the figure at the top of the home page (it slides along a
  ring you can drag, moves on every 6 seconds, pauses on hover, and has previous, pause and next buttons). Three to five of these reads well.
- Each project's page lives at `project.html?p=<title in lowercase, dashes for spaces>`, so renaming a project changes its address.

## Files

- `CLAUDE.md` — read first if you are a coding agent: how the pages reach the bot and the rules
- `index.html` — home page: intro, featured figure, project index (cards on desktop, rows on phones)
- `project.html` — one page per project (photos, video, notes, skills), picked by `?p=`
- `about.html` — About page (intro and skills)
- `contact.html` — Contact page (email, phone, LinkedIn, GitHub)
- `portfolio.css`, `portfolio.js` — styling (tokens and the six-step type scale at the top) and scripts for the
  portfolio pages above, plus `privacy.html` and `404.html`
- `pages.css`, `pages.js`: what the About, Contact and Assistant pages add on top: the photo viewer, Copy buttons and
  the example chat.
- `sitemap.xml`, `robots.txt`: for search engines. A new project needs its line in `sitemap.xml`.
- `assistant.html`, `assistant.css`, `assistant.js` — the Assistant project page and its private dashboard. They hold no data: the page fetches it from the bot, and the private part only after a password
- `privacy.html` — the Assistant's privacy policy, in the same phone-app shell as the rest
- `favicon.svg`, `favicon.png` — his logo, the "a.", as the tab icon, without the curved cut (it blurs that small);
  `apple-touch-icon.png` and `icons/app-*.png` have the cut. The page headers carry the logo with his name as inline SVG
- `models.html`, `models.js` — the 3D models page: every STEP, STL and 3MF in `models/`, read from GitHub's folder listing
  (`models/models.json` is the fallback, and holds titles and order). `?m=<file name>` opens one
- `motor.html`, `motor.js`, `motor.css` — the motor lab: design a brushless motor and watch torque, speed and heat. The design is
  kept in the address after `#`. `motor-model.js` is the math and the real motors it is compared with, `motor-parts.js` makes the
  solids and writes STEP, 3MF and DXF, `motor-view.js` is the 3D. After changing the math or the shapes run `node motor-check.mjs`
- `cad-viewer.js`, `cad-viewer.css` — the 3D viewer, also used by `project.html`: turn, zoom, set views, edges, a cut through
  the part, full screen. `cad-worker.js` reads STEP and 3MF, and finds the edges, off the main thread
- `vendor/three` (three.js 0.188.0, MIT) is a bundle of only the parts the viewer imports, made with esbuild (`--bundle --minify
  --format=esm`) from the names at the end of the file; `vendor/occt` (occt-import-js 0.0.23, LGPL 2.1, OpenCascade for STEP)
  and `vendor/fflate` (0.8.4, MIT, unzips 3MF) are copied in unchanged. Licenses are beside them
- `projects.json` — project content, the only file you normally edit
- `editor.html` — form UI that writes `projects.json` for you
- `img/` — project photos, one subfolder per project
- `img/small/`: small WebP copies (`<photo name>-480.webp` and `-1200.webp`) that cards and slideshows load. A photo without
  copies still shows, only slower. `img/about/*-tile.webp` are the About page's crops; the originals open from them.
- `video/` — project videos and their poster frames

## Custom domain, later

Nothing here is tied to `amil-3d.github.io`. To move to a domain you own: buy it, point four A records
and four AAAA records at GitHub's Pages IPs, then enter the domain under Settings → Pages → Custom domain.
No changes to any file in this repo.

## Assistant dashboard and control panel

`assistant.html` is the public project page with the view-only private dashboard. `panel.html` is the control
panel. Both hold no data, no keys and nothing private: after the login they ask the bot for everything.

`panel.html` is made for a desk first (1280 to 1920px): a rail on the left with eight areas, and each area's views as
tabs under a page header that stays at the top. A button's result shows in that header. Cards sit in columns up to
1280px wide, 1840px on a large monitor (Notes and the Ideas board use the whole window). On a phone the rail becomes a
bar across the top.

From 1200px (Dec 24, `panel-desk.js`) the rail is a wide sidebar: search, favorites (the star by a view's title), and the
areas with the open area's views under its name. It folds back to the narrow rail. The chat can sit down the right side of
any page (docked by itself from 2000px until he picks). Ctrl K or `/` finds a view, opens a homelab app, adds a to-do
or asks the assistant; `?` lists the other keys
(J and K walk the rows, X ticks or opens one, G goes to the top). Favorites, the fold and the dock are kept in that browser.

| Area | Views (address after `#`) |
| --- | --- |
| Now | the Now view (`now`) |
| Today | Day: tracker and to-dos (`assistant/today`), Chat (`assistant/chat`: Claude or Local, which names the machine answering: the desktop, else the Mac; one photo per message, past chats beside it; also on the phone under More). The morning report is only texted; the old `#assistant/morning` opens Day. |
| Inbox | Waiting on you (`assistant/waiting`), Long jobs (`assistant/jobs`: the form only when the Claude app task is connected, otherwise "Not connected."). Its count is the drafts waiting on a yes. |
| Productivity | Schedule (`study/plan`), Internships (`internships`), Library, Pinned, Archive (`study/...`), Notes (`notes`). The area's id is still `study`, so old addresses work |
| Money | Budget (`budget`), Assistant spend (`inside/spend`) |
| Ideas & files | Ideas (`ideas`), Files (`misc`) |
| Homelab | Overview (`apps`: what is up, what is down and since when, the apps and their links, which open only with Tailscale on), then the Local AI lab: AI now, Live run, History (`lab/...`), Chat (`qchat`, Hermes; also in the phone app under Homelab), Mac (`mac`) |
| Settings | Switches (`assistant/switches`), Check-ins (`inside/why`), Logins (`inside/logins`), Memory, Recipes, Skills (`brain/...`), Log (`log`), System (`system`) |

Older addresses still land on the same view: `#assistant` opens Day, `#inside` Check-ins, `#brain` Memory,
`#study/cards` Pinned, and an area's name (`#money`) its last open view.

- `phone.html`, `phone.css`, `phone.js` (and `phone.webmanifest`) are the panel made for his phone: five tabs and More
  at the bottom (Home, Day, Productivity, Money, Homelab, More). Homelab holds the overview, Tailscale devices and the Local AI
  views. Notes, flashcards, scratch paper and Internships are rows in Productivity.
  - **More** slides up over the page he is on (`moreSheet()`): eight shortcuts at thumb height (Chat, Mail, New idea,
    Now, Notes, Flashcards, Scratch, Internships), Pause and switches, the parts only the full panel has, and the
    settings of this phone. `#more` is the same list as a page. Views that belong to the full panel open with
    `panel.html?app#...`, so the app's bar stays at the bottom.
  - **Back** goes to the page he came from, at the height he left it (`place()` and `goBack()`). A tap on the open tab
    scrolls to the top, and a second one reads the page again.
  - **Home** fits one screen with no scrolling (Dec 17; new layout Dec 24): chips for what needs him (drafts, tracker
    gaps, follow-ups), the next thing due, the newsletter's headlines, the tracker now with a Fill button that docks the
    slot picker, the to-dos, tiles for money, internships and the workbook to go on with, and a bar over the tabs
    (Message Claude, Mail, New idea). What the assistant is doing sits beside the date and opens the full Now view.
    `fit()` takes to-do rows, then the tiles, then the headlines off until nothing scrolls.
  - Same login, same routes and the same buttons as the panel, so every tap is in the log.
  - Type is six sizes (`--fs-xs` to `--fs-2xl` in `phone.css`). In Safari, Share → Add to Home Screen opens it full
    screen like an app.
- `phone-push.js` is More, Notifications on the phone app: turns this phone's notifications on and off, sends a test and
  picks what notifies (`GET /panel/push`, the `push_*` buttons; the bot decides what is sent). `assistant-sw.js` is the
  site's one service worker: it shows what the bot sends and opens the page on a tap, and opens both pages from the files it keeps (below). Its scope
  stays `./`, or phones lose their subscription. iOS allows notifications only in the Home Screen app.
- On wider phones the phone page uses the width (all in one block at the end of `phone.css`, by width only).
  450px and up (the iPhone Duo closed, about 466 x 678): shorter bars and four keys a row in the slot picker. 600px and
  up: Home, Day, Study, Mail, More and Money lay their cards out in two columns. 700px and up (the Duo open, about
  890 x 626): the tabs move to a rail on the left so the short screen keeps its height. Phones 440px wide or less look
  as before.
- `pulse.js` and `pulse.css` are the Now view, shared by both pages: the next deadline counting down, everything
  due on Canvas in the next 10 days (red under 6 hours, amber under a day, green after, grey once checked off),
  finals, what the assistant is doing (jobs, the next check-in look and why the last one texted or stayed quiet),
  the newest texts, today's slot and to-dos, quick actions (ask the chat, add a to-do, snooze check-ins), and
  Run now, a button for each recipe (`GET /panel/recipes`; a second tap or a hold runs it). On the panel it opens
  with a strip of counts that lead to their views, then two columns, or three where there is room.
  It reads `/panel/pulse` and `/panel/today`; every button goes through `/panel/do/<name>` like the rest.
  `panel-now.js` makes it the panel's first section; on the phone it sits at the top of Home. It also holds the
  light/dark circle wipe. Motion stops under reduced motion and Save-Data.
- `offline.js` makes the phone app and the panel work with no signal. It keeps the last answers to a short list of
  reads on the device (`KEEP`, and `ON_PHONE` only on a phone), a week at most, wiped on sign out, and holds to-do,
  tracker, idea and flashcard changes until they can be sent. `assistant-sw.js`, the site's one service worker, keeps
  each page's files as one whole set and opens the page from it at once, then looks for a new version, which shows at the
  next opening or on the reload button. New files are picked up by themselves.
- `steady.js` and `steady.css` handle bad signal for the phone app and the panel: reads are tried again, a press goes
  again under the same id so the bot does it once (`once.py` there), what he was typing is kept on the device until it
  is sent, and one bar says what is wrong. Signing out wipes what was kept.
- `panel-cache.js` makes the panel and the phone app quick on a slow line. It keeps the bot's last answers in memory
  (never on the device, ten minutes at most, forgotten after every button press), so a tab opens on them at once and
  updates itself when the new answer lands. Right after the app is opened it uses the answers `offline.js` kept on the
  device the same way, when they are under 12 hours old. It also loads the big parts few visits open (scratch paper, notebooks,
  flashcards) after the first page is up: a page that uses one calls `PanelCache.need('scratch' | 'notes' | 'cards')`
  first. New reads are fetched every time unless they are added to `KEEP` there.
- `assistant-login.js` is the one login for both pages: the password, then on a new device a code the bot texts.
- `panel.css` is the panel's main stylesheet. To reskin the panel, change the values at the top of that file: colors,
  the six type sizes (`--p-fs-1` to `--p-fs-6`, 11 to 26px), radii and the rail and page widths.
  `scratch.css` (scratch paper) and `notes.css` (Notes) are shared with the phone page and read the same `--p-*`
  values; `phone.css` sets those to the phone's colors.
- `panel.js` is the shell: the rail, the page header and `AREAS`, the list of which view sits in which area. A section
  is added with `Panel.section({ id, render })` and reads its own view from the address; every button goes through
  `Panel.press()`, so the bot logs it. `Panel.twice()` (a second tap within 4 seconds) and `Panel.toggle()` are shared.
- `panel-desk.js`, `panel-desk.css`: the wide sidebar, search (Ctrl K), keyboard shortcuts, the docked chat (the same
  `PanelExtras.chat` as Today, Chat) and the large monitor layouts. It follows the shell through the `panel:view` and
  `panel:out` events and `Panel.views()`, `Panel.view()` and `Panel.go()`. Off when the phone app opens the panel (`?app`).
- `panel-inside.js`: Check-ins (what each heartbeat run saw and why it texted or stayed quiet) and Logins (Canvas,
  Outlook, Google, with a way to fix each) under Settings, and Assistant spend (today, credits left, the caps) under Money.
- `panel-brain.js`: Memory (fix or delete a line, undo, put a file back from a daily copy), Recipes (on or off, edit,
  run now, delete) and Skills (add, edit or delete how-tos and email style notes), all under Settings.
- `panel-daily.js`: Day (tracker row and to-dos) and Chat under Today, Waiting on you (drafts) and Long jobs (in the
  Claude app) under Inbox, and Switches (Pause Everything, check-ins, time zone, the inbox watch) under Settings. It has no
  styles of its own.
- `panel-scratch.js` is scratch paper beside an open workbook (the Scratch button in its top bar): side by side when the
  screen is wider than tall, one above the other when taller (the iPhone Duo held upright), with a line between them to
  drag. Pen and highlighter (four colors, three sizes, pressure and speed change the width), eraser (only where you rub,
  or whole lines), lasso (move, resize, copy, delete), hold at the end of a stroke to snap a line, circle, oval, box or
  triangle. A sheet with no edges: pinch to zoom, two fingers to move, two-finger tap undoes and three-finger tap redoes
  (hold to keep going). With a pencil, fingers only move the paper and a resting palm is ignored. More menu: blank, dot,
  grid or lined paper, lock the zoom, fit to screen, save as a picture, clear (undoable). Kept on that device only (localStorage, one
  key per workbook), never sent to the bot.
- `scratch-tools.js` is two tools for scratch paper, on the phone app only (phone.html loads it and asks for them; the
  full panel's scratch paper has neither). A scientific calculator, on scratch paper on its own and beside a workbook:
  it sits at the bottom of the scratch pane, five keys across on a narrow phone and ten from 430px. It works like the
  TI-30XS he uses in class, in the site's own look: the sums so far stay on the screen with their answers on the right
  (tap one to bring it back), fractions typed with n/d stay exact and are drawn stacked, f↔d switches the last answer
  between a decimal, a fraction and a mixed number, ◀ ▶ move a cursor to fix the middle of a sum, mode sets degrees,
  radians or grads, normal, scientific or engineering answers and 0 to 9 decimal places, sto→ keeps an answer in one of
  seven variables, prb gives nPr, nCr and n!, and 2nd shows the second set (inverse trig, e^x, 10^x, roots, mixed
  numbers, %, e, ans). It works each sum out itself from the keys (no eval), and the answer shows dimmed as you type.
  Not in it: the table, the data and statistics lists, and the hyperbolic and angle-conversion menus. A periodic table,
  on scratch paper on its own only: the study kit's table (same masses and electronegativities), atomic number, symbol
  and molar mass in each cell, tap one for the rest. The table's button can be switched off on the phone's More tab.
  The calculator's settings, variables and last 12 sums, and that switch, are kept on the device only. Styles are at
  the end of `scratch.css`.
- `panel-zoom.js` keeps the whole page from zooming on a phone: no zoom when typing in a box, no page pinch while the
  page is at normal size, and a "Back to normal size" button whenever it is zoomed in anyway.
- `scroll-keep.js` keeps your place when the app changes size (two apps side by side, the Duo folded or turned): it
  notes the line you are reading as you scroll and puts it back after the page reflows, in the phone app and the panel.
  The bot puts a copy (assets/study-keep.js) into every workbook, so scratch paper opening beside one keeps your place too.
- `apply.js` and `apply.css` are the internship machine (Dec 25), shared by the phone app's Internships page and the panel's
  Productivity, Internships: the applications the bot has prepared, and one page to review each (who can apply, with the
  posting's own words; the resume next to his; answers and a cover letter to copy; the PDF). He submits, it never does.
  Read from `GET /panel/apply`, `/panel/apply/one` and `/panel/apply/file`; a bot without them shows the tracker as before.
- `homelab.js` and `homelab.css` are the Homelab overview (Dec 24), shared by the phone app's Homelab tab and the panel's
  Homelab, Overview: one line that says whether everything is up, then each machine and app with since when and why, and
  what Amil has to do, if anything. What earlier lab work left for him has a Done button (`lab_need_done`), with Undo. Read from `GET /panel/homelab` every 30 seconds; the bot writes the words, and never
  says "asleep" or "off" when the data cannot tell them apart. No address is in this repo; the bot gives them.
- `coach.js` and `coach.css` are the class coach (Dec 25), shared by the phone app (Productivity, Coach) and the panel
  (Productivity, Coach): today's practice, exams ahead, weak spots and why, and each class topic by topic. Read from
  `GET /panel/coach`; the bot reads Canvas (read only), decides what is weak and picks the practice. The mixed cards run in
  the page and go back through `coach_cards`. No class, grade or card is in this repo.
- `panel-apps.js` puts that view in the panel (its address is still `#apps`), and holds its Devices view: every machine on
  Tailscale, offline first, with its address to copy and how old the list is.
- `panel-lab.js` is the Local AI lab area (Dec 18): Now (every project thread's current step, downloads and copies with
  progress, builds with their last log lines, services up or down, memory against each cap, the bot's own jobs, and one
  activity feed filterable by machine and thread), Live run (the Mac, MateBook and desktop, the
  big-model run going now and a "why it's slow right now" line) and History (every run, sortable, with its log and a
  chart). Learn mode explains every number. The lab switch and Done on a "needs you" item are its only buttons that change anything; it asks `/panel/lab/now`, `/panel/lab`, `/panel/lab/history`
  and `/panel/lab/run`; the machines are reached only by the bot. Dec 20: the pooling leftovers (Mac to MateBook link,
  Thunderbolt, rpc-server reservation, layer placement) and the old Chat with Qwen view are gone. On the desk's Now (`pulse.js`, Dec 20) a Devices card lists every Tailscale device with memory and temperature for the three AI machines, the newsletter is a swipe card, and Recent texts scrolls; on the phone Home the newsletter headlines swipe.
- `closet.js` and `closet.css` are the closet (Dec 25), shared by the phone app (More, Closet) and the panel (`panel-closet.js`:
  Today, Closet): clothes added from photos or in words, a full closet and a VT closet, five ready-made outfits, outfits from a vibe typed in plain words, each piece's real product and shop picture (with a short question when the bot isn't sure), and what goes with a
  piece. Pictures come from the bot as base64 and are drawn on canvases; nothing is kept on the device.
  `PanelCache.need('closet')` loads it when it is first opened.
- `assistant-ucp.json`: what the assistant tells store catalogs about itself when it looks for pictures of clothes: that it only searches.
- `chat-view.js` and `chat-view.css` are the one chat both apps use, for Claude (`ChatView.assistant`: Today, Chat on the
  desk and More, Chat on the phone) and for Hermes and the local models (`ChatView.lab`: `panel-qchat.js` on the desk,
  Homelab on the phone). The page hands it `ask` (read) and `press` (buttons); it holds no key or address.
  - Replies are written as they arrive, built as text and only the changed blocks redrawn, so a selection survives. The
    list follows a reply until his question reaches the top, then holds; scrolling up stops it and shows an arrow.
  - Send turns into Stop. A message that did not go stays on the page with Try again and Edit. Code and replies have Copy.
  - Past chats sit in a column on wide screens and a drawer on small ones, with search; Delete takes two taps.
  - While it is open the page is locked (`html.cv-lock`) and sized to the visual viewport, so only messages scroll and the
    box stays above the keyboard.
  - The bot says what it can do (`can` in `/panel/chat` and `/panel/qchat`), so parts an older bot lacks are not shown.
  - It asks about three times a second while a reply comes, else every 20 seconds. The old address `#lab/chat` opens Hermes.
- `panel-internships.js` is Productivity's Internships tab: his whole summer internship tracker (every company or program
  with its odds, role, place, when to apply, status, applied and follow-up dates, contact, notes and link), the count
  toward 50 with this week, interviews and offers, follow-ups that are due, the daily picks the bot texts over a break
  ("I applied" counts one), and a form to add one. Rows are read from the bot (`/panel/internships`) and changed with
  the `internships_add`, `internships_edit` and `internships_remove` buttons; nothing about them is kept in this repo.
  On a desk the list is a table that sorts by its headings, with rows that open in place and quick Interview, Offer and Said no.
  The phone keeps the tab label Study, which fits its tab bar.
- `panel-study.js` is the study part of the Productivity area (the area's id is still `study`): Schedule (tests by class, study days, your own timelines, and a "make a workbook"
  box on each test when the Claude app task is connected), Library (laid out like a notebook:
  classes down the side, tests across the top, and in the middle the workbooks and mock tests in Open, New and Complete
  blocks (from the progress the bot keeps: never opened is new, every question done is complete), then card sets; a row of
  checks above them shows or hides each block and is remembered on the device; Everything uses the same blocks across all
  notebooks, and each row has an open, complete or new tag; with search and add a file), Pinned and Archive. A workbook opens over the whole window in a sealed frame served by the bot
  (`sandbox="allow-scripts"`, a one-time address): it has no login, no network and no way to reach the panel.
- The desk layout (1000px and wider) is one block near the end of `panel.css`; below that width the same parts stack
  for a phone.
- `panel-extras.js` mounts the chat with Claude (the same as texting the Assistant; `chat-view.js` draws it),
  Long jobs and the trading card, which only shows when the bot has a trading summary.
- `study-cards.js`, `study-cards.css`: a card set's study page (flashcards, learn, test, match), shared by the panel's
  Study and the phone's.
- `look.js`, `look.css`: the Board or Clean look and the Clean look's magenta, kept on the device and shared by every page.
- `style.css`: the shared style of the panel and the phone app, loaded last on both: colors for every theme, spacing,
  type, timings, and one look for cards, buttons, chips, pills, switches, checks and bars. Change the look of either
  page there first. `docs/design-tokens.md` says what each value is for.
- `motion.js`, `motion.css`: small moves (taps, cards rising in, hold to confirm); none under reduced motion.
- `icons/`: the panel's area icons and the theme and look buttons, as files because the panel's
  Content-Security-Policy blocks data: images. `nav-*`, `call` and `leave` are for the public pages, `app-*.png` for the
  phone app on a home screen.
- Notes is his own GoodNotes: the Notes tab in the panel and on the phone. Notebooks in folders, pages of blank, lined,
  narrow, graph, dot, Cornell or music paper in four paper colors, a cover color and a picture of page 1 in the library,
  search over titles, folders and typed text, Recently deleted (30 days). Writing: pen and highlighter (colors, sizes,
  pressure), eraser (part or whole lines), lasso (move, resize, copy, paste, recolor, delete), text boxes, hold at the
  end of a line to snap a shape, two-finger tap undoes, three-finger tap redoes. The page you write on takes every touch
  itself, so the browser never zooms, scrolls, selects or opens a menu under the pencil; pinch zooms only past a clear
  pinch. With a pencil, fingers only move the page and a resting palm is ignored. Import a PDF to write on, or a backup
  file; export any notebook as a PDF (the PDF's own pages stay sharp, ink and text are drawn as vectors) or as a backup
  file that imports again. GoodNotes from Drive: one button lists the PDFs in his Drive folders named GoodNotes and makes
  a notebook for each, in the same folders. Drive is only read, in 2 MB pieces as pages are opened; nothing there is
  moved, renamed or changed. Pages are kept on the device (IndexedDB) and saved to the bot's private data repo about
  15 seconds after he stops writing; two devices that change the same page keep both versions.
  - `notes.js`: the library, dialogs, the notebook screen and the pages sheet.
  - `notes-store.js`: keeping notebooks on the device and on the bot, PDFs in parts, Drive reads in ranges.
  - `notes-ink.js`: the page you write on (drawing, tools, gestures, shapes, text, thumbnails).
  - `notes-pdf.js`: reading PDFs (pdf.js) and writing them (pdf-lib), backup files, saving or sharing a file.
  - `vendor/pdfjs` (pdf.js 4.10.38, Apache 2.0) and `vendor/pdf-lib` (pdf-lib 1.17.1, MIT), copied in unchanged
    apart from the file names and a removed source-map line, with their licenses beside them.
- On the phone, Study lists today's study plan, a Flashcards row and the workbooks in Open, New, Finished and Archive
  (only the ones with something in them, a chip per class); a workbook opens over the whole screen in the same sealed
  frame as the panel's, with its Scratch button. Scratch (a row in Study) is one sheet of scratch paper kept on the phone.
  What he pinned (Pin in a Study item's ⋯ menu) is one Pinned card, newest pin first: first on Study, and on Home
  under the tracker and to-dos. It only shows when something is pinned. A pinned workbook opened from Home goes back to Home.
  On the wide layout Pinned takes the left side of Study, and Study today and the flashcards and scratch rows fill the right.

Never put a key, a phone number, an email address or a private link in this repo.
