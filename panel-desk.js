/* The panel on a desk (Dec 24): the wide sidebar with favorites, the search box that finds any view or does a quick
   action (Ctrl K), keyboard shortcuts, and the chat docked down the right side.
   - It adds to the shell in panel.js and takes nothing away: folded, the sidebar is the narrow rail, and every view
     keeps its address. Opened from the phone app (panel.html?app) none of this runs.
   - What he picks here (favorites, folded, docked, the last views) is kept in this browser only.
   - It holds no data. Everything it does goes through Panel.press(), and what the bot sends is put on the page as text. */
(function(){
  'use strict';
  var P = window.Panel, el = P.el;
  if(/[?&]app\b/.test(location.search)){
    var sheet = document.querySelector('link[href="panel-desk.css"]');
    if(sheet){ sheet.disabled = true; }   /* the phone app's pages keep their own layout */
    return;
  }
  var root = document.documentElement, body = document.body;
  var side = document.querySelector('.p-side'), tabs = document.getElementById('tabs');
  var tools = side.querySelector('.p-tools'), head = document.querySelector('.p-head-row');
  var WIDE = window.matchMedia('(min-width:1200px)');     /* room for the wide sidebar and the docked chat */
  var HUGE = window.matchMedia('(min-width:2000px)');     /* the chat starts docked here */
  var MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
  var MOD = MAC ? '⌘' : 'Ctrl ';

  function keep(key, value){ try{ localStorage.setItem('desk-' + key, JSON.stringify(value)); }catch(e){} }
  function kept(key, usual){
    try{ var v = JSON.parse(localStorage.getItem('desk-' + key)); return v == null ? usual : v; }catch(e){ return usual; }
  }
  function list(key, usual){ var v = kept(key, usual); return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string'; }) : usual; }
  function iconButton(cls, label, run){
    var b = el('button', 'd-icon ' + cls);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', run);
    return b;
  }
  /* A view's name on its own: Homelab has a Chat too, and "History" says little without its area */
  function fullName(v){ return v.area.title === v.title ? v.title : v.area.title + ', ' + v.title; }
  function signedIn(){ return !tabs.hidden; }

  /* ---------- the sidebar ---------- */
  var MOST = 6;
  var favorites = list('favorites', ['assistant/today', 'assistant/chat', 'study/plan', 'budget']);
  var folded = kept('folded', false) === true;

  var searchBtn = el('button', 'd-search');
  searchBtn.type = 'button';
  searchBtn.setAttribute('aria-label', 'Search or do something');
  searchBtn.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
  searchBtn.appendChild(el('span', 'd-search-text', 'Search'));
  searchBtn.appendChild(el('kbd', '', MOD + 'K'));
  searchBtn.addEventListener('click', function(){ openPalette(); });
  side.insertBefore(searchBtn, tabs);

  var favNav = el('nav', 'd-favs');
  favNav.setAttribute('aria-label', 'Favorites');
  side.insertBefore(favNav, tabs);

  var foldBtn = iconButton('d-fold', '', function(){ fold(!folded); });
  tools.insertBefore(foldBtn, tools.firstChild);

  function navLink(v, name){
    var a = el('a', 'd-link', name);
    a.href = '#' + v.id;
    a.addEventListener('click', function(e){
      if(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey){ return; }
      e.preventDefault();
      P.go(v.id);
    });
    return a;
  }
  function drawSide(){
    var at = document.activeElement, was = at && side.contains(at) && at.classList.contains('d-link') ? [favNav.contains(at), at.getAttribute('href')] : null;
    paintSide();
    P.reveal();
    if(!was){ return; }   /* the link he pressed Enter on was drawn again: it keeps the keyboard */
    var same = Array.prototype.filter.call((was[0] ? favNav : tabs).querySelectorAll('.d-link'), function(a){ return a.getAttribute('href') === was[1]; })[0];
    if(same){ same.focus({ preventScroll: true }); }
  }
  function paintSide(){
    var now = P.view(), all = P.views();
    numberTabs();
    favNav.textContent = '';
    var mine = favorites.map(function(id){ return all.filter(function(v){ return v.id === id; })[0]; }).filter(Boolean);
    favNav.hidden = !mine.length || !signedIn();
    if(mine.length){ favNav.appendChild(el('p', 'd-side-label', 'Favorites')); }
    mine.forEach(function(v){
      var twin = mine.some(function(o){ return o !== v && o.title === v.title; });
      var a = navLink(v, twin ? fullName(v) : v.title);
      if(now && now.id === v.id){ a.setAttribute('aria-current', 'page'); }
      favNav.appendChild(a);
    });
    /* the open area's views, right under its name */
    var old = tabs.querySelector('.d-views');
    if(old){ old.remove(); }
    if(!now){ return; }
    var here = all.filter(function(v){ return v.area === now.area; });
    var tab = tabs.querySelector('.p-tab[data-id="' + now.area.id + '"]');
    if(here.length < 2 || !tab){ return; }
    var box = el('div', 'd-views');
    here.forEach(function(v){
      var a = navLink(v, v.title);
      if(v.id === now.id){ a.setAttribute('aria-current', 'page'); }
      box.appendChild(a);
    });
    tab.insertAdjacentElement('afterend', box);
  }
  /* the number that opens each area, shown while the mouse is over the sidebar */
  function numberTabs(){
    Array.prototype.forEach.call(tabs.querySelectorAll('.p-tab'), function(t, i){ if(i < 9){ t.dataset.key = i + 1; } });
  }
  function fold(on){
    folded = on;
    keep('folded', on);
    root.classList.toggle('d-folded', on);
    var label = on ? 'Widen the sidebar' : 'Fold the sidebar';
    foldBtn.title = label + ' ( \\ )';
    foldBtn.setAttribute('aria-label', label);
    foldBtn.setAttribute('aria-expanded', on ? 'false' : 'true');
    window.dispatchEvent(new Event('resize'));   /* the pill behind the open tab (motion.js) finds its place again */
  }

  /* ---------- the page header: the open view's name, its star, and the chat ---------- */
  var viewName = el('span', 'd-view');
  document.getElementById('ptitle').insertAdjacentElement('afterend', viewName);
  var starBtn = iconButton('d-star', '', function(){
    var v = P.view(), at = v ? favorites.indexOf(v.id) : -1;
    if(!v){ return; }
    if(at >= 0){ favorites.splice(at, 1); }
    else if(P.views().filter(function(x){ return favorites.indexOf(x.id) >= 0; }).length >= MOST){ P.say('Favorites hold ' + MOST + '. Take one off first.', true); return; }
    else { favorites.push(v.id); }
    keep('favorites', favorites);
    drawStar(); drawSide();
  });
  var chatBtn = iconButton('d-chat', 'Chat beside the page ( c )', function(){ toggleDock(); });
  chatBtn.appendChild(el('span', '', 'Chat'));
  head.insertBefore(starBtn, document.getElementById('appmsg'));
  head.appendChild(chatBtn);
  function drawStar(){
    var v = P.view(), on = !!v && favorites.indexOf(v.id) >= 0, label = on ? 'Take off favorites' : 'Add to favorites';
    starBtn.title = label;
    starBtn.setAttribute('aria-label', label);
    starBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  /* ---------- the chat, docked: the same chat as Today, Chat ---------- */
  var docked = kept('docked', null), dockRun = 0, dockShown = false;
  var dock = el('aside', 'd-dock');
  dock.setAttribute('aria-label', 'Chat');
  dock.hidden = true;
  var dockBody = el('div', 'd-dock-body');
  dock.appendChild(iconButton('d-close', 'Close the chat', function(){ setDock(false); chatBtn.focus(); }));
  dock.appendChild(dockBody);
  body.appendChild(dock);

  function wantsDock(){
    var v = P.view();
    /* never two copies of the same chat, and never over a page that needs the width */
    return WIDE.matches && signedIn() && (docked == null ? HUGE.matches : docked === true) &&
      !!v && v.id !== 'assistant/chat' && v.section !== 'notes';
  }
  function drawDock(again){
    var want = wantsDock();
    chatBtn.setAttribute('aria-pressed', want ? 'true' : 'false');
    chatBtn.hidden = (P.view() || {}).id === 'assistant/chat';   /* it is the page */
    if(want === dockShown && !(want && again)){ return; }
    var mine = ++dockRun;
    dockShown = want;
    dock.hidden = !want;
    root.classList.toggle('d-docked', want);
    dockBody.textContent = '';
    if(want){ window.PanelExtras.chat(dockBody, function(){ return mine === dockRun && dockBody.isConnected; }, true); }
  }
  function setDock(on){ docked = on; keep('docked', on); drawDock(); }
  function focusChat(){ var i = (dockShown ? dock : document.getElementById('view')).querySelector('.cv-input'); if(i){ i.focus(); } }
  function openChat(){
    var v = P.view();
    if(!WIDE.matches || (v && v.section === 'notes')){ P.go('assistant/chat'); return; }
    if(!v || v.id !== 'assistant/chat'){ setDock(true); }
    focusChat();
  }
  function toggleDock(){ if(dockShown){ setDock(false); } else { openChat(); } }

  /* ---------- search: go anywhere, or do something ---------- */
  /* other words he might type for a view */
  var WORDS = { now: 'home overview dashboard deadlines', 'assistant/today': 'today tracker todo to-dos slots', 'assistant/chat': 'ask claude message',
    texts: 'imessage thread', 'assistant/waiting': 'drafts email approve', 'assistant/jobs': 'claude app research', 'study/plan': 'tests exams study canvas', coach: 'practice weak topics exams classes canvas grades',
    internships: 'jobs applications', 'study/library': 'workbooks flashcards cards', 'study/pinned': 'cards workbooks', notes: 'notebook pen write',
    budget: 'spending balance categories', 'inside/spend': 'credits cost caps', ideas: 'board sticky', misc: 'upload documents',
    apps: 'immich paperless kuma homepage', 'lab/now': 'local ai models', 'lab/live': 'benchmark', 'lab/history': 'runs benchmark', qchat: 'qwen local model',
    mac: 'memory', 'assistant/switches': 'pause everything heartbeat quiet hours time zone gaming inbox watch', 'inside/why': 'heartbeat runs',
    'inside/logins': 'canvas outlook sign in', 'brain/memory': 'facts', 'brain/recipes': 'automations', 'brain/skills': 'abilities', log: 'presses history',
    system: 'server devices battery disk copies' };
  var FIND = 'Find a page, a test, a company, or type a to-do';
  var recent = list('recent', []);
  var apps = null;
  var pal = el('dialog', 'd-pal'), input = el('input', 'd-pal-input'), results = el('div', 'd-pal-list');
  pal.setAttribute('aria-label', 'Search the panel');
  input.type = 'text';
  input.maxLength = 1000;
  input.placeholder = FIND;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'd-pal-list');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-label', FIND);
  results.id = 'd-pal-list';
  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-label', 'Results');
  var inputRow = el('div', 'd-pal-top');
  inputRow.appendChild(input);
  pal.appendChild(inputRow);
  pal.appendChild(results);
  pal.appendChild(el('p', 'd-pal-foot', 'Up and down to pick, Enter to open, Esc to close'));
  body.appendChild(pal);
  var shown = [], picked = 0;

  function snooze(hours){
    P.press('snooze_set', { hours: hours }).then(function(r){
      if(r.status !== 200){ return; }
      if(!r.body.ok){ P.say(r.body.why || 'That did not work.', true); return; }
      P.say(hours ? 'Check-ins snoozed for ' + hours + (hours === 1 ? ' hour.' : ' hours.') : 'Check-ins are back on.');
    }).catch(function(){});
  }
  function click(id){ return function(){ document.getElementById(id).click(); }; }
  function actions(){
    var out = [
      { name: 'Add a to-do for today', words: 'task new', stay: true, run: function(){ setMode('todo'); } },
      { name: 'Ask the assistant', words: 'chat message question', stay: true, run: function(){ setMode('ask'); } },
      { name: 'Snooze check-ins for 1 hour', words: 'quiet heartbeat', run: function(){ snooze(1); } },
      { name: 'Snooze check-ins for 2 hours', words: 'quiet heartbeat', run: function(){ snooze(2); } },
      { name: 'Snooze check-ins for 4 hours', words: 'quiet heartbeat', run: function(){ snooze(4); } },
      { name: 'Turn check-ins back on', words: 'unsnooze heartbeat', run: function(){ snooze(0); } },
      { name: 'Switch light or dark', words: 'theme mode black white', run: click('themebtn') },
      { name: 'Switch Board or Clean look', words: 'style', run: click('lookbtn') },
      { name: 'Reload the panel', words: 'refresh latest version', run: click('reloadbtn') },
      { name: starBtn.title === 'Take off favorites' ? 'Take this page off favorites' : 'Add this page to favorites', words: 'star pin', hint: 'F', run: function(){ starBtn.click(); } },
      { name: 'Keyboard shortcuts', words: 'help keys', hint: '?', run: openHelp },
      { name: leaving ? 'Choose again to sign out' : 'Sign out', words: 'log out lock leave', stay: true, run: function(){
        if(leaving){ pal.close(); P.signOut(); return; }
        leaving = true; var at = picked; draw(); pick(at, true); } }
    ];
    if(WIDE.matches){
      out.splice(2, 0, { name: dockShown ? 'Close the docked chat' : 'Open the chat beside the page', words: 'dock', hint: 'C', run: toggleDock });
      out.push({ name: folded ? 'Widen the sidebar' : 'Fold the sidebar', words: 'rail navigation', hint: '\\', run: function(){ fold(!folded); } });
    }
    return out.map(function(a){ a.group = 'Do'; return a; });
  }
  var leaving = false;   /* Sign out was chosen once in this box */
  function viewItems(){
    var areas = [];
    return P.views().map(function(v){
      var first = areas.indexOf(v.area) < 0;
      if(first){ areas.push(v.area); }
      return { group: 'Go to', hint: first && areas.length < 10 ? String(areas.length) : '', name: v.title, sub: v.area.title === v.title ? '' : v.area.title, words: v.area.title + ' ' + (WORDS[v.id] || ''), id: v.id,
               run: function(){ P.go(v.id); } };
    });
  }
  function appItems(){
    return (apps || []).map(function(a){
      return { group: 'Homelab apps', name: 'Open ' + a.name, sub: a.up ? 'new tab' : 'not answering', words: 'app', key: a.name,
               run: function(){ window.open(a.url, '_blank', 'noopener,noreferrer'); } };
    });
  }
  /* His own things, from answers the panel already holds (PanelCache): to-dos, tests, deadlines, companies, drafts and
     study material. Nothing here is asked for while he types. */
  var DATA = ['/panel/today', '/panel/study', '/panel/internships', '/panel/waiting', '/panel/pulse'];
  function dataItems(){
    function read(path){ return (P.ask.peek && P.ask.peek(path)) || {}; }
    function each(rows, f){ return Array.isArray(rows) ? rows.map(f).filter(Boolean) : []; }
    function to(id){ return function(){ P.go(id); }; }
    var study = read('/panel/study'), due = read('/panel/pulse').deadlines;
    return [].concat(
      each(read('/panel/today').todos, function(t){ return t.open && { name: t.text, sub: 'To-do today', words: 'todo to-do', run: to('assistant/today') }; }),
      each(read('/panel/waiting').waiting, function(d){ return { name: d.subject || '(no subject)', sub: 'Draft to ' + d.to, words: 'draft email waiting ' + d.to, run: to('assistant/waiting') }; }),
      each(study.tests, function(t){ return !t.past && { name: t.class + ' ' + t.title, sub: 'Test, ' + (t.days_left === 0 ? 'today' : t.days_left === 1 ? 'tomorrow' : 'in ' + t.days_left + ' days'), words: 'test exam', run: to('study/plan') }; }),
      each(due && due.items, function(d){ return !d.done && { name: d.title, sub: 'Due, ' + (d.course || 'Canvas'), words: 'deadline due assignment ' + d.course, run: to('now') }; }),
      each(study.items, function(m){ return { name: m.title, sub: m.class + (m.kind === 'cards' ? ' cards' : ' workbook'), words: 'study ' + m.kind + ' ' + (m.test || '') + ' ' + m.class,
        run: function(){ if(window.PanelStudy){ window.PanelStudy.open(m.kind, m.id); } else { P.go('study/library'); } } }; }),
      each(read('/panel/internships').rows, function(r){ return { name: r.company, sub: r.role + ' (' + r.status + ')', words: 'internship application ' + r.role + ' ' + r.status,
        run: function(){ if(window.PanelInternships){ window.PanelInternships.open(r.id); } else { P.go('internships'); } } }; })
    ).map(function(x){ x.group = 'On your lists'; return x; });
  }
  /* How well an item fits what he typed: every word has to be somewhere. Its own name counts for more than its other
     words, and the start of a word for more than the middle. */
  function score(item, words){
    var name = (item.key || item.name).toLowerCase(), other = (item.words || '').toLowerCase(), total = 0;
    for(var i = 0; i < words.length; i++){
      var w = words[i], s = 0;
      if(name === w){ s = 12; }
      else if(name.indexOf(w) === 0){ s = 10; }
      else if((' ' + name).indexOf(' ' + w) >= 0){ s = 7; }
      else if((' ' + other).indexOf(' ' + w) >= 0){ s = 5; }
      else if(w.length > 1 && name.indexOf(w) >= 0){ s = 3; }
      if(!s){ return 0; }
      total += s;
    }
    return total / words.length;
  }
  var TYPED = 'With what you typed';
  function writeItems(text){
    return [
      { group: TYPED, name: 'Ask the assistant', sub: text, run: function(){ sendChat(text); } },
      { group: TYPED, name: 'Add as a to-do for today', sub: text, run: function(){ addTodo(text); } }
    ];
  }
  var mode = '';
  function setMode(m){
    mode = m;
    input.value = '';
    input.placeholder = m === 'todo' ? 'What needs doing today?' : m === 'ask' ? 'What do you want to ask?' : FIND;
    draw();
    input.focus();
  }
  function find(){
    var text = input.value.trim(), words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if(mode){
      if(!text){ return []; }
      return writeItems(text).filter(function(x){ return (mode === 'ask') === (x.name.indexOf('Ask') === 0); });
    }
    if(!words.length){
      var all = viewItems(), now = P.view();
      var last = recent.filter(function(id){ return !now || id !== now.id; }).slice(0, 4).map(function(id){
        var v = all.filter(function(x){ return x.id === id; })[0];
        return v && Object.assign({}, v, { group: 'Recent' });
      }).filter(Boolean);
      return last.concat(actions().slice(0, 3), all.filter(function(v){ return !last.some(function(l){ return l.id === v.id; }); }));
    }
    function best(items, most, group){
      return items.map(function(x, i){ return { x: x, s: score(x, words), i: i }; })
        .filter(function(h){ return h.s > 0; }).sort(function(a, b){ return b.s - a.s || a.i - b.i; }).slice(0, most)
        .map(function(h){ return Object.assign({ s: h.s }, h.x, { group: group }); });
    }
    var hits = best(viewItems().concat(appItems(), actions()), 7, 'Best matches'), mine = best(dataItems(), 7, 'On your lists');
    /* whichever fits better comes first, so Enter opens it */
    return (mine.length && (!hits.length || mine[0].s > hits[0].s) ? mine.concat(hits) : hits.concat(mine)).concat(writeItems(text));
  }
  function draw(){
    shown = find();
    results.textContent = '';
    /* nothing by that name: say so, and Enter does nothing until he picks a row himself */
    var none = !mode && !!input.value.trim() && !shown.some(function(x){ return x.group !== TYPED; });
    if(none){ results.appendChild(el('p', 'd-pal-none', 'No match. Press the down arrow to ask it or add it.')); }
    var group = '';
    shown.forEach(function(x, i){
      if(x.group !== group){
        group = x.group;
        var g = el('div', 'd-pal-group', group);
        g.setAttribute('role', 'presentation');
        results.appendChild(g);
      }
      var o = el('div', 'd-pal-item');
      o.id = 'd-pal-' + i;
      o.setAttribute('role', 'option');
      o.appendChild(el('span', 'd-pal-name', x.name));
      o.appendChild(el('span', 'd-pal-sub', x.sub || ''));
      if(x.hint){ o.appendChild(el('kbd', '', x.hint)); }
      o.addEventListener('mousemove', function(){ if(picked !== i){ pick(i); } });
      o.addEventListener('click', function(){ choose(i); });
      results.appendChild(o);
    });
    if(!shown.length){ results.appendChild(el('p', 'd-pal-none', mode === 'todo' ? 'It goes on today\'s list.' : 'The answer shows up in the chat.')); }
    results.scrollTop = 0;
    pick(none ? -1 : 0);
  }
  function pick(i, follow){
    picked = i;
    Array.prototype.forEach.call(results.querySelectorAll('.d-pal-item'), function(o, j){
      o.setAttribute('aria-selected', j === i ? 'true' : 'false');
      if(j === i && follow){ o.scrollIntoView({ block: 'nearest' }); }
    });
    if(shown[i]){ input.setAttribute('aria-activedescendant', 'd-pal-' + i); } else { input.removeAttribute('aria-activedescendant'); }
  }
  function choose(i){
    var x = shown[i];
    if(!x){ return; }
    if(!x.stay){ pal.close(); }
    x.run();
  }
  var unsent = null;   /* words that did not go through come back the next time the box opens */
  document.addEventListener('panel:signout', function(){ unsent = null; });
  function openPalette(){
    if(!signedIn() || pal.open){ return; }
    leaving = false;
    pal.showModal();
    setMode(unsent ? unsent.mode : '');
    if(P.ask.ahead){
      var more = P.ask.ahead(DATA);
      if(more && more.then){ more.then(function(){ if(pal.open && input.value.trim() && !mode){ var was = picked, name = (shown[was] || {}).name; draw(); shown.some(function(x, i){ if(x.name === name && was > 0){ pick(i); return true; } }); } }); }
    }
    if(unsent){ input.value = unsent.text; unsent = null; draw(); }
    if(apps === null){
      apps = [];
      P.ask('/panel/apps').then(function(r){
        if(r.status !== 200 || !r.body.on || !Array.isArray(r.body.apps)){ apps = null; return; }
        apps = r.body.apps.filter(function(a){ return /^https:\/\//.test(a.url); });
        if(pal.open && input.value.trim() && !mode){ var at = picked; draw(); pick(Math.min(at, shown.length - 1)); }
      }).catch(function(){ apps = null; });
    }
  }
  input.addEventListener('input', function(){ leaving = false; draw(); });
  pal.addEventListener('keydown', function(e){
    if(e.isComposing){ return; }
    var n = shown.length;
    var ctrl = e.ctrlKey && !e.altKey && !e.shiftKey, k = (e.key || '').toLowerCase();
    if((e.key === 'ArrowDown' || (ctrl && (k === 'j' || k === 'n'))) && n){ e.preventDefault(); pick((picked + 1) % n, true); }
    else if((e.key === 'ArrowUp' || (ctrl && k === 'p')) && n){ e.preventDefault(); pick(picked < 1 ? n - 1 : picked - 1, true); }
    else if(e.key === 'Enter'){ e.preventDefault(); if(!e.repeat){ choose(picked); } }
    else if(e.key === 'Backspace' && mode && !input.value){ e.preventDefault(); setMode(''); }
    else if(e.key === 'Tab'){ e.preventDefault(); }   /* the box is the only stop; the arrows move through the list */
  });
  /* a click on the dimmed page closes it */
  function closeOutside(d){ d.addEventListener('mousedown', function(e){ if(e.target === d){ d.close(); } }); }
  closeOutside(pal);

  function addTodo(text){
    if(text.indexOf(',') >= 0){ P.say('One item at a time, with no commas in it.', true); return; }
    if(text.length > 120){ P.say('Keep a to-do under 120 letters.', true); return; }
    /* the bot says which day it is where he is */
    P.ask('/panel/today').then(function(r){
      if(r.status !== 200 || !r.body.day){ P.say('Not added: today\'s list could not be read.', true); return; }
      return P.press('todo_add', { day: r.body.day, item: text }).then(function(a){
        if(a.status !== 200){ return; }
        if(a.body.ok === false){ P.say(a.body.why || 'Not added.', true); return; }
        var v = P.view();
        if(v && (v.id === 'now' || v.id === 'assistant/today') && !typing(document.activeElement)){ P.go(v.id); }   /* draw the list again */
        P.say('Added to today: ' + text);
      }, function(){ unsent = { text: text, mode: 'todo' }; });   /* Panel.press has said what is known: it may have gone through */
    }).catch(function(e){ unsent = { text: text, mode: 'todo' }; if(e.message !== 'signed out'){ P.say('Not added: the bot did not answer.', true); } });
  }
  function sendChat(text){
    P.press('chat_send', { text: text }).then(function(r){
      if(r.status !== 200){ return; }
      if(r.body.started === false){ P.say('Not sent: ' + (r.body.why || 'the assistant is busy') + '.', true); return; }
      var v = P.view();
      if(v && v.id === 'assistant/chat'){ P.go(v.id); }
      else if(dockShown){ drawDock(true); }
      else { openChat(); }
    }).catch(function(){ unsent = { text: text, mode: 'ask' }; });
  }

  /* ---------- keyboard shortcuts ---------- */
  var KEYS = [
    [MOD + 'K  or  /', 'Search, or do something'],
    ['1 to 8', 'Open an area, in the sidebar\'s order'],
    ['[  and  ]', 'The page before and after'],
    ['J  and  K', 'The next and the last row on the page'],
    ['X', 'Tick or open that row'],
    ['G  and  Shift G', 'The top and the bottom'],
    ['C', 'Chat'],
    ['T', 'Add a to-do'],
    ['F', 'Add this page to favorites, or take it off'],
    ['\\', 'Fold or widen the sidebar'],
    ['Esc', 'Close what is open, or leave the message box'],
    ['?', 'This list']
  ];
  var help = el('dialog', 'd-help');
  help.setAttribute('aria-labelledby', 'd-help-title');
  var title = el('h2', '', 'Keyboard shortcuts');
  title.id = 'd-help-title';
  help.appendChild(title);
  var dl = el('dl');
  KEYS.forEach(function(k){ var dt = el('dt'); dt.appendChild(el('kbd', '', k[0])); dl.appendChild(dt); dl.appendChild(el('dd', '', k[1])); });
  help.appendChild(dl);
  help.appendChild(el('p', 'd-help-note', 'Single keys rest while you type, and while a notebook, workbook or card set is open.'));
  P.button(help, 'Close', '', function(){ help.close(); });
  body.appendChild(help);
  closeOutside(help);
  function openHelp(){ if(!help.open){ help.showModal(); } }

  function typing(t){ return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')); }
  /* places with keys of their own, or that cover the page */
  function taken(){ return !!document.querySelector('dialog[open],.p-book-full,.nb-full,.nb-scrim,.sc'); }
  function step(by){
    var all = P.views(), v = P.view(), at = all.map(function(x){ return x.id; }).indexOf(v && v.id);
    if(at >= 0){ P.go(all[(at + by + all.length) % all.length].id); }
  }
  /* J and K walk the rows of the open page; a page with none scrolls a little instead */
  var ROWS = '.pu-wait,.pu-doing-go,.pu-check,.p-todo,.p-ti-head,.p-job > summary,.p-study-open,.p-walk';
  function walk(by){
    var rows = Array.prototype.filter.call(document.getElementById('view').querySelectorAll(ROWS), function(x){ return !x.disabled && x.offsetParent; });
    if(!rows.length){ window.scrollBy(0, by * 120); return; }
    var at = rows.indexOf(document.activeElement), under = parseInt(getComputedStyle(root).getPropertyValue('--p-under'), 10) || 0;
    if(at < 0){   /* start with the first one on screen */
      rows.some(function(x, i){ if(x.getBoundingClientRect().top >= under){ at = i; return true; } });
      at = at < 0 ? rows.length - 1 : at;
    }
    else { at = Math.max(0, Math.min(rows.length - 1, at + by)); }
    rows[at].focus({ preventScroll: true });
    rows[at].scrollIntoView({ block: 'nearest' });
    var top = rows[at].getBoundingClientRect().top;
    if(top < under + 12){ window.scrollBy(0, top - under - 12); }
  }
  document.addEventListener('keydown', function(e){
    if(!signedIn() || e.isComposing || e.defaultPrevented){ return; }
    if((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key || '').toLowerCase() === 'k'){
      if(pal.open){ e.preventDefault(); pal.close(); return; }
      if(!document.querySelector('dialog[open],.p-book-full,.nb-full,.nb-scrim')){ e.preventDefault(); openPalette(); }
      return;
    }
    var k = e.key;
    /* a ticked box is an input too, but nothing is typed into it */
    if(e.ctrlKey || e.metaKey || e.altKey || (e.repeat && !/^[jk]$/i.test(k)) || (typing(e.target) && e.target.type !== 'checkbox') || taken()){ return; }
    if(/^[1-9]$/.test(k)){
      var t = tabs.querySelectorAll('.p-tab')[+k - 1];
      if(!t){ return; }
      t.click();
    }
    else if(k === '/'){ openPalette(); }
    else if(k === '?'){ openHelp(); }
    else if(k === 'j' || k === 'J'){ walk(1); }
    else if(k === 'k' || k === 'K'){ walk(-1); }
    else if((k === 'x' || k === 'X') && document.activeElement && document.activeElement.matches(ROWS)){ document.activeElement.click(); }
    else if(k === 'g'){ window.scrollTo(0, 0); }
    else if(k === 'G'){ window.scrollTo(0, document.documentElement.scrollHeight); }
    else if(k === '['){ step(-1); }
    else if(k === ']'){ step(1); }
    else if(k === 'c' || k === 'C'){ openChat(); }
    else if(k === 't' || k === 'T'){ openPalette(); setMode('todo'); }
    else if(k === 'f' || k === 'F'){ starBtn.click(); }
    else if(k === '\\' && WIDE.matches){ fold(!folded); }
    else { return; }
    e.preventDefault();   /* so the key is not typed into the box it just opened */
  });

  /* ---------- keeping up with the shell ---------- */
  document.addEventListener('panel:view', function(){
    var v = P.view();
    if(!v){ return; }
    viewName.textContent = v.area.title === v.title ? '' : v.title;
    recent = [v.id].concat(recent.filter(function(id){ return id !== v.id; })).slice(0, 6);
    keep('recent', recent);
    searchBtn.hidden = false;
    drawStar(); drawSide(); drawDock();
  });
  document.addEventListener('panel:out', function(){
    searchBtn.hidden = favNav.hidden = true;
    if(pal.open){ pal.close(); }
    if(help.open){ help.close(); }
    drawDock();
  });
  [WIDE, HUGE].forEach(function(m){ m.addEventListener('change', function(){ drawDock(); }); });
  searchBtn.hidden = favNav.hidden = true;
  fold(folded);
})();
