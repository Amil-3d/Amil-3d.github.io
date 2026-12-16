/* Preview stub for phone.html and panel.html: a fake bot, so the logged-in pages can be looked at without the
   real backend. Load it with a <script> tag BEFORE assistant-login.js (it must come from the same origin as the
   page, because both pages only allow script-src 'self').
   - Sets a fake device token so the apps think they are signed in.
   - Replaces window.fetch: anything under https://nia-bot-uvyk.onrender.com gets status 200 and made-up JSON;
     every other address goes to the real fetch. Unknown bot paths answer {} and are logged to the console.
   - Presses (/panel/do/<name>) answer {ok:true}, and the common ones (to-dos, tracker slots, drafts, pins, switches,
     chat, the Ideas board, cards) change the fake data so the page reacts like the real one.
   - The workbook frame (an iframe pointed at the bot) is shown as a small static page instead of a network load.
   All names, addresses and numbers are invented. Dates are relative to now, in US Eastern (the bot's zone). */
(function(){
  'use strict';
  var API = 'https://nia-bot-uvyk.onrender.com';
  var ZONE = 'America/New_York';
  try{ localStorage.setItem('assistant-device', 'preview-device-token-0000'); }catch(e){}

  /* ================= time helpers (everything in the bot's zone, Eastern) ================= */
  function pad(n){ return n < 10 ? '0' + n : String(n); }
  var PARTS = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  function et(date){
    var o = {};
    PARTS.formatToParts(date || new Date()).forEach(function(p){ if(p.type !== 'literal'){ o[p.type] = +p.value; } });
    if(o.hour === 24){ o.hour = 0; }
    return o;   /* {year, month, day, hour, minute, second} */
  }
  function offsetAt(date){   /* "-05:00" */
    var s = date.toLocaleString('en-US', { timeZone: ZONE, timeZoneName: 'shortOffset' }).split('GMT')[1] || '';
    var sign = s[0] === '+' ? '+' : '-', hh = s.replace(/^[+-]/, '').split(':');
    return sign + pad(+hh[0] || 0) + ':' + (hh[1] || '00');
  }
  /* the Eastern calendar day dayOffset days from today, as "YYYY-MM-DD" */
  function ymd(dayOffset){
    var t = et(), d = new Date(Date.UTC(t.year, t.month - 1, t.day + (dayOffset || 0), 12));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* a Date for an Eastern wall time: day offset from today, "HH:MM" */
  function at(dayOffset, hm){
    var day = ymd(dayOffset), guess = new Date(day + 'T' + hm + ':00Z');
    return new Date(day + 'T' + hm + ':00' + offsetAt(guess));
  }
  function iso(dayOffset, hm){ return at(dayOffset, hm).toISOString(); }
  /* "YYYY-MM-DD HH:MM" in Eastern, the bot's stamp format */
  function stamp(date){ var t = et(date); return t.year + '-' + pad(t.month) + '-' + pad(t.day) + ' ' + pad(t.hour) + ':' + pad(t.minute); }
  function stampAt(dayOffset, hm){ return ymd(dayOffset) + ' ' + hm; }
  function ago(minutes){ return new Date(Date.now() - minutes * 60000); }
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function dayName(dayOffset){
    if(dayOffset === 0){ return 'Today'; }
    if(dayOffset === -1){ return 'Yesterday'; }
    var p = ymd(dayOffset).split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
    return WEEKDAYS[d.getUTCDay()] + ', ' + MONTHS[+p[1] - 1] + ' ' + (+p[2]);
  }
  function offsetOf(day){   /* "YYYY-MM-DD" -> days from today */
    var a = ymd(0).split('-'), b = String(day).split('-');
    return Math.round((Date.UTC(+b[0], +b[1] - 1, +b[2]) - Date.UTC(+a[0], +a[1] - 1, +a[2])) / 86400000);
  }
  function clock12(hm){ var h = +hm.slice(0, 2); return (h % 12 || 12) + ':' + hm.slice(3, 5) + ' ' + (h < 12 ? 'AM' : 'PM'); }
  function copy(x){ return JSON.parse(JSON.stringify(x)); }

  /* ================= the made-up world ================= */
  var S = {};   /* everything the presses can change */

  /* ---------- tracker and to-dos ---------- */
  var KEY = [
    { code: '1', name: 'Sleep' }, { code: '2', name: 'Class' }, { code: '3', name: 'Studying' }, { code: '4', name: 'Homework' },
    { code: '5', name: 'Gym' }, { code: '6', name: 'Eating' }, { code: '7', name: 'Friends' }, { code: '8', name: 'Phone / break' },
    { code: '9', name: 'Walking / getting ready' }, { code: '10', name: 'Projects' }
  ];
  var FIRST_SLOT = 7 * 60, LAST_SLOT = 23 * 60 + 30;   /* 7:00 AM to 11:30 PM, every half hour */
  /* a finals-week day, slot by slot from 7:00 AM; '' is a gap he never filled */
  var PLAN = ['1', '9', '6', '3', '3', '3', '3', '8', '3', '3', '9', '6', '6', '3', '3', '', '3', '3', '5', '5', '9', '6',
              '3', '3', '3', '8', '3', '3', '4', '4', '7', '8', '1', '1'];
  var NOTES = { 3: 'CHEM practice final #2, timed', 8: 'Taylor series cards', 13: 'Library 2nd floor with the study group', 18: 'Legs', 22: 'ENGE report: conclusion', 28: 'CATME peer eval' };
  function slotTimes(){ var out = []; for(var m = FIRST_SLOT; m <= LAST_SLOT; m += 30){ out.push(clock12(pad(Math.floor(m / 60)) + ':' + pad(m % 60))); } return out; }
  function nowSlot(){ var t = et(), m = t.hour * 60 + t.minute; if(m < FIRST_SLOT){ return -1; } return Math.min(Math.floor((m - FIRST_SLOT) / 30), slotTimes().length - 1); }
  function makeDay(off){
    var times = slotTimes(), cut = off === 0 ? nowSlot() : off < 0 ? times.length : -1;
    return {
      slots: times.map(function(time, n){
        var value = n < cut ? PLAN[(n + (off < 0 ? -off * 3 : 0)) % PLAN.length] || '' : (off === 0 && n === cut ? '3' : '');
        if(off < 0 && !value){ value = '8'; }
        return { time: time, value: value, note: off === 0 && n <= cut && NOTES[n] ? NOTES[n] : '' };
      }),
      todos: off === 0 ? [
        { text: 'Finish the ENGE final report conclusion', open: true },
        { text: 'CHEM practice final #2 under time', open: true },
        { text: 'Ask the MATH 1226 TA which room the final is in', open: true },
        { text: 'Submit the CATME peer evaluation', open: true },
        { text: 'Return the library graphing calculator', open: true },
        { text: 'Start packing for winter break', open: true },
        { text: 'Laundry', open: false },
        { text: 'Review convergence test flashcards', open: false }
      ] : off === -1 ? [
        { text: 'ECON chapter 14 practice problems', open: false },
        { text: 'Print the CHEM equation sheet', open: false },
        { text: 'Email the ENGE team about report sections', open: false },
        { text: 'Gym (legs)', open: true }
      ] : [
        { text: 'MATH 1226 mock final A', open: false },
        { text: 'Buy blue books', open: false }
      ]
    };
  }
  S.days = {};
  function dayData(day){ if(!S.days[day]){ S.days[day] = makeDay(offsetOf(day)); } return S.days[day]; }
  function today(q){
    var day = q.day && /^\d{4}-\d{2}-\d{2}$/.test(q.day) ? q.day : ymd(0), off = offsetOf(day), d = dayData(day);
    return { day: day, name: dayName(off), days: [0, -1, -2].map(function(o){ return { day: ymd(o), name: dayName(o) }; }),
             can_fill: true, slots: d.slots, now_slot: off === 0 ? nowSlot() : -1, key: KEY, todos: d.todos };
  }

  /* ---------- Canvas deadlines and finals (the Now view) ---------- */
  function deadlines(){
    var items = [
      { title: 'WebAssign 11.10: Taylor and Maclaurin series', course: 'MATH 1226', due: iso(0, '12:00'), done: true },
      { title: 'Final design report (team)', course: 'ENGE 1215', due: iso(0, '23:59') },
      { title: 'Final review problem set', course: 'MATH 1226', due: iso(1, '09:00') },
      { title: 'Mastering Chemistry: Ch. 13 final review', course: 'CHEM 1035', due: iso(1, '23:59') },
      { title: 'Problem set 9: market structures', course: 'ECON 2005', due: iso(2, '17:00') },
      { title: 'CATME peer evaluation', course: 'ENGE 1215', due: iso(2, '23:59') },
      { title: 'Final exam (Canvas quiz)', course: 'ECON 2005', due: iso(3, '12:05'), lockdown: true },
      { title: 'Reflection: engineering design portfolio', course: 'ENGE 1215', due: iso(5, '23:59') }
    ];
    if(Date.now() > at(0, '23:59').getTime()){ items[1].done = true; }
    return items.sort(function(a, b){ return a.due < b.due ? -1 : 1; });
  }
  var FINALS = [
    { id: 't1', 'class': 'CHEM 1035', title: 'Final exam', off: 1, time: '13:05', minutes: 60, start: 6 },
    { id: 't2', 'class': 'MATH 1226', title: 'Final exam', off: 2, time: '07:45', minutes: 75, start: 7 },
    { id: 't3', 'class': 'ECON 2005', title: 'Final exam', off: 3, time: '10:05', minutes: 45, start: 5 },
    { id: 't4', 'class': 'ENGE 1215', title: 'Final presentation', off: 4, time: '08:00', minutes: 30, start: 3 }
  ];
  function studyTests(){
    var out = FINALS.map(function(t){
      var sessions = [];
      for(var k = 0; k < t.off; k++){ sessions.push(ymd(k)); }
      return { id: t.id, 'class': t['class'], title: t.title, date: ymd(t.off), time: t.time, final: true, kind: 'exam',
               today: true, on: true, past: false, minutes: t.minutes, days_left: t.off, sessions: sessions,
               source: t.id === 't4' ? 'syllabus' : 'canvas', start_days: t.start, own_start: t.start !== 5, own_minutes: t.minutes !== 45 };
    });
    out.push({ id: 't0', 'class': 'MATH 1226', title: 'Quiz 11', date: ymd(-6), time: '10:10', final: false, kind: 'quiz', today: false, on: true,
               past: true, minutes: 30, days_left: -6, sessions: [], source: 'canvas', start_days: 2, own_start: true, own_minutes: true });
    return out;
  }
  function pulseTests(){
    return studyTests().filter(function(t){ return !t.past; }).map(function(t){ return { 'class': t['class'], title: t.title, date: t.date, time: t.time, final: t.final }; });
  }
  S.snoozed = null;
  S.chat = [
    { who: 'you', text: 'What should I study first today?', at: stamp(ago(190)) },
    { who: 'bot', text: '**CHEM 1035 first.** The final is tomorrow at 1:05 PM, and the Ch. 9 to 13 workbook is at 41 of 60.\n\n- Finish practice final #2 under time (about 75 min)\n- Then 30 min of polyatomic ion cards\n- MATH 1226 after lunch: series section of the review workbook', at: stamp(ago(189)) },
    { who: 'you', text: 'Is the ENGE report due tonight or tomorrow?', at: stamp(ago(64)) },
    { who: 'bot', text: 'Tonight at 11:59 PM on Canvas. Your team doc still has the conclusion and appendix B open.', at: stamp(ago(63)) }
  ];
  function pulse(){
    var t = et(), nextMin = t.minute < 30 ? 30 - t.minute : 60 - t.minute;
    return {
      now: new Date().toISOString(), zone: ZONE, school_zone: ZONE,
      deadlines: { on: true, items: deadlines() },
      tests: pulseTests(),
      doing: {
        paused: S.paused,
        jobs: [
          { n: 412, status: 'running', job: 'Make a one-page cram sheet from the ECON 2005 final review guide', kind: 'browser', since: stamp(ago(6)) },
          { n: 409, status: 'waiting', job: 'Email housing about the move-out checkout time', kind: 'mail', waiting_on: 'your yes on the draft', since: stamp(ago(85)) }
        ],
        long_jobs: [{ title: 'Compare 3 budget graphing calculators for spring', status: 'asked', at: ago(40).toISOString() }],
        chat: false,
        heartbeat: {
          mode: S.heartbeat === 'off' ? 'off' : 'live', next: new Date(Date.now() + nextMin * 60000).toISOString(),
          snoozed_until: S.snoozed && S.snoozed > Date.now() ? new Date(S.snoozed).toISOString() : null,
          counts: { texted: 2, quiet: 9, held: 1 },
          latest: { kind: 'quiet', run: clock12(pad(t.minute < 30 ? (t.hour + 23) % 24 : t.hour) + ':' + (t.minute < 30 ? '30' : '00')), did: 'stayed quiet',
                    why: 'You were in a study block and nothing new came in from Canvas or mail.' }
        },
        snooze_hours: [1, 2, 4]
      },
      texts: [
        { from: 'assistant', at: ago(22).toISOString(), text: 'Heads up: ENGE 1215 final report is due tonight at 11:59 PM. Conclusion and appendix B are still open in the team doc.' },
        { from: 'you', at: ago(25).toISOString(), text: 'anything due today?' },
        { from: 'assistant', at: ago(140).toISOString(), text: 'Drafted a reply to the MATH TA about the final room. It is waiting on your yes.' },
        { from: 'you', at: ago(300).toISOString(), text: 'remind me to return the library calculator before I leave' }
      ]
    };
  }

  /* ---------- drafts waiting on his yes ---------- */
  S.waiting = [
    { id: 'd31', mark: 'm31', where: 'Gmail', to: 'jordan.reyes@example.edu', cc: '', subject: 'MATH 1226 final: which room?',
      body: 'Hi Jordan,\n\nQuick question before Friday: is our section of the MATH 1226 final in the usual McBryde room, or are we split across two rooms like the midterm? I want to make sure I show up in the right place at 7:45.\n\nThanks!', saved: stamp(ago(140)), asked: false,
      note: 'From the TA\'s email this morning about room assignments.' },
    { id: 'd32', mark: 'm32', where: 'Outlook', to: 'enge1215-team4@example.edu', cc: '', subject: 'Final report: I\'ll take the conclusion and appendix B',
      body: 'Hey team,\n\nI can finish the conclusion and appendix B (the load test data) tonight. I\'ll have both in the doc by 9 PM so there is time to proofread before we submit at 11:59.\n\nCan someone double check the figure numbers in section 3? A few of them skip.\n\nThanks,\n\nSent from the final report thread', saved: stamp(ago(55)), asked: false },
    { id: 'd33', mark: 'm33', where: 'Gmail', to: 'housing-help@example.edu', cc: '', subject: 'Move-out checkout time for winter break',
      body: 'Hello,\n\nMy last final is on ' + dayName(4).replace(/^\w+, /, '') + ' at 8 AM. Is it okay to check out of my room that afternoon, or do I need to book a checkout slot ahead of time?\n\nThank you.', saved: stamp(ago(85)), asked: true }
  ];
  S.handled = [
    { subject: 'Re: Study group Thursday', to: 'sam.whitaker@example.edu', saved: stamp(ago(60 * 20)), status: 'sent', note: '' },
    { subject: 'Lab 9 regrade request', to: 'enge-ta@example.edu', saved: stamp(ago(60 * 30)), status: 'sent', note: 'You edited it first.' },
    { subject: 'Re: Club meeting notes', to: 'club-list@example.org', saved: stamp(ago(60 * 46)), status: 'discarded', note: '' },
    { subject: 'Textbook buyback question', to: 'bookstore@example.edu', saved: stamp(ago(60 * 70)), status: 'unsure', note: 'Outlook did not confirm the send. Check Sent.' }
  ];
  function waiting(){
    return { paused: S.paused, waiting: S.waiting, handled: S.handled,
             old_watch: ['Canvas: final grade posted for ENGE 1215 Lab 9 (texted you at 4:10 PM)', 'Library: the graphing calculator you borrowed is due ' + dayName(3).replace(/^\w+, /, '')] };
  }

  /* ---------- study library ---------- */
  var CARDS = {
    c1: { title: 'Polyatomic ions and solubility rules', 'class': 'CHEM 1035', test: 'Final exam', pairs: [
      ['Nitrate', 'NO₃⁻'], ['Nitrite', 'NO₂⁻'], ['Sulfate', 'SO₄²⁻'], ['Sulfite', 'SO₃²⁻'], ['Phosphate', 'PO₄³⁻'], ['Carbonate', 'CO₃²⁻'],
      ['Bicarbonate', 'HCO₃⁻'], ['Ammonium', 'NH₄⁺'], ['Hydroxide', 'OH⁻'], ['Acetate', 'C₂H₃O₂⁻'], ['Permanganate', 'MnO₄⁻'], ['Chromate', 'CrO₄²⁻'],
      ['Dichromate', 'Cr₂O₇²⁻'], ['Chlorate', 'ClO₃⁻'], ['Perchlorate', 'ClO₄⁻'], ['Cyanide', 'CN⁻'],
      ['Are nitrates soluble?', 'Always soluble'], ['Are carbonates soluble?', 'Mostly insoluble, except with Group 1 and NH₄⁺'],
      ['Are chlorides soluble?', 'Soluble, except Ag⁺, Pb²⁺, Hg₂²⁺'], ['Are sulfates soluble?', 'Soluble, except Ba²⁺, Pb²⁺, Ca²⁺, Sr²⁺'] ] },
    c2: { title: 'Convergence tests', 'class': 'MATH 1226', test: 'Final exam', pairs: [
      ['nth term test', 'If lim aₙ ≠ 0, the series diverges'], ['Geometric series Σ arⁿ', 'Converges to a/(1 − r) when |r| < 1'],
      ['p-series Σ 1/nᵖ', 'Converges when p > 1'], ['Integral test needs', 'f positive, continuous and decreasing'],
      ['Direct comparison', '0 ≤ aₙ ≤ bₙ and Σbₙ converges, so Σaₙ converges'], ['Limit comparison', 'lim aₙ/bₙ = c > 0 finite: both converge or both diverge'],
      ['Ratio test', 'L = lim |aₙ₊₁/aₙ|; L < 1 converges, L > 1 diverges, L = 1 no answer'], ['Root test', 'L = lim |aₙ|^(1/n); same rule as the ratio test'],
      ['Alternating series test', 'bₙ decreasing and lim bₙ = 0'], ['Absolute convergence', 'Σ|aₙ| converges, so Σaₙ converges'],
      ['Harmonic series', 'Diverges'], ['Telescoping series', 'Write partial sums and cancel terms'] ] },
    c3: { title: 'Final exam key terms', 'class': 'ECON 2005', test: 'Final exam', pairs: [
      ['Price elasticity of demand', '% change in quantity demanded ÷ % change in price'], ['Inelastic demand', '|Ed| < 1'],
      ['Consumer surplus', 'What buyers are willing to pay minus what they pay'], ['Deadweight loss', 'Lost total surplus from a market distortion'],
      ['Marginal cost', 'Change in total cost from one more unit'], ['Perfect competition profit rule', 'Produce where P = MC'],
      ['Monopoly profit rule', 'Produce where MR = MC, price from demand'], ['Price floor', 'A legal minimum price, binding above equilibrium'],
      ['Price ceiling', 'A legal maximum price, binding below equilibrium'], ['Opportunity cost', 'The value of the next best alternative'],
      ['Comparative advantage', 'Lower opportunity cost of producing a good'], ['Externality', 'A cost or benefit that falls on bystanders'],
      ['Public good', 'Non-rival and non-excludable'], ['Tragedy of the commons', 'Overuse of a rival, non-excludable resource'],
      ['Oligopoly', 'A few firms with interdependent decisions'], ['Nash equilibrium', 'No player gains by changing strategy alone'] ] },
    c4: { title: 'Thermochemistry equations', 'class': 'CHEM 1035', test: 'Final exam', pairs: [
      ['q = ?', 'q = m·c·ΔT'], ['ΔH°rxn from formation', 'Σ nΔH°f(products) − Σ nΔH°f(reactants)'], ['Hess\'s law', 'Add steps, add their ΔH'],
      ['Exothermic sign', 'ΔH < 0'], ['Specific heat of water', '4.184 J/(g·°C)'], ['Calorimeter', 'q_rxn = −(q_water + q_cal)'],
      ['1 cal = ?', '4.184 J'], ['ΔE = ?', 'q + w'], ['Work at constant pressure', 'w = −PΔV'], ['Standard state', '1 bar, usually 25 °C'] ] }
  };
  function cardSet(id){
    var c = CARDS[id], item = S.items.filter(function(i){ return i.id === id; })[0];
    if(!c){ return null; }
    var known = item ? item.known : 0;
    if(!S.cardState[id]){
      S.cardState[id] = c.pairs.map(function(p, i){
        var seen = i < known + 3, box = i < known ? 3 + (i % 3) : seen ? 1 : 0;
        return { i: i, q: p[0], a: p[1], seen: seen, box: Math.min(box, 5), right: box, miss: i % 4 === 1 ? 1 : 0, star: i % 7 === 2 };
      });
    }
    return { id: id, title: c.title, 'class': c['class'], test: c.test, cards: S.cardState[id], mastered_box: 3, best_match: id === 'c1' ? 412 : null };
  }
  S.cardState = {};
  S.items = [
    { id: 'w1', kind: 'workbook', title: 'Final review: chapters 9 to 13', 'class': 'CHEM 1035', test: 'Final exam', test_date: ymd(1),
      total: 60, done: 41, opened: stampAt(-1, '21:40'), added: stampAt(-9, '15:02'), pinned: true, pinned_at: stampAt(-2, '10:00') },
    { id: 'w2', kind: 'workbook', title: 'Practice final #2', 'class': 'CHEM 1035', test: 'Final exam', test_date: ymd(1), mock: true,
      total: 40, done: 0, opened: null, added: stampAt(-3, '18:20'), pinned: true, pinned_at: stampAt(-1, '08:15') },
    { id: 'w3', kind: 'workbook', title: 'Series and convergence tests', 'class': 'MATH 1226', test: 'Final exam', test_date: ymd(2),
      total: 48, done: 48, opened: stampAt(-4, '16:30'), added: stampAt(-12, '11:00') },
    { id: 'w4', kind: 'workbook', title: 'Final review: integration and series', 'class': 'MATH 1226', test: 'Final exam', test_date: ymd(2),
      total: 55, done: 22, opened: stamp(ago(150)), added: stampAt(-5, '09:45'), pinned: true, pinned_at: stamp(ago(150)) },
    { id: 'w5', kind: 'workbook', title: 'Mock final A', 'class': 'MATH 1226', test: 'Final exam', test_date: ymd(2), mock: true,
      total: 30, done: 12, opened: stampAt(-2, '20:10'), added: stampAt(-6, '14:00') },
    { id: 'w6', kind: 'workbook', title: 'Chapters 10 to 15 review', 'class': 'ECON 2005', test: 'Final exam', test_date: ymd(3),
      total: 40, done: 0, opened: null, added: stampAt(-1, '12:30') },
    { id: 'w7', kind: 'workbook', title: 'Elasticity and market structures', 'class': 'ECON 2005', test: 'Final exam', test_date: ymd(3),
      total: 35, done: 35, opened: stampAt(-7, '19:00'), added: stampAt(-15, '10:00'), finished: true },
    { id: 'w8', kind: 'workbook', title: 'MATLAB fundamentals review', 'class': 'ENGE 1215', test: 'Final presentation', test_date: ymd(4),
      total: 25, done: 10, opened: stampAt(-3, '13:15'), added: stampAt(-10, '08:00') },
    { id: 'w9', kind: 'workbook', title: 'Exam 3 review', 'class': 'CHEM 1035', test: 'Exam 3', test_date: ymd(-27),
      total: 45, done: 45, opened: stampAt(-28, '22:00'), added: stampAt(-33, '10:00'), archived: true, archived_at: stampAt(-20, '09:00') },
    { id: 'c1', kind: 'cards', 'class': 'CHEM 1035', test: 'Final exam', test_date: ymd(1), known: 14, missed: 5, added: stampAt(-8, '12:00'),
      opened: stamp(ago(300)), pinned: true, pinned_at: stampAt(-3, '09:00') },
    { id: 'c2', kind: 'cards', 'class': 'MATH 1226', test: 'Final exam', test_date: ymd(2), known: 8, missed: 6, added: stampAt(-6, '12:00'), opened: stampAt(-1, '22:30') },
    { id: 'c3', kind: 'cards', 'class': 'ECON 2005', test: 'Final exam', test_date: ymd(3), known: 5, missed: 2, added: stampAt(-2, '12:00'), opened: null },
    { id: 'c4', kind: 'cards', 'class': 'CHEM 1035', test: 'Final exam', test_date: ymd(1), known: 10, missed: 0, added: stampAt(-14, '12:00'), opened: stampAt(-4, '20:00') }
  ];
  S.items.forEach(function(i){ if(i.kind === 'cards'){ i.title = CARDS[i.id].title; i.count = CARDS[i.id].pairs.length; } });
  S.studyDefaults = { start_days: 5, minutes: 45, quiz: false };
  function study(){
    return {
      on: true, today: ymd(0), items: S.items, tests: studyTests(), classes: ['CHEM 1035', 'ECON 2005', 'ENGE 1215', 'MATH 1226'],
      defaults: S.studyDefaults, limits: { start_days: [1, 14] },
      feed: { set: true, at: stampAt(0, '06:00'), ok: true, found: 9 },
      syllabus: { running: false, at: stampAt(-6, '19:12'), result: 'found the ENGE 1215 final presentation date' },
      offload: { ready: true, most: 3, asks: [
        { 'class': 'CHEM 1035', test: 'Final exam', at: stampAt(-3, '18:05'), make: 'workbook and cards', notes: 'Practice final like the real one', status: 'arrived' },
        { 'class': 'ECON 2005', test: 'Final exam', at: stamp(ago(95)), make: 'workbook', notes: 'Chapters 10 to 15', status: 'asked' }
      ] },
      inbox: { every_minutes: 10, problem: false }
    };
  }
  function workbook(id){
    var i = S.items.filter(function(x){ return x.id === id; })[0];
    if(!i){ return null; }
    return { id: i.id, title: i.title, 'class': i['class'], test: i.test, total: i.total, done: i.done, state: '', frame: '/study/frame/preview-' + i.id };
  }

  /* ---------- money ---------- */
  /* [day of month, description, cents, category] (+ means money in, 'save' is a transfer to Robinhood) */
  var BUYS = [
    [1, 'Spotify Student', 599, 'subscriptions'], [1, 'iCloud+ 50 GB', 99, 'subscriptions'], [2, 'Kroger', 4387, 'groceries'],
    [2, 'Chipotle', 1245, 'food'], [3, 'Venmo from roommate (pizza)', -1100, 'in'], [3, 'Domino\'s', 2296, 'food'],
    [4, 'Campus bookstore: blue books', 450, 'school'], [4, 'Starbucks', 685, 'food'], [5, 'Transfer to Robinhood', 10000, 'save'],
    [5, 'Steam', 1999, 'fun'], [6, 'Sheetz', 912, 'food'], [7, 'Kroger', 3155, 'groceries'], [8, 'Amazon: printer filament', 2399, 'projects'],
    [8, 'Chick-fil-A', 1033, 'food'], [9, 'Print shop: poster for ENGE', 1850, 'school'], [10, 'Panera', 1376, 'food'],
    [10, 'Movie theater', 1450, 'fun'], [11, 'Kroger', 2789, 'groceries'], [12, 'Starbucks', 745, 'food'], [12, 'Sheetz', 1128, 'food'],
    [13, 'Paycheck: makerspace assistant', -18640, 'in'], [13, 'Thai restaurant', 1820, 'food'], [14, 'Amazon: USB-C hub', 2899, 'school'],
    [15, 'Chipotle', 1245, 'food'], [15, 'Starbucks', 590, 'food'], [16, 'Kroger', 2210, 'groceries'], [16, 'Sheetz', 864, 'food'],
    [17, 'Bus ticket home', 4600, 'travel'], [18, 'Starbucks', 685, 'food'], [19, 'Kroger', 1890, 'groceries'], [20, 'Gift for family', 3500, 'other'],
    [21, 'Chipotle', 1245, 'food'], [22, 'Movie theater', 1450, 'fun'], [24, 'Kroger', 3020, 'groceries'], [27, 'Steam', 999, 'fun'], [29, 'Sheetz', 760, 'food']
  ];
  S.budget = { total: 90000, limits: { food: 30000, groceries: 15000, fun: 6000, school: 8000, subscriptions: 1500 },
               words: [{ word: 'sheetz', name: 'food' }, { word: 'kroger', name: 'groceries' }, { word: 'steam', name: 'fun' }, { word: 'filament', name: 'projects' }] };
  function monthKey(back){ var t = et(), d = new Date(Date.UTC(t.year, t.month - 1 - back, 1)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1); }
  function budget(q){
    var months = [monthKey(0), monthKey(1), monthKey(2)], month = months.indexOf(q.month) >= 0 ? q.month : months[0];
    var thisMonth = month === months[0], y = +month.slice(0, 4), m = +month.slice(5);
    var daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate(), todayN = thisMonth ? et().day : daysIn;
    var shift = thisMonth ? 0 : months.indexOf(month);   /* older months: the same habits, a little different */
    var startCents = [184027, 162310, 171455][months.indexOf(month)];
    var cats = {}, spent = 0, came = 0, saved = 0, count = 0, days = [], bal = startCents;
    for(var d = 1; d <= daysIn; d++){ days.push({ d: d, out: 0, 'in': 0, bal: 0 }); }
    BUYS.forEach(function(b){
      var day = b[0], cents = b[2] + (shift && b[3] !== 'in' && b[3] !== 'save' ? (b[0] * 37 % 500) - 200 : 0);
      if(day > todayN || day > daysIn){ return; }
      var row = days[day - 1];
      if(b[3] === 'in'){ came += -cents; row['in'] += -cents; return; }
      if(b[3] === 'save'){ saved += cents; row.out += cents; return; }
      spent += cents; count++; row.out += cents;
      var c = cats[b[3]] || (cats[b[3]] = { name: b[3], spent: 0, count: 0, items: [], limit: S.budget.limits[b[3]] != null ? S.budget.limits[b[3]] : null });
      c.spent += cents; c.count++;
      c.items.unshift({ day: month + '-' + pad(day), desc: b[1], cents: cents, pending: thisMonth && day >= todayN - 1 && b[3] !== 'subscriptions' });
    });
    Object.keys(S.budget.limits).forEach(function(k){ if(!cats[k]){ cats[k] = { name: k, spent: 0, count: 0, items: [], limit: S.budget.limits[k] }; } });
    days.forEach(function(r){ bal += r['in'] - r.out; r.bal = bal; });
    var nowCents = days[todayN - 1].bal, orders = thisMonth ? 2349 : 0;
    var categories = Object.keys(cats).map(function(k){ return cats[k]; }).sort(function(a, b){ return b.spent - a.spent; });
    var label = new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return {
      on: true, month: month, months: months, label: label, this_month: thisMonth, today: todayN, days_in: daysIn,
      start: { cents: startCents, words: 'your PNC balance on the 1st' },
      now: { cents: nowCents, words: thisMonth ? 'from this morning\'s PNC balance alert, minus what posted since' : 'from the balance on the last day of the month' },
      spent: spent, count: count, 'in': came, saved: saved, orders: orders, estimate: nowCents - orders,
      total: S.budget.total, categories: categories, days: days,
      names: ['food', 'groceries', 'fun', 'school', 'subscriptions', 'travel', 'projects', 'other', 'gas', 'clothes'],
      most_categories: 8, words: S.budget.words,
      source: 'From PNC purchase alerts in your mail', history_through: thisMonth ? null : month + '-' + pad(daysIn)
    };
  }

  /* ---------- morning report ---------- */
  function morningText(off){
    var d = dayName(off);
    if(off === 0){
      return 'Morning report, ' + d + '\n\nToday\n- Tracker: yesterday had 2 empty slots (3:00 PM and 9:30 PM)\n- 6 to-dos open, the ENGE report conclusion first\n\nDue on Canvas\n- ENGE 1215 final design report, tonight 11:59 PM\n- MATH 1226 final review problem set, tomorrow 9:00 AM\n- CHEM 1035 Mastering Ch. 13 review, tomorrow 11:59 PM\n\nFinals\n| Class | When | Ready |\n|---|---|---|\n| CHEM 1035 | tomorrow 1:05 PM | workbook 41/60 |\n| MATH 1226 | in 2 days 7:45 AM | workbook 22/55 |\n| ECON 2005 | in 3 days 10:05 AM | not started |\n\nMoney\n- $412.18 left in the December budget, on pace\n- An Amazon order for $23.49 has not charged yet\n\nTrading bot\n- Paper account up 0.4% this week, no trades yesterday\n\nReminders\n- Return the library graphing calculator before break';
    }
    return 'Morning report, ' + d + '\n\nToday\n- Tracker: ' + (3 + (-off % 3)) + ' empty slots the day before\n- ' + (4 - off % 2) + ' to-dos open\n\nDue on Canvas\n- ' + (off > -4 ? 'ENGE 1215 final design report in ' + (-off) + ' days' : 'ECON 2005 problem set 8, tonight 11:59 PM') +
      '\n- MATH 1226 WebAssign due tomorrow\n\nMoney\n- About $' + (520 + off * 9) + ' left in the budget\n\nReminders\n- Check the study plan in the panel';
  }
  function morning(q){
    var days = []; for(var o = 0; o > -14; o--){ days.push({ day: ymd(o), name: dayName(o) }); }
    var day = q.day && offsetOf(q.day) <= 0 && offsetOf(q.day) > -14 ? q.day : ymd(0), off = offsetOf(day);
    return { on: true, today: true, status: 'texted at 7:30 AM', days: days, day: day, name: dayName(off), text: morningText(off), at: stampAt(off, '07:30') };
  }

  /* ---------- switches ---------- */
  S.paused = false; S.heartbeat = 'live'; S.inbox = 'on'; S.zone = ZONE;
  S.recipes = [
    { n: 1, name: 'Week ahead', when: 'Sundays at 8:00 PM', on: true, next: 'Sun 8:00 PM', what: 'Text me my week: tests, big deadlines and anything in the budget that looks off.', reach: 'both', runs: 14, cents: 41, last: 'texted you', days: ['sun'], times: ['20:00'] },
    { n: 2, name: 'Finals countdown', when: 'Every day at 9:00 PM', on: true, next: 'tonight 9:00 PM', what: 'Text me which final is next, how far along its workbook is, and what to do tomorrow morning.', reach: 'browser', runs: 6, cents: 22, last: 'texted you', days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], times: ['21:00'] },
    { n: 3, name: 'Club emails digest', when: 'Fridays at 5:00 PM', on: false, next: '', what: 'Sum up club and team emails from the week in 5 lines.', reach: 'mail', runs: 9, cents: 18, last: 'stayed quiet', days: ['fri'], times: ['17:00'] }
  ];
  var ZONES = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Los_Angeles', 'Pacific'], ['Europe/London', 'London'], ['Asia/Tokyo', 'Tokyo']];
  function zoneInfo(){
    var label = ZONES.filter(function(z){ return z[0] === S.zone; })[0], there = new Date(), t;
    t = new Intl.DateTimeFormat('en-US', { timeZone: S.zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(there)
      .reduce(function(o, p){ o[p.type] = p.value; return o; }, {});
    var off = there.toLocaleString('en-US', { timeZone: S.zone, timeZoneName: 'shortOffset' }).split('GMT')[1] || '+00:00';
    if(!/:/.test(off)){ off = (off[0] === '+' || off[0] === '-' ? off[0] : '+') + pad(+off.replace(/^[+-]/, '') || 0) + ':00'; }
    return { zone: S.zone, label: label ? label[1] : S.zone, now: t.year + '-' + t.month + '-' + t.day + ' ' + (t.hour === '24' ? '00' : t.hour) + ':' + t.minute,
             offset: off, away: S.zone !== ZONE, school_now: stamp(there), choices: ZONES.map(function(z){ return { zone: z[0], label: z[1] }; }) };
  }
  function switches(){
    return { paused: S.paused, unsaved: '', running: S.paused ? [] : [412], heartbeat: S.heartbeat, inbox_watch: S.inbox, zone: zoneInfo(),
             checkin: { texts: 3, earliest: '07:00', latest: '23:30', first: '09:00', last: '22:00' }, recipes_on: true, recipes: S.recipes };
  }

  /* ---------- the panel's other pages ---------- */
  function home(){
    return {
      device: { id: 'dev-preview', label: 'Preview device' }, paused: S.paused,
      data_repo: { on: true, repo: 'example-user/assistant-data', ok: true, error: '' },
      settings: { source: 'file', ignored: [], switches: [
        { name: 'heartbeat', value: S.heartbeat, note: 'Check-ins every 30 minutes', from: 'file' },
        { name: 'inbox_watch', value: S.inbox, note: 'Hourly', from: 'file' },
        { name: 'agents', value: 'on', note: '', from: 'render' },
        { name: 'daily_limit', value: '$3.00', note: 'Agent runs a day', from: 'file' }
      ] },
      copies: { on: true, day: ymd(0), at: stampAt(0, '03:37'), copy_time: '3:37 AM', keep_days: 30, files: 42, problems: [],
                last_snapshot: stamp(ago(14)), snapshot_days: 14, snapshot_problem: '' },
      devices: [
        { id: 'dev-preview', label: 'Preview device', first: stampAt(-12, '19:20'), until: stampAt(18, '19:20'), last: stamp(ago(1)) },
        { id: 'dev-laptop', label: 'Laptop, Chrome', first: stampAt(-20, '10:02'), until: stampAt(10, '10:02'), last: stamp(ago(200)) }
      ]
    };
  }
  function log(){
    var e = [
      ['todo_check', 'Checked off "Laundry"', 3], ['slot_set', '2 slots to 3 (Studying)', 18], ['draft_redo', 'Asked Opus to rewrite the housing email', 85],
      ['study_pin', 'Pinned "Final review: integration and series"', 150], ['workbook_progress', 'CHEM final review: 41 of 60', 60 * 17],
      ['switch_set', 'Inbox watch on', 60 * 26], ['cards_review', 'Polyatomic ions: 12 right, 3 missed', 60 * 29], ['budget_category', 'food to $300', 60 * 50]
    ];
    return { entries: e.map(function(x, i){
      return { what: x[0], detail: x[1], at: stamp(ago(x[2])), device: i % 3 === 2 ? 'Laptop, Chrome' : 'Preview device', saved: i !== 0, result: i === 5 ? 'refused: already on' : 'ok' };
    }) };
  }
  function trading(){
    return { show: true, kind: 'daily', at: stampAt(0, '07:05'),
             text: 'Trading check\n**Paper account:** $1,000.00 start, $1,004.12 now (+0.4% this week)\n- No trades yesterday: no setup met the rules\n- Watching 3 tickers for a pullback\n| Week | Trades | Result |\n|---|---|---|\n| This week | 1 | +$4.12 |\n| Last week | 3 | −$1.80 |' };
  }
  S.jobs = [
    { id: 'j21', title: 'Compare 3 budget graphing calculators for spring', at: stamp(ago(40)), status: 'asked' },
    { id: 'j20', title: 'Find summer 2027 mechanical engineering internships that take freshmen', at: stampAt(-2, '15:10'), status: 'done', done_at: stampAt(-2, '15:48') },
    { id: 'j19', title: 'Outline for the ENGE final presentation slides', at: stampAt(-5, '11:00'), status: 'done', done_at: stampAt(-5, '11:31') }
  ];
  function jobs(q){
    if(q.id){
      var j = S.jobs.filter(function(x){ return x.id === q.id; })[0] || S.jobs[1];
      return { job: j.title, text: '## What I found\n\n- **Program A** (invented): paid, 10 weeks, open to first-years, apply by Feb 1\n- **Program B** (invented): research assistant, 8 weeks, needs CAD experience\n- **Program C** (invented): design challenge with a summer stipend\n\n| Program | Pay | Deadline |\n|---|---|---|\n| A | $20/hr | Feb 1 |\n| B | stipend | Mar 15 |\n| C | $3,000 | Apr 1 |\n\nNext step: polish the resume project section first.' };
    }
    return { on: true, ready: true, paused: S.paused, today: 1, most: 5, problem: '', jobs: S.jobs };
  }
  function why(q){
    var days = [0, -1, -2, -3].map(function(o){ return { day: ymd(o), name: dayName(o) }; });
    var day = q.day && offsetOf(q.day) <= 0 && offsetOf(q.day) > -4 ? q.day : ymd(0), off = offsetOf(day);
    /* a run every half hour from 7:00 AM; today only up to now */
    var last = off === 0 ? Math.min(33, Math.floor(((et().hour * 60 + et().minute) - 420) / 30)) : 33, runs = [];
    for(var k = 0; k <= last; k++){
      var hm = pad(7 + Math.floor(k / 2)) + ':' + (k % 2 ? '30' : '00');
      var kind = k === 5 || k === 19 ? 'sent' : k === 13 ? 'held' : 'quiet';
      runs.push({ run: clock12(hm), slot: hm, kind: kind, wrote: true, eyes: true,
        text: kind === 'sent' ? (k === 5 ? 'Heads up: the MATH TA posted final room assignments. I drafted a question for you.' : 'ENGE 1215 report is due tonight. Conclusion and appendix B are still open.') : '',
        why: kind === 'sent' ? 'New and time sensitive, and you were not in class.' : kind === 'held' ? 'Worth saying, but you were in a study block, so it waits for the next look.' : 'Nothing new since the last look.',
        offer: kind === 'sent' && k === 5 ? 'Draft a reply to the TA' : '', did: kind === 'sent' ? 'texted you' : kind === 'held' ? 'held it for later' : 'stayed quiet' });
    }
    runs.reverse();
    var n = { runs: runs.length, texted: runs.filter(function(r){ return r.kind === 'sent'; }).length, held: runs.filter(function(r){ return r.kind === 'held'; }).length };
    n.quiet = n.runs - n.texted - n.held;
    return { day: day, days: days, name: dayName(off), counts: n, mode: S.heartbeat, rule: 'At most 3 texts a day, none from 10:00 PM to 9:00 AM.', record: true, snapshots: true, runs: runs };
  }
  function spend(){
    return {
      today_cents: 47, limit_cents: 300, jobs_today: 3, stopped_by_limit: false, agents_on: true,
      today_by_agent: [{ agent: 'assistant-browser', cents: 31, jobs: 2 }, { agent: 'assistant-mail', cents: 16, jobs: 1 }],
      replies_today_cents: 12, month: MONTHS[et().month - 1], left_cents: 1286, credits_cents: 2000, used_cents: 714, month_cents: 503, replies_month_cents: 211,
      counting_since: 'Dec 1', most_credits: 10000, unsaved: '',
      caps: [
        { name: 'job', label: 'one agent run', least: 5, most: 100, cents: 25, usual: 25 },
        { name: 'day', label: 'agent runs a day', least: 50, most: 1000, cents: 300, usual: 300 },
        { name: 'reply', label: 'one text reply', least: 1, most: 20, cents: 4, usual: 3 }
      ],
      heartbeat_cap_cents: 2,
      days: [-1, -2, -3, -4, -5].map(function(o, i){ return { name: dayName(o), cents: [58, 33, 71, 20, 44][i], replies_cents: [14, 9, 17, 6, 11][i] }; })
    };
  }
  function logins(){
    return { browser: { name: 'Cloud browser', note: 'Signed in as you on the sites below. Only agent runs use it.' },
      sites: [
        { id: 'canvas', site: 'Canvas', state: 'working', line: 'Checked ' + clock12(pad(et().hour) + ':00') + ' today', details: ['Reads deadlines, grades and announcements'], check: 'Check it now' },
        { id: 'outlook', site: 'Outlook (school mail)', state: 'working', line: 'Checked this morning', details: ['Drafts and sends school email after your yes'], check: 'Check it now' },
        { id: 'webassign', site: 'WebAssign', state: 'broken', line: 'Signed out ' + dayName(-1).toLowerCase(), details: ['The school sign-in asked for a new code'],
          note: 'Homework due dates still come from Canvas.', check: 'Check it now', fix: 'confirm',
          steps: ['Open WebAssign on your laptop and sign in through the school page', 'Approve the sign-in on your phone', 'Come back here and press the button below'] }
      ] };
  }
  var MEMFILES = {
    'bot/about.md': ['# About him', 'First-year mechanical engineering student.', 'Classes this fall: CHEM 1035, MATH 1226, ENGE 1215, ECON 2005.', '', 'Likes answers short, with the next step first.', 'Studies best in the library in the morning.'],
    'bot/school.md': ['# School', 'Finals week: CHEM 1035, MATH 1226, ECON 2005, then the ENGE 1215 presentation.', 'Tracker codes: 1 sleep, 2 class, 3 studying, 4 homework, 5 gym.', '', 'Prefers workbooks with worked answers he can reveal one step at a time.'],
    'bot/money.md': ['# Money', 'Monthly budget $900. Food is the category to watch.', 'Savings go to Robinhood on the 5th.'],
    'agents/how-to-canvas.md': ['# Canvas notes', 'Course list is on the dashboard; use the Grades tab, not the gradebook export.', 'Quiz pages with LockDown Browser cannot be opened by the agent.']
  };
  function memory(){
    return { applies: 'Edits apply from the next text or job.', copies: { day: ymd(0), at: stampAt(0, '03:37') }, sources: [
      { id: 'bot', title: 'What the texting bot remembers', about: 'Read on every text.', files: ['bot/about.md', 'bot/school.md', 'bot/money.md'].map(function(p){ return { name: p.split('/')[1], path: p, lines: MEMFILES[p].length }; }) },
      { id: 'agents', title: 'Agent notes', about: 'Read by agent runs only.', files: [{ name: 'how-to-canvas.md', path: 'agents/how-to-canvas.md', lines: MEMFILES['agents/how-to-canvas.md'].length }] }
    ] };
  }
  function memoryFile(q){
    var lines = MEMFILES[q.path] || ['(empty)'];
    if(q.day){ return { day: q.day, lines: lines.slice(0, Math.max(1, lines.length - 1)), same: false }; }
    return { name: (q.path || '').split('/').pop(), lines: lines, days: [ymd(0), ymd(-1), ymd(-2), ymd(-7)] };
  }
  S.skills = [
    { slug: 'canvas-quiz-dates', title: 'How to find quiz dates on Canvas', when: 'He asks when a quiz or test is', steps: '1. Open the course Calendar, not Assignments.\n2. Filter to the course.\n3. Quizzes with LockDown Browser show a lock icon: say so.', saved: stampAt(-20, '14:00'), task: 301, texting: true },
    { slug: 'workbook-style', title: 'How to build a study workbook', when: 'Making a workbook for a test', steps: '1. Start with the topics on the review guide.\n2. One worked example per topic, then 3 practice problems.\n3. Answers hidden behind a reveal, step by step.', saved: stampAt(-11, '09:30'), task: 355, edited: stampAt(-9, '21:00'), texting: false }
  ];
  S.style = [{ rule: 'Short emails, greeting and thanks, no long sign-off.' }, { rule: 'To professors: Dear Dr. Lastname. To TAs: first name.' }];
  function skills(){ return { on: true, skills: S.skills, style: S.style, texting: { on: 1, chars: 412 }, most: { texting: 5, texting_chars: 4000, steps: 1200, skills: 20, style: 12 } }; }
  function misc(){
    return { on: true, drive_folder: 'Assistant Misc', max_text: '10 MB', max_bytes: 10485760, drive_on: true, paused: S.paused, used_text: '6.2 MB', max_total_text: '500 MB',
      files: [
        { id: 'f5', name: 'CHEM-1035-equation-sheet.pdf', size_text: '412 KB', added: stampAt(-2, '18:40'), note: 'The sheet we get on the final', decided: 'A document, so it went to Drive.', drive: { state: 'sent', link: 'https://drive.google.com/' } },
        { id: 'f4', name: 'enge-load-test-data.csv', size_text: '38 KB', added: stampAt(-4, '16:05'), note: 'Appendix B data', decided: 'Kept here: you said so.', drive: { state: 'kept' } },
        { id: 'f3', name: 'whiteboard-photo.jpg', size_text: '2.1 MB', added: stampAt(-6, '11:20'), note: 'MATH review session board', decided: 'A photo stays here until you send it.', drive: { state: 'kept' }, from: 'text' },
        { id: 'f2', name: 'lab9-regrade.docx', size_text: '56 KB', added: stampAt(-9, '20:00'), note: '', decided: 'A document, so it went to Drive.', drive: { state: 'failed', why: 'the file name was taken' } }
      ] };
  }
  S.board = { size: [2400, 1600], colors: ['yellow', 'green', 'blue', 'pink', 'orange', 'white'], most: 1000, can_undo: 0, unsaved: '', problem: '', next: 11, notes: [
    { n: 1, text: 'Desk fan with a 3D printed impeller: test 3 blade angles', color: 'yellow', x: 48, y: 48, at: stampAt(-10, '22:10'), from: 'text' },
    { n: 2, text: 'Finals week rule: phone in the backpack during study blocks', color: 'pink', x: 312, y: 48, at: stampAt(-4, '08:05'), from: 'panel' },
    { n: 3, text: 'Spring: look at the design team fair in January', color: 'green', x: 576, y: 72, at: stampAt(-7, '13:30'), from: 'text' },
    { n: 4, text: 'Make the tracker show study hours per class', color: 'blue', x: 48, y: 312, at: stampAt(-2, '21:45'), from: 'panel' },
    { n: 5, text: 'Winter break: learn the basics of SolidWorks too', color: 'orange', x: 312, y: 312, at: stampAt(-1, '19:00'), from: 'text' },
    { n: 6, text: 'Cheap filament deals before the next print batch', color: 'white', x: 576, y: 336, at: stampAt(-12, '17:20'), from: 'text' },
    { n: 7, text: 'Water bottle rocket launcher with a pressure gauge', color: 'yellow', x: 840, y: 72, at: stampAt(-15, '10:10'), from: 'text' },
    { n: 8, text: 'Learn to use the lathe at the makerspace', color: 'green', x: 840, y: 336, at: stampAt(-18, '16:00'), from: 'panel' },
    { n: 9, text: 'Find a cheap anemometer to measure airflow', color: 'white', x: 72, y: 216, at: stampAt(-9, '12:00'), from: 'panel', kind: 'note', near: 1 },
    { n: 10, text: 'Maybe a widget too', color: 'white', x: 72, y: 480, at: stampAt(-2, '21:50'), from: 'panel', kind: 'note', near: 4 }
  ] };
  function notesLibrary(){
    return { on: true, drive: false, max_pdf: 50 * 1024 * 1024, library: {
      folders: [{ id: 'fall', name: 'Fall 2026', parent: '' }, { id: 'chem', name: 'CHEM 1035', parent: 'fall' }, { id: 'math', name: 'MATH 1226', parent: 'fall' },
                { id: 'econ', name: 'ECON 2005', parent: 'fall' }, { id: 'proj', name: 'Projects', parent: '' }],
      books: [
        { id: 'nb1', title: 'CHEM lecture notes', folder: 'chem', cover: 'green', count: 46, updated: stampAt(-1, '11:00') },
        { id: 'nb2', title: 'CHEM final review', folder: 'chem', cover: 'blue', count: 12, updated: stamp(ago(240)) },
        { id: 'nb3', title: 'Calc 2 lecture notes', folder: 'math', cover: 'orange', count: 58, updated: stampAt(-2, '10:20') },
        { id: 'nb4', title: 'Series practice', folder: 'math', cover: 'yellow', count: 9, updated: stamp(ago(150)) },
        { id: 'nb5', title: 'ECON notes', folder: 'econ', cover: 'pink', count: 31, updated: stampAt(-3, '14:45') },
        { id: 'nb6', title: 'Fan project sketches', folder: 'proj', cover: 'gray', count: 7, updated: stampAt(-6, '22:00') },
        { id: 'nb7', title: 'Scratch', folder: '', cover: 'black', count: 3, updated: stampAt(-1, '23:10') },
        { id: 'nb8', title: 'Old lab notebook', folder: 'fall', cover: 'white', count: 4, updated: stampAt(-40, '09:00'), deleted: stampAt(-3, '12:00') }
      ] } };
  }
  function notesBook(q){
    var b = notesLibrary().library.books.filter(function(x){ return x.id === q.id; })[0] || { id: q.id, title: 'Notebook', count: 2 };
    var pages = [];
    for(var k = 0; k < Math.min(b.count || 2, 12); k++){ pages.push({ id: b.id + 'p' + k, w: 612, h: 792, paper: k % 3 === 2 ? 'grid' : 'lined', color: 'white', rev: 1 }); }
    return { book: b, pages: pages, rev: 1 };
  }

  /* ================= the presses ================= */
  function nextN(){ return S.board.next++; }
  function findItem(id){ return S.items.filter(function(i){ return i.id === id; })[0]; }
  var DO = {
    todo_check: function(a){ var d = dayData(a.day || ymd(0)); d.todos.forEach(function(t){ if(t.text === a.item){ t.open = !a.done; } }); return { ok: true }; },
    todo_add: function(a){
      if(!a.item || /,/.test(a.item)){ return { ok: false, why: 'One item at a time, with no commas in it.' }; }
      dayData(a.day || ymd(0)).todos.unshift({ text: a.item, open: true }); return { ok: true };
    },
    slot_set: function(a){
      var d = dayData(a.day || ymd(0)), changed = [];
      (a.slots || []).forEach(function(n){ var s = d.slots[n]; if(s && s.value !== a.code){ changed.push({ slot: n, time: s.time, old: s.value, 'new': a.code }); s.value = a.code; } });
      return { ok: true, changed: changed };
    },
    slot_undo: function(a){ var d = dayData(a.day || ymd(0)); Object.keys(a.back || {}).forEach(function(n){ if(d.slots[n]){ d.slots[n].value = a.back[n]; } }); return { ok: true }; },
    draft_send: function(a){ return moveDraft(a.id, 'sent', 'Sent.'); },
    draft_edit_send: function(a){ var r = moveDraft(a.id, 'sent', 'Sent your version.'); return r; },
    draft_discard: function(a){ return moveDraft(a.id, 'discarded'); },
    draft_redo: function(){ return { ok: true }; },
    study_pin: function(a){ var i = findItem(a.id); if(i){ i.pinned = !!a.pinned; i.pinned_at = a.pinned ? stamp(new Date()) : null; } return { ok: true }; },
    study_item_set: function(a){
      var i = findItem(a.id), unpinned = false;
      if(i){
        ['finished', 'mock'].forEach(function(k){ if(k in a){ i[k] = a[k]; } });
        if('archived' in a){ i.archived = a.archived; i.archived_at = a.archived ? stamp(new Date()) : null; if(a.archived && i.pinned){ i.pinned = false; unpinned = true; } }
      }
      return { ok: true, unpinned: unpinned };
    },
    workbook_progress: function(a){ var i = findItem(a.id); if(i){ i.done = a.done; i.total = a.total; i.opened = stamp(new Date()); } return { ok: true }; },
    switch_set: function(a){
      if(a.name === 'heartbeat'){ S.heartbeat = a.value; } else if(a.name === 'inbox_watch'){ S.inbox = a.value; } else if(a.name === 'time_zone'){ S.zone = a.value || ZONE; }
      return { ok: true, saved: true };
    },
    pause_all: function(){ S.paused = true; return { ok: true, stopped: [412] }; },
    resume_all: function(){ S.paused = false; return { ok: true }; },
    recipe_switch: function(a){ S.recipes.forEach(function(r){ if(r.n === a.number){ r.on = !!a.on; } }); return { ok: true }; },
    recipe_delete: function(a){ S.recipes = S.recipes.filter(function(r){ return r.n !== a.number; }); return { ok: true, recipes: S.recipes }; },
    recipe_edit: function(a){ S.recipes.forEach(function(r){ if(r.n === a.number){ r.name = a.name; r.what = a.what; r.days = a.days; r.times = a.times; } }); return { ok: true, recipes: S.recipes }; },
    recipe_run: function(){ return { ok: true, say: 'Running. It texts you in a minute or two.' }; },
    snooze_set: function(a){ S.snoozed = a.hours ? Date.now() + a.hours * 3600000 : null; return { ok: true }; },
    chat_send: function(a){
      S.chat.push({ who: 'you', text: a.text, at: stamp(new Date()) });
      S.chat.push({ who: 'bot', text: 'This is the preview, so no real answer comes back. In the real panel the bot answers here, the same as a text.', at: stamp(new Date()) });
      return { ok: true, started: true, messages: S.chat };
    },
    chat_clear: function(){ S.chat = []; return { ok: true }; },
    board_add: function(a){
      var near = a.near ? S.board.notes.filter(function(x){ return x.n === a.near; })[0] : null;
      var note = { n: nextN(), text: a.text, color: a.color || 'yellow', x: a.x != null ? a.x : near ? near.x + 24 : 96, y: a.y != null ? a.y : near ? near.y + 168 : 600,
                   at: stamp(new Date()), from: 'panel', kind: a.kind, near: a.near };
      S.board.notes.push(note); return { ok: true, note: note };
    },
    board_edit: function(a){ var n = S.board.notes.filter(function(x){ return x.n === a.n; })[0]; if(n){ n.text = a.text; if(a.color){ n.color = a.color; } } return { ok: true, note: n }; },
    board_move: function(a){ (a.moves || []).forEach(function(m){ S.board.notes.forEach(function(n){ if(n.n === m.n){ n.x = m.x; n.y = m.y; } }); }); return { ok: true }; },
    board_delete: function(a){ S.lastGone = S.board.notes.filter(function(x){ return x.n === a.n; })[0]; S.board.notes = S.board.notes.filter(function(x){ return x.n !== a.n; }); return { ok: true }; },
    board_undo: function(){ if(!S.lastGone){ return { ok: false, why: 'Nothing to put back.' }; } var n = S.lastGone; S.lastGone = null; S.board.notes.push(n); return { ok: true, note: n }; },
    cards_review: function(){ return { ok: true }; },
    cards_star: function(){ return { ok: true }; },
    cards_match: function(a){ var best = Math.min(a.tenths || 9999, 412); return { ok: true, best: best, record: a.tenths < 412 }; },
    study_class_add: function(a){ return { ok: true, label: a.label }; },
    study_class_rename: function(a){ return { ok: true, label: a.to }; },
    study_class_remove: function(){ return { ok: true, tests: 0 }; },
    study_inbox: function(){ return { ok: true, filed: [] }; },
    study_defaults: function(a){ Object.keys(a).forEach(function(k){ S.studyDefaults[k] = a[k]; }); return { ok: true }; },
    memory_line: function(a){ var f = MEMFILES[a.path]; if(f){ if(a.text === null){ f.splice(a.line, 1); } else { f[a.line] = a.text; } } return { ok: true, lines: f, undo: 'u1', applies: 'It applies from the next text.' }; },
    memory_undo: function(){ return { ok: true, lines: [], applies: '' }; },
    memory_restore: function(a){ return { ok: true, lines: MEMFILES[a.path] || [] }; },
    skill_edit: function(a){ S.skills.forEach(function(s){ if(s.slug === a.slug){ Object.keys(a).forEach(function(k){ if(k !== 'slug'){ s[k] = a[k]; } }); } }); return { ok: true, skills: S.skills, texting: { on: S.skills.filter(function(s){ return s.texting; }).length, chars: 412 } }; },
    skill_delete: function(a){ S.skills = S.skills.filter(function(s){ return s.slug !== a.slug; }); return { ok: true, skills: S.skills }; },
    skill_add: function(a){ S.skills.push({ slug: 's' + Date.now(), title: a.title, when: a.when, steps: a.steps, saved: stamp(new Date()), texting: false }); return { ok: true, skills: S.skills }; },
    skill_paste: function(){ return { ok: true, results: [], refused: 0, skills: S.skills, style: S.style }; },
    style_add: function(a){ S.style.push({ rule: a.rule }); return { ok: true, style: S.style }; },
    style_edit: function(a){ if(a.rule === null){ S.style.splice(a.index, 1); } else if(S.style[a.index]){ S.style[a.index].rule = a.rule; } return { ok: true, style: S.style }; },
    login_fix: function(){ return { ok: false, why: 'The sign-in browser is not available in the preview.' }; },
    login_check: function(){ return { ok: true, said: 'It works.' }; },
    check_data_repo: function(){ return { ok: true, made: [] }; },
    copy_memory: function(){ return { ok: true, started: true }; },
    job_send: function(a){ S.jobs.unshift({ id: 'j' + (30 + S.jobs.length), title: a.job, at: stamp(new Date()), status: 'asked' }); return { ok: true, id: S.jobs[0].id }; },
    notes_change: function(){ return { ok: true, library: notesLibrary().library }; },
    notes_save: function(a){ var revs = {}; Object.keys(a.pages || {}).forEach(function(p){ revs[p] = 2; }); return { ok: true, revs: revs, rev: (a.rev || 1) + 1 }; },
    budget_total: function(a){ S.budget.total = a.dollars ? a.dollars * 100 : 0; return { ok: true, said: 'Saved.' }; },
    budget_category: function(a){ if(a.dollars){ S.budget.limits[a.name] = a.dollars * 100; } else { delete S.budget.limits[a.name]; } return { ok: true, said: 'Saved.' }; }
  };
  function moveDraft(id, status, said){
    var d = S.waiting.filter(function(x){ return x.id === id; })[0];
    S.waiting = S.waiting.filter(function(x){ return x.id !== id; });
    if(d){ S.handled.unshift({ subject: d.subject, to: d.to, saved: stamp(new Date()), status: status, note: '' }); }
    return { ok: true, said: said };
  }

  /* ================= routing ================= */
  var GET = {
    '/panel/home': home, '/panel/pulse': pulse, '/panel/today': today, '/panel/waiting': waiting, '/panel/study': study,
    '/panel/study/workbook': function(q){ return workbook(q.id); }, '/panel/study/cards': function(q){ return cardSet(q.set); },
    '/panel/budget': budget, '/panel/morning': morning, '/panel/switches': switches, '/panel/log': log,
    '/panel/chat': function(){ return { messages: S.chat, busy: false }; }, '/panel/trading': trading, '/panel/jobs': jobs,
    '/panel/why': why, '/panel/snapshot': function(q){ return { kept: true, text: 'Run at ' + (q.run || '') + '\nCalendar: study block until ' + clock12(pad((et().hour + 1) % 24) + ':00') + '\nCanvas: no new items\nMail: 0 new that need you\nTo-dos open: 6\nDecision: stay quiet' }; },
    '/panel/spend': spend, '/panel/logins': logins, '/panel/memory': memory, '/panel/memory/file': memoryFile,
    '/panel/recipes': function(){ return { on: true, paused: S.paused, recipes: S.recipes, days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], cap: 25 }; },
    '/panel/skills': skills, '/panel/misc': misc,
    '/panel/misc/file': function(q){ return { name: 'preview-' + (q.id || 'file') + '.txt', type: 'text/plain', data: btoa('This is a preview file. The real one stays on the bot.\n') }; },
    '/panel/board': function(){ return S.board; },
    '/panel/notes': notesLibrary, '/panel/notes/book': notesBook, '/panel/notes/pages': function(){ return { pages: {} }; },
    '/panel/notes/drive': function(){ return { on: false, why: 'Drive is not connected in the preview.' }; }
  };
  function query(text){
    var q = {};
    (text || '').split('&').forEach(function(p){ if(!p){ return; } var kv = p.split('='); q[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' ')); });
    return q;
  }
  function answer(method, path, q, args){
    if(path.indexOf('/panel/do/') === 0){
      var name = path.slice('/panel/do/'.length), fn = DO[name];
      if(!fn){ console.log('[preview stub] press with no special answer:', name, args); return { ok: true }; }
      return fn(args || {});
    }
    if(path === '/dash/logout'){ return { ok: true }; }
    if(path === '/dash/login' || path === '/dash/login/code'){ return { token: 'preview-device-token-0000' }; }
    if(GET[path]){ var out = GET[path](q); return out == null ? {} : out; }
    console.log('[preview stub] unknown path, answered {}:', method, path + (Object.keys(q).length ? '?' + JSON.stringify(q) : ''));
    return {};
  }

  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function(input, init){
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if(url.indexOf(API) !== 0){
      if(!realFetch){ return Promise.reject(new Error('no fetch')); }
      return realFetch(input, init);
    }
    var rest = url.slice(API.length), cut = rest.indexOf('?');
    var path = cut >= 0 ? rest.slice(0, cut) : rest, q = query(cut >= 0 ? rest.slice(cut + 1) : '');
    var method = ((init && init.method) || 'GET').toUpperCase(), args = null;
    if(init && typeof init.body === 'string'){ try{ args = JSON.parse(init.body); }catch(e){ args = null; } }
    var body;
    try{ body = copy(answer(method, path, q, args)); }
    catch(e){ console.log('[preview stub] the fake answer for ' + path + ' failed:', e); body = {}; }
    return new Promise(function(done){
      setTimeout(function(){
        done(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }, 40 + Math.floor(Math.random() * 80));   /* a little delay, so the skeletons show for a moment */
    });
  };

  /* ================= the workbook frame ================= */
  /* Both apps point a sandboxed iframe at the bot for a workbook. Instead of loading the bot, show a small static
     page (no scripts or styles: the page's own CSP would block them in a srcdoc frame). */
  try{
    var desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
    Object.defineProperty(HTMLIFrameElement.prototype, 'src', {
      configurable: true, enumerable: desc.enumerable,
      get: function(){ return desc.get.call(this); },
      set: function(v){
        if(String(v).indexOf(API) !== 0){ desc.set.call(this, v); return; }
        var id = String(v).split('preview-')[1] || '', i = findItem(id) || { title: 'Workbook', 'class': '', done: 0, total: 0 };
        var qs = '';
        for(var k = 1; k <= 4; k++){
          qs += '<h3>Question ' + k + '</h3><p>' + (i['class'] === 'MATH 1226' ? 'Decide whether the series converges and name the test you used: the sum from n = 1 to infinity of n / ' + (k + 1) + '^n.' :
                i['class'] === 'CHEM 1035' ? 'A 25.0 g sample of water warms from 21.4 °C to ' + (30 + k) + '.0 °C. How much heat did it absorb? (c = 4.184 J/g·°C)' :
                'Explain the effect of a binding price ' + (k % 2 ? 'ceiling' : 'floor') + ' on consumer and producer surplus.') + '</p><p><i>Answer hidden. In the real workbook you reveal it step by step.</i></p><hr>';
        }
        this.setAttribute('srcdoc', '<!DOCTYPE html><html><body bgcolor="#111111" text="#e8e8e8"><font face="sans-serif"><h2>' + i.title + '</h2><p>' + i['class'] +
          (i.total ? ' &middot; ' + i.done + ' of ' + i.total + ' done' : '') + '</p><p><b>Preview:</b> the real workbook is served by the bot.</p><hr>' + qs + '</font></body></html>');
      }
    });
  }catch(e){}
})();
