/* The panel's "assistant" section: Day and Chat under Today, Waiting on you and Long jobs under Inbox,
   Switches under Settings. Chat, Long jobs and the trading card on Day are drawn by panel-extras.js.
   Like the rest of the panel it holds no data. Everything is fetched from the bot after the login,
   every value is put on the page as text, and every button goes through Panel.press(), so the bot
   writes each press to the log. Styles come only from panel.css. */
(function(){
  var P = window.Panel, el = P.el, twice = P.twice, toggle = P.toggle;
  var X = window.PanelExtras;
  var view = 'today', body = null, timer = null, run = 0;

  function clock(text){   /* "14:30" becomes "2:30 PM" */
    var h = +text.slice(0, 2);
    return (h % 12 || 12) + ':' + text.slice(3) + (h < 12 ? ' AM' : ' PM');
  }
  /* Each show function below draws only while its own view is open: a press answered after they have moved to another
     tab used to draw the old view over the new one */
  function load(path, then){
    var mine = ++run;
    return P.ask(path).then(function(r){
      if(mine !== run){ return; }
      if(r.status !== 200){ body.textContent = ''; body.appendChild(el('p', 'p-empty', 'That could not be read just now. Try again in a minute.')); return; }
      then(r.body);
    }).catch(function(e){
      if(e.message !== 'signed out' && mine === run){ body.textContent = ''; body.appendChild(el('p', 'p-empty', 'The bot did not answer. Try again in a minute.')); }
    });
  }
  function field(parent, label, value, big){
    parent.appendChild(el('label', 'p-label', label));
    var input = el(big ? 'textarea' : 'input', 'p-input' + (big ? ' p-area' : ''));
    if(!big){ input.type = 'text'; }
    input.value = value || '';
    input.autocapitalize = 'off';
    parent.appendChild(input);
    return input;
  }
  /* What a press came back with, as one line under the top bar. True when it worked. */
  function told(r, good){
    if(r.status !== 200){ return false; }
    if(r.body.ok === false || r.body.started === false){ P.say(r.body.why || 'That did not work.', true); return false; }
    P.say(good + (r.body.saved === false ? ' ' + r.body.why : ''), r.body.saved === false);
    return true;
  }

  /* ---------- Waiting on you ---------- */
  function showWaiting(){
    if(view !== 'waiting'){ return; }
    clearTimeout(timer);
    load('/panel/waiting', function(w){
      P.waiting(w.waiting.length);
      body.textContent = '';
      if(w.paused){ body.appendChild(el('p', 'p-note', 'Paused: nothing is sent or redone until you turn it back on.')); }
      if(!w.waiting.length){
        var none = P.card(body, 'Waiting on you');
        none.appendChild(el('p', 'p-empty', 'No drafts are waiting on your yes.'));
      }
      w.waiting.forEach(function(d){ draftCard(d, w.paused); });
      if((w.old_watch || []).length){
        var o = P.card(body, 'From the inbox watch');
        o.appendChild(el('p', 'p-note', 'These are answered by text, not here.'));
        var ol = P.rows(o);
        w.old_watch.forEach(function(line){ P.row(ol, line); });
      }
      if(w.handled.length){
        var h = P.card(body, 'Recently handled');
        var list = P.rows(h);
        w.handled.forEach(function(d){
          var li = P.row(list, d.subject || '(no subject)', P.when(d.saved), 'To ' + d.to, d.note);
          P.pill(li.querySelector('.p-row-top'), d.status, d.status === 'sent' ? 'ok' : (d.status === 'unsure' || d.status === 'changed' ? 'bad' : ''));
        });
      }
      /* Outlook work happens in a browser behind the bot, so the page looks again while one is busy */
      if(w.waiting.some(function(d){ return d.busy || d.status === 'sending'; })){ timer = setTimeout(function(){ if(view === 'waiting' && body.isConnected){ showWaiting(); } }, 6000); }
    });
  }
  function draftCard(d, paused){
    var c = P.card(body, d.where + ' draft');
    c.setAttribute('role', 'group'); c.setAttribute('aria-label', 'Draft: ' + (d.subject || 'no subject'));  /* the draft's id is internal; who it is to and the subject come right under */
    var head = el('div', 'p-mail-head');
    head.appendChild(el('div', '', 'To ' + d.to + (d.cc ? ' (cc ' + d.cc + ')' : '')));
    head.appendChild(el('div', 'p-mail-subject', d.subject));
    c.appendChild(head);
    c.appendChild(el('div', 'p-mail-body', d.body));
    if(d.reply){ answered(c, d); }
    var meta = el('div', 'p-row-meta', 'Saved ' + P.when(d.saved) + (d.asked ? ' · a job is waiting for you to send this' : ''));
    c.appendChild(meta);
    if(d.note){ c.appendChild(el('p', 'p-note p-outcome', d.note)); }
    if(d.busy || d.status === 'sending'){
      P.pill(meta, d.busy || 'sending', '');
      c.appendChild(el('p', 'p-empty', d.where === 'Outlook' ? 'Working in Outlook. This takes about a minute.' : 'Working on it.'));
      return;
    }
    var slow = d.where === 'Outlook';
    var a = el('div', 'p-actions');
    c.appendChild(a);
    function after(r, good){ if(told(r, good)){ showWaiting(); } }
    if(!paused){
      twice(a, 'Send', 'Tap again to send', 'main', function(b){
        P.press('draft_send', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, slow ? 'Sending from Outlook. This takes about a minute.' : r.body.said || 'Sent.'); }).catch(function(){});
      });
      P.button(a, 'Edit', '', function(){ a.hidden = true; editor(c, d, a); });
      P.button(a, 'Rewrite', '', function(b){
        P.press('draft_redo', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, 'Rewriting it. The new draft shows up here when it is ready.'); }).catch(function(){});
      });
    }
    twice(a, 'Discard', 'Tap again to discard', 'danger', function(b){
      P.press('draft_discard', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, slow ? 'Discarding it in Outlook. This takes about a minute.' : 'Discarded.'); }).catch(function(){});
    });
  }
  /* the email this draft answers, read only when he opens it */
  function answered(c, d){
    var box = el('details', 'p-mail-reply'), inside = el('div', ''), asked = false;
    box.appendChild(el('summary', '', 'See the email you are answering'));
    box.appendChild(inside); c.appendChild(box);
    box.addEventListener('toggle', function(){
      if(!box.open || asked){ return; }
      asked = true; inside.textContent = 'Reading it…';
      function no(why){ asked = false; inside.textContent = why; }
      P.ask('/panel/waiting/original?id=' + encodeURIComponent(d.id)).then(function(r){
        if(r.status !== 200){ no(r.status === 404 ? 'That email is not there any more.' : 'That email could not be read just now.'); return; }
        inside.textContent = '';
        inside.appendChild(el('div', 'p-row-meta', r.body.from + ' · ' + r.body.date));
        inside.appendChild(el('div', 'p-mail-body', r.body.text + (r.body.cut ? '\n\nThe rest is in Gmail.' : '')));
      }).catch(function(){ no('That email could not be read just now. Close this and open it to try again.'); });
    });
  }
  function editor(c, d, actions){
    var box = el('div', 'p-edit');
    var to = field(box, 'To', d.to);
    var cc = d.where === 'Gmail' ? field(box, 'Cc', d.cc) : null;
    var subject = field(box, 'Subject', d.subject);
    var text = field(box, 'Email', d.body, true);
    var kept = 'mail:' + d.id + ':';
    [to, cc, subject, text].forEach(function(i, n){ if(i){ window.Steady.draft(i, kept + n); } });
    var a = el('div', 'p-actions');
    twice(a, 'Send this version', 'Tap again to send', 'main', function(b){
      var args = { id: d.id, mark: d.mark, to: to.value, subject: subject.value, body: text.value };
      if(cc){ args.cc = cc.value; }
      P.press('draft_edit_send', args, b).then(function(r){
        if(told(r, d.where === 'Outlook' ? 'Sending your version from Outlook. This takes about a minute.' : r.body.said || 'Sent.')){ window.Steady.sent(kept + '*'); showWaiting(); }
      }).catch(function(){});
    });
    P.button(a, 'Cancel', 'quiet', function(){ window.Steady.sent(kept + '*'); box.remove(); actions.hidden = false; });
    box.appendChild(a);
    c.appendChild(box);
    text.focus();
  }

  /* ---------- Today ---------- */
  var day = '', picked = {}, pickedFor = '', undo = null, lastPick = -1;
  function dateWords(iso){ return new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(/^(\w+), /, '$1 '); }
  function showToday(){
    if(view !== 'today'){ return; }
    load('/panel/today' + (day ? '?day=' + day : ''), function(t){
      /* today stays "today", so a panel left open overnight moves on to the new day; slots picked for one day are not kept for another */
      day = t.now_slot >= 0 ? '' : t.day;
      if(t.day !== pickedFor){ picked = {}; pickedFor = t.day; lastPick = -1; }
      body.textContent = '';
      body.classList.add('p-day');
      var days = el('div', 'p-chips');
      t.days.forEach(function(d){
        var b = P.button(days, d.name, 'p-chip', function(){ day = d.day; picked = {}; undo = null; showToday(); });
        b.title = dateWords(d.day);
        if(d.day === t.day){ b.setAttribute('aria-pressed', 'true'); }
      });
      days.appendChild(el('span', 'p-day-date', dateWords(t.day)));
      body.appendChild(days);
      if(t.can_fill){ tracker(t); }
      todos(t);
      X.trading(body);
    });
  }
  function tracker(t){
    var c = P.card(body, 'Tracker, ' + dateWords(t.day));
    if(!Array.isArray(t.slots)){ c.appendChild(el('p', 'p-empty', 'The tracker row could not be read just now.')); return; }
    var grid = el('div', 'p-slots'), bar = el('div', 'p-slot-bar'), noteLine = el('p', 'p-note p-slot-note');
    var key = Array.isArray(t.key) ? t.key : [], cells = [], names = {};
    key.forEach(function(k, i){ names[k.code] = [k.name, i % 5]; });
    /* slots that went by with nothing in them: everything before now today, the whole day before today */
    var todayIs = (t.days.filter(function(d){ return d.name === 'Today'; })[0] || {}).day || '';
    var upTo = t.now_slot >= 0 ? t.now_slot : todayIs && t.day < todayIs ? t.slots.length : 0;
    var gaps = [];
    t.slots.forEach(function(s, n){ if(n < upTo && !s.value && !s.unsent){ gaps.push(n); } });
    function mark(){ cells.forEach(function(x, i){ x.setAttribute('aria-pressed', picked[i] ? 'true' : 'false'); }); drawBar(); }
    function range(a, z, base){
      picked = Object.assign({}, base);
      for(var i = Math.min(a, z); i <= Math.max(a, z); i++){ picked[i] = true; }
      mark();
    }
    /* a mouse can drag across a stretch; a finger still scrolls the page, and taps */
    var from = -1, base = null, dragged = false;
    function letGo(){ from = -1; document.removeEventListener('pointerup', letGo); setTimeout(function(){ dragged = false; }, 0); }
    t.slots.forEach(function(s, n){
      var tint = names[s.value];
      var b = el('button', 'p-slot' + (s.value ? ' filled' : '') + (tint ? ' p-tone-' + tint[1] : '') + (gaps.indexOf(n) >= 0 ? ' missed' : '') + (n === t.now_slot ? ' now' : '') + (s.note ? ' noted' : '') + (s.unsent ? ' unsent' : ''));
      b.type = 'button';
      b.appendChild(el('span', 'p-slot-time', s.time.replace(':00', '').replace(' ', '').toLowerCase()));
      b.appendChild(el('span', 'p-slot-value', s.value || '·'));
      b.setAttribute('aria-pressed', picked[n] ? 'true' : 'false');
      b.setAttribute('aria-label', s.time + ', ' + (s.value || 'empty') + (s.note ? ', note: ' + s.note : '') + (s.unsent ? ', waiting to send' : ''));
      b.title = s.time + ', ' + (tint ? tint[0] : s.value || (gaps.indexOf(n) >= 0 ? 'nothing logged' : 'empty')) + (s.note ? '\n' + s.note : '');
      b.addEventListener('pointerdown', function(e){
        if(e.pointerType !== 'mouse' || e.button || e.shiftKey){ return; }
        from = n; base = Object.assign({}, picked); dragged = false;
        document.addEventListener('pointerup', letGo);
      });
      b.addEventListener('pointerenter', function(){
        if(from < 0 || (from === n && !dragged)){ return; }
        dragged = true; lastPick = n;
        range(from, n, base);
      });
      b.addEventListener('click', function(e){
        if(dragged){ return; }   /* the end of a drag, already picked */
        if(e.shiftKey && lastPick >= 0){ range(lastPick, n, picked); lastPick = n; return; }
        if(picked[n]){ delete picked[n]; } else { picked[n] = true; }
        lastPick = n;
        mark();
      });
      cells.push(b);
      grid.appendChild(b);
    });
    c.appendChild(grid);
    c.appendChild(noteLine);
    c.appendChild(bar);
    /* "7:00 AM to 9:00 AM", with the end of the last slot; a pick with holes in it says so */
    function span(s){
      var last = s[s.length - 1], end = t.slots[last + 1] ? t.slots[last + 1].time : 'midnight';
      return t.slots[s[0]].time + ' to ' + end + (last - s[0] + 1 > s.length ? ', with gaps' : '');
    }
    function chosen(){ return Object.keys(picked).map(Number).sort(function(a, b){ return a - b; }); }
    function set(code, btn){
      P.press('slot_set', { day: t.day, slots: chosen(), code: code }, btn).then(function(r){
        if(r.status !== 200){ return; }
        if(!r.body.ok){ P.say(r.body.why, true); return; }
        picked = {};
        undo = r.body.changed.length ? { day: t.day, changed: r.body.changed } : null;
        P.say(r.body.changed.length ? '' : 'Those slots already held that.');
        showToday();
      }).catch(function(){});
    }
    function drawBar(){
      var slots = chosen();
      bar.textContent = '';
      var notes = slots.filter(function(n){ return t.slots[n].note; }).map(function(n){ return t.slots[n].time + ': ' + t.slots[n].note; });
      noteLine.textContent = notes.join(' · ');
      if(!slots.length){
        if(undo && undo.day === t.day){
          var line = el('div', 'p-undo');
          line.appendChild(el('span', '', 'Changed ' + undo.changed.map(function(x){ return x.time + ' was ' + (x.old || 'empty') + ', now ' + (x.new || 'empty'); }).join('; ') + '.'));
          P.button(line, 'Undo', '', function(b){
            var back = {}, expect = {};
            undo.changed.forEach(function(x){ back[x.slot] = x.old; expect[x.slot] = x.new; });
            P.press('slot_undo', { day: t.day, back: back, expect: expect }, b).then(function(r){
              if(r.status !== 200){ return; }
              if(!r.body.ok){ P.say(r.body.why, true); return; }
              undo = null;
              P.say('Put back.');
              showToday();
            }).catch(function(){});
          });
          bar.appendChild(line);
        } else {
          bar.appendChild(el('p', 'p-empty', 'Pick slots, then what they were. ' + (window.matchMedia('(hover:hover)').matches ? 'Drag, or hold Shift and click, for a stretch. ' : '') + 'You can undo.'));
        }
        /* what the letters mean, in view before anything is picked too */
        if(key.length){
          var legend = el('ul', 'p-legend');
          key.forEach(function(k, i){ var li = el('li'); li.appendChild(el('b', 'p-tone-' + i % 5, k.code)); li.appendChild(document.createTextNode(' ' + k.name)); legend.appendChild(li); });
          bar.appendChild(legend);
        }
        if(gaps.length){
          var g = el('div', 'p-undo');
          g.appendChild(el('span', '', gaps.length + (gaps.length === 1 ? ' past slot has' : ' past slots have') + ' nothing logged.'));
          P.button(g, gaps.length === 1 ? 'Pick it' : 'Pick them', '', function(){ picked = {}; gaps.forEach(function(n){ picked[n] = true; }); mark(); });
          bar.appendChild(g);
        }
        return;
      }
      bar.appendChild(el('p', 'p-note', slots.length + (slots.length === 1 ? ' slot, ' : ' slots, ') + span(slots) + '. Set to:'));
      var keys = el('div', 'p-chips');
      key.forEach(function(k){
        P.button(keys, k.code + ' ' + k.name, 'p-chip', function(b){ set(k.code, b); });
      });
      bar.appendChild(keys);
      var more = el('div', 'p-actions');
      var split = el('input', 'p-input p-split');
      split.type = 'text'; split.placeholder = 'Split, like 5/8'; split.maxLength = 8; split.autocapitalize = 'characters';
      more.appendChild(split);
      P.button(more, 'Set split', '', function(b){ if(split.value.trim()){ set(split.value.trim(), b); } });
      P.button(more, 'Empty', 'danger', function(b){ set('', b); });
      P.button(more, 'Cancel', 'quiet', function(){ picked = {}; showToday(); });
      bar.appendChild(more);
    }
    drawBar();
  }
  function todos(t){
    var c = P.card(body, 'To-dos, ' + dateWords(t.day));
    if(!Array.isArray(t.todos)){ c.appendChild(el('p', 'p-empty', 'The to-do list could not be read just now.')); return; }
    if(!t.todos.length){ c.appendChild(el('p', 'p-empty', 'Nothing on the list.')); }
    var list = el('ul', 'p-todos');
    t.todos.forEach(function(item){
      var li = el('li'), b = el('button', 'p-todo' + (item.open ? ' open' : ' done'));
      b.type = 'button';
      b.setAttribute('aria-pressed', item.open ? 'false' : 'true');
      b.appendChild(el('span', 'p-check', item.open ? '' : '✓'));
      b.appendChild(el('span', 'p-todo-text', item.text));
      if(item.unsent){ b.appendChild(el('span', 'unsent', 'Waiting to send')); }
      b.addEventListener('click', function(){
        P.press('todo_check', { day: t.day, item: item.text, done: item.open }, b).then(function(r){
          if(r.status === 200 && !r.body.ok){ P.say(r.body.why, true); }
          else if(r.status === 200){ P.say(''); }
          showToday();
        }).catch(function(){});
      });
      li.appendChild(b);
      list.appendChild(li);
    });
    c.appendChild(list);
    var add = el('form', 'p-add');
    var input = el('input', 'p-input');
    input.type = 'text'; input.placeholder = 'Add a to-do'; input.maxLength = 120; input.setAttribute('aria-label', 'Add a to-do');
    var go = el('button', 'p-btn main', 'Add');
    go.type = 'submit';
    window.Steady.draft(input, 'todo');
    add.appendChild(input); add.appendChild(go);
    add.addEventListener('submit', function(e){
      e.preventDefault();
      var text = input.value.trim();
      if(!text){ return; }
      if(text.indexOf(',') >= 0){ P.say('One item at a time, with no commas in it.', true); return; }
      P.press('todo_add', { day: t.day, item: text }, go).then(function(r){
        if(r.status === 200 && !r.body.ok){ P.say(r.body.why, true); return; }
        if(r.status === 200){ window.Steady.sent('todo'); P.say(''); showToday(); }
      }).catch(function(){});
    });
    c.appendChild(add);
  }

  /* ---------- Switches ---------- */
  function switchRow(list, title, sub, on, label, onChange){
    var li = el('li', 'p-row-with-btn'), text = el('div');
    text.appendChild(el('div', 'p-row-main', title));
    if(sub){ text.appendChild(el('div', 'p-row-sub', sub)); }
    li.appendChild(text);
    toggle(li, on, label, onChange);
    list.appendChild(li);
    return li;
  }
  /* was: the value before, for the Undo beside "At most 3 a day." */
  function setSwitch(name, value, btn, good, was){
    P.press('switch_set', { name: name, value: value }, btn).then(function(r){
      if(told(r, good) && r.body.saved !== false && was != null && was !== value){
        P.say(good, false, function(){ setSwitch(name, was, null, 'Put back.'); });
      }
      showSwitches();
    }).catch(function(){ if(!btn){ showSwitches(); } });
  }
  function times(from, to){
    var out = [];
    for(var m = (+from.slice(0, 2)) * 60 + (+from.slice(3)); m <= (+to.slice(0, 2)) * 60 + (+to.slice(3)); m += 15){
      out.push(('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2));
    }
    return out;
  }
  function picker(parent, label, options, value, onPick){
    parent.appendChild(el('label', 'p-label', label));
    var s = el('select', 'p-input');
    s.setAttribute('aria-label', label);
    options.forEach(function(o){
      var opt = el('option', '', o[1]);
      opt.value = o[0];
      if(String(o[0]) === String(value)){ opt.selected = true; }
      s.appendChild(opt);
    });
    s.addEventListener('change', function(){ onPick(s.value, s); });
    parent.appendChild(s);
    return s;
  }
  function showSwitches(){
    if(view !== 'switches'){ return; }
    load('/panel/switches', function(w){
      body.textContent = '';
      P.paused(w.paused);

      var c, cols = P.columns(body, 3);
      c = P.card(cols[0], 'Pause everything');
      c.appendChild(el('p', 'p-note', (w.paused ? 'Stopped now' : 'Stops') + ': agent runs and running jobs, sending email, check-ins.'));
      c.appendChild(el('p', 'p-note', 'Keeps working: texts, to-dos, the tracker, reminders.'));
      var a = el('div', 'p-actions');
      if(w.paused){
        P.button(a, 'Turn everything back on', 'main', function(b){
          P.press('resume_all', {}, b).then(function(r){ told(r, 'Everything is back on.'); showSwitches(); }).catch(function(){});
        });
      } else {
        twice(a, 'Pause everything', 'Tap again to pause', 'danger', function(b){
          P.press('pause_all', {}, b).then(function(r){
            told(r, 'Paused.' + ((r.body.stopped || []).length ? ' Stopped ' + r.body.stopped.length + ' running job' + (r.body.stopped.length === 1 ? '.' : 's.') : ''));
            showSwitches();
          }).catch(function(){});
        });
      }
      c.appendChild(a);
      if(w.unsaved){ c.appendChild(el('p', 'msg bad', 'The last change is in place but was not saved (' + w.unsaved + '), so a restart would lose it.')); }
      if(w.running.length){ c.appendChild(el('p', 'p-row-meta', 'Running now: ' + w.running.map(function(n){ return 'task #' + n; }).join(', '))); }

      if(w.gaming && w.gaming.available){
        var gm = w.gaming, gway = gm.state !== 'off';
        c = P.card(cols[0], 'Gaming mode');
        c.appendChild(el('p', 'p-note', ({off: 'Moves the bot to the Mac, then reboots the desktop into Windows. Use Back to Linux there and the bot moves back by itself after a test job.',
          going: 'Moving the bot to the Mac. The desktop reboots once the Mac has it.', reboot: 'The Mac has the bot. The desktop is rebooting into Windows.',
          windows: 'In Windows. The Mac has the bot, with no alarms. Back to Linux brings it back.'})[gm.state] || gm.state));
        var ga = el('div', 'p-actions');
        if(gway){
          P.button(ga, gm.state === 'windows' ? 'Stop waiting quietly' : 'Call it off', 'main', function(b){
            P.press('gaming_mode', { on: false }, b).then(function(r){ told(r, 'Gaming mode is off.'); showSwitches(); }).catch(function(){});
          });
        } else {
          twice(ga, 'Gaming mode', 'Tap again to start', 'main', function(b){
            P.press('gaming_mode', { on: true }, b).then(function(r){ told(r, 'Moving the bot to the Mac first.'); showSwitches(); }).catch(function(){});
          });
        }
        c.appendChild(ga);
      }

      c = P.card(cols[1], 'Check-ins');
      if(w.paused){ c.classList.add('p-resting'); c.appendChild(el('p', 'p-note', 'Resting while everything is paused. What you set here counts once it is back on.')); }
      var list = P.rows(c);
      /* On or Off; any other mode the bot reports shows as not on, says so, and a tap turns it on */
      switchRow(list, 'Check-ins', w.paused ? 'Paused with everything else.' : w.heartbeat === 'live' ? 'Texts you when it has something.'
                : (w.heartbeat === 'off' ? 'Off. It does not run and costs nothing.' : 'Not on or off right now. Tap to turn it on.'),
                w.heartbeat === 'live', 'Check-ins', function(on, b){ setSwitch('heartbeat', on ? 'live' : 'off', b, on ? 'Check-ins are on.' : 'Check-ins are off.', w.heartbeat); });
      var k = w.checkin;
      picker(c, 'Texts per day, at most', [1, 2, 3, 4, 5].map(function(n){ return [n, n === 5 ? 'No limit' : String(n)]; }),
             k.texts, function(v, s){ setSwitch('checkin_texts', +v, s, +v === 5 ? 'No limit on check-in texts.' : 'At most ' + v + ' a day.', k.texts); });
      var firsts = times(k.earliest, k.latest).filter(function(x){ return x < k.last; });
      var lasts = times(k.earliest, k.latest).filter(function(x){ return x > k.first; });
      picker(c, 'Quiet hours end, first check-in from', firsts.map(function(x){ return [x, clock(x)]; }), k.first,
             function(v, s){ setSwitch('checkin_first', v, s, 'No check-ins before ' + clock(v) + '.', k.first); });
      picker(c, 'Quiet hours start, last check-in by', lasts.map(function(x){ return [x, clock(x)]; }), k.last,
             function(v, s){ setSwitch('checkin_last', v, s, 'No check-ins after ' + clock(v) + '.', k.last); });
      c.appendChild(el('p', 'p-row-meta', 'Quiet from ' + clock(k.last) + ' to ' + clock(k.first) + ', and always while you are asleep.'));

      /* how the site looks on this device: kept by look.js, the same choice as the phone app and the portfolio
         (the third color, magenta, was taken out for good on Dec 17, Amil: "just remove the magenta feature") */
      if(window.Look){
        c = P.card(cols[0], 'Look');
        var looks = P.rows(c);
        switchRow(looks, 'Clean look', 'Flat black, big numbers, round buttons. Off is the circuit board style. On this device only.', window.Look.get() === 'clean', 'Clean look',
                  function(on){ window.Look.set(on ? 'clean' : 'board'); showSwitches(); });
      }

      if(w.zone){
        var z = w.zone, zones = (z.choices || []).map(function(o){ return [o.zone, o.label]; });
        if(!zones.some(function(o){ return o[0] === z.zone; })){ zones.unshift([z.zone, z.label]); }
        c = P.card(cols[2], 'Time zone');
        picker(c, 'Your time zone', zones, z.zone, function(v, s){
          setSwitch('time_zone', v === 'America/New_York' ? '' : v, s, 'Times now follow ' + s.options[s.selectedIndex].text + '.', z.zone === 'America/New_York' ? '' : z.zone);
        });
        c.appendChild(el('p', 'p-row-meta', 'It is ' + clock(z.now.slice(11)) + ' there (UTC' + z.offset + ').' +
          (z.away ? ' Canvas and class times stay Eastern underneath and show in this zone. It is ' + clock(z.school_now.slice(11)) + ' at school.' : '')));
        c.appendChild(el('p', 'p-row-meta', 'Texting the bot "switch to Tokyo time" does the same. Repeating reminders keep their clock time in the new zone.'));
      }

      c = P.card(cols[2], 'Inbox watch');
      if(w.paused){ c.classList.add('p-resting'); c.appendChild(el('p', 'p-note', 'Resting while everything is paused.')); }
      var watch = picker(c, 'Look for new mail', [['on', 'On'], ['off', 'Off']], w.inbox_watch,
             function(v, s){ setSwitch('inbox_watch', v, s, 'The inbox watch is ' + v + '.', w.inbox_watch); });
      c.appendChild(el('p', 'p-row-meta', 'Sorts new mail, drafts replies and texts you about them. It never sends one without your yes.'));
      if(w.inbox_watch !== 'on' && w.inbox_watch !== 'off'){   /* any other mode: neither is picked */
        var none = el('option', '', 'Pick one');
        none.value = ''; none.disabled = true; none.selected = true;
        watch.insertBefore(none, watch.firstChild);
      }

      if(w.precheck){   /* only where the bot has a local model (the MateBook) */
        c = P.card(cols[1], 'Pre-check');
        var preOpts = [['on', 'On'], ['off', 'Off']];
        if(w.precheck === 'shadow'){ preOpts.splice(1, 0, ['shadow', 'Watch only']); }   /* gone once it is on or off */
        picker(c, 'Local model before each check-in run', preOpts, w.precheck,
               function(v, s){ setSwitch('heartbeat_precheck', v, s, v === 'on' ? 'The pre-check now skips quiet check-in runs.' : v === 'off' ? 'The pre-check is off.' : 'The pre-check only watches.', w.precheck); });
        c.appendChild(el('p', 'p-row-meta', 'A small local model looks at what changed before each check-in and skips the paid run when nothing is new. Watch only writes down what it would skip.'));
      }
      if(w.art){   /* only where the bot knows the Mac's art service (Dec 17) */
        c = P.card(cols[2], 'Themed backgrounds');
        picker(c, 'Art behind the morning card and health chart', [['on', 'On'], ['off', 'Off']], w.art,
               function(v, s){ setSwitch('art', v, s, v === 'on' ? 'Themed backgrounds are on from tomorrow morning.' : 'Themed backgrounds are off.', w.art); });
        c.appendChild(el('p', 'p-row-meta', 'The Mac makes a background early each morning while the bot is idle (holidays, Japan, finals, a locked-in streak, break, a rough night). Every word and number is still drawn by code. If the Mac is busy or down, the normal card goes out.' +
          (w.art_last ? ' Last: ' + w.art_last + '.' : '')));
      }
    });
  }

  /* ---------- the section ---------- */
  var SHOW = { waiting: showWaiting, today: showToday, switches: showSwitches,
    chat: function(){ run++; var mine = body; X.chat(body, function(){ return view === 'chat' && mine.isConnected; }); },
    jobs: function(){ run++; var mine = body; X.jobs(body, function(){ return view === 'jobs' && mine.isConnected; }); } };
  /* The shell puts these views in different areas (Today, Inbox, Settings) and picks the view by the address */
  P.section({ id: 'assistant', render: function(root){
    clearTimeout(timer);
    var asked = (/^#assistant\/(\w+)/.exec(location.hash) || [])[1];
    view = SHOW[asked] ? asked : 'today';
    body = root;
    body.appendChild(el('p', 'p-empty', 'Loading…'));
    SHOW[view]();
  }});
})();
