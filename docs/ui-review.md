# UI/UX review, December 2026

A review of every page: the portfolio, the phone page, the control panel and the study workbooks. Each page was
screenshotted at phone, laptop and desktop widths in light and dark, scanned with axe-core (WCAG 2.2 AA plus best
practice) and checked against the open-source Front-End Checklist. The panel and phone pages were run on made-up
data, never the bot's real data.

## Fixed

**Portfolio**
- On a phone, the hero photo now sits right under the headline, so the first screen shows hardware.
- Bigger tap targets: the carousel buttons are 40px (they were 26×22, under WCAG 2.2's 24px minimum), the theme
  button is 40px, the filter chips are 44px, and on phones the nav, footer and breadcrumb links are taller.
- The skills ticker has a pause button. Touch screens have no hover, and anything that moves for more than 5 s needs
  a way to stop it (WCAG 2.2.2).
- The lede is in the text colour, not the muted grey kept for labels.
- The privacy page uses the portfolio look (it was the last page on the old `style.css`). `style.css` and `site.js`
  are deleted.
- assistant.html: the page sits in a `<main>` and has one banner, which fixes all 4 axe issues. The live numbers say
  "waking the bot…" and retry for about a minute before saying offline. The private dashboard and control panel
  buttons left the hero (both are still in the Private dashboard section).

**Phone page**
- While the bot is starting up, the page shows "Waking the bot" and retries by itself for 90 s. The password form
  shows only after a real 401.
- Home puts the tracker and to-dos right under Next due. It shows 3 deadlines and the last 2 texts (the rest are a
  tap away), and the clock no longer ticks seconds.
- Tab labels are 11.5px sans in a darker grey (they were 10px mono caps). Card links, chips and "Show the whole
  email" are 44px tall. The Mail badge reads as "Mail, 2 waiting".
- Job times are 12-hour like every other time. Snooze offers 1h, 2h and 4h, from the bot's `snooze_hours`.

**Panel**
- The result of a button press shows as a toast above the tabs. It used to sit at the top of the page, often
  1,500px out of view.
- The Assistant tab shows a count of drafts waiting on a yes and opens Waiting directly. Draft cards are titled
  "Gmail draft" or "Outlook draft", not the internal id.
- "Remove budget", the store-rule "Remove" and "Sign out" for another device ask twice, like the other deletes
  (`Panel.twice`).
- The same "waking the bot" retry as the phone page.
- axe is clean: a hidden `<h1>` names each section, the Ideas Board/List buttons use `aria-pressed`, the "texted"
  tag and the note delete button pass contrast, and the Now to-do boxes are 24px.
- On phones under 480px, the device name is hidden so "Sign out" stays on one line.

**Workbooks** (study kit, assistant-data PR): feedback is read out to screen readers, the top bar fits a phone,
the Rules card folds once you have started, and the Sure/Guessing buttons are 44px.

## Still open, most useful first

1. **Add a résumé** (PDF, with no phone number or home address in it) to the nav, the hero and Contact. This is a
   recruiter's first click, and no page has one.
2. **Deepen the 3 featured write-ups:** problem, constraints, decisions, test result, what you would change, with at
   least one number and one CAD or drawing image each. "What I did" and "The story" repeat each other now.
3. **Make images web-sized:** 400px thumbnails with `srcset`, `width`/`height` on every `<img>`, WebP. Re-encode the
   8.1 MB flight video to about 2–3 MB.
4. **Link previews:** project links shared on LinkedIn or iMessage show the generic home description. Generate
   `project/<slug>.html` stubs with their own `og:title` and `og:image`, and add a `<noscript>` project list.
5. **Panel navigation:** 10 sections plus sub-tabs make about 20 places to go. Group them into about 6 (Now, Today,
   Inbox, Study, Money, Ideas & files, Settings) and cap the phone tab bar at 5 plus More, like phone.html.
6. **Panel type and buttons:** about 25 font sizes are in use. Set a 6-step scale as tokens. Use one primary button
   per card, with button text in sentence case instead of mono caps.
7. **Tracker:** colour the slots by category with a legend. On the phone's Day tab, merge runs of the same code
   ("12:00–7:30 AM · Sleep · 8h") and keep the day chips sticky.
8. **Errors:** separate "offline" from "the bot had an error", and always give a Retry button.
9. **Smaller:** photos letterboxed on project pages (use cover for landscape), lots of stacked motion on the
   portfolio, money category rows with no chevron and over-budget shown by colour only, dates shown even for today,
   and the Ideas notes able to overlap.
10. **Workbooks:** embed a Space Grotesk subset (the sandbox can't load web fonts, so workbooks fall back to the
    system font), minify in `build.py`, rebuild `w40` through the kit, and add +/- size buttons to the periodic
    table (WCAG 2.5.7 Dragging).

## Brand pass (Dec 13)

Asked for: keep the exact green, black first with a light mode, the blueprint feel with some circuit influence,
and nothing that reads as generated. What changed, on every surface (portfolio, Assistant page, panel, phone page,
workbook kit):

- **Black first.** True black (`#000000`) is the default everywhere; light is a choice from the theme button and
  no longer follows the system setting. The greens are unchanged: `#2fd968` on black, `#007a31` on white.
- **Circuit details, one signature.** Perfboard dots replace the graph-paper grid. A board trace with pads and a via
  runs down the left of the home hero and draws once on load. Section headings start with a test-point ring.
- **Template tells taken out:** all-caps mono labels are now sentence case in the text face (mono stays for numbers),
  "— " in front of labels is gone, buttons lost their arrows and the wipe, the headline has no green word, and nothing
  fades up on scroll. Registration marks and photo corner brackets are gone too.
- **Small radii:** 8px cards and photos, 6px buttons and fields, round chips.
- **Résumé:** a nav link on every portfolio page, a hero button and a contact row, all to `Amil-Dhookie-Resume.pdf`.
- **Phones:** the title block puts the name on one row and the nav on its own row, so the four links never overlap.

This closes item 6's "sentence case instead of mono caps" and the "stacked motion" part of item 9. Checked with axe
in dark and light: 0 violations on the 7 portfolio pages, the phone page and 8 panel views.

## Persona read-through (Dec 13)

Four readers went through the site: a friend, an internship recruiter, a technical interviewer (structures), and a
startup lead plus a VT professor. Changed from what they agreed on and what the résumé backs up:

- The home and About pages say first-year, class of 2030. The home paragraph names real work (Hokie 0.75's wiring
  channels, managing a 12-person high school drone team) instead of a slogan.
- Site and résumé agree: SUAS is a high school team and the title is team manager; printer modding from 2023, quads
  from 2025; the RC plane is a high school physics project with a partner. MATLAB, Arduino, ESP32 and Raspberry Pi
  are in the About skills, and the robotics club is in "Lately".
- RC plane: high wing, one slim tail boom and a conventional tail (it never had a V-tail or twin booms).
- Less drawing-sheet decoration: no skills ticker, no "Fig." numbers or "Scale 1:1", no "Name" label on phones.
- The closing "Let's talk" line shows again (the word-by-word reveal never fired once fade-ins were off).
- A project's button emails him with the project in the subject. A project's video is its second slide.
- The Assistant page hides its numbers when the bot is asleep instead of showing six dashes, and its footer link reads
  "My texting bot".

Still open, because they need facts only Amil has: real numbers for the fact boxes, results and failures on each
project, whether the printed UAV wing was built and flown, the 80 mm/s² figure, Raspberry Pi or Sonic Pad, Onshape or
Fusion for the PC case, whether the RC plane is his own design, and what internship or lab he is looking for.
