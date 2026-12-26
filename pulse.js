/* The "Now" view: what is due and how long is left, tests and finals, what the bot is doing, the newest texts,
   today's slot and to-dos, and a few quick actions. Shared by the full panel (a section) and the phone page (Home).
   - Holds no data and no key. It reads /panel/pulse and /panel/today after the login, and every value from the
     bot goes on the page as text, never as HTML.
   - Every button goes through the bot's one door (/panel/do/<name>), so each press is in the panel's log.
     The ask buttons are the chat box: the same as texting the Assistant.
   - Countdowns are in whole minutes, so nothing on the page ticks (critics 176, 199, Dec 25); the data refreshes every
     minute and when the page comes back into view. A read that failed says so, and since when what is shown is from. Motion stops under reduced motion and Save-Data. */
window.Pulse = (function(){
  'use strict';
  /* His zone comes from the bot (/panel/pulse "zone", set in the panel's switches, Dec 2026: Japan). School times
     with no zone (a test's date and time) are Eastern, then shown in his zone. */
  var TZ = 'America/New_York', SCHOOL = 'America/New_York';
  function realZone(z){ try{ new Intl.DateTimeFormat('en-US', { timeZone: z }); return true; }catch(e){ return false; } }
  /* "+09:00" for a zone at a moment */
  function offsetIn(zone, date){
    var o = date.toLocaleString('en-US', { timeZone: zone, timeZoneName: 'shortOffset' }).split('GMT')[1] || '';
    var sign = o[0] === '+' ? '+' : '-', hh = o.replace(/^[+-]/, '').split(':');
    return sign + pad(+hh[0] || 0) + ':' + (hh[1] || '00');
  }
  var REFRESH = 60000;
  var HOUR = 3600000, DAY = 24 * HOUR;
  var calm = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
             !!(navigator.connection && navigator.connection.saveData);
  if(calm){ document.documentElement.classList.add('calm'); }

  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }
  function fmt(date, opts){ opts.timeZone = TZ; return date.toLocaleString('en-US', opts); }
  function clock(date){ return fmt(date, { hour: 'numeric', minute: '2-digit' }); }
  function dayKey(date){ return fmt(date, { year: 'numeric', month: '2-digit', day: '2-digit' }); }
  function weekday(date){ return fmt(date, { weekday: 'short' }); }
  function monthDay(date){ return fmt(date, { month: 'short', day: 'numeric' }); }
  /* "YYYY-MM-DD HH:MM" from the bot (already in his zone) as "5:33 PM", like every other time on the page */
  function hhmm(s){
    var m = /(\d{1,2}):(\d{2})/.exec(String(s || '').slice(11));
    if(!m){ return String(s || '').slice(11); }
    var h = +m[1];
    return (h % 12 || 12) + ':' + m[2] + ' ' + (h < 12 ? 'AM' : 'PM');
  }
  function pad(n){ return n < 10 ? '0' + n : String(n); }

  /* away from Eastern, a school time also shows its Eastern clock: " (10:05 AM ET)"; at home, nothing */
  function etToo(date){
    if(TZ === SCHOOL){ return ''; }
    return ' (' + date.toLocaleString('en-US', { timeZone: SCHOOL, hour: 'numeric', minute: '2-digit' }) + ' ET)';
  }
  /* "Tonight 11:59 PM", "Tomorrow 9:00 AM", "Sat 11:59 PM", "Dec 22 11:59 PM" (Canvas deadlines, so " (… ET)" when away) */
  function dueWords(due, now){
    var gap = Math.round((new Date(dayKey(due)) - new Date(dayKey(now))) / DAY);
    var t = clock(due), late = due.getTime() > 0 && +fmt(due, { hour: 'numeric', hour12: false }) >= 17;
    t += etToo(due);
    if(gap === 0){ return (late ? 'Tonight ' : 'Today ') + t; }
    if(gap === 1){ return 'Tomorrow ' + t; }
    if(gap > 1 && gap < 7){ return weekday(due) + ' ' + t; }
    return monthDay(due) + ' ' + t;
  }
  /* time left as words: "2d 4h", "3h 12m", "12m" */
  function left(ms){
    if(ms <= 0){ return 'Past due'; }
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    if(d >= 1){ return d + 'd ' + h + 'h'; }
    if(h >= 1){ return h + 'h ' + pad(m) + 'm'; }
    return Math.max(1, m) + 'm';
  }
  function tone(ms, done){
    if(done){ return 'tone-done'; }
    if(ms < 6 * HOUR){ return 'tone-bad'; }
    if(ms < DAY){ return 'tone-warn'; }
    return 'tone-ok';
  }
  function ago(ms){
    var s = Math.max(0, Math.round(ms / 1000));
    if(s < 45){ return 'just now'; }
    if(s < 3600){ return Math.round(s / 60) + ' min ago'; }
    if(s < 86400){ return Math.round(s / 3600) + ' h ago'; }
    return Math.round(s / 86400) + ' d ago';
  }
  function card(parent, title, i, more){
    var c = add(parent, el('section', 'pu-card' + (calm ? '' : ' pu-in'))).lastChild;
    c.style.setProperty('--i', i || 0);
    var h = add(c, el('h2', 'pu-h')).lastChild;
    add(h, el('span', '', title));
    if(more){ add(h, el('span', 'pu-grow')); var b = add(h, el('button', '', more[0])).lastChild; b.type = 'button'; b.addEventListener('click', more[1]); }
    return c;
  }

  /* The circle wipe for the light/dark switch, from the element that was tapped */
  function flipTheme(from, after){
    var root = document.documentElement;
    var cur = root.getAttribute('data-theme') || 'dark';   /* black unless he picked light */
    var next = cur === 'dark' ? 'light' : 'dark';
    function apply(){
      root.setAttribute('data-theme', next);
      try{ localStorage.setItem('theme', next); }catch(e){}
      if(after){ after(next); }
    }
    if(calm || !from){ apply(); return; }
    if(document.startViewTransition){
      var r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      var R = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      root.classList.add('flip');
      var vt = document.startViewTransition(apply);
      vt.ready.then(function(){
        root.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 400, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' });
      }).catch(function(){});
      vt.finished.then(function(){ root.classList.remove('flip'); }, function(){ root.classList.remove('flip'); });
      return;
    }
    root.classList.add('fade');
    apply();
    setTimeout(function(){ root.classList.remove('fade'); }, 450);
  }

  /* ------------------------------------------------------------------
     mount(root, opts): draws the view into root and keeps it live.
     opts.ask(path) and opts.press(name, args, btn) are the page's own (they handle the login).
     opts.openChat() opens the page's chat (opts.noChat: a page with no chat, so no Recent texts and no asking buttons); opts.openDay() its day view; opts.wide uses two columns on a desk.
     opts.compact keeps it short (the phone's Home). opts.after (an element) goes right under Next due, so the
     page's own most-used cards (the phone's tracker and to-dos) come before the longer lists. Returns a stop() function.
     ------------------------------------------------------------------ */
  function mount(root, opts){
    var wrap = add(root, el('div', 'pu' + (opts.wide ? ' wide' : ''))).lastChild;
    var live = add(wrap, el('div', 'pu-live')).lastChild;
    /* the panel's overview: a strip of counts that open their view, then three columns (two on a laptop): what is due,
       his day, and the machines and news */
    var glance = opts.wide && opts.go ? add(wrap, el('div', 'pu-glance')).lastChild : null;
    if(glance){ glance.hidden = true; }
    var colA = add(wrap, el('div', 'pu-col')).lastChild, colB = add(wrap, el('div', 'pu-col')).lastChild;
    var colC = opts.wide ? add(wrap, el('div', 'pu-col')).lastChild : colB, colDay = opts.wide ? colB : colA;
    var colD = opts.wide ? add(wrap, el('div', 'pu-col')).lastChild : null;
    var dot = el('span', 'pu-dot'), nowText = el('strong'), heard = el('span');
    add(live, dot, nowText, heard);
    var slots = {
      hero: add(colA, el('div')).lastChild, after: opts.after ? add(colA, opts.after).lastChild : null, due: add(colA, el('div')).lastChild, tests: add(colA, el('div')).lastChild,
      today: opts.compact ? null : add(colDay, el('div')).lastChild,
      devices: opts.wide ? null : add(colA, el('div')).lastChild,
      doing: add(colC, el('div')).lastChild, acts: add(colB, el('div')).lastChild, run: add(colB, el('div')).lastChild,
      news: add(colC, el('div')).lastChild, texts: add(colB, el('div')).lastChild,
      wait: opts.wide ? el('div') : null, money: opts.wide ? el('div') : null
    };
    var state = { data: null, skew: 0, got: 0, bad: '', ticking: [], first: true, showAll: false, timer: null, tick: null, stopped: false };
    if(opts.wide){ slots.devices = add(colC, el('div')).lastChild; }

    /* The desk: which card goes in which column, by the room there is (the chat can sit beside it). What waits on him and
       what the assistant is doing stay in the first screen, and the columns end at about the same height.
       With the chat docked its texts are on screen already, so Recent texts is left out. */
    var PLACES = {
      1: [['wait', 'hero', 'today', 'due', 'tests', 'doing', 'acts', 'run', 'news', 'devices', 'texts', 'money']],
      2: [['hero', 'due', 'tests', 'devices', 'news'], ['wait', 'doing', 'today', 'acts', 'run', 'texts', 'money']],
      3: [['hero', 'due', 'tests'], ['today', 'acts', 'run', 'news', 'texts', 'money'], ['wait', 'doing', 'devices']],
      4: [['hero', 'due', 'run'], ['today', 'tests', 'acts'], ['wait', 'doing', 'devices'], ['money', 'texts', 'news']]
    };
    var placed = 0, sizes = null;
    function place(){
      if(!opts.wide){ return; }
      var w = wrap.clientWidth, n = window.innerWidth < 1000 || w < 640 ? 1 : w < 1180 ? 2 : w < 2000 ? 3 : 4;
      slots.texts.hidden = document.documentElement.classList.contains('d-docked');
      slots.money.hidden = n < 4;
      if(n === placed){ return; }
      placed = n;
      var at = document.activeElement;
      wrap.dataset.cols = n;
      PLACES[n].forEach(function(names, i){ names.forEach(function(k){ [colA, colB, colC, colD][i].appendChild(slots[k]); }); });
      if(at && at !== document.body && wrap.contains(at)){ at.focus({ preventScroll: true }); }   /* moving a card drops the keyboard */
      if(n === 4 && opts.go && !slots.money.firstChild){ budget(); }
    }
    if(opts.wide){
      place();
      if(window.ResizeObserver){ sizes = new ResizeObserver(place); sizes.observe(wrap); }
    }
    nowText.textContent = 'Loading';

    /* ---------- at a glance: one number each, and a click opens the view it came from ---------- */
    var counts = {}, glanced = '';
    var GLANCE = [['waiting', 'Waiting on you', 'assistant/waiting'], ['todos', 'To-dos left', 'assistant/today'],
      ['soon', 'Due in 24 hours', 'study/plan'], ['checkins', 'Check-ins texted today', 'inside/why'], ['devices', 'Devices online', 'apps']];
    function count(key, value, hot){
      if(!glance){ return; }
      counts[key] = { value: value, hot: hot };
      var look = JSON.stringify(counts);
      if(look === glanced){ return; }   /* the same numbers: the button under the mouse stays */
      glanced = look;
      glance.textContent = '';
      glance.hidden = false;
      GLANCE.forEach(function(g){
        var c = counts[g[0]];
        if(!c){ return; }
        var b = add(glance, el('button', c.hot ? 'hot' : '')).lastChild;
        b.type = 'button';
        add(b, el('strong', '', c.value), el('span', '', g[1]));
        b.addEventListener('click', function(){ opts.go(g[2]); });
      });
    }
    function waiting(){
      if(!glance){ return; }
      opts.ask('/panel/waiting').then(function(r){
        if(!alive() || r.status !== 200 || !r.body || !Array.isArray(r.body.waiting)){ return; }
        var all = r.body.waiting;
        count('waiting', all.length, all.length > 0);
        document.dispatchEvent(new CustomEvent('pulse:waiting', { detail: all.length }));   /* the panel's Inbox badge and page title */
        slots.wait.textContent = '';
        if(!all.length){ return; }
        var c = card(slots.wait, 'Waiting on you', 0), list = add(c, el('div', 'pu-waits')).lastChild;
        c.classList.remove('pu-in');
        all.slice(0, 4).forEach(function(d){
          var b = add(list, el('button', 'pu-wait')).lastChild, busy = d.busy || (d.status === 'sending' ? 'sending' : '');
          b.type = 'button';
          add(b, el('span', 'pu-dot' + (busy ? ' off' : ' busy')), add(el('span', 'pu-wait-main'), el('strong', '', d.subject || '(no subject)'),
            el('small', '', d.where + ' draft to ' + d.to)), el('span', 'pu-wait-go', busy ? 'Working' : 'Review'));
          b.setAttribute('aria-label', 'Review ' + (d.subject || 'a draft') + ', ' + d.where + ' draft to ' + d.to);
          b.addEventListener('click', function(){ opts.go('assistant/waiting'); });
        });
        if(all.length > 4){ add(c, el('p', 'pu-empty', 'and ' + (all.length - 4) + ' more')); }
      }).catch(function(){});
    }

    /* ---------- the month's money, in the room a very wide screen has ---------- */
    function budget(){
      opts.ask('/panel/budget').then(function(r){
        if(!alive() || r.status !== 200 || !r.body || !r.body.on || !r.body.total){ return; }
        var d = r.body, c, left = d.total - d.spent, bar;
        slots.money.textContent = '';
        c = card(slots.money, 'Monthly budget', 0, ['Open', function(){ opts.go('budget'); }]);
        c.classList.remove('pu-in');
        function usd(x){ return '$' + Math.round(Math.abs(x) / 100).toLocaleString('en-US'); }
        add(c, el('p', 'pu-what', usd(left) + (left < 0 ? ' over' : ' left')));
        add(c, el('p', 'pu-sub', usd(d.spent) + ' of ' + usd(d.total) + ' spent' + (d.this_month ? ', ' + (d.days_in - d.today + 1) + ' days to go' : '')));
        bar = add(c, el('div', 'pu-bar')).lastChild;
        if(left < 0){ c.classList.add('tone-bad'); }
        add(bar, el('i')).lastChild.style.transform = 'scaleX(' + Math.min(1, d.spent / d.total).toFixed(3) + ')';
      }).catch(function(){});
    }

    function now(){ return new Date(Date.now() + state.skew); }
    function alive(){ return !state.stopped && wrap.isConnected; }

    /* ---------- once a second, but only words that changed are written ---------- */
    function put(n, text){ if(n.textContent !== text){ n.textContent = text; } }
    function tick(){
      if(!alive()){ stop(); return; }
      var n = now();
      put(nowText, fmt(n, { weekday: 'short', hour: 'numeric', minute: '2-digit' }));
      put(heard, state.bad ? state.bad + (state.got ? ' This is from ' + clock(new Date(state.got)) + '.' : '') : state.got ? 'Updated ' + ago(Date.now() - state.got) : '');
      state.ticking.forEach(function(f){ f(n); });
    }

    /* ---------- the next deadline, large ---------- */
    function hero(items){
      slots.hero.textContent = '';
      var next = items.filter(function(d){ return !d.done && new Date(d.due) > now(); })[0];
      if(!next){ return; }
      var due = new Date(next.due), c = card(slots.hero, 'Next due', 0);
      c.classList.add('pu-hero');
      var count = add(c, el('div', 'pu-count')).lastChild;
      add(c, el('p', 'pu-what', next.title));
      add(c, el('p', 'pu-sub', next.course + ' · ' + dueWords(due, now()) + (next.lockdown ? ' · LockDown Browser' : '')));
      var bar = add(c, el('div', 'pu-bar')).lastChild, fill = add(bar, el('i')).lastChild;
      var last = '', shown = '';
      state.ticking.push(function(n){
        var ms = due - n, t = tone(ms, false);
        if(t !== last){ c.classList.remove('tone-ok', 'tone-warn', 'tone-bad'); c.classList.add(t); last = t; }
        c.classList.toggle('hot', ms > 0 && ms < HOUR);
        var words = left(ms), parts = words.split(' ');
        /* the bar shows the last day running out: full a day ahead, empty at the deadline */
        fill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, ms / DAY)).toFixed(4) + ')';
        if(words === shown){ return; }
        shown = words;
        count.textContent = '';
        parts.forEach(function(p, i){
          var num = p.replace(/[a-z]+$/, ''), unit = p.slice(num.length);
          add(count, document.createTextNode((i ? ' ' : '') + num));
          if(unit){ add(count, el('small', '', unit)); }
        });
      });
    }

    /* ---------- every deadline in the next days ---------- */
    function deadlines(d){
      slots.due.textContent = '';
      slots.due.hidden = !d || (!d.on && !d.error);   /* no Canvas feed: no card */
      if(slots.due.hidden){ return; }
      var c = card(slots.due, 'Deadlines', 1);
      if(d.error){ add(c, el('p', 'pu-empty', 'Canvas could not be read just now.')); return; }
      var items = d.items || [];
      if(!items.length){ add(c, el('p', 'pu-empty', 'Nothing due on Canvas in the next 10 days.')); return; }
      var limit = opts.compact && !state.showAll ? 3 : items.length, shown = items.slice(0, limit), group = '', list = null;
      shown.forEach(function(item){
        var due = new Date(item.due), n = now();
        var gap = Math.round((new Date(dayKey(due)) - new Date(dayKey(n))) / DAY);
        var g = gap < 0 ? 'Earlier' : gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : gap < 7 ? 'Next 7 days' : 'Later';
        if(g !== group){ group = g; add(c, el('p', 'pu-group', g)); list = add(c, el('ul', 'pu-list')).lastChild; }
        var row = add(list, el('li', 'pu-row')).lastChild;
        add(row, el('span', 'pu-chip', item.course || 'VT'));
        var t = add(row, el('div', 'pu-title', item.title)).lastChild;
        add(t, el('small', '', (gap > 1 ? weekday(due) + ' ' + monthDay(due) + ', ' : '') + clock(due) + etToo(due) + (item.lockdown ? ' · LockDown Browser' : '') +
          (item.done === true ? ' · checked off' : '')));
        var l = add(row, el('div', 'pu-left')).lastChild, lastTone = '';
        function paint(nn){
          var ms = due - nn, tn = tone(ms, item.done === true);
          if(tn !== lastTone){ row.classList.remove('tone-ok', 'tone-warn', 'tone-bad', 'tone-done'); row.classList.add(tn); lastTone = tn; }
          put(l, item.done === true ? 'Done' : left(ms));
        }
        paint(n);
        state.ticking.push(paint);
      });
      if(items.length > limit){
        var more = add(c, el('button', 'pu-more', '+ ' + (items.length - limit) + ' more')).lastChild;
        more.type = 'button';
        more.addEventListener('click', function(){ state.showAll = true; deadlines(d); });
      }
    }

    /* ---------- tests and finals ---------- */
    function tests(list){
      slots.tests.textContent = '';
      if(!Array.isArray(list) || !list.length){ return; }
      var finals = list.filter(function(t){ return t.final; });
      var show = (finals.length ? finals : list).slice(0, opts.compact ? 4 : 8);
      var c = card(slots.tests, finals.length ? 'Finals' : 'Tests ahead', 2);
      var tiles = add(c, el('div', 'pu-tiles')).lastChild;
      show.forEach(function(t){
        /* a test with no time counts down to the start of its day */
        var at = new Date(t.date + 'T' + (t.time || '00:00') + ':00');   /* a school time: read in Eastern */
        at = new Date(t.date + 'T' + (t.time || '00:00') + ':00' + offsetIn(SCHOOL, at));
        var tile = add(tiles, el('div', 'pu-tile')).lastChild;
        add(tile, el('span', 'pu-chip', t.class));
        var big = add(tile, el('b')).lastChild;
        add(tile, el('span', '', t.title));
        add(tile, el('small', '', weekday(at) + ' ' + monthDay(at) + (t.time ? ' · ' + clock(at) + etToo(at) : '')));
        var lastTone = '';
        function paint(n){
          var ms = at - n, tn = ms < DAY ? 'tone-bad' : ms < 5 * DAY ? 'tone-warn' : 'tone-ok';   /* a test: red the day before, amber within 5 days */
          if(tn !== lastTone){ tile.classList.remove('tone-ok', 'tone-warn', 'tone-bad'); tile.classList.add(tn); lastTone = tn; }
          /* whole days, the same count as Schedule ("3d 19h" here was "in 4 days" there); hours once it is today */
          var days = Math.round((new Date(t.time ? dayKey(at) : t.date) - new Date(t.time ? dayKey(n) : dayKey(n).replace(/(\d+)\/(\d+)\/(\d+)/, '$3-$1-$2'))) / DAY);
          put(big, days > 1 ? days + ' days' : days === 1 ? 'Tomorrow' : !t.time ? 'Today' : ms > 0 ? left(ms) : 'Now');
        }
        paint(now());
        state.ticking.push(paint);
      });
    }

    /* ---------- what the bot is doing ---------- */
    function doing(d){
      slots.doing.textContent = '';
      var c = card(slots.doing, 'The assistant right now', 3);
      var list = add(c, el('ul', 'pu-doing')).lastChild, busy = false;
      function line(kind, text, sub, run){
        var li = add(list, el('li')).lastChild;
        if(run){ var b = el('button', 'pu-doing-go'); b.type = 'button'; b.addEventListener('click', run); li = add(li, b).lastChild; }
        add(li, el('span', 'pu-dot ' + kind));
        var p = add(li, el('p', '', text)).lastChild;
        if(sub){ add(p, el('small', '', sub)); }
        return p;
      }
      if(!d){ add(c, el('p', 'pu-empty', 'The bot did not answer.')); return; }
      if(d.paused){ line('bad', 'Everything is paused.', 'No jobs start, no email goes out and no check-ins are sent.'); }
      /* what waits on him first, and a click goes to it */
      (Array.isArray(d.jobs) ? d.jobs.slice() : []).sort(function(a, b){ return (a.status === 'running' ? 1 : 0) - (b.status === 'running' ? 1 : 0); }).forEach(function(j){
        busy = busy || j.status === 'running';
        line(j.status === 'running' && !opts.wide ? 'busy' : j.status === 'running' ? '' : opts.wide ? 'busy' : 'off', (j.status === 'running' ? 'Working on: ' : 'Waiting on you: ') + j.job,
          '#' + j.n + ' · ' + j.kind + (j.waiting_on ? ' · ' + j.waiting_on : '') + (j.since ? ' · since ' + hhmm(j.since) : ''),
          j.status !== 'running' && opts.go ? function(){ opts.go('assistant/waiting'); } : null);
      });
      (Array.isArray(d.long_jobs) ? d.long_jobs : []).forEach(function(j){
        busy = true;
        line('busy', 'Long job in the Claude app: ' + j.title, j.status === 'late' ? 'Taking longer than usual' : 'Asked ' + (isNaN(new Date(j.at)) ? (j.at || '').slice(11, 16) : clock(new Date(j.at))));
      });
      if(d.chat === true && !opts.noChat){ busy = true; line('busy', 'Answering your chat message.'); }
      var hb = d.heartbeat;
      if(hb && !hb.error){
        if(hb.snoozed_until){
          var until = new Date(hb.snoozed_until);
          line('off', 'Check-ins snoozed until ' + clock(until) + '.', 'Reminders and urgent texts still come.');
        }
        var latest = hb.latest, next = new Date(hb.next);
        var nxt = line(hb.mode === 'off' ? 'off' : '', hb.mode === 'off' ? 'Check-ins are off.' : 'Next check-in …',
          hb.counts ? 'Today: ' + (hb.counts.texted || 0) + ' sent to you, ' + (hb.counts.quiet || 0) + ' with nothing to say' + (hb.counts.held ? ', ' + hb.counts.held + ' written but not sent' : '') : '');
        if(hb.mode !== 'off'){
          var first = nxt.firstChild;
          state.ticking.push(function(n){ put(first, 'Next check-in ' + (next - n > 0 ? 'in ' + Math.ceil((next - n) / 60000) + ' min' : 'now')); });
        }
        if(latest){
          var p = line(latest.kind === 'sent' ? '' : 'off', 'Last check-in, ' + latest.run + ': ' + (latest.kind === 'sent' ? 'texted you' :
            latest.kind === 'held' ? 'wrote a text but did not send it' : latest.kind === 'quiet' ? 'nothing worth a text' : (latest.did || 'no record')), '');
          var why = latest.text || latest.why;
          if(why){ add(p, el('div', 'pu-why', why)); }
        }
      } else if(hb && hb.error){ line('off', 'The check-in log could not be read just now.'); }
      /* his Tailscale devices, one small line (Amil, Dec 18); the whole list is under More on the phone */
      var net = opts.wide ? null : line('off', 'Tailscale: checking devices…', '');
      if(net){ opts.ask('/panel/tailnet').then(function(r){
        if(!alive() || !net.isConnected){ return; }
        var all = r.status === 200 && Array.isArray(r.body.devices) ? r.body.devices : [];
        if(!all.length){ net.parentNode.remove(); return; }
        var up = all.filter(function(x){ return x.online; }).length;
        var off = all.filter(function(x){ return !x.online; }).map(function(x){ return x.name; });
        net.parentNode.firstChild.className = 'pu-dot' + (off.length ? ' off' : '');
        net.textContent = 'Tailscale: ' + up + ' of ' + all.length + ' devices online';
        add(net, el('small', '', (off.length ? 'Offline: ' + off.join(', ') + '. ' : '') +
          (r.body.stale ? 'Not updated for a while. ' : '') + (opts.openTailnet ? '' : 'The full list is under More on the phone.')));
        if(opts.openTailnet){ net.style.cursor = 'pointer'; net.addEventListener('click', opts.openTailnet); }
      }).catch(function(){ if(net.isConnected){ net.parentNode.remove(); } }); }
      if(!busy && !d.paused){ list.insertBefore(add(el('li'), el('span', 'pu-dot'), add(el('p', '', 'Idle and watching.'), el('small', '', 'Nothing running right now.'))), list.firstChild); }
      dot.className = 'pu-dot' + (d.paused || state.bad ? ' bad' : busy && !opts.wide ? ' busy' : '');
    }

    /* ---------- recent texts ---------- */
    function texts(list){
      slots.texts.textContent = '';
      if(opts.noChat){ return; }
      var c = card(slots.texts, 'Recent texts', 5, opts.go ? ['All texts', function(){ opts.go('texts'); }] : opts.openChat ? ['Chat', opts.openChat] : null);
      if(!Array.isArray(list)){ add(c, el('p', 'pu-empty', 'Your texts could not be read just now.')); return; }
      if(!list.length){ add(c, el('p', 'pu-empty', 'No texts yet.')); return; }
      var thread = add(c, el('div', 'pu-thread')).lastChild;
      list.slice(0, opts.compact ? 2 : 4).reverse().forEach(function(m){
        var b = add(thread, el('div', 'pu-msg' + (m.from === 'you' ? ' you' : ''))).lastChild;
        var t = add(b, el('time', '', (m.from === 'you' ? 'You' : 'Assistant'))).lastChild, at = new Date(m.at);
        state.ticking.push(function(n){ put(t, (m.from === 'you' ? 'You · ' : 'Assistant · ') + ago(n - at)); });
        /* the last few, whole: a box that scrolled inside the page cut the top one in half */
        add(b, el('div', 'pu-msg-text', m.text || (m.media ? '(a picture or file)' : '')));
      });
    }

    /* ---------- device status (Amil, Dec 20: "there should be a device status thing here") ----------
       Every Tailscale device, online or not, and for the three AI machines their memory and temperature when the lab
       has them. Only on the desk's Now (opts.wide); the phone has its own Tailscale page under More. Read only. */
    /* names as Amil knows them (Dec 21): Tailscale still lists the old ones for the server, the Mac and the desktop's Windows side */
    var SHOWN = { 'matebook': 'amil-op', 'Amils_PC': 'amil-dk', 'Amil\u2019s MacBook Air': 'amil-ai', 'Amil\'s MacBook Air': 'amil-ai' };
    var MACHINE = { 'amil-ai': 'mac', 'amil-op': 'matebook', 'amil-ai-dk': 'desktop' };
    function devices(){
      if(!opts.wide){ return; }
      Promise.all([opts.ask('/panel/tailnet'), opts.ask('/panel/lab').catch(function(){ return null; })]).then(function(rs){
        if(!alive()){ return; }
        var t = rs[0], lab = rs[1];
        var all = t.status === 200 && t.body && Array.isArray(t.body.devices) ? t.body.devices : [];
        slots.devices.textContent = '';
        if(!all.length){ return; }
        var hosts = lab && lab.status === 200 && lab.body && lab.body.hosts || {};
        var up = all.filter(function(x){ return x.online; }).length;
        /* a phone or the desktop's Windows side is meant to be away; any other one missing is worth a look */
        count('devices', up + ' of ' + all.length, all.some(function(x){ return !x.online && !/ios|android/i.test(x.os || '') && (SHOWN[x.name] || x.name) !== 'amil-dk'; }));
        var c = card(slots.devices, 'Devices · ' + up + ' of ' + all.length + ' online', 4, opts.go ? ['Details', function(){ opts.go('tailnet'); }] : null);
        c.classList.remove('pu-in');   /* drawn after the page's rise-in has finished */
        var ul = add(c, el('ul', 'pu-doing pu-devs')).lastChild;
        all.slice().sort(function(a, b){ return (a.online ? 1 : 0) - (b.online ? 1 : 0); }).forEach(function(x){
          var sub = [x.os];
          if(x.self){ sub.push('the server'); }
          else if(x.online){ if(x.how){ sub.push(x.how); } }
          else if(x.last_seen){ var m = Math.max(0, Math.round((Date.now() - Date.parse(x.last_seen)) / 60000)); if(!isNaN(m)){ sub.push('last seen ' + (m < 60 ? m + ' min' : m < 2880 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' days') + ' ago'); } }
          var shown = SHOWN[x.name] || x.name, h = hosts[MACHINE[shown]];
          if(shown === 'amil-dk' && !x.online){ sub = [x.os, 'Windows side of the desktop, off while it runs Linux']; }
          if(h && h.online !== false && x.online){
            if(h.ram_used_gb != null && h.ram_total_gb){ sub.push('memory ' + (+h.ram_used_gb).toFixed(1) + ' of ' + Math.round(h.ram_total_gb) + ' GB'); }
            if(h.temp_c != null){ sub.push(Math.round(h.temp_c) + ' °C'); }
          }
          add(ul, add(el('li'), el('span', 'pu-dot' + (x.online ? '' : ' off')), add(el('p', '', shown), el('small', '', sub.filter(Boolean).join(' · ')))));
        });
        if(t.body.stale){ add(c, el('p', 'pu-empty', 'Not updated for a few minutes.')); }
      }).catch(function(){ slots.devices.textContent = ''; });
    }

    /* ---------- the newsletter, swiped (Amil, Dec 20): one headline and its synopsis a screen wide, swipe or scroll sideways ---------- */
    function news(){
      if(!opts.wide){ return; }
      opts.ask('/panel/newsletter').then(function(r){
        if(!alive()){ return; }
        slots.news.textContent = '';
        var items = r.status === 200 && r.body && r.body.on ? (r.body.items || []) : [];
        if(!items.length){ return; }
        var c = card(slots.news, 'Newsletter · ' + items.length + (items.length === 1 ? ' story' : ' stories'), 5);
        c.classList.remove('pu-in');
        var strip = add(c, el('div', 'pu-swipe')).lastChild, dots = add(c, el('div', 'pu-dots')).lastChild;
        items.forEach(function(it, i){
          var s = add(strip, el('article', 'pu-slide')).lastChild;
          add(s, el('h3', '', it.title));
          var text = String(it.synopsis || it.text || '');
          if(text){ add(s, el('p', '', text.length > 420 ? text.slice(0, 420) + '…' : text)); }
          if(it.link && /^https:\/\//.test(it.link)){
            var a = add(s, el('a', 'pu-link', 'Open the full page ↗')).lastChild;
            a.href = it.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
          }
          dots.appendChild(el('i', i ? '' : 'on'));
        });
        if(items.length < 2){ dots.hidden = true; }
        strip.addEventListener('scroll', function(){
          var i = Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth));
          Array.prototype.forEach.call(dots.children, function(d, j){ d.className = j === i ? 'on' : ''; });
        });
      }).catch(function(){});
    }

    /* ---------- quick actions ---------- */
    function actions(d){
      /* the card is drawn again every minute: a to-do they are in the middle of typing, and an answer
         from the last few seconds, stay */
      var old = slots.acts.querySelector('.pu-add'), was = null, oldSaid = slots.acts.querySelector('.pu-said');
      if(old && !old.hidden){ was = { text: old.firstChild.value, at: old.firstChild.selectionStart, focus: document.activeElement === old.firstChild }; }
      slots.acts.textContent = '';
      var c = card(slots.acts, 'Quick actions', 4), row = add(c, el('div', 'pu-acts')).lastChild, said = el('p', 'pu-said');
      function act(text, cls, run){ var b = add(row, el('button', 'pu-act' + (cls ? ' ' + cls : ''), text)).lastChild; b.type = 'button'; b.addEventListener('click', function(){ run(b); }); return b; }
      /* on the card as it is now: it may have been drawn again since the press */
      function tell(text, bad){ var s = slots.acts.querySelector('.pu-said') || said; s.textContent = text; s.className = 'pu-said' + (bad ? ' bad' : ''); s.told = Date.now(); }
      function askIt(text){
        return function(b){
          tell('Asking…');
          opts.press('chat_send', { text: text }, b).then(function(r){
            if(r.status === 200 && r.body.started !== false){
              tell('Asked. The answer shows up in Chat.');
              if(opts.openChat && !opts.wide){ setTimeout(opts.openChat, 500); }
              else if(opts.openChat){   /* on a desk he stays here, and goes there if he wants to */
                var s = slots.acts.querySelector('.pu-said'), to = el('button', 'pu-link', 'Open the chat');
                to.type = 'button'; to.addEventListener('click', opts.openChat); add(s, document.createTextNode(' '), to);
              }
            }
            else{ tell(r.body.why ? 'Not sent: ' + r.body.why + '.' : 'That did not work.', true); }
          }).catch(function(){ tell('The bot did not answer.', true); });
        };
      }
      if(!opts.noChat){
        act('What is due tonight?', opts.wide ? '' : 'main', askIt('What is due tonight, and what should I do first?'));
        act('Plan my next 3 hours', '', askIt('Plan my next 3 hours around what is due soonest.'));
      }
      act('Add a to-do', '', function(){ form.hidden = !form.hidden; if(!form.hidden){ input.focus(); } });
      var hb = d && d.heartbeat, snoozed = hb && !hb.error && hb.snoozed_until;
      function snooze(hours){
        return function(b){
          opts.press('snooze_set', { hours: hours }, b).then(function(r){
            if(r.status === 200 && r.body.ok){ tell(hours ? 'Check-ins snoozed for ' + hours + ' hour' + (hours === 1 ? '' : 's') + '.' : 'Check-ins are back on.'); refresh(); }
            else{ tell('That did not work' + (r.body.why ? ': ' + r.body.why : '') + '.', true); }
          }).catch(function(){ tell('The bot did not answer.', true); });
        };
      }
      if(snoozed){ act('Check-ins back on', '', snooze(0)); }
      else{
        var hours = (d && d.snooze_hours && d.snooze_hours.length) ? d.snooze_hours : [1, 2, 4];
        hours.forEach(function(h, i){ act(i ? 'or ' + h + 'h' : 'Snooze check-ins ' + h + 'h', '', snooze(h)).setAttribute('aria-label', 'Snooze check-ins ' + h + ' hour' + (h === 1 ? '' : 's')); });
      }
      var form = add(c, el('form', 'pu-add')).lastChild, input = add(form, el('input')).lastChild;
      form.hidden = true;
      input.placeholder = 'New to-do for today';
      input.maxLength = 200;
      input.setAttribute('aria-label', 'New to-do for today');
      var addBtn = add(form, el('button', 'pu-act main', 'Add')).lastChild;
      addBtn.type = 'submit';
      form.addEventListener('submit', function(e){
        e.preventDefault();
        var text = input.value.trim();
        if(!text){ return; }
        opts.press('todo_add', { item: text, day: dayKey(now()).replace(/(\d+)\/(\d+)\/(\d+)/, '$3-$1-$2') }, addBtn).then(function(r){
          if(r.status === 200 && r.body.ok !== false){ var f = slots.acts.querySelector('.pu-add') || form; f.firstChild.value = ''; f.hidden = true; tell('Added to today.'); if(slots.today){ today(); } }
          else{ tell('Not added' + (r.body.why ? ': ' + r.body.why : '') + '.', true); }
        }).catch(function(){ tell('The bot did not answer.', true); });
      });
      c.appendChild(said);
      if(oldSaid && Date.now() - (oldSaid.told || 0) < 10000){ said.told = oldSaid.told; said.textContent = oldSaid.textContent; said.className = oldSaid.className; }
      if(was){
        form.hidden = false;
        input.value = was.text;
        if(was.focus){ input.focus({ preventScroll: true }); input.setSelectionRange(was.at, was.at); }
      }
    }

    /* ---------- Run now: his recipes as buttons (from the reels Amil sent: a dashboard with a button for each
       skill). A run is real, so it takes a second tap or a hold. While one runs the card says so, then shows its result. */
    var runAgain = null;
    function runs(watch){
      clearTimeout(runAgain);
      opts.ask('/panel/recipes').then(function(r){
        if(!alive()){ return; }
        if(r.status >= 500){ later(); return; }   /* keep the card and ask again */
        var w = r.status === 200 && r.body, all = w && w.on && Array.isArray(w.recipes) ? w.recipes : [];
        slots.run.textContent = '';
        if(!all.length){ return; }
        var c = card(slots.run, 'Run now', 5), row = add(c, el('div', 'pu-acts')).lastChild, said = add(c, el('p', 'pu-said')).lastChild;
        c.classList.remove('pu-in');   /* drawn again after a run: no second rise-in */
        function tell(text, bad){ said.textContent = text; said.className = 'pu-said' + (bad ? ' bad' : ''); }
        var asked = watch && all.filter(function(x){ return x.n === watch.n; })[0];
        if(w.paused){ tell('Everything is paused, so nothing runs.', true); }
        else if(w.running){ tell(asked ? 'Running ' + asked.name + '…' : 'A recipe is running…'); }
        else if(asked && asked.last && asked.last !== watch.last){ tell(asked.name + ': ' + asked.last.replace(/^\d\d-\d\d \d\d:\d\d /, ''), / failed/.test(asked.last)); }
        else if(asked){ tell(asked.name + ' is done.'); }
        else{ tell('Your recipes. A run can text you, and it counts toward the spending cap.'); }
        all.forEach(function(x){
          var b = add(row, el('button', 'pu-act', x.name)).lastChild, armed = 0;
          b.type = 'button'; b.disabled = !!(w.paused || w.running);
          b.dataset.hold = '1'; b.title = 'Tap twice, or press and hold';   /* hold to confirm: motion.js */
          b.addEventListener('click', function(e){
            if(e.isTrusted && Date.now() - armed < 400){ return; }   /* the second half of a double tap is not a yes */
            if(Date.now() - armed >= 4000){
              armed = Date.now(); b.textContent = 'Tap again to run';
              setTimeout(function(){ if(armed && Date.now() - armed >= 4000){ armed = 0; b.textContent = x.name; } }, 4100);
              return;
            }
            armed = 0; b.textContent = x.name;
            opts.press('recipe_run', { number: x.n }, b).then(function(r){
              if(r.status === 200 && r.body.started){ tell('Running ' + x.name + '…'); runs({ n: x.n, last: x.last }); }
              else{ tell('Not started' + (r.body.why ? ': ' + r.body.why : '') + '.', true); }
            }).catch(function(){ tell('The bot did not answer.', true); });
          });
        });
        if(w.running){ runAgain = setTimeout(function(){ if(alive()){ runs(watch); } }, 10000); }
      }).catch(later);
      function later(){ if(alive()){ runAgain = setTimeout(function(){ if(alive()){ runs(watch); } }, 10000); } }
    }

    /* ---------- today: the slot right now and the open to-dos (the full panel only) ---------- */
    function today(){
      if(!slots.today){ return; }
      opts.ask('/panel/today').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200){ todayFailed(); return; }
        slots.today.textContent = '';
        var t = r.body, c = card(slots.today, 'Today', 2, opts.openDay ? ['Open', opts.openDay] : null);
        if(Array.isArray(t.slots) && t.now_slot >= 0 && t.slots[t.now_slot]){
          var s = t.slots[t.now_slot], name = (Array.isArray(t.key) ? t.key : []).filter(function(k){ return k.code === s.value; })[0];
          /* an open slot is a quiet line, so the to-dos lead; the gaps are counted on the Day view */
          if(s.value){
            var top = add(c, el('div', 'pu-now-slot')).lastChild;
            add(top, el('strong', '', s.value + (name ? ' · ' + name.name : '')), el('span', 'pu-muted', s.time));
          }
          else{ add(c, el('p', 'pu-empty', s.time + ' is not logged yet')); }
        }
        if(Array.isArray(t.todos)){
          var open = t.todos.filter(function(i){ return i.open; });
          count('todos', open.length);
          add(c, el('p', 'pu-group', 'To-dos · ' + (open.length ? open.length + ' open' : 'all done')));
          var list = add(c, el('div')).lastChild;
          t.todos.slice(0, 12).forEach(function(item){
            var row = add(list, el('div', 'pu-todo' + (item.open ? '' : ' done'))).lastChild;
            var box = add(row, el('button', 'pu-check' + (item.open ? '' : ' on'))).lastChild;
            box.type = 'button';
            box.setAttribute('aria-label', (item.open ? 'Check off ' : 'Uncheck ') + item.text);
            add(row, el('span', '', item.text));
            box.addEventListener('click', function(){
              opts.press('todo_check', { day: t.day, item: item.text, done: item.open }, box).then(function(r){
                if(r.status === 200 && r.body.ok !== false){
                  item.open = !item.open;
                  count('todos', t.todos.filter(function(i){ return i.open; }).length);
                  row.classList.toggle('done', !item.open); box.classList.toggle('on', !item.open);
                  if(!calm){ row.classList.remove('pu-flash'); void row.offsetWidth; row.classList.add('pu-flash'); }
                }
              }).catch(function(){});
            });
          });
          if(!t.todos.length){ add(list, el('p', 'pu-empty', 'Nothing on the list today.')); }
          if(t.todos.length > 12 && opts.openDay){ var rest = add(list, el('button', 'pu-more', '+ ' + (t.todos.length - 12) + ' more')).lastChild; rest.type = 'button'; rest.addEventListener('click', opts.openDay); }
        } else{ add(c, el('p', 'pu-empty', 'The to-do list could not be read just now.')); }
      }).catch(function(e){ if(!e || e.message !== 'signed out'){ todayFailed(); } });
    }
    /* an empty place would read as "no to-dos": it says so, and a list that is there already stays */
    function todayFailed(){
      if(!alive() || slots.today.querySelector('.pu-todo')){ return; }
      slots.today.textContent = '';
      add(card(slots.today, 'Today', 2, opts.openDay ? ['Open', opts.openDay] : null), el('p', 'pu-empty', 'Today could not be read just now.'));
    }

    /* ---------- loading ---------- */
    /* the cards with a read of their own: they come even when the main read fails */
    var others = false;
    function rest(){
      waiting();
      devices();
      if(!others){ others = true; today(); news(); runs(); }
    }
    /* The main read failed. What is on the page stays and says since when; with nothing there yet, a card says so. */
    function failed(words){
      state.bad = words;
      dot.className = 'pu-dot bad';
      tick();
      if(!state.first){ return; }
      rest();
      slots.hero.textContent = '';
      var c = card(slots.hero, 'Now', 0), b;
      add(c, el('p', 'pu-what', 'Now could not be loaded'), el('p', 'pu-sub', words + ' It tries again every minute.'));
      b = add(add(c, el('div', 'pu-acts')).lastChild, el('button', 'pu-act', 'Try now')).lastChild;
      b.type = 'button';
      b.addEventListener('click', function(){ b.disabled = true; b.textContent = 'Trying…'; refresh(); });
    }
    function draw(body){
      if(body.zone && realZone(body.zone)){ TZ = body.zone; }
      if(body.school_zone && realZone(body.school_zone)){ SCHOOL = body.school_zone; }
      state.ticking = [];
      state.data = body;
      var items = body.deadlines && Array.isArray(body.deadlines.items) ? body.deadlines.items : [];
      hero(items);
      deadlines(body.deadlines);
      tests(body.tests);
      doing(body.doing);
      actions(body.doing);
      texts(body.texts);
      if(body.deadlines && body.deadlines.on && !body.deadlines.error){
        var soon = items.filter(function(d){ var ms = new Date(d.due) - now(); return !d.done && ms > 0 && ms < DAY; }).length;
        count('soon', soon, soon > 0);
      }
      var hb = body.doing && body.doing.heartbeat;
      if(hb && hb.counts && hb.mode !== 'off'){ count('checkins', hb.counts.texted || 0); }
      rest();
      state.first = false;
      if(!calm){ wrap.querySelectorAll('.pu-in').forEach(function(n){ n.classList.remove('pu-in'); }); }
      tick();
    }
    function refresh(){
      if(!alive()){ return; }
      return opts.ask('/panel/pulse').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200){ failed(r.status === 404 ? 'This view could not be read just now.' : 'The bot had an error.'); return; }
        var server = Date.parse(r.body.now);
        state.skew = isNaN(server) ? 0 : server - Date.now();
        state.got = r.at || (r.kept ? 0 : Date.now());   /* a kept answer is as old as it is, never "just now" */
        state.bad = r.kept && !r.coming ? 'The bot did not answer.' : '';
        if(state.first){ draw(r.body); return; }
        /* later refreshes redraw without the rise-in, keeping the page where it is */
        var y = window.scrollY;
        draw(r.body);
        window.scrollTo(0, y);
      }).catch(function(e){
        if(alive() && e && e.message !== 'signed out'){ failed('The bot did not answer.'); }
      });
    }
    function visible(){ if(document.visibilityState === 'visible' && alive() && Date.now() - state.got > 20000){ refresh(); } }
    function stop(){
      state.stopped = true;
      if(sizes){ sizes.disconnect(); }
      clearInterval(state.tick); clearInterval(state.timer); clearTimeout(runAgain);
      document.removeEventListener('visibilitychange', visible);
    }
    document.addEventListener('visibilitychange', visible);
    state.tick = setInterval(function(){ if(document.visibilityState === 'visible'){ tick(); } }, 1000);
    state.timer = setInterval(function(){ if(document.visibilityState === 'visible'){ refresh(); } }, REFRESH);
    refresh();
    return stop;
  }

  return { mount: mount, flipTheme: flipTheme };
})();
