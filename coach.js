/* The class coach (Amil, Dec 25): today's practice, the exams ahead, what he is weak on and why, class by class.
   Shared by the phone app (Productivity, Coach) and the full panel (Productivity, Coach), like homelab.js.
   - Reads GET /panel/coach. The bot reads his classes on Canvas, decides what is weak and picks the day's practice; this
     page only shows it. Every value is put on the page as text, never as HTML. No class, grade or card is in this repo.
   - Buttons go through the page's own press, so each one is in the panel's log: coach_cards, coach_rate, coach_done,
     coach_make, coach_new, coach_set, coach_read.
   Coach.mount(root, host)
     host.ask(path), host.press(name, args, button), host.say(text, bad), host.alive()
     host.card(parent, title)   the page's own card; gives the element to fill
     host.btn                   the page's own button class
     host.open(item)            opens a workbook or card set ({ id, kind })
     host.notes(), host.schedule()   opens his notes, and the place to add an exam; without them the pages' own addresses are used
     host.setLeave(fn or null)  what to run if he leaves in the middle of the cards (it saves them) */
window.Coach = (function(){
  'use strict';
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var LEVEL = { weak: 'Weak', watch: 'Watch', good: 'Good', 'new': 'No score yet' };
  var FEELS = [['shaky', 'Still shaky'], ['ok', 'Getting there'], ['solid', 'Got it']];

  /* Topic work he started: block id and day -> when its minutes are up. Kept while the app is open. */
  var going = {}, ticker = null;
  function leftText(end){ var s = Math.max(0, Math.round((end - Date.now()) / 1000)); return s ? Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) + ' left' : 'Time is up. How did it go?'; }
  function tick(){
    var all = document.querySelectorAll('.co-clock');
    if(!all.length){ clearInterval(ticker); ticker = null; return; }
    Array.prototype.forEach.call(all, function(n){ n.textContent = leftText(+n.dataset.end); });
  }
  /* Grades out of sight, for a shared screen. Kept on the device. */
  var hidden = false;
  try{ hidden = localStorage.getItem('coach-grades') === 'off'; }catch(e){}
  function veil(text){ return hidden ? String(text || '').replace(/\d+(\.\d+)?\s?%( [A-F][+-]?(?![\w]))?/g, '\u2022\u2022') : text; }

  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }
  function plural(n, one){ return n + ' ' + one + (n === 1 ? '' : 's'); }
  function date(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function dayText(iso){ var d = date(iso); return d ? DAYS[d.getDay()] + ' ' + MONTHS[d.getMonth()] + ' ' + d.getDate() : ''; }
  function when(stamp){
    var m = / (\d{2}):(\d{2})/.exec(stamp || ''), d = date(stamp);
    return !d ? '' : MONTHS[d.getMonth()] + ' ' + d.getDate() + (m ? ', ' + (+m[1] % 12 || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : '');
  }
  function left(n){ return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n + ' days'; }

  function mount(root, host){
    var toNotes = host.notes || function(){ location.hash = 'notes'; };
    var toSchedule = host.schedule || function(){ if(window.Panel){ location.hash = 'study/plan'; } else { location.href = 'panel.html?app#study/plan'; } };
    var box = el('div', 'co-box'), data = null, open = {}, timer = null, saveCards = null;
    root.appendChild(box);

    function button(parent, text, cls, run){
      var b = el('button', host.btn + (cls ? ' ' + cls : ''), text);
      b.type = 'button';
      b.addEventListener('click', function(){ run(b); });
      parent.appendChild(b);
      return b;
    }
    /* what a press says: the bot's own reason when it said no */
    function told(r, good){
      if(r.status !== 200){ return false; }
      if(r.body.ok === false || r.body.started === false){ host.say(r.body.why || 'That did not work.', true); return false; }
      if(good){ host.say(good); }
      return true;
    }
    function act(name, args, b, good, then){
      host.press(name, args, b).then(function(r){
        if(told(r, typeof good === 'function' ? good(r.body) : good) && host.alive()){ (then || load)(); }
      }).catch(function(){});
    }

    function plain(line, words, again){
      box.textContent = '';
      var c = host.card(box, line);
      add(c, el('p', 'co-note', words));
      if(again){ button(add(c, el('div', 'co-actions')).lastChild, 'Try again', '', function(){ load(); }); }
    }
    function load(){
      clearTimeout(timer);
      return host.ask('/panel/coach').then(function(r){
        if(!host.alive() || saveCards){ return; }
        if(r.status === 404){ plain('Coach', 'The bot is still updating. Try again in a couple of minutes.', true); return; }
        if(r.status !== 200){ plain('Coach', 'That could not be read just now.', true); return; }
        data = r.body;
        if(!data.on){ plain('Coach', data.why || 'The coach is off.'); return; }
        draw();
        if(data.read.running){ timer = setTimeout(function(){ if(host.alive() && !saveCards){ load(); } }, 6000); }
      }).catch(function(e){
        if(host.alive() && !saveCards && !(e && e.message === 'signed out') && !data){ plain('Coach', 'The bot did not answer.', true); }
      });
    }

    /* ---------- one topic: its state, why, and what to do about it ---------- */
    function dot(level){ var d = el('span', 'co-dot is-' + level); d.setAttribute('aria-hidden', 'true'); return d; }
    function tools(parent, t, block){
      var a = el('div', 'co-actions');
      (t.material || []).forEach(function(m){
        button(a, (m.kind === 'cards' ? 'Cards: ' : 'Workbook: ') + m.title, 'co-open', function(){ host.open(m); });
      });
      if(t.making){ add(a, el('span', 'co-note', 'New practice is being made. You get a text when it lands.')); }
      else if(data.can_make && !t.set){
        button(a, t.material && t.material.length ? 'Make more practice' : 'Make practice', '', function(b){
          act('coach_make', { key: t.key }, b, 'Asked. You get a text when it lands in your library.');
        });
      }
      if(!t.set && !(t.material || []).length){ button(a, 'Open notes', '', function(){ toNotes(); }); }
      if(a.children.length){ parent.appendChild(a); }
      if(t.set){ return; }
      if(block){
        /* today's topic: do the work, then say how it went */
        var id = block.id + ':' + data.today;
        if(!going[id]){
          var s = button(a, 'Start ' + block.minutes + ' min', 'main', function(){ going[id] = Date.now() + block.minutes * 60000; draw(); });
          a.insertBefore(s, a.firstChild);
          button(a, 'Already did it', 'quiet', function(){ going[id] = -1; draw(); });
          if(!a.parentNode){ parent.appendChild(a); }
          return;
        }
        if(going[id] > 0){
          var c = el('p', 'co-clock', leftText(going[id]));
          c.dataset.end = going[id]; c.setAttribute('role', 'timer');
          parent.insertBefore(c, parent.firstChild);
          if(!ticker){ ticker = setInterval(tick, 1000); }
        }
      }
      var g = el('div', 'co-feel');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', 'How is ' + t.name + ' going?');
      FEELS.forEach(function(f){
        var b = button(g, f[1], '', function(b){
          act('coach_rate', { key: t.key, feel: f[0] }, b, function(x){ return 'Saved. It comes back ' + (x.days === 1 ? 'tomorrow.' : 'in ' + x.days + ' days.'); });
        });
        b.setAttribute('aria-pressed', t.feel === f[0] ? 'true' : 'false');
      });
      parent.appendChild(g);
    }
    /* A row that opens. where keeps two rows of the same topic (today, weak spots, its class) apart. */
    function fold(list, where, key, head, inside){
      var li = el('li', 'co-row'), id = where + key, b = el('button', 'co-head');
      b.type = 'button';
      b.setAttribute('aria-expanded', open[id] ? 'true' : 'false');
      head(b);
      var chev = el('span', 'co-chev'); chev.setAttribute('aria-hidden', 'true');
      add(b, chev);
      add(li, b);
      function body(){ var d = el('div', 'co-inside'); inside(d); li.appendChild(d); }
      if(open[id]){ body(); }
      b.addEventListener('click', function(){
        open[id] = !open[id];
        b.setAttribute('aria-expanded', open[id] ? 'true' : 'false');
        if(open[id]){ body(); } else { li.lastChild.remove(); }
      });
      list.appendChild(li);
      return li;
    }
    function topic(list, where, t, withClass){
      fold(list, where, t.key, function(b){
        add(b, dot(t.level), add(el('span', 'co-main'), el('span', 'co-title', t.name),
          el('span', 'co-sub', [withClass ? t['class'] : '', t.on_exam ? 'on the next exam' : '', veil(t.why)].filter(Boolean).join(' · '))),
          el('span', 'co-side is-' + t.level, t.score == null || hidden ? LEVEL[t.level] : t.score + '%'));
        if(t.score != null && !hidden){ add(b, el('span', 'co-hide', LEVEL[t.level])); }
      }, function(d){ tools(d, t); });
    }

    /* ---------- the cards ---------- */
    function today(parent){
      var c = host.card(parent, 'Today'), mins = data.blocks.reduce(function(n, b){ return n + (b.done ? 0 : b.minutes); }, 0);
      var top = add(c, el('div', 'co-top')).lastChild, all = data.blocks.length && data.blocks.every(function(b){ return b.done; });
      add(top, el('p', 'co-big', !data.blocks.length ? 'Nothing to practice yet' : all ? 'Done for today' : mins + ' min to go'));
      var week = el('div', 'co-week'), did = data.week.filter(function(d){ return d.done; }).length;
      week.setAttribute('aria-hidden', 'true');   /* the line under it says the same */
      data.week.forEach(function(d){
        add(week, add(el('span', 'co-day' + (d.done ? ' on' : '') + (d.day === data.today ? ' now' : '')), el('i'), el('small', '', DAYS[date(d.day).getDay()].charAt(0))));
      });
      add(top, add(el('div', 'co-weeks'), week, el('p', 'co-note', data.streak > 1 ? data.streak + ' days in a row' : did ? 'Practiced ' + did + ' of the last 7 days' : 'One task fills in today')));
      var next = data.exams.filter(function(e){ return e.days_left >= 0; }).sort(function(a, b){ return a.days_left - b.days_left; })[0];
      if(next){ add(c, el('p', 'co-note co-next', 'Next exam: ' + next['class'] + ', ' + left(next.days_left).toLowerCase() + '.')); }
      if(data.warmup){
        add(c, el('p', 'co-note', 'Your ' + data.term + ' classes are not on Canvas yet. ' +
          (data.classes_term ? 'Until they are, this is a warm-up from ' + data.classes_term + '.' : 'They show up here by themselves when they are.')));
      }
      if(!data.blocks.length){
        add(c, el('p', 'co-note', data.read.at ? 'No weak topics and no cards waiting.' : 'Read your classes below, or add card sets to your library.'));
        return;
      }
      var list = add(c, el('ul', 'co-list')).lastChild;
      data.blocks.forEach(function(k){ block(list, k); });
      var more = add(c, el('div', 'co-actions')).lastChild;
      if(!all){ button(more, 'Pick again', 'quiet', function(b){ act('coach_new', {}, b, 'Picked again.'); }); }
      if(all && data.sets.length){ data.sets.slice(0, 4).forEach(function(n){ button(more, '10 more ' + n + ' cards', '', function(){ cards('class=' + encodeURIComponent(n), ''); }); }); }
    }
    function block(list, k){
      var li = el('li', 'co-block' + (k.done ? ' done' : '')), check = el('button', 'co-check', k.done ? '✓' : '');
      check.type = 'button';
      check.setAttribute('role', 'checkbox');
      check.setAttribute('aria-checked', k.done ? 'true' : 'false');
      check.setAttribute('aria-label', k.title + ' done');
      check.addEventListener('click', function(){ act('coach_done', { block: k.id, done: !k.done }, check); });
      var main = el('div', 'co-main');
      add(main, el('div', 'co-title', k.title), el('div', 'co-sub', [k['class'], k.minutes + ' min', veil(k.why)].filter(Boolean).join(' · ')));
      add(li, check, main);
      if(!k.done){
        if(k.kind === 'cards'){ button(li, 'Start', 'main', function(){ cards('block=' + encodeURIComponent(k.id), k.id); }); }
        else if(k.kind === 'workbook'){ button(li, 'Open', 'main', function(){ host.open({ id: k.item, kind: 'workbook' }); }); }
        else {
          var t = find(k.key);
          if(t){
            if(!(t.material || []).length){ add(main, el('div', 'co-sub', 'Redo a few problems on it from your notes.')); }
            var d = el('div', 'co-inside'); tools(d, t, k); add(li, d);
          }
        }
      }
      list.appendChild(li);
    }
    function find(key){
      var found = null;
      data.classes.forEach(function(c){ c.topics.forEach(function(t){ if(t.key === key){ found = t; } }); });
      return found;
    }
    function exams(parent){
      var c = host.card(parent, 'Exams');
      if(!data.exams.length){ add(c, el('p', 'co-note', 'None known yet. They come from your Canvas calendar, your syllabi and the ones you add in the schedule.'));
        button(add(c, el('div', 'co-actions')).lastChild, 'Add an exam', '', function(){ toSchedule(); });
        return;
      }
      var list = add(c, el('ul', 'co-list')).lastChild;
      data.exams.forEach(function(e){
        var on = e.keys.map(find).filter(Boolean), weak = on.filter(function(t){ return t.level === 'weak' || t.level === 'watch'; });
        fold(list, 'exam', e.id, function(b){
          add(b, add(el('span', 'co-main'), el('span', 'co-title', e['class'] + ': ' + e.title),
            el('span', 'co-sub', [dayText(e.date), e.worth ? e.worth + '% of the grade' : '', on.length ? weak.length + ' of ' + plural(on.length, 'topic') + ' to work on' : ''].filter(Boolean).join(' · '))),
            el('span', 'co-side' + (e.days_left <= 3 ? ' is-weak' : e.days_left <= 7 ? ' is-watch' : ''), left(e.days_left)));
        }, function(d){
          if(e.needs){ add(d, el('p', 'co-note', veil(e.needs) + '.')); }
          if(!on.length){ add(d, el('p', 'co-note', 'Its topics show up here as your class gets to them.')); return; }
          add(d, el('p', 'co-note', 'Likely on it, going by the due dates:'));
          var l = add(d, el('ul', 'co-list')).lastChild;
          on.forEach(function(t){ topic(l, 'exam' + e.id, t, false); });
        });
      });
    }
    function weak(parent){
      var c = host.card(parent, 'Weak spots');
      if(!data.weak.length){ add(c, el('p', 'co-note', data.classes.length ? 'Nothing stands out right now.' : 'These come from your scores and the cards you miss.')); return; }
      var list = add(c, el('ul', 'co-list')).lastChild;
      data.weak.forEach(function(t){ topic(list, 'weak', t, true); });
    }
    function classes(parent){
      if(!data.classes.length){ return; }
      var c = host.card(parent, data.warmup ? data.classes_term + ' classes' : 'Classes');
      var list = add(c, el('ul', 'co-list')).lastChild;
      data.classes.forEach(function(k){
        var off = k.topics.filter(function(t){ return t.level === 'weak' || t.level === 'watch'; }).length;
        fold(list, 'class', k.label, function(b){
          add(b, add(el('span', 'co-main'), el('span', 'co-title', k.label),
            el('span', 'co-sub', !k.readable ? 'Canvas does not show its assignments' : !k.topics.length ? 'Nothing posted yet' :
              plural(k.topics.length, 'topic') + (off ? ', ' + off + ' to work on' : ''))),
            el('span', 'co-side', k.current == null ? '' : hidden ? '\u2022\u2022' : Math.round(k.current * 10) / 10 + '%' + (k.letter ? ' ' + k.letter : '')));
        }, function(d){
          if(!k.topics.length){ add(d, el('p', 'co-note', 'Topics come from the assignments your professor posts.')); return; }
          var l = add(d, el('ul', 'co-list')).lastChild;
          k.topics.forEach(function(t){ topic(l, 'class', t, false); });
        });
      });
      button(add(c, el('div', 'co-actions')).lastChild, hidden ? 'Show grades' : 'Hide grades', 'quiet', function(){
        hidden = !hidden;
        try{ localStorage.setItem('coach-grades', hidden ? 'off' : 'on'); }catch(e){}
        draw();
      });
    }
    function settings(parent){
      var c = host.card(parent, 'How it runs'), s = data.settings, r = data.read;
      var line = add(c, el('div', 'co-set')).lastChild, lab = add(line, el('label', 'co-main', 'Practice a day')).lastChild, pick = el('select', 'co-select');
      pick.id = 'co-minutes'; lab.htmlFor = 'co-minutes';
      for(var n = s.range[0]; n <= s.range[1]; n += 5){ var o = el('option', '', n + ' min'); o.value = n; o.selected = n === s.minutes; pick.appendChild(o); }
      pick.addEventListener('change', function(){ act('coach_set', { minutes: +pick.value }, pick, 'Saved. Today is picked again.'); });
      line.appendChild(pick);
      if(data.can_make){
        line = add(c, el('div', 'co-set')).lastChild;
        add(line, add(el('div', 'co-main'), el('div', '', 'Make new practice by itself'), el('div', 'co-sub', 'One topic a day at most, for a weak one with nothing to practice from. Off over a break.')));
        var sw = button(line, s.auto ? 'On' : 'Off', '', function(b){ act('coach_set', { auto: !s.auto }, b, 'Saved.'); });
        sw.setAttribute('aria-pressed', s.auto ? 'true' : 'false');
        sw.setAttribute('aria-label', 'Make new practice by itself');
      }
      line = add(c, el('div', 'co-set')).lastChild;
      add(line, add(el('div', 'co-main'), el('div', '', 'Canvas'), el('div', 'co-sub', r.running ? 'Reading your classes now. It takes about a minute.' :
        r.ok === false ? 'The last try did not work: ' + (r.why || 'no answer') + '.' + (r.at ? ' This is from ' + when(r.at) + '.' : '') :
        r.at ? 'Read ' + when(r.at) + '. Once a day, and it only looks.' : 'Not read yet. Once a day, and it only looks.')));
      if(r.ready && !r.running){ button(line, 'Read now', '', function(b){ act('coach_read', {}, b, 'Reading your classes.'); }); }
    }
    function draw(){
      var y = window.pageYOffset, held = document.activeElement, turn = held && box.contains(held) ? Array.prototype.indexOf.call(box.querySelectorAll('button,select'), held) : -1;
      box.textContent = '';
      var grid = el('div', 'co'), one = el('div', 'co-col'), two = el('div', 'co-col');
      today(one); weak(one);
      exams(two); classes(two); settings(two);
      add(box, add(grid, one, two));
      if(turn >= 0){ var b = box.querySelectorAll('button,select')[turn]; if(b){ b.focus({ preventScroll: true }); } }
      if(y){ window.scrollTo(0, y); }
    }

    /* ---------- going through the cards ---------- */
    function cards(query, blockId){
      clearTimeout(timer);
      var right = [], missed = [], sentR = 0, sentM = 0, at = 0, list = [], shown = false, over = false;
      var said = [], again = false;      /* this round, in order: true for right. again: a second try at the missed ones, which is not saved */
      function save(finished){
        var r = right.slice(sentR), m = missed.slice(sentM), pair = function(c){ return [c.set, c.i]; };
        if(!r.length && !m.length){ return Promise.resolve(true); }
        var args = { right: r.map(pair), missed: m.map(pair), block: blockId, finished: !!finished };
        sentR += r.length; sentM += m.length;
        return host.press('coach_cards', args).then(function(x){ return x.status === 200 && x.body.ok !== false; }, function(){ return false; }).then(function(ok){
          if(!ok){ sentR -= r.length; sentM -= m.length; }     /* the next try sends them again */
          return ok;
        });
      }
      function away(){ save(false); }
      function done(){
        document.removeEventListener('keydown', key);
        window.removeEventListener('pagehide', away);
        saveCards = null;
        host.setLeave(null);
      }
      function home(){ save(false).then(function(){ done(); if(host.alive()){ box.textContent = ''; load().then(function(){ window.scrollTo(0, 0); }); } }); }
      function key(e){
        if(e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || over || !list.length){ return; }
        if(e.key === 'ArrowRight' && shown){ e.preventDefault(); answer(true); }
        else if(e.key === 'ArrowLeft' && shown){ e.preventDefault(); answer(false); }
        else if(e.key === ' ' && !shown && e.target.tagName !== 'BUTTON'){ e.preventDefault(); show(true); }
      }
      function answer(ok){
        said.push(ok);
        if(!again){ (ok ? right : missed).push(list[at]); }
        at++;
        if(at < list.length){ show(false); } else { finish(); }
      }
      /* a slip of the thumb: the last card again, unless it is already saved */
      function canUndo(){ return said.length && (again || (said[said.length - 1] ? right.length > sentR : missed.length > sentM)); }
      function undo(){
        if(!canUndo()){ return; }
        var ok = said.pop();
        if(!again){ (ok ? right : missed).pop(); }
        at--; show(true);
      }
      function show(flip){
        shown = flip;
        var k = list[at];
        box.textContent = '';
        var c = host.card(box, k['class'] + ' · ' + k.title), bar = el('div', 'co-bar'), fill = el('i');
        fill.style.width = 100 * at / list.length + '%';
        add(c, add(bar, fill), el('p', 'co-note', 'Card ' + (at + 1) + ' of ' + list.length), el('p', 'co-q', k.q));
        if(flip){ add(c, el('p', 'co-a', k.a)); }
        var a = add(c, el('div', 'co-actions co-answer')).lastChild, first;
        if(flip){ button(a, 'Missed it', '', function(){ answer(false); }); first = button(a, 'Got it', 'main', function(){ answer(true); }); }
        else { first = button(a, 'Show answer', 'main', function(){ show(true); }); }
        var low = add(c, el('div', 'co-actions')).lastChild;
        button(low, 'Stop here', 'quiet', home);
        if(canUndo()){ button(low, 'Undo last', 'quiet', undo); }
        first.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
      function finish(){
        over = true;
        box.textContent = '';
        var c = host.card(box, 'Cards'), state = el('p', 'co-note', again ? 'A second try. Only the first one counts.' : 'Saving…');
        var miss = list.filter(function(k, n){ return !said[n]; });
        add(c, el('p', 'co-big', list.length - miss.length + ' of ' + list.length + ' right'), state);
        if(miss.length){
          var l = add(c, el('ul', 'co-list')).lastChild;
          miss.forEach(function(k){ add(l, add(el('li', 'co-miss'), el('div', 'co-title', k.q), el('div', 'co-sub', k.a))); });
        }
        var a = add(c, el('div', 'co-actions')).lastChild, b = null;
        if(miss.length){
          b = button(a, miss.length === 1 ? 'Retry the one I missed' : 'Retry the ' + miss.length + ' I missed', 'main', function(){
            again = true; over = false; list = miss; said = []; at = 0; show(false);
          });
        }
        var back = button(a, 'Back to today', miss.length ? '' : 'main', home);
        (b || back).focus({ preventScroll: true });
        window.scrollTo(0, 0);
        if(again){ return; }
        save(true).then(function(ok){ state.textContent = !ok ? 'Not saved yet. Back to today tries again.' : miss.length ? 'Saved. The ones you missed come first tomorrow.' : 'Saved.'; });
      }
      saveCards = away;
      host.setLeave(function(){ away(); done(); });
      document.addEventListener('keydown', key);
      window.addEventListener('pagehide', away);
      box.textContent = '';
      add(host.card(box, 'Cards'), el('p', 'co-note', 'Loading…'));
      host.ask('/panel/coach/cards?' + query).then(function(r){
        if(!host.alive() || !saveCards){ return; }
        list = r.status === 200 ? r.body.cards || [] : [];
        if(!list.length){ done(); host.say(r.status === 200 ? 'No cards are waiting there today.' : 'The cards could not be read just now.', r.status !== 200); draw(); return; }
        show(false);
      }).catch(function(e){ done(); if(host.alive() && !(e && e.message === 'signed out')){ host.say('The bot did not answer.', true); draw(); } });
    }

    add(host.card(box, 'Coach'), el('p', 'co-note', 'Loading…'));
    load();
    return function(){ clearTimeout(timer); };
  }

  /* the full panel's Productivity, Coach; the phone app mounts it from phone.js */
  var P = window.Panel;
  if(P){
    var leave = null;
    P.section({ id: 'coach', busy: function(){ return !!leave; }, leave: function(){ if(leave){ var go = leave; leave = null; go(); } }, render: function(root){
      mount(root, { ask: P.ask, press: P.press, say: P.say, card: P.card, btn: 'p-btn', alive: function(){ return root.isConnected; },
        open: function(m){ window.PanelStudy.open(m.kind, m.id, 'coach'); }, setLeave: function(fn){ leave = fn; } });
    } });
  }
  return { mount: mount };
})();
