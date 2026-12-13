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
