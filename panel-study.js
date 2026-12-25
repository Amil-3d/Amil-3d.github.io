/* The Study area of the panel: Schedule, Library, Pinned and Archive (Notes is notes.js).
   Like the rest of the panel it holds no data. Everything is fetched from the bot after the login,
   every value is put on the page as text, and every button goes through Panel.press(), so the bot
   writes each press to the log. Styles come only from panel.css.
   A workbook is a page somebody else wrote, so it never runs in this page. It is shown in a sealed
   frame that the bot serves by itself: the frame has no login, cannot reach this page or its buttons,
   and cannot reach the network. It can only send this page a message with its progress, which this
   page checks and saves through a button. */
(function(){
  var P = window.Panel, el = P.el, twice = P.twice, toggle = P.toggle, Login = window.AssistantLogin;
  /* what a library item is: a workbook, a mock or practice test (a workbook the bot marks as one), or a card set */
  var SORTS = [['workbook', 'Workbooks'], ['mock', 'Mock tests'], ['cards', 'Cards']];
  function sortOf(i){ return i.kind === 'cards' ? 'cards' : i.mock ? 'mock' : 'workbook'; }
  /* where a workbook (or mock test) stands, from the progress the bot keeps for it:
     new = never opened (no progress saved), complete = finished: he marked it finished, or every question is done
     (done of total, total above 0), open = opened but not finished (also one that was opened and does not count
     its questions). The key stays "complete" so the sections he hid on this device stay hidden. */
  var STAGES = [['open', 'Open', 'Started, not finished'], ['new', 'New', 'Not started yet'], ['complete', 'Finished', 'Marked finished, or every question done']];
  /* which sections the Library shows; kept on this device, all on until he turns one off */
  var showing = (function(){
    var on = { open: true, 'new': true, complete: true, cards: true };
    try{ var kept = JSON.parse(localStorage.getItem('study-sections') || 'null'); if(kept){ Object.keys(on).forEach(function(k){ if(kept[k] === false){ on[k] = false; } }); } }catch(e){}
    return on;
  })();
  function keepShowing(){ try{ localStorage.setItem('study-sections', JSON.stringify(showing)); }catch(e){} }
  function stageOf(i){
    if(i.finished || (i.total && i.done >= i.total)){ return 'complete'; }
    return i.opened || i.done ? 'open' : 'new';
  }
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var view = 'plan', body = null, run = 0, data = null, search = '', listener = null, leave = null;
  var inside = false;   /* a workbook or a card set is open */
  var shelf = null, part = null;   /* the notebook open in the Library (null is everything) and its section (null is all of it) */

  /* ---------- small helpers ---------- */
  function line(parent, cls, text){ var p = el('p', cls, text); parent.appendChild(p); return p; }
  function dayText(iso, withDay){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if(!m){ return iso || ''; }
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return (withDay ? DAYS[d.getDay()] + ' ' : '') + MONTHS[d.getMonth()] + ' ' + d.getDate();
  }
  function left(n){ return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? 'done' : 'in ' + n + ' days'; }
  function told(r, good){
    if(r.status !== 200){ return false; }
    if(r.body.ok === false || r.body.started === false){ P.say(r.body.why || 'That did not work.', true); return false; }
    P.say(good || r.body.said || '');
    return true;
  }
  function field(parent, label, type, value){
    parent.appendChild(el('label', 'p-label', label));
    var input = el(type === 'area' ? 'textarea' : 'input', 'p-input' + (type === 'area' ? ' p-area p-area-short' : ''));
    if(type !== 'area'){ input.type = type || 'text'; }
    input.value = value == null ? '' : value;
    input.setAttribute('aria-label', label);
    parent.appendChild(input);
    return input;
  }
  function picker(parent, label, options, value){
    parent.appendChild(el('label', 'p-label', label));
    var s = el('select', 'p-input');
    s.setAttribute('aria-label', label);
    options.forEach(function(o){
      var opt = el('option', '', o[1]);
      opt.value = String(o[0]);
      if(String(o[0]) === String(value)){ opt.selected = true; }
      s.appendChild(opt);
    });
    parent.appendChild(s);
    return s;
  }
  function range(from, to){ var out = []; for(var i = from; i <= to; i++){ out.push(i); } return out; }
  function clear(){
    if(leave){ var go = leave; leave = null; go(); }
    if(listener){ window.removeEventListener('message', listener); listener = null; }
    closeMenu();
    document.documentElement.classList.remove('p-book-open');
    if(document.fullscreenElement && document.exitFullscreen){ try{ document.exitFullscreen(); }catch(e){} }
    body.textContent = '';
  }
  function fetchAll(then){
    var mine = ++run;
    return P.ask('/panel/study').then(function(r){
      if(mine !== run){ return; }
      if(r.status !== 200){ clear(); line(body, 'p-empty', 'That could not be read just now. Try again in a minute.'); return; }
      data = r.body;
      /* archived items are put away: every view but the Archive works from the rest */
      if(data.on){
        var all = data.items || [];
        data.archived = all.filter(function(i){ return i.archived; });
        data.items = all.filter(function(i){ return !i.archived; });
      }
      if(!data.on){ clear(); line(P.card(body, 'Study'), 'p-empty', data.why || 'The study library is off.'); return; }
      then(data);
    }).catch(function(e){
      if(e.message !== 'signed out' && mine === run){ clear(); line(body, 'p-empty', 'The bot did not answer. Try again in a minute.'); }
    });
  }
  /* A press answered after they opened a workbook, a card set or another tab must not draw over it */
  function moved(v){ return inside || view !== v; }
  function refresh(){ if(!inside){ SHOW[view](); } }

  /* ---------- Schedule ---------- */
  var editing = null;
  function showPlan(){
    if(moved('plan')){ return; }
    fetchAll(function(d){
      clear();
      var today = d.tests.filter(function(t){ return t.today && t.on && !t.past; });
      var cols = P.columns(body, 3), c = P.card(cols[0], 'Today');
      if(!today.length){ line(c, 'p-empty', 'Nothing planned for today.'); }
      else{
        var list = P.rows(c);
        today.forEach(function(t){
          var n = material(t).length, li = P.row(list, t['class'] + ': ' + t.title, t.minutes + ' min', 'Test ' + left(t.days_left) + ', ' + dayText(t.date, true) +
            (n === 1 ? ' · ' + material(t)[0].title : n ? ' · ' + n + ' to study from' : ' · nothing in the library for it yet'));
          var b = el('button', 'p-study-open');   /* the whole row opens what there is for that test */
          b.type = 'button';
          while(li.firstChild){ b.appendChild(li.firstChild); }
          b.addEventListener('click', function(){ openFor(t); });
          li.appendChild(b);
        });
      }
      /* what the coach would do with today, when the panel already knows */
      var plan = P.ask.peek && P.ask.peek('/panel/coach'), blocks = plan && Array.isArray(plan.blocks) ? plan.blocks.filter(function(x){ return !x.done; }) : [];
      var ca = el('div', 'p-actions');
      P.button(ca, blocks.length ? 'Coach: ' + blocks.length + (blocks.length === 1 ? ' thing' : ' things') + ' for today, ' + blocks.reduce(function(a, x){ return a + (x.minutes || 0); }, 0) + ' min' : 'See what the coach suggests',
               'quiet p-link', function(){ P.go('coach'); });
      c.appendChild(ca);
      weekCard(cols[0], d);

      c = P.card(cols[1], 'Tests');
      var coming = d.tests.filter(function(t){ return !t.past; });
      if(!coming.length){ line(c, 'p-empty', 'No tests yet. Check Canvas below, or add one.'); }
      else{
        line(c, 'p-note', 'Study days count back from each test. Canvas never overwrites what you change.');
        list = P.rows(c);
        coming.forEach(function(t){ testRow(list, t, d); });
      }

      c = P.card(cols[2], 'Add a test');
      var box = el('div', 'p-edit p-add-box');
      var cls = picker(box, 'Class', d.classes.map(function(x){ return [x, x]; }).concat([['', 'Another class']]), d.classes[0] || '');
      var other = field(box, 'Class name', 'text', '');
      other.hidden = d.classes.length > 0;
      other.previousSibling.hidden = other.hidden;
      cls.addEventListener('change', function(){ other.hidden = cls.value !== ''; other.previousSibling.hidden = other.hidden; });
      var title = field(box, 'What it is', 'text', '');
      title.placeholder = 'Exam 3';
      title.maxLength = 80;
      var date = field(box, 'Date', 'date', '');
      date.min = d.today;
      var a = el('div', 'p-actions');
      P.button(a, 'Add', 'main', function(b){
        P.press('study_test_add', { 'class': cls.value || other.value, title: title.value, date: date.value }, b)
          .then(function(r){ if(told(r, 'Added.')){ showPlan(); } }).catch(function(){});
      });
      box.appendChild(a);
      c.appendChild(box);

      c = P.card(cols[2], 'Your usual plan');
      box = el('div', 'p-edit p-add-box');
      var start = picker(box, 'Start studying this many days before', range(d.limits.start_days[0], d.limits.start_days[1]).map(function(n){ return [n, n + (n === 1 ? ' day' : ' days')]; }), d.defaults.start_days);
      var mins = picker(box, 'One session is', range(1, 12).map(function(n){ return [n * 15, n * 15 + ' minutes']; }), d.defaults.minutes);
      function setUsual(args, s){ P.press('study_defaults', args, s).then(function(r){ if(told(r, 'Saved. Tests without their own plan follow it.')){ showPlan(); } }).catch(function(){}); }
      start.addEventListener('change', function(){ setUsual({ start_days: +start.value }, start); });
      mins.addEventListener('change', function(){ setUsual({ minutes: +mins.value }, mins); });
      c.appendChild(box);
      list = P.rows(c);
      var q = el('li', 'p-row-with-btn'), text = el('div');
      text.appendChild(el('div', 'p-row-main', 'Plan for quizzes too'));
      text.appendChild(el('div', 'p-row-sub', 'New quizzes from Canvas start with study days. Off: they are listed without any.'));
      q.appendChild(text);
      toggle(q, !!d.defaults.quiz, 'Plan for quizzes', function(on, b){ setUsual({ quiz: on }, b); });
      list.appendChild(q);

      c = P.card(cols[0], 'Canvas');
      list = P.rows(c);
      var f = d.feed || {};
      P.row(list, 'Calendar', f.at ? P.when(f.at) : 'not read yet',
            !f.set ? 'No Canvas feed is set in the bot\'s settings.' : 'Read once a day for tests and quizzes. Free, no model.',
            f.at ? (f.ok ? f.found + ' tests and quizzes on it' : 'It did not answer last time') : '');
      var s = d.syllabus || {};
      P.row(list, 'Syllabi', s.running ? 'reading now' : (s.at ? P.when(s.at) : 'not read yet'),
            'One read-only run opens Canvas and looks for test dates that are not on the calendar. A few cents.',
            s.result ? 'Last time: ' + s.result : '');
      a = el('div', 'p-actions');
      P.button(a, 'Check Canvas for tests', '', function(b){
        P.press('study_feed', {}, b).then(function(r){ if(told(r)){ showPlan(); } }).catch(function(){});
      });
      P.button(a, 'Read my syllabi', '', function(b){
        P.press('study_syllabus', {}, b).then(function(r){ if(told(r, 'Started. It takes a few minutes, and I text you if it finds a test.')){ showPlan(); } }).catch(function(){});
      });
      c.appendChild(a);

      asksCard(d, cols[1]);
    });
  }
  /* what the library has for one test, or failing that for its class */
  function material(t){
    var mine = data.items.filter(function(i){ return i['class'] === t['class']; }), own = mine.filter(function(i){ return i.test && i.test === t.title; });
    return own.length ? own : mine;
  }
  function openFor(t){
    var all = material(t);
    if(all.length === 1){ if(all[0].kind === 'cards'){ review(all[0].id); } else { openBook(all[0].id); } return; }
    search = '';
    shelf = t['class'];
    part = all.length && all[0].test === t.title ? t.title : null;
    P.go('study/library');
  }
  /* The study days ahead side by side, so a crowded one shows before it comes */
  function weekCard(root, d){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.today || '');
    if(!m){ return; }
    var tests = d.tests.filter(function(t){ return !t.past; });
    if(!tests.length){ return; }
    var c = P.card(root, 'Next 7 days'), ul = el('ul', 'p-week');
    for(var i = 0; i < 7; i++){
      var at = new Date(+m[1], +m[2] - 1, +m[3] + i), iso = at.getFullYear() + '-' + ('0' + (at.getMonth() + 1)).slice(-2) + '-' + ('0' + at.getDate()).slice(-2);
      var on = tests.filter(function(t){ return t.on && (t.sessions.indexOf(iso) >= 0 || (!i && t.today)); });
      var mins = on.reduce(function(a, t){ return a + t.minutes; }, 0), li = el('li', mins > 120 ? 'full' : mins ? '' : 'none');
      li.appendChild(el('span', '', i ? DAYS[at.getDay()] : 'Today'));
      li.appendChild(el('b', '', mins ? (mins < 60 ? mins + 'm' : Math.floor(mins / 60) + 'h' + (mins % 60 ? ' ' + mins % 60 : '')) : '0'));
      tests.forEach(function(t){ if(t.date === iso){ li.appendChild(el('em', '', t['class'] + ' ' + (t.kind || 'test'))); } });
      li.title = on.map(function(t){ return t['class'] + ': ' + t.title + ', ' + t.minutes + ' min'; }).join('\n');
      ul.appendChild(li);
    }
    c.appendChild(ul);
  }
  function testRow(list, t, d){
    var plan = !t.on ? 'No study days (switched off)'
      : (t.sessions.length ? 'Study ' + t.sessions.map(function(x){ return dayText(x); }).join(', ') + ' · ' + t.minutes + ' min each' : 'Study days are all behind you');
    var li = P.row(list, t['class'] + ': ' + t.title, dayText(t.date, true) + ' · ' + left(t.days_left), plan,
                   (t.source === 'canvas' ? 'From Canvas' : t.source === 'syllabus' ? 'From your syllabus' : 'Added by you') +
                   (t.date_edited ? ' · date changed by you' : '') + (t.kind === 'quiz' ? ' · quiz' : ''));
    var a = el('div', 'p-actions');
    P.button(a, editing === t.id ? 'Close' : 'Change', 'quiet p-link', function(){ editing = editing === t.id ? null : t.id; showPlan(); });
    var n = material(t).length;
    if(n){ P.button(a, 'Study material (' + n + ')', 'quiet p-link', function(){ openFor(t); }); }
    li.appendChild(a);
    if(editing !== t.id){ return; }
    var box = el('div', 'p-edit');
    function set(args, btn, good){ P.press('study_test_set', Object.assign({ id: t.id }, args), btn).then(function(r){ if(told(r, good || 'Saved.')){ showPlan(); } }).catch(function(){}); }
    var date = field(box, 'Date', 'date', t.date);
    date.addEventListener('change', function(){ if(date.value){ set({ date: date.value }, date); } });
    var start = picker(box, 'Start studying', [['', 'Your usual (' + d.defaults.start_days + ' days before)']].concat(
      range(d.limits.start_days[0], d.limits.start_days[1]).map(function(n){ return [n, n + (n === 1 ? ' day before' : ' days before')]; })), t.own_start ? t.start_days : '');
    start.addEventListener('change', function(){ set({ start_days: start.value === '' ? null : +start.value }, start); });
    var mins = picker(box, 'One session is', [['', 'Your usual (' + d.defaults.minutes + ' minutes)']].concat(
      range(1, 12).map(function(n){ return [n * 15, n * 15 + ' minutes']; })), t.own_minutes ? t.minutes : '');
    mins.addEventListener('change', function(){ set({ minutes: mins.value === '' ? null : +mins.value }, mins); });
    var acts = el('div', 'p-actions');
    P.button(acts, t.on ? 'Stop planning for this one' : 'Plan for this one', '', function(b){ set({ on: !t.on }, b); });
    twice(acts, 'Delete', 'Tap again to delete', 'quiet p-link p-danger-link', function(b){
      P.press('study_test_delete', { id: t.id }, b).then(function(r){ if(told(r, 'Deleted.')){ editing = null; showPlan(); } }).catch(function(){});
    });
    box.appendChild(acts);
    if(d.offload.ready){
      var notes = field(box, 'Make a workbook and cards for it: what should it cover?', 'area', '');
      notes.maxLength = 1200;
      notes.placeholder = 'Chapters, topics, what you keep getting wrong';
      var more = el('div', 'p-actions');
      P.button(more, 'Ask the Claude app', 'main', function(b){
        P.press('study_make', { test_id: t.id, notes: notes.value }, b).then(function(r){ if(told(r)){ editing = null; showPlan(); } }).catch(function(){});
      });
      box.appendChild(more);
    }
    li.appendChild(box);
  }
  function asksCard(d, root){
    if(!d.offload.ready){ return; }
    var c = P.card(root, 'Workbooks from the Claude app');
    line(c, 'p-note', 'Made in the Claude app, up to ' + d.offload.most + ' a day. Open a test above to ask.');
    if(!d.offload.asks.length){ line(c, 'p-empty', 'Nothing asked yet.'); return; }
    var list = P.rows(c);
    d.offload.asks.forEach(function(k){
      var li = P.row(list, k['class'] + (k.test ? ': ' + k.test : ''), P.when(k.at), k.make + (k.notes ? ' · ' + k.notes : ''), '');
      P.pill(li.querySelector('.p-row-top'), k.status === 'arrived' ? 'in your library' : 'asked', k.status === 'arrived' ? 'ok' : '');
    });
  }

  /* ---------- Library ---------- */
  /* The Library is laid out like a notebook: each class is a notebook down the side, each test is a
     section across the top, and each workbook or card set is a page in it. */
  function showLibrary(){
    if(moved('library')){ return; }
    fetchAll(function(d){
      clear();
      var find = el('input', 'p-input p-find'), c;
      find.type = 'search';
      find.value = search;
      find.placeholder = 'Search every notebook: a class, a test or a title';
      find.setAttribute('aria-label', 'Search the library');
      body.appendChild(find);
      var book = el('div', 'p-book'), rail = el('nav', 'p-book-rail'), side = el('div', 'p-book-side');
      rail.setAttribute('aria-label', 'Notebooks');
      book.appendChild(rail);
      book.appendChild(side);
      body.appendChild(book);
      var names = d.classes.slice();
      d.items.forEach(function(i){ if(i['class'] && names.indexOf(i['class']) < 0){ names.push(i['class']); } });
      names.sort(function(a, b){ return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
      if(shelf !== null && names.indexOf(shelf) < 0){ shelf = null; part = null; }
      function stored(n){ return d.archived.some(function(i){ return i['class'] === n; }); }
      function byDate(a, b){ return (a.test_date || '9999') + a.title < (b.test_date || '9999') + b.title ? -1 : 1; }
      function tab(parent, cls, label, count, on, go){
        var b = P.button(parent, label, cls, go);
        if(count !== null){ b.appendChild(el('span', 'p-book-count', String(count))); }
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        return b;
      }
      function draw(){
        rail.textContent = '';
        side.textContent = '';
        var words = search.toLowerCase().split(/\s+/).filter(Boolean);
        if(words.length){
          /* a search looks through every notebook at once */
          var hits = d.items.concat(d.archived).filter(function(i){
            var hay = (i['class'] + ' ' + i.test + ' ' + i.title + ' ' + (i.kind === 'cards' ? 'cards flashcards' : i.mock ? 'mock test practice' : 'workbook')).toLowerCase();
            return words.every(function(w){ return hay.indexOf(w) >= 0; });
          }).sort(byDate);
          book.classList.add('p-book-flat');
          var rc = P.card(side, hits.length ? 'Found ' + hits.length : 'Nothing matches');
          if(!hits.length){ line(rc, 'p-empty', 'Try fewer words.'); return; }
          var rl = P.rows(rc);
          rl.classList.add('p-lib');
          hits.forEach(function(i){ itemRow(rl, i, true); });
          return;
        }
        book.classList.remove('p-book-flat');
        tab(rail, 'p-book-tab', 'Everything', d.items.length, shelf === null, function(){ shelf = null; part = null; draw(); });
        names.forEach(function(n){
          tab(rail, 'p-book-tab', n, d.items.filter(function(i){ return i['class'] === n; }).length, shelf === n,
              function(){ shelf = n; part = null; draw(); });
        });
        var mine = d.items.filter(function(i){ return shelf === null || i['class'] === shelf; }).sort(byDate);
        if(shelf === null){
          /* everything, in the same sections as a notebook: Open, New, Finished, then Cards; each card is one section */
          if(!mine.length){ line(P.card(side, 'Nothing here yet'), 'p-empty', 'Workbooks and card sets land here from the drop folder, or add a file below.'); return; }
          sections(P.card(side, 'Everything'), mine, true);
          return;
        }
        var tests = [];
        mine.forEach(function(i){ var t = i.test || ''; if(tests.indexOf(t) < 0){ tests.push(t); } });
        if(part !== null && tests.indexOf(part) < 0){ part = null; }
        var pc = P.card(side, shelf);
        classTools(pc, shelf, mine.length, d.archived.filter(function(i){ return i['class'] === shelf; }).length);
        if(!mine.length && stored(shelf)){ line(pc, 'p-empty', 'Everything in ' + shelf + ' is in the Archive.'); return; }
        if(!mine.length){ line(pc, 'p-empty', 'Nothing in ' + shelf + ' yet. Add a file below, or export one from its Claude project.'); return; }
        if(tests.length > 1){
          var secs = el('div', 'p-chips p-book-secs');
          tab(secs, 'p-chip', 'All', null, part === null, function(){ part = null; draw(); });
          tests.forEach(function(t){ tab(secs, 'p-chip', t || 'No test', null, part === t, function(){ part = t; draw(); }); });
          pc.appendChild(secs);
        }
        /* the class's pages in the same sections as Everything: Open, Complete, New, then Cards */
        var shown = mine.filter(function(i){ return part === null || (i.test || '') === part; });
        sections(pc, shown, false);
      }
      /* splits pages into Open, Complete and New (workbooks and mock tests) and Cards, and hands each to draw.
         In each section, opened pages come first, the latest opened on top; the rest follow newest added first. */
      function newest(a, b){
        var ao = a.opened || '', bo = b.opened || '';
        if(ao !== bo){ return !ao ? 1 : !bo ? -1 : ao < bo ? 1 : -1; }
        var aa = a.added || '', ba = b.added || '';
        if(aa !== ba){ return aa < ba ? 1 : -1; }
        return a.title < b.title ? -1 : 1;
      }
      /* A row of checks to show or hide each section, then each section as its own ruled block with a
         coloured edge and its count: Open, New, Complete, then Cards. */
      function sections(parent, list, wide){
        var books = list.filter(function(i){ return i.kind !== 'cards'; });
        var groups = STAGES.map(function(k){
          return { key: k[0], label: k[1], note: k[2], items: books.filter(function(i){ return stageOf(i) === k[0]; }).sort(newest) };
        });
        groups.push({ key: 'cards', label: 'Cards', items: list.filter(function(i){ return i.kind === 'cards'; }).sort(newest) });
        var bar = el('div', 'p-stage-filter');
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', 'Show sections');
        bar.appendChild(el('span', 'p-stage-filter-label', 'Show'));
        groups.forEach(function(g){
          var b = el('button', 'p-btn p-stage-toggle p-stage-' + g.key);
          b.type = 'button';
          b.setAttribute('role', 'checkbox');
          b.setAttribute('aria-checked', showing[g.key] ? 'true' : 'false');
          b.appendChild(el('span', 'p-check', showing[g.key] ? '✓' : ''));
          b.appendChild(el('span', '', g.label));
          b.appendChild(el('span', 'p-stage-toggle-count', String(g.items.length)));
          b.addEventListener('click', function(){ showing[g.key] = !showing[g.key]; keepShowing(); draw(); });
          bar.appendChild(b);
        });
        parent.appendChild(bar);
        var shownAny = false;
        groups.forEach(function(g){
          if(!showing[g.key]){ return; }
          if(!g.items.length){ return; }   /* its check above says 0 */
          shownAny = true;
          block(parent, g.key, g.label, g.items, wide);
        });
        if(!shownAny && list.length){ line(parent, 'p-empty p-stage-off', 'What is here is hidden. Tick a check above to see it.'); }
      }
      function block(parent, key, label, items, wide){
        var box = el('section', 'p-stage p-stage-' + key);
        var head = el('div', 'p-stage-head');
        head.appendChild(el('h3', 'p-stage-title', label));
        head.appendChild(el('span', 'p-stage-count', String(items.length)));
        box.appendChild(head);
        var l = P.rows(box);
        l.classList.add('p-lib');
        items.forEach(function(i){ itemRow(l, i, wide, true); });
        parent.appendChild(box);
      }
      /* rename or remove the open notebook (a class or a project): its tests and pages move with a new name, and
         Canvas uses the new name too. A removed one stays gone, and Canvas does not bring it back. */
      function classTools(pc, name, count, stored){
        var a = el('div', 'p-actions p-class-tools');
        P.button(a, 'Rename', 'quiet p-link', function(){
          a.textContent = '';
          var box = el('div', 'p-edit');
          var input = field(box, 'New name for ' + name, 'text', name);
          input.maxLength = 30;
          var b2 = el('div', 'p-actions');
          P.button(b2, 'Save', 'main', function(b){
            var to = input.value.trim();
            if(!to){ P.say('Give it a name.', true); return; }
            P.press('study_class_rename', { label: name, to: to }, b).then(function(r){
              if(told(r, 'Renamed to ' + r.body.label + '.')){ shelf = r.body.label; showLibrary(); }
            }).catch(function(){});
          });
          P.button(b2, 'Cancel', 'quiet p-link', function(){ draw(); });
          box.appendChild(b2);
          a.appendChild(box);
          input.focus();
        });
        if(count || stored){
          /* the whole notebook at once (Amil, Dec 16): Archive puts it and every page away with a way back,
             Delete takes it and every page for good, archived pages too */
          P.button(a, 'Archive notebook', 'quiet p-link', function(b){ archiveClass(name, true, b); });
          deleteClass(a, name, count + stored);
        }
        else{
          twice(a, 'Remove notebook', 'Tap again to remove ' + name + ' and its tests', 'quiet p-link p-danger-link', function(b){
            P.press('study_class_remove', { label: name }, b).then(function(r){
              if(told(r, 'Removed ' + name + (r.body.tests ? ', with its ' + r.body.tests + (r.body.tests === 1 ? ' test.' : ' tests.') : '.'))){ shelf = null; showLibrary(); }
            }).catch(function(){});
          });
        }
        pc.appendChild(a);
      }
      find.addEventListener('input', function(){ search = find.value; draw(); });
      draw();

      var adds = P.columns(body, 2);
      c = P.card(adds[0], 'Add a notebook');
      line(c, 'p-note', 'A class or a project, like the DC motor project. Open a notebook on the left to rename or remove it.');
      var cbox = el('div', 'p-edit p-add-box');
      var cname = field(cbox, 'Name', 'text', '');
      cname.maxLength = 30;
      cname.placeholder = 'Econ, DC motor project ...';
      var ca = el('div', 'p-actions');
      P.button(ca, 'Add notebook', 'main', function(b){
        var n = cname.value.trim();
        if(!n){ P.say('Give it a name.', true); return; }
        P.press('study_class_add', { label: n }, b).then(function(r){ if(told(r, 'Added ' + r.body.label + '.')){ shelf = r.body.label; showLibrary(); } }).catch(function(){});
      });
      cbox.appendChild(ca);
      c.appendChild(cbox);

      c = P.card(adds[1], 'Add a file');
      line(c, 'p-note', 'A workbook (.html) or a card set (.json). It is filed the same way as the drop folder.');
      var box = el('div', 'p-edit p-add-box');
      box.appendChild(el('label', 'p-label', 'File'));
      var file = el('input', 'p-input p-file-input');
      file.type = 'file';
      file.accept = '.html,.htm,.json,text/html,application/json';
      file.setAttribute('aria-label', 'File');
      box.appendChild(file);
      var cls = picker(box, 'Notebook', [['', 'As the file says']].concat(d.classes.map(function(x){ return [x, x]; })), '');
      var test = field(box, 'Test (optional)', 'text', '');
      test.maxLength = 80;
      var a = el('div', 'p-actions');
      P.button(a, 'Add to the library', 'main', function(b){
        var f = file.files && file.files[0];
        if(!f){ P.say('Pick a file first.', true); return; }
        if(f.size > 2000000){ P.say('That file is over 2 MB.', true); return; }
        var reader = new FileReader();
        reader.onload = function(){
          P.press('study_upload', { name: f.name, text: String(reader.result), 'class': cls.value, test: test.value }, b)
            .then(function(r){ if(told(r)){ showLibrary(); } }).catch(function(){});
        };
        reader.onerror = function(){ P.say('That file could not be read.', true); };
        reader.readAsText(f);
      });
      P.button(a, 'Check the drop folder', '', function(b){
        P.press('study_inbox', {}, b).then(function(r){
          if(told(r, r.body.filed && r.body.filed.length ? 'Filed ' + r.body.filed.length + '.' : 'Nothing new in the drop folder.')){ showLibrary(); }
        }).catch(function(){});
      });
      box.appendChild(a);
      c.appendChild(box);
      line(c, 'p-row-meta', 'The drop folder is checked every ' + d.inbox.every_minutes + ' minutes.' + (d.inbox.problem ? ' Last check failed.' : ''));
    });
  }
  /* staged: the row is under a heading that already says open, new or finished */
  function itemRow(list, i, wide, staged){
    var cards = i.kind === 'cards';
    var side = cards ? i.count + ' cards' : (i.total ? i.done + ' of ' + i.total + ' done' : i.mock ? 'mock test' : 'workbook');
    var sub = (wide ? i['class'] + ' · ' : '') + (i.test || 'No test') + (i.test_date ? ' · ' + dayText(i.test_date, true) : '');
    var meta = cards ? (i.known || 0) + ' of ' + i.count + ' mastered' + (i.missed ? ' · missed ' + i.missed + (i.missed === 1 ? ' time' : ' times') : '')
                     : (i.opened ? 'Last opened ' + P.when(i.opened) : 'Not opened yet');
    var li = P.row(list, i.title, side, sub, meta);
    /* every workbook row says when it is a mock test, and whether it is open, complete or new */
    if(!cards && i.mock && i.total){ P.pill(li.querySelector('.p-row-top'), 'mock test', ''); }
    if(!cards && !i.archived && !staged){ P.pill(li.querySelector('.p-row-top'), stageOf(i) === 'complete' ? 'finished' : stageOf(i), stageOf(i) === 'complete' ? 'ok' : ''); }
    if(i.archived){ P.pill(li.querySelector('.p-row-top'), 'archived', ''); }
    var a = el('div', 'p-actions');
    if(i.archived){ P.button(a, 'Restore', 'main', function(b){ archive(i, false, b); }); }
    P.button(a, cards ? 'Study' : 'Open', i.archived ? '' : 'main', function(){ if(cards){ review(i.id); } else{ openBook(i.id); } });
    if(!i.archived){ a.appendChild(heart(i)); }
    more(a, i);
    li.appendChild(a);
  }

  /* The heart pins or unpins in one tap (reel idea, Dec 25); it fills at once and goes back if the bot says no */
  function heart(i){
    var NS = 'http://www.w3.org/2000/svg', h = el('button', 'pin-heart' + (i.pinned ? ' on' : '')), s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', 'M12 20.5 4.4 13A4.9 4.9 0 0 1 11.3 6l.7.7.7-.7a4.9 4.9 0 0 1 6.9 7z');
    s.appendChild(p); h.appendChild(s);
    h.type = 'button'; h.title = i.pinned ? 'Unpin' : 'Pin';
    h.setAttribute('aria-label', 'Pin ' + i.title); h.setAttribute('aria-pressed', i.pinned ? 'true' : 'false');
    function fill(on){ h.classList.toggle('on', on); h.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    h.addEventListener('click', function(){
      fill(!i.pinned);
      P.press('study_pin', { id: i.id, pinned: !i.pinned }, h).then(function(r){
        if(told(r, i.pinned ? 'Unpinned.' : 'Pinned.')){ refresh(); } else{ fill(!!i.pinned); }
      }).catch(function(){ fill(!!i.pinned); });
    });
    return h;
  }
  /* The ⋯ menu on a library item: pin, finished or not, archive or restore, mock test or not, move to another notebook, delete */
  var openMenu = null;
  function closeMenu(){
    if(!openMenu){ return; }
    var m = openMenu; openMenu = null;
    m.box.remove();
    m.btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', m.away, true);
    document.removeEventListener('keydown', m.key, true);
  }
  function more(parent, i){
    var wrap = el('div', 'p-more');
    var btn = P.button(wrap, '⋯', 'p-more-btn', function(){
      var was = openMenu && openMenu.btn === btn;
      closeMenu();
      if(was){ return; }
      var box = el('div', 'p-menu');
      box.setAttribute('role', 'menu');
      if(!i.archived){ P.button(box, i.pinned ? 'Unpin' : 'Pin', 'quiet', function(b){ closeMenu(); pin(i, !i.pinned, b); }); }
      if(i.kind !== 'cards' && (i.finished || stageOf(i) !== 'complete')){
        P.button(box, i.finished ? 'Not finished' : 'Mark finished', 'quiet', function(b){ closeMenu(); finish(i, !i.finished, b); });
      }
      P.button(box, i.archived ? 'Restore from Archive' : 'Archive', 'quiet', function(b){ closeMenu(); archive(i, !i.archived, b); });
      if(i.kind !== 'cards'){
        P.button(box, i.mock ? 'Not a mock test' : 'Mark as mock test', 'quiet', function(b){
          closeMenu();
          P.press('study_item_set', { id: i.id, mock: !i.mock }, b).then(function(r){ if(told(r, i.mock ? 'No longer a mock test.' : 'Marked as a mock test.')){ refresh(); } }).catch(function(){});
        });
      }
      var names = (data && data.classes ? data.classes.slice() : []);
      (data && data.items || []).forEach(function(x){ if(x['class'] && names.indexOf(x['class']) < 0){ names.push(x['class']); } });
      names = names.filter(function(n){ return n !== i['class']; }).sort(function(x, y){ return x.toLowerCase() < y.toLowerCase() ? -1 : 1; });
      if(names.length){
        var mv = el('div', 'p-menu-move');
        var s = el('select', 'p-input');
        s.setAttribute('aria-label', 'Move to notebook');
        var first = el('option', '', 'Move to…'); first.value = ''; s.appendChild(first);
        names.forEach(function(n){ var o = el('option', '', n); o.value = n; s.appendChild(o); });
        s.addEventListener('change', function(){
          if(!s.value){ return; }
          var to = s.value;
          closeMenu();
          P.press('study_item_set', { id: i.id, 'class': to }, btn).then(function(r){ if(told(r, 'Moved to ' + to + '.')){ refresh(); } }).catch(function(){});
        });
        mv.appendChild(s);
        box.appendChild(mv);
      }
      twice(box, 'Delete', 'Tap again to delete', 'quiet p-danger-link', function(b){
        closeMenu();
        P.press('study_item_delete', { id: i.id }, b).then(function(r){ if(told(r, 'Deleted.')){ refresh(); } }).catch(function(){});
      });
      wrap.appendChild(box);
      var m = { box: box, btn: btn };
      m.away = function(e){ if(!wrap.contains(e.target)){ closeMenu(); } };
      m.key = function(e){ if(e.key === 'Escape'){ closeMenu(); btn.focus(); } };
      openMenu = m;
      btn.setAttribute('aria-expanded', 'true');
      document.addEventListener('click', m.away, true);
      document.addEventListener('keydown', m.key, true);
      var f = box.querySelector('button'); if(f){ f.focus(); }
    });
    btn.setAttribute('aria-label', 'More for ' + i.title);
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    parent.appendChild(wrap);
  }

  /* Finished and Archive each say what happened with an Undo, and the ⋯ menu always has the way back */
  function finish(i, on, b){
    P.press('study_item_set', { id: i.id, finished: on }, b).then(function(r){
      if(!told(r)){ return; }
      P.say(on ? 'Moved to Finished.' : 'Back out of Finished.', false, function(){
        P.press('study_item_set', { id: i.id, finished: !on }).then(function(u){ if(told(u, 'Undone.')){ refresh(); } }).catch(function(){});
      });
      refresh();
    }).catch(function(){});
  }
  function archive(i, on, b){
    P.press('study_item_set', { id: i.id, archived: on }, b).then(function(r){
      if(!told(r)){ return; }
      var unpinned = !!r.body.unpinned;
      P.say(on ? 'Archived. It is in the Archive tab.' : 'Restored to the Library.', false, function(){
        P.press('study_item_set', { id: i.id, archived: !on }).then(function(u){
          if(!told(u, 'Undone.')){ return; }
          /* archiving took off a pin; undoing it puts the pin back */
          if(on && unpinned){ P.press('study_pin', { id: i.id, pinned: true }).then(function(){ refresh(); }).catch(function(){}); }
          else{ refresh(); }
        }).catch(function(){});
      });
      refresh();
    }).catch(function(){});
  }

  /* A whole notebook at once (Amil, Dec 16: mass archive or unarchive), with Undo: archive takes every page,
     the ones archived one by one before included; restore brings every archived page back, pins and study
     days included. One press for the lot, so a big notebook never runs into the panel's request limit. */
  function archiveClass(name, on, b){
    P.press('study_class_archive', { label: name, archived: on, every: true }, b).then(function(r){
      if(!told(r)){ return; }
      var n = r.body.items || 0;
      shelf = null; part = null;
      var pages = n ? n + (n === 1 ? ' page' : ' pages') : '';
      P.say(on ? 'Archived ' + name + (pages ? ' and its ' + pages : '') + '. It is in the Archive tab.'
               : 'Restored ' + (pages ? pages + ' of ' : '') + name + ' to the Library.', false, function(){
        P.press('study_class_archive', { label: name, archived: !on, every: true }).then(function(u){ if(told(u, 'Undone.')){ refresh(); } }).catch(function(){});
      });
      refresh();
    }).catch(function(){});
  }
  /* Delete for good: every page in the notebook, archived ones too, their progress, and its tests. No undo. */
  function deleteClass(parent, name, n){
    twice(parent, 'Delete notebook', 'Tap again to delete ' + name + ' and its ' + n + (n === 1 ? ' page' : ' pages') + ' for good',
          'quiet p-link p-danger-link', function(b){
      P.press('study_class_delete', { label: name, confirm: name }, b).then(function(r){
        if(told(r, 'Deleted ' + name + ' and its ' + r.body.items + (r.body.items === 1 ? ' page.' : ' pages.'))){ shelf = null; part = null; refresh(); }
      }).catch(function(){});
    });
  }

  /* ---------- Archive: what he has put away, by notebook, each with Restore ---------- */
  function showArchive(){
    fetchAll(function(d){
      clear();
      var c = P.card(body, 'Archive');
      var whole = (d.archived_classes || []).map(function(x){ return x.label; });
      if(!d.archived.length && !whole.length){
        line(c, 'p-empty', 'Nothing archived. Open a notebook in the Library and tap Archive notebook to put a whole class away, or use Archive in the ⋯ menu on one workbook or card set. Restore brings it back.');
        return;
      }
      line(c, 'p-note', 'Out of the Library, Pinned and "quiz me", with progress kept.');
      var names = whole.slice();
      d.archived.forEach(function(i){ if(names.indexOf(i['class']) < 0){ names.push(i['class']); } });
      names.sort(function(a, b){ return String(a).toLowerCase() < String(b).toLowerCase() ? -1 : 1; });
      names.forEach(function(n){
        var these = d.archived.filter(function(i){ return i['class'] === n; })
          .sort(function(a, b){ return (b.archived_at || '') < (a.archived_at || '') ? -1 : 1; });
        var at = (d.archived_classes || []).filter(function(x){ return x.label === n; })[0];
        c.appendChild(el('p', 'p-label p-book-kind', (n || 'No notebook') + ' · ' + these.length +
                         (at ? ' · whole notebook, archived ' + P.when(at.archived_at) : '')));
        if(at || (n && these.length > 1)){
          /* the whole notebook back at once: Restore notebook when it was archived whole, Restore all when its
             pages were put away one by one */
          var a = el('div', 'p-actions p-class-tools p-archive-book');
          P.button(a, at ? 'Restore notebook' : 'Restore all ' + these.length, 'main', function(b){ archiveClass(n, false, b); });
          if(at){ deleteClass(a, n, these.length); }
          c.appendChild(a);
        }
        if(!these.length){ return; }
        var l = P.rows(c);
        these.forEach(function(i){ itemRow(l, i, false); });
      });
    });
  }

  function pin(i, on, b){
    P.press('study_pin', { id: i.id, pinned: on }, b).then(function(r){ if(told(r, on ? 'Pinned.' : 'Unpinned.')){ refresh(); } }).catch(function(){});
  }

  /* ---------- Pinned: what he is working on now ---------- */
  function showPinned(){
    fetchAll(function(d){
      clear();
      var pins = d.items.filter(function(i){ return i.pinned; })
        .sort(function(a, b){ return (b.pinned_at || '') < (a.pinned_at || '') ? -1 : 1; });
      var c = P.card(body, 'Pinned');
      if(!pins.length){
        line(c, 'p-empty', 'Nothing pinned. Tap Pin on a workbook, mock test or card set in the Library to keep it here while you work on it.');
      }
      else{
          SORTS.forEach(function(k){
          var these = pins.filter(function(i){ return sortOf(i) === k[0]; });
          if(!these.length){ return; }
          c.appendChild(el('p', 'p-label p-book-kind', k[1] + ' · ' + these.length));
          var l = P.rows(c);
          these.forEach(function(i){ itemRow(l, i, true); });
        });
      }
      c = P.card(body, 'Flashcards');
      line(c, 'p-note', 'Open a set for Flashcards, Learn, Test and Match. You can also text "quiz me".');
      /* every card set, nearest test first (no due dates: Amil, Dec 15) */
      var sets = d.items.filter(function(i){ return i.kind === 'cards' && !i.archived; })
        .sort(function(a, b){ return (a.test_date || '9999') < (b.test_date || '9999') ? -1 : 1; });
      if(!sets.length){ line(c, 'p-empty', 'No card sets yet.'); return; }
      var l = P.rows(c);
      sets.forEach(function(i){
        var li = P.row(l, i.title, (i.known || 0) + ' of ' + i.count + ' mastered', i['class'] + (i.test ? ' · ' + i.test : '') + (i.test_date ? ' · ' + dayText(i.test_date, true) : ''));
        var a = el('div', 'p-actions');
        P.button(a, 'Study', 'main', function(){ review(i.id); });
        li.appendChild(a);
      });
    });
  }
  /* A card set's study page: Flashcards, Learn, Test and Match (study-cards.js, shared with the phone app) */
  function review(id){
    inside = true;
    ++run;
    clear();
    var mine = run;
    if(!window.StudyCards){ line(body, 'p-empty', 'Loading…'); }
    window.PanelCache.need('cards').then(function(){
      if(mine !== run){ return; }
      clear();
      window.StudyCards.open(body, id, {
        ask: P.ask,
        press: function(name, args){ return P.press(name, args); },
        say: function(text, bad){ P.say(text, bad); },
        exit: function(){ pick(view); },
        setLeave: function(fn){ leave = fn; }
      });
    }).catch(function(){ if(mine === run){ clear(); line(body, 'p-empty', 'The cards could not be loaded. Try again in a moment.'); } });
  }

  /* ---------- a workbook, in its sealed frame ---------- */
  function openBook(id){
    inside = true;
    var mine = ++run;
    clear();
    line(body, 'p-empty', 'Loading…');
    Promise.all([P.ask('/panel/study/workbook?id=' + encodeURIComponent(id)), window.PanelCache.need('scratch')]).then(function(got){
      var r = got[0];
      if(mine !== run){ return; }
      clear();
      if(r.status !== 200){ line(body, 'p-empty', 'That workbook could not be opened just now.'); return; }
      var book = r.body, pending = null, timer = null, last = '', had = book.state || '', Steady = window.Steady;
      var kept = Steady.keptWork(book.id, had);   /* answers from last time that never reached the bot */
      if(kept){ pending = kept; book.state = kept.state; book.done = kept.done; }
      /* The workbook takes the whole window, over the panel's own bars. One thin bar of the panel's stays
         on top of it: the way back, the title and the saved line. */
      if(window.PanelEdges){ window.PanelEdges(); }
      var shell = el('div', 'p-book-full'), bar = el('div', 'p-book-bar');
      P.button(bar, 'Back', 'p-book-back', function(){ pick(view); });
      var names = el('div', 'p-book-name');
      names.appendChild(el('strong', '', book.title));
      var status = el('span', 'p-row-meta', (book['class'] || '') + (book.test ? ' · ' + book.test : '') + (book.total ? ' · ' + book.done + ' of ' + book.total + ' done' : ''));
      names.appendChild(status);
      bar.appendChild(names);
      /* Next question: scrolls the workbook to the question after the last one answered (Amil, Dec 14). The
         bot adds the script that does it to every workbook it serves (assets/study-jump.js in the bot);
         this page only asks, and shows a short line when there is nothing to go to. */
      var asked = null, said = '';
      function flash(text){
        if(!asked){ said = status.textContent; }
        clearTimeout(asked); status.textContent = text;
        asked = setTimeout(function(){ status.textContent = said; asked = null; }, 2500);
      }
      var jump = P.button(bar, 'Next question', 'p-book-back', function(){
        jump.dataset.waiting = '1';
        frame.contentWindow.postMessage({ study: 'jump' }, '*');
        setTimeout(function(){ if(jump.dataset.waiting){ delete jump.dataset.waiting; flash('This workbook cannot jump yet. Reload it and try again.'); } }, 2000);
      });
      jump.title = 'Go to the question after the last one you answered';
      /* the workbook covers the panel's top bar, so it has its own reload button, as in the phone app */
      if(P.reloadButton){
        var rl = el('button', 'p-btn quiet');
        rl.type = 'button';
        bar.appendChild(P.reloadButton(rl));
      }
      var scratchBtn = P.button(bar, 'Scratch', 'p-book-back', function(){
        var on = scratch.toggle();
        scratchBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      scratchBtn.setAttribute('aria-pressed', 'false');
      if(shell.requestFullscreen){
        /* hides the browser's own bars too, where the browser can */
        var big = P.button(bar, 'Full screen', 'p-book-back', function(){
          if(document.fullscreenElement){ document.exitFullscreen(); } else{ shell.requestFullscreen().catch(function(){}); }
        });
        shell.addEventListener('fullscreenchange', function(){ big.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
      }
      shell.appendChild(bar);
      var frame = el('iframe', 'p-frame');
      frame.setAttribute('sandbox', 'allow-scripts');       /* its own scripts and nothing else: no same-origin, no forms, no popups */
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.title = book.title;
      frame.src = Login.api + book.frame;                   /* a one-time address the bot just made for this login */
      shell.appendChild(frame);
      /* scratch paper beside the frame (panel-scratch.js); kept on this device, per workbook */
      var scratch = window.Scratch.mount(shell, frame, 'wb:' + book.id);
      body.appendChild(shell);
      if(window.Scratch.wanted()){ scratch.toggle(); scratchBtn.setAttribute('aria-pressed', 'true'); }
      document.documentElement.classList.add('p-book-open');
      function save(){
        if(timer){ clearTimeout(timer); timer = null; }
        if(!pending || pending.state === last){ return; }
        var sending = pending;
        last = sending.state;
        P.press('workbook_progress', { id: book.id, done: sending.done, total: sending.total, state: sending.state }).then(function(x){
          if(x.status === 200 && x.body.ok){
            var line = 'Saved · ' + sending.done + ' of ' + sending.total + ' done';
            if(asked){ said = line; } else{ status.textContent = line; }   /* a short line from Next question is showing */
            had = sending.state;
            Steady.keepWork(book.id, pending.state === sending.state ? null : pending, had);
          } else{ unsaved(); }
        }).catch(unsaved);
      }
      function unsaved(){
        var line = 'Kept on this device, not saved yet';
        last = '';
        if(asked){ said = line; } else{ status.textContent = line; }
      }
      window.addEventListener('steady:back', save);
      /* The only thing the workbook can do to this page: send it a message. Nothing in it is trusted. */
      listener = function(e){
        if(e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object'){ return; }
        if(e.data.study === 'ready'){ frame.contentWindow.postMessage({ study: 'state', state: book.state || '', theme: theme() }, '*'); return; }
        if(e.data.study === 'jumped'){
          delete jump.dataset.waiting;
          if(e.data.found !== true){ flash(e.data.of === 0 ? 'This one has no questions to jump to.' : 'Every question is answered.'); }
          return;
        }
        if(e.data.study !== 'progress'){ return; }
        var done = e.data.done, total = e.data.total, state = e.data.state;
        if(typeof state !== 'string' || state.length > 20000){ return; }
        if(!(Number.isInteger(done) && Number.isInteger(total) && done >= 0 && total >= 0 && total <= 100000)){ return; }
        pending = { done: Math.min(done, total || done), total: total, state: state };
        if(state !== had){ Steady.keepWork(book.id, pending, had); }
        if(!timer){ timer = setTimeout(save, 15000); }       /* at most one save every 15 seconds */
      };
      window.addEventListener('message', listener);
      leave = function(){ save(); window.removeEventListener('steady:back', save); };
      if(kept){ save(); }
    }).catch(function(e){ if(e.message !== 'signed out' && mine === run){ clear(); line(body, 'p-empty', 'The bot did not answer.'); } });
  }

  /* Light or dark as the panel is showing it now, so a workbook can match (it cannot see this page) */
  function theme(){
    var set = document.documentElement.getAttribute('data-theme');
    if(set === 'light' || set === 'dark'){ return set; }
    return 'dark';   /* the panel is black unless he picked light */
  }

  /* ---------- the section ---------- */
  var SHOW = { plan: showPlan, library: showLibrary, pinned: showPinned, archive: showArchive };
  /* Another view is a new address (the shell draws it); the same view is drawn again in place */
  function pick(v){
    if(from){ var back = from; from = ''; P.go(back); return; }   /* opened from the coach: back to it */
    if(v !== view){ location.hash = 'study/' + v; return; }
    P.say('');
    inside = false;
    clear();
    line(body, 'p-empty', 'Loading…');
    SHOW[view]();
  }
  /* Opens one workbook or card set from another view (the coach), and Back goes there again */
  var from = '', next = null;
  window.PanelStudy = { open: function(kind, id, back){ next = { kind: kind, id: id, back: back }; P.go('study/library'); } };
  /* leave: a review or a workbook left open is saved and let go, also when Back goes to another area */
  P.section({ id: 'study', busy: function(){ return inside; }, leave: function(){ if(body){ ++run; clear(); } inside = false; from = ''; }, render: function(root){
    var asked = (/^#study\/(\w+)/.exec(location.hash) || [])[1];
    view = SHOW[asked] ? asked : 'plan';
    body = root;
    if(next){ var n = next; next = null; from = n.back; if(n.kind === 'cards'){ review(n.id); } else { openBook(n.id); } return; }
    line(body, 'p-empty', 'Loading…');
    SHOW[view]();
  }});
  /* Leaving the page or the tab in the middle of a workbook or a review still saves */
  window.addEventListener('pagehide', function(){ if(leave){ var go = leave; leave = null; go(); } });
})();
