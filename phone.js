/* The Assistant on his phone (phone.html): the panel, made for one hand.
   - Holds no data and no key. Everything shown is fetched from the bot after the same login as the panel
     (assistant-login.js), and every value from the bot goes on the page as text, never as HTML.
   - Every button goes through the bot's one door for buttons (/panel/do/<name>), the same presses the full
     panel makes, so each one is in the panel's log and keeps every rule the bot holds (the send lock, his yes,
     Pause Everything). The Now part of Home (pulse.js, shared with the full panel) reads /panel/pulse and
     uses the same buttons, plus snooze_set for check-ins.
   - Anything not here (Brain, Inside, Misc, the study library, the Ideas board) opens in the full panel. */
(function(){
  'use strict';
  var Login = window.AssistantLogin;
  try{ var theme = localStorage.getItem('theme'); if(theme){ document.documentElement.setAttribute('data-theme', theme); } }catch(e){}

  /* ---------- small helpers ---------- */
  function $(id){ return document.getElementById(id); }
  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }
  var PATHS = {
    home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
    day: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
    chat: 'M4 5h16v11H9l-5 4z',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    more: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    back: 'M15 5l-7 7 7 7',
    chev: 'M9 5l7 7-7 7',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    send: 'M12 19V5M5 12l7-7 7 7',
    money: 'M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 9v6M18 9v6',
    sun: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    cards: 'M8 3h12v14H8zM4 7v14h12',
    idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z',
    power: 'M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0',
    open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    out: 'M15 4h5v16h-5M10 8l-4 4 4 4M6 12h11',
    theme: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18',
    study: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
    notes: 'M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM6 3v18M9 8h6M9 12h6',
    scratch: 'M4 20c3-1 4-4 6-8s4-6 6-6M14 18l6-6-2-2-6 6-1 3z',
    reload: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5'
  };
  function icon(name, cls){
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'square'); s.setAttribute('aria-hidden', 'true');
    if(cls){ s.setAttribute('class', cls); }
    p.setAttribute('d', PATHS[name]);
    s.appendChild(p);
    return s;
  }
  function button(parent, text, cls, onTap){
    var b = el('button', 'btn' + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    b.addEventListener('click', function(){ onTap(b); });
    if(parent){ parent.appendChild(b); }
    return b;
  }
  /* A button that wants a second tap within 4 seconds before it does what cannot be taken back */
  function twice(parent, text, again, cls, onSure){
    var armed = 0, b = button(parent, text, cls, function(){
      if(Date.now() - armed < 4000){ armed = 0; b.textContent = text; b.classList.remove('armed'); onSure(b); return; }
      armed = Date.now(); b.textContent = again; b.classList.add('armed');
      setTimeout(function(){ if(armed && Date.now() - armed >= 4000){ armed = 0; b.textContent = text; b.classList.remove('armed'); } }, 4100);
    });
    return b;
  }
  function card(parent, title, more, onMore){
    var c = el('section', 'card');
    if(title){
      var h = add(el('div', 'card-head'), el('h3', '', title));
      if(more){ var m = el('button', 'more', more); m.type = 'button'; m.addEventListener('click', onMore); h.appendChild(m); }
      c.appendChild(h);
    }
    var b = el('div', 'card-body');
    c.appendChild(b);
    parent.appendChild(c);
    return b;
  }
  function tapCard(parent, onTap, cls){
    var c = el('button', 'card tap' + (cls ? ' ' + cls : ''));
    c.type = 'button';
    c.addEventListener('click', onTap);
    parent.appendChild(c);
    var b = el('div', 'card-body');
    c.appendChild(b);
    return b;
  }
  function skeleton(parent, n){ var all = []; for(var i = 0; i < (n || 1); i++){ all.push(add(parent, el('div', 'skeleton')).lastChild); } return all; }
  function money(cents, whole){
    if(cents == null){ return '?'; }
    var n = Math.abs(cents) / 100;
    return (cents < 0 ? '−' : '') + '$' + n.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  }
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  /* "2026-11-16 14:05" becomes "Nov 16, 2:05 PM". Times are the bot's, Eastern. */
  function when(stamp){
    var m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/.exec(stamp || '');
    if(!m){ return stamp || ''; }
    var out = MONTHS[+m[2] - 1] + ' ' + (+m[3]);
    if(m[4] != null){ var h = +m[4]; out += ', ' + (h % 12 || 12) + ':' + m[5] + (h < 12 ? ' AM' : ' PM'); }
    return out;
  }
  function dayText(iso){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) : (iso || '');
  }
  function monthName(ym){ return new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).toLocaleString('en-US', { month: 'long' }); }
  function plural(n, one, many){ return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  /* ---------- text with lists, tables and links, built as text ---------- */
  var INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s<>()]+)/g;
  function link(text, href){
    var a = el('a', '', text);
    if(/^https:\/\/\S+$/.test(href)){ a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }
  function inline(parent, text){
    String(text).split(INLINE).forEach(function(part){
      if(!part){ return; }
      var m;
      if(/^\*\*[^*]+\*\*$/.test(part)){ parent.appendChild(el('strong', '', part.slice(2, -2))); }
      else if(/^`[^`]+`$/.test(part)){ parent.appendChild(el('code', '', part.slice(1, -1))); }
      else if((m = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part))){ parent.appendChild(link(m[1], m[2])); }
      else if(/^https:\/\//.test(part)){
        var end = /[.,;:!?]+$/.exec(part), href = end ? part.slice(0, -end[0].length) : part;
        parent.appendChild(link(href, href));
        if(end){ parent.appendChild(document.createTextNode(end[0])); }
      }
      else { parent.appendChild(document.createTextNode(part)); }
    });
    return parent;
  }
  var BULLET = /^\s*[-•*]\s+/, ROW = /^\s*\|.*\|\s*$/;
  function rich(text, headings){
    var box = el('div', 'rich'), lines = String(text || '').split('\n'), i = 0;
    while(i < lines.length){
      var line = lines[i];
      if(!line.trim()){ i++; continue; }
      if(ROW.test(line)){
        var wrap = el('div', 'tablewrap'), t = el('table'), head = true;
        while(i < lines.length && ROW.test(lines[i])){
          if(!/^[\s|:\-]+$/.test(lines[i])){
            var tr = el('tr');
            lines[i].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').forEach(function(c){ tr.appendChild(inline(el(head ? 'th' : 'td'), c.trim())); });
            t.appendChild(tr);
            head = false;
          }
          i++;
        }
        box.appendChild(add(wrap, t));
        continue;
      }
      if(BULLET.test(line)){
        var ul = el('ul');
        while(i < lines.length && BULLET.test(lines[i])){ ul.appendChild(inline(el('li'), lines[i].replace(BULLET, ''))); i++; }
        box.appendChild(ul);
        continue;
      }
      var gap = i === 0 || !lines[i - 1].trim();
      if(/^#{1,4}\s+/.test(line) || (headings && gap && line.trim().length <= 40 && i + 1 < lines.length && lines[i + 1].trim())){
        box.appendChild(inline(el('h4'), line.replace(/^#{1,4}\s+/, '')));
        i++;
        continue;
      }
      var p = el('p');
      while(i < lines.length && lines[i].trim() && !BULLET.test(lines[i]) && !ROW.test(lines[i])){
        if(p.childNodes.length){ p.appendChild(el('br')); }
        inline(p, lines[i]);
        i++;
      }
      box.appendChild(p);
    }
    return box;
  }

  /* ---------- the toast: one line above the tabs ---------- */
  var toastTimer = null;
  function toast(text, bad, action){
    var t = $('toast');
    clearTimeout(toastTimer);
    t.textContent = '';
    if(!text){ t.className = 'toast'; return; }
    t.appendChild(el('span', '', text));
    if(action){
      var b = el('button', '', action.label);
      b.type = 'button';
      b.addEventListener('click', function(){ toast(''); action.run(b); });
      t.appendChild(b);
    }
    t.className = 'toast show' + (bad ? ' bad' : '');
    toastTimer = setTimeout(function(){ t.className = 'toast' + (bad ? ' bad' : ''); }, action ? 7000 : bad ? 5000 : 2600);
  }

  /* ---------- the sheet: slides up over the page ---------- */
  var sheetOpen = null;
  function sheet(build){
    closeSheet();
    var scrim = el('div', 'scrim'), s = el('div', 'sheet');
    s.setAttribute('role', 'dialog');
    s.setAttribute('aria-modal', 'true');
    s.appendChild(el('div', 'grab'));
    var body = add(s, el('div', 'stack')).lastChild;
    document.body.appendChild(scrim);
    document.body.appendChild(s);
    var me = { close: function(){
      if(sheetOpen !== me){ return; }
      sheetOpen = null;
      scrim.classList.remove('open'); s.classList.remove('open');
      setTimeout(function(){ scrim.remove(); s.remove(); }, 280);
      if(me.onClose){ me.onClose(); }
    } };
    sheetOpen = me;
    scrim.addEventListener('click', me.close);
    build(body, me);
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ scrim.classList.add('open'); s.classList.add('open'); }); });
    return me;
  }
  function closeSheet(){ if(sheetOpen){ sheetOpen.close(); } }

  /* ---------- talking to the bot ---------- */
  function ask(path, options){
    return Login.call(path, options).then(function(r){
      if(r.status === 401){ signedOut('Your login ran out. Enter the password again.'); throw new Error('signed out'); }
      return r;
    });
  }
  /* Every button. The bot writes the press to the panel's log before it answers. */
  function press(name, args, btn){
    if(btn){ btn.disabled = true; }
    return ask('/panel/do/' + name, { json: args || {} }).then(function(r){
      if(btn){ btn.disabled = false; }
      if(r.status === 429){ toast('Too many requests. Wait a minute.', true); }
      else if(r.status !== 200){ toast('That did not work (' + (r.body.why || r.body.error || r.status) + ').', true); }
      return r;
    }).catch(function(e){
      if(btn){ btn.disabled = false; }
      if(e.message !== 'signed out'){ toast('The bot did not answer. Try again in a minute.', true); }
      throw e;
    });
  }
  /* True when a press worked; says why on the toast when it did not */
  function told(r, good){
    if(r.status !== 200){ return false; }
    if(r.body.ok === false || r.body.started === false){ toast(r.body.why || 'That did not work.', true); return false; }
    if(good){ toast(good + (r.body.saved === false ? ' ' + r.body.why : ''), r.body.saved === false); }
    return true;
  }
  function failed(parent, e){
    if(e && e.message === 'signed out'){ return; }
    parent.textContent = '';
    parent.appendChild(el('p', 'empty center', 'The bot did not answer. Tap the tab to try again.'));
  }

  /* ---------- the router ---------- */
  var TABS = [['home', 'Home'], ['day', 'Day'], ['study', 'Study'], ['notes', 'Notes'], ['scratch', 'Scratch'], ['chat', 'Chat'], ['mail', 'Mail'], ['more', 'More']];
  var PAGES = {};
  var COLS = { home: 1, day: 1, mail: 1, more: 1, money: 1, study: 1 };
  var FILL = { chat: 1, scratch: 1 };   /* pages that fill the space between the bars themselves */
  var state = { route: '', run: 0, paused: false, leave: null, shownAt: 0 };
  function page(name, title, tab, render, back){ PAGES[name] = { title: title, tab: tab, render: render, back: back }; }
  function go(name){
    if(location.hash.slice(1) === name){ render(); } else { location.hash = name; }
  }
  function render(){
    var name = location.hash.slice(1);
    if(!PAGES[name]){ name = 'home'; try{ history.replaceState(null, '', '#home'); }catch(e){} }
    if(state.leave){ try{ state.leave(); }catch(e){} state.leave = null; }
    closeSheet();
    closeDock();
    toast('');
    var p = PAGES[name], mine = ++state.run;
    state.route = name;
    state.shownAt = Date.now();
    document.body.classList.toggle('chat-open', name === 'chat');
    document.body.classList.toggle('scratch-open', name === 'scratch');
    document.body.classList.remove('typing-now');
    var old = document.querySelector('.composer');
    if(old){ old.remove(); }
    $('title').textContent = typeof p.title === 'function' ? p.title() : p.title;
    $('back').hidden = !p.back;
    $('back').onclick = function(){ go(p.back); };
    Array.prototype.forEach.call($('tabs').children, function(t){
      if(t.dataset.id === p.tab){ t.setAttribute('aria-current', 'page'); } else { t.removeAttribute('aria-current'); }
    });
    var view = $('view');
    view.textContent = '';
    view.className = 'page' + (FILL[name] ? ' full' : '');
    /* on a wide screen (600px and up, like the open Duo) these pages lay their cards out in two columns: phone.css */
    var root = add(view, el('div', name === 'chat' ? '' : 'stack pg-' + name + (COLS[name] ? ' cols' : ''))).lastChild;
    window.scrollTo(0, 0);
    p.render(root, function alive(){ return mine === state.run && root.isConnected; });
  }
  window.addEventListener('hashchange', render);

  /* Reload: a home screen app has no pull-down to reload. This asks the site again for every file the app is made of,
     skipping the copies the phone kept (GitHub Pages lets it keep them 10 minutes), then reloads on the same tab.
     If a file cannot be fetched it reloads anyway. The login stays, as it does on any reload. */
  var APP_FILES = ['phone.html', 'phone.css', 'pulse.css', 'scratch.css', 'notes.css', 'assistant-login.js', 'pulse.js',
                   'panel-scratch.js', 'notes-store.js', 'notes-ink.js', 'notes-pdf.js', 'notes.js', 'phone.js'];
  function reloadApp(e){
    var b = e && e.nodeType === 1 ? e : (e && e.currentTarget) || $('reload');   /* button() hands over the button itself */
    if(b.dataset.held){ delete b.dataset.held; return; }   /* a hold showed the edges instead */
    b.disabled = true;
    b.classList.add('spinning');
    toast('Getting the latest version…');
    /* an open workbook comes back open after the reload */
    var wb = document.querySelector('.wb-full');
    if(wb && wb.dataset.book){ try{ sessionStorage.setItem('reopenWorkbook', wb.dataset.book); }catch(x){} }
    if(state.leave){ try{ state.leave(); }catch(e){} state.leave = null; }   /* a page with work open saves it first */
    var done = false;
    function go(){ if(done){ return; } done = true; location.reload(); }
    setTimeout(go, 6000);   /* never stuck on a slow file */
    Promise.all(window.fetch ? APP_FILES.map(function(f){ return fetch(f, { cache: 'reload' }).catch(function(){}); }) : []).then(go, go);
  }
  $('reload').appendChild(icon('reload'));
  $('reload').addEventListener('click', reloadApp);
  /* Back on the phone after a while: show fresh numbers, unless he is typing or in the middle of something */
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState !== 'visible' || $('app').hidden || sheetOpen) { return; }
    if(Date.now() - state.shownAt < 60000 || /^(chat|cards|idea|study|notes|scratch)$/.test(state.route)){ return; }
    loadHome().then(function(ok){ if(ok){ render(); } });
  });

  function setBadge(id, n){
    var t = document.querySelector('.tab[data-id="' + id + '"]');
    if(!t){ return; }
    var b = t.querySelector('.badge');
    if(!n){ if(b){ b.remove(); } t.removeAttribute('aria-label'); return; }
    if(!b){ b = add(t, el('span', 'badge')).lastChild; }
    b.textContent = n > 9 ? '9+' : String(n);
    b.setAttribute('aria-hidden', 'true');
    var name = TABS.filter(function(x){ return x[0] === id; })[0];
    t.setAttribute('aria-label', (name ? name[1] : id) + ', ' + n + ' waiting');
  }
  function setPaused(on){ state.paused = !!on; $('paused').hidden = !on; }

  /* =====================================================================
     Home: the day at a glance
     ===================================================================== */
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function greeting(){
    var h = new Date().getHours();
    return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }
  page('home', 'Assistant', 'home', function(root, alive){
    var now = new Date();
    add(root, add(el('div', 'hello'), el('p', 'label accent', DAYS[now.getDay()] + ', ' + MONTHS[now.getMonth()] + ' ' + now.getDate()), el('h2', '', greeting())));
    if(state.paused){
      var p = tapCard(root, function(){ go('switches'); }, 'alert');
      add(p, el('p', 'label', 'Paused'), el('p', 'note', 'No agent runs, no email is sent and no check-ins go out. Tap to turn it back on.'));
    }
    /* Now: the next deadline counting down, then the tracker and to-dos (what he checks most), then what is due,
       finals, what the assistant is doing, quick actions and the last texts */
    var dayBox = el('div', 'stack home-day');
    if(window.Pulse){ window.Pulse.mount(add(root, el('div', 'home-now')).lastChild, { ask: ask, press: press, compact: true, wide: true, after: dayBox, openChat: function(){ go('chat'); } }); }
    else{ root.appendChild(dayBox); }
    var tiles = add(root, el('div', 'tiles')).lastChild, moneyBox = add(root, el('div', 'home-money')).lastChild;
    skeleton(dayBox);
    var mailTile = tile(tiles, 'Waiting on you', '…', function(){ go('mail'); });
    var cardTile = tile(tiles, 'Cards due', '…', function(){ go('cards'); });
    tile(tiles, 'New idea', '+', function(){ go('idea'); });
    tile(tiles, 'Morning report', 'Read', function(){ go('morning'); });
    skeleton(moneyBox);

    ask('/panel/today').then(function(r){
      if(!alive()){ return; }
      dayBox.textContent = '';
      if(r.status !== 200){ return; }
      var t = r.body;
      if(t.can_fill && Array.isArray(t.slots) && t.now_slot >= 0 && t.slots[t.now_slot]){
        var s = t.slots[t.now_slot], next = t.slots[t.now_slot + 1];
        var b = card(dayBox, 'Tracker right now', 'Open', function(){ go('day'); });
        var line = add(b, el('div', 'split')).lastChild;
        add(line, add(el('div'), el('div', 'mid', s.value ? s.value + (keyName(t, s.value) ? ' · ' + keyName(t, s.value) : '') : 'Empty'), el('div', 'meta', s.time + (next ? ' · next ' + next.time + (next.value ? ' ' + next.value : '') : ''))));
        var empty = t.slots.slice(0, t.now_slot).filter(function(x){ return !x.value; }).length;
        if(empty){ add(line, el('span', 'pill bad', plural(empty, 'gap') + ' today')); }
      }
      if(Array.isArray(t.todos)){
        var open = t.todos.filter(function(i){ return i.open; });
        var c = card(dayBox, 'To-dos · ' + (open.length ? open.length + ' open' : 'all done'), 'All', function(){ go('day'); });
        if(!t.todos.length){ c.appendChild(el('p', 'empty', 'Nothing on the list today.')); }
        else if(!open.length){ c.appendChild(el('p', 'empty', 'Everything on today\'s list is done.')); }
        var list = add(c, el('ul', 'list')).lastChild;
        open.slice(0, 5).forEach(function(item){ todoRow(list, t, item, function(){ go('home'); }); });
        if(open.length > 5){ var more = el('button', 'link', '+ ' + (open.length - 5) + ' more'); more.type = 'button'; more.addEventListener('click', function(){ go('day'); }); c.appendChild(more); }
      }
    }).catch(function(e){ if(alive()){ failed(dayBox, e); } });

    ask('/panel/waiting').then(function(r){
      if(!alive() || r.status !== 200){ return; }
      var n = r.body.waiting.length;
      setBadge('mail', n);
      mailTile.value.textContent = n ? String(n) : 'None';
      mailTile.value.className = n ? 'bad' : 'ok';
      mailTile.label.textContent = n === 1 ? 'Draft waiting' : 'Drafts waiting';
    }).catch(function(){});

    ask('/panel/study').then(function(r){
      if(!alive() || r.status !== 200){ cardTile.value.textContent = '–'; return; }
      var due = (r.body.items || []).reduce(function(n, i){ return n + (i.kind === 'cards' && !i.archived ? i.due || 0 : 0); }, 0);
      cardTile.value.textContent = due ? String(due) : 'None';
      cardTile.value.className = due ? '' : 'ok';
    }).catch(function(){ cardTile.value.textContent = '–'; });

    ask('/panel/budget').then(function(r){
      if(!alive()){ return; }
      moneyBox.textContent = '';
      if(r.status !== 200 || !r.body.on){ return; }
      var d = r.body, b = tapCard(moneyBox, function(){ go('money'); });
      add(b, el('p', 'label', 'Money · ' + monthName(d.month)));
      var row = add(b, el('div', 'split')).lastChild;
      add(row, add(el('div'), el('div', 'big' + (d.now && d.now.cents < 0 ? ' bad' : ''), d.now ? money(d.now.cents) : '–'), el('div', 'meta', d.now ? 'left now' : 'no balance from PNC yet')));
      add(row, add(el('div'), el('div', 'mid', money(d.spent)), el('div', 'meta', d.total ? 'of ' + money(d.total, true) + ' spent' : 'spent')));
      if(d.total){ meter(b, d.spent, d.total, d.this_month ? d.today / d.days_in : null); }
      if(d.orders){ b.appendChild(el('p', 'meta', 'About ' + money(d.estimate) + ' after ' + money(d.orders) + ' in orders not charged yet (an estimate).')); }
    }).catch(function(){ if(alive()){ moneyBox.textContent = ''; } });
  });
  function tile(parent, label, value, onTap){
    var b = el('button', 'tile');
    b.type = 'button';
    b.addEventListener('click', onTap);
    var l = el('span', 'label', label), v = el('strong', '', value);
    add(parent, add(b, l, v));
    return { label: l, value: v };
  }
  function meter(parent, part, whole, pace){
    var m = el('div', 'meter' + (part > whole ? ' over' : '')), fill = el('i');
    fill.style.width = Math.min(100, whole ? part / whole * 100 : 0) + '%';
    m.appendChild(fill);
    if(pace != null){ var mark = el('b'); mark.style.left = Math.min(100, pace * 100) + '%'; mark.title = 'Where an even pace would be today'; m.appendChild(mark); }
    parent.appendChild(m);
    return m;
  }
  function keyName(t, code){
    var k = (Array.isArray(t.key) ? t.key : []).filter(function(x){ return x.code === code; })[0];
    return k ? k.name : '';
  }

  /* =====================================================================
     Day: to-dos and the tracker
     ===================================================================== */
  var dayState = { day: '', picked: {}, scrolled: '' };
  function todoRow(list, t, item, after){
    var li = el('li'), b = el('button', 'todo' + (item.open ? '' : ' done'));
    b.type = 'button';
    b.setAttribute('aria-pressed', item.open ? 'false' : 'true');
    add(b, add(el('span', 'box'), icon('check')), add(el('span', 'item-main'), el('div', 'item-title', item.text)));
    b.addEventListener('click', function(){
      /* flip it on the page at once, then let the bot's answer settle it */
      b.classList.toggle('done', item.open);
      b.classList.add('busy');
      press('todo_check', { day: t.day, item: item.text, done: item.open }, b).then(function(r){
        if(r.status === 200 && !r.body.ok){ toast(r.body.why, true); }
        after();
      }).catch(function(){ after(); });
    });
    add(list, add(li, b));
  }
  page('day', function(){ return 'Day'; }, 'day', function(root, alive){
    skeleton(root, 3);
    ask('/panel/today' + (dayState.day ? '?day=' + dayState.day : '')).then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'That could not be read just now.')); dayState.day = ''; return; }
      var t = r.body;
      if(t.day !== dayState.day){ dayState.picked = {}; }
      dayState.day = t.day;
      $('title').textContent = t.name;
      var chips = add(root, el('div', 'chips')).lastChild;
      t.days.forEach(function(d){
        var c = el('button', 'chip', d.name);
        c.type = 'button';
        c.setAttribute('aria-pressed', d.day === t.day ? 'true' : 'false');
        c.addEventListener('click', function(){ dayState.day = d.day; dayState.picked = {}; render(); });
        chips.appendChild(c);
      });
      todos(root, t);
      if(t.can_fill){ tracker(root, t, alive); }
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  });
  function todos(root, t){
    var c = card(root, 'To-dos');
    if(!Array.isArray(t.todos)){ c.appendChild(el('p', 'empty', 'The to-do list could not be read just now.')); return; }
    if(!t.todos.length){ c.appendChild(el('p', 'empty', 'Nothing on the list.')); }
    var list = add(c, el('ul', 'list')).lastChild;
    t.todos.filter(function(i){ return i.open; }).concat(t.todos.filter(function(i){ return !i.open; }))
      .forEach(function(item){ todoRow(list, t, item, render); });
    var form = add(c, el('form', 'inline-add')).lastChild, input = el('input', 'input'), go = el('button', 'btn main', 'Add');
    input.type = 'text'; input.placeholder = 'Add a to-do'; input.maxLength = 120; input.enterKeyHint = 'done';
    input.setAttribute('aria-label', 'Add a to-do');
    go.type = 'submit';
    add(form, input, go);
    form.addEventListener('submit', function(e){
      e.preventDefault();
      var text = input.value.trim();
      if(!text){ input.focus(); return; }
      if(text.indexOf(',') >= 0){ toast('One item at a time, with no commas in it.', true); return; }
      press('todo_add', { day: t.day, item: text }, go).then(function(r){
        if(r.status === 200 && !r.body.ok){ toast(r.body.why, true); return; }
        if(r.status === 200){ input.value = ''; render(); }
      }).catch(function(){});
    });
  }
  function tracker(root, t, alive){
    var c = el('section', 'card');
    add(c, add(el('div', 'card-head'), el('h3', '', 'Tracker'), el('span', 'meta', 'Tap slots to fill them')));
    root.appendChild(c);
    if(!Array.isArray(t.slots)){ add(c, add(el('div', 'card-body'), el('p', 'empty', 'The tracker row could not be read just now.'))); return; }
    var list = add(c, el('ul', 'slots')).lastChild;
    var buttons = [];
    add(c, el('div')).lastChild.style.height = '6px';
    t.slots.forEach(function(s, n){
      var b = el('button', 'slot' + (n === t.now_slot ? ' now' : '') + (/:00/.test(s.time) ? ' hour' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', dayState.picked[n] ? 'true' : 'false');
      b.setAttribute('aria-label', s.time + ', ' + (s.value || 'empty') + (s.note ? ', note: ' + s.note : ''));
      add(b, el('span', 't', s.time), el('span', 'v' + (s.value ? '' : ' none'), s.value || '·'), el('span', 'n', s.note || (s.value ? keyName(t, s.value) : '')));
      b.addEventListener('click', function(){
        if(dayState.picked[n]){ delete dayState.picked[n]; } else { dayState.picked[n] = true; }
        b.setAttribute('aria-pressed', dayState.picked[n] ? 'true' : 'false');
        picker(t);
      });
      buttons.push(b);
      add(list, add(el('li'), b));
    });
    /* open on the current half hour the first time today's row is shown */
    if(t.now_slot >= 0 && dayState.scrolled !== t.day && buttons[t.now_slot]){
      dayState.scrolled = t.day;
      setTimeout(function(){ if(alive()){ buttons[Math.max(0, t.now_slot - 3)].scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 60);
    }
    if(Object.keys(dayState.picked).length){ picker(t); }
  }
  function chosen(){ return Object.keys(dayState.picked).map(Number).sort(function(a, b){ return a - b; }); }
  /* The picker docks above the tabs without covering the list, so more slots can be picked while it is open */
  var dock = null;
  function closeDock(){ if(dock){ dock.el.remove(); dock = null; } document.body.classList.remove('docked'); }
  function picker(t){
    var slots = chosen();
    if(!slots.length){ closeDock(); return; }
    if(!dock || dock.day !== t.day){
      closeDock();
      var box = el('div', 'dock');
      box.setAttribute('role', 'region');
      box.setAttribute('aria-label', 'Fill the picked slots');
      dock = { el: box, day: t.day };
      var head = add(box, el('div', 'split')).lastChild;
      dock.title = add(head, el('strong', 'dock-title')).lastChild;
      var cancel = el('button', 'link', 'Cancel');
      cancel.type = 'button';
      cancel.addEventListener('click', function(){
        dayState.picked = {};
        Array.prototype.forEach.call(document.querySelectorAll('.slot[aria-pressed="true"]'), function(x){ x.setAttribute('aria-pressed', 'false'); });
        closeDock();
      });
      head.appendChild(cancel);
      dock.notes = add(box, el('p', 'meta')).lastChild;
      var keys = add(box, el('div', 'keys')).lastChild;
      (Array.isArray(t.key) ? t.key : []).forEach(function(k){
        var b = el('button', 'key');
        b.type = 'button';
        add(b, el('strong', '', k.code), el('span', '', k.name));
        b.addEventListener('click', function(){ set(k.code, b); });
        keys.appendChild(b);
      });
      var row = add(box, el('div', 'inline-add')).lastChild, split = el('input', 'input');
      split.type = 'text'; split.placeholder = 'Split, like 5/8'; split.maxLength = 8; split.autocapitalize = 'characters';
      row.appendChild(split);
      button(row, 'Set', '', function(b){ if(split.value.trim()){ set(split.value.trim(), b); } });
      button(row, 'Clear', 'danger', function(b){ set('', b); });
      document.body.appendChild(box);
      document.body.classList.add('docked');
    }
    var s = chosen();
    dock.title.textContent = plural(s.length, 'slot') + ' · ' + t.slots[s[0]].time + (s.length > 1 ? ' to ' + t.slots[s[s.length - 1]].time : '');
    dock.notes.textContent = s.filter(function(n){ return t.slots[n].note; }).map(function(n){ return t.slots[n].time + ': ' + t.slots[n].note; }).join(' · ') ||
      'A tap writes over what is there. You can undo it.';
    function set(code, btn){
      press('slot_set', { day: t.day, slots: chosen(), code: code }, btn).then(function(r){
        if(r.status !== 200){ return; }
        if(!r.body.ok){ toast(r.body.why, true); return; }
        dayState.picked = {};
        closeDock();
        var changed = r.body.changed || [];
        render();
        if(!changed.length){ toast('Those slots already held that.'); return; }
        toast('Changed ' + plural(changed.length, 'slot') + (code ? ' to ' + code : ' to empty') + '.', false, { label: 'Undo', run: function(b){
          var back = {}, expect = {};
          changed.forEach(function(x){ back[x.slot] = x.old; expect[x.slot] = x.new; });
          press('slot_undo', { day: t.day, back: back, expect: expect }, b).then(function(u){
            if(u.status === 200 && !u.body.ok){ toast(u.body.why, true); return; }
            if(u.status === 200){ toast('Put back.'); if(state.route === 'day'){ render(); } }
          }).catch(function(){});
        } });
      }).catch(function(){});
    }
  }

  /* =====================================================================
     Chat: the same as texting him
     ===================================================================== */
  page('chat', 'Chat', 'chat', function(root, alive){
    var timer = null, shown = -1, list = add(root, el('div', 'chat')).lastChild;
    list.setAttribute('aria-live', 'polite');
    list.appendChild(el('p', 'empty center', 'Loading…'));
    var typing = add(el('div', 'typing'), el('i'), el('i'), el('i'));
    var spacer = add(root, el('div', 'chat-space')).lastChild;
    var form = el('form', 'composer'), input = el('textarea', 'input'), go = el('button', 'send');
    input.rows = 1; input.placeholder = 'Message'; input.setAttribute('aria-label', 'Message to the Assistant'); input.enterKeyHint = 'send';
    go.type = 'submit'; go.setAttribute('aria-label', 'Send'); go.appendChild(icon('send'));
    add(form, input, go);
    document.body.appendChild(form);
    state.leave = function(){ clearTimeout(timer); };
    function grow(){ input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight + 2) + 'px'; }
    input.addEventListener('input', grow);
    input.addEventListener('focus', function(){ document.body.classList.add('typing-now'); setTimeout(bottom, 300); });
    input.addEventListener('blur', function(){ setTimeout(function(){ document.body.classList.remove('typing-now'); }, 120); });
    function bottom(){ spacer.scrollIntoView({ block: 'end' }); }
    function draw(messages, busy){
      if(messages.length !== shown){
        list.textContent = '';
        if(!messages.length){ list.appendChild(el('p', 'empty center', 'Ask me anything you would text me. Same rules and limits, and a yes here counts as your yes.')); }
        messages.forEach(function(m){
          var you = m.who === 'you', row = el('div', 'cm ' + (you ? 'you' : 'bot')), bubble = el('div', 'bubble');
          if(you){ bubble.textContent = m.text; } else { bubble.appendChild(rich(m.text, false)); }
          add(list, add(row, bubble, el('div', 'at', when(m.at))));
        });
        shown = messages.length;
      }
      if(busy){ list.appendChild(typing); } else if(typing.parentNode){ typing.remove(); }
      go.disabled = !!busy;
      bottom();
      clearTimeout(timer);
      if(busy){ timer = setTimeout(look, 2500); }
    }
    function look(){
      if(!alive()){ return; }
      ask('/panel/chat').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200){ toast('The chat could not be read just now.', true); return; }
        draw(r.body.messages, r.body.busy);
      }).catch(function(e){ if(e.message !== 'signed out' && alive()){ timer = setTimeout(look, 6000); } });
    }
    function send(){
      var text = input.value.trim();
      if(!text || go.disabled){ return; }
      press('chat_send', { text: text }, go).then(function(r){
        if(r.status !== 200){ return; }
        if(r.body.started === false){ toast(r.body.why || 'That did not send.', true); return; }
        input.value = ''; grow();
        draw(r.body.messages, true);
      }).catch(function(){});
    }
    form.addEventListener('submit', function(e){ e.preventDefault(); send(); });
    input.addEventListener('keydown', function(e){ if(e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(hover: hover)').matches){ e.preventDefault(); send(); } });
    look();
  });

  /* =====================================================================
     Mail: drafts waiting on his yes
     ===================================================================== */
  page('mail', 'Waiting on you', 'mail', function(root, alive){
    var timer = null;
    state.leave = function(){ clearTimeout(timer); };
    skeleton(root, 2);
    function show(){
      ask('/panel/waiting').then(function(r){
        if(!alive()){ return; }
        root.textContent = '';
        if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'That could not be read just now.')); return; }
        var w = r.body;
        setBadge('mail', w.waiting.length);
        if(w.paused){ root.appendChild(el('p', 'note', 'Everything is paused, so nothing can be sent or redone until you turn it back on under More.')); }
        if(!w.waiting.length){
          var none = card(root);
          add(none, el('p', 'mid', 'All clear'), el('p', 'note', 'No drafts are waiting on your yes.'));
        }
        w.waiting.forEach(function(d){ draft(root, d, w.paused, show); });
        if((w.old_watch || []).length){
          var o = card(root, 'From the hourly inbox watch');
          o.appendChild(el('p', 'meta', 'Answered by text, not here.'));
          var ol = add(o, el('ul', 'list')).lastChild;
          w.old_watch.forEach(function(line){ add(ol, add(el('li'), add(el('div', 'item'), add(el('div', 'item-main'), el('div', 'item-sub', line))))); });
        }
        if(w.handled.length){
          var h = card(root, 'Recently handled');
          var list = add(h, el('ul', 'list')).lastChild;
          w.handled.slice(0, 8).forEach(function(d){
            var kind = d.status === 'sent' ? 'ok' : (d.status === 'unsure' || d.status === 'changed' ? 'bad' : '');
            add(list, add(el('li'), add(el('div', 'item'),
              add(el('div', 'item-main'), el('div', 'item-title', d.subject || '(no subject)'), el('div', 'item-sub', 'To ' + d.to + ' · ' + when(d.saved))),
              el('span', 'pill ' + kind, d.status))));
          });
        }
        clearTimeout(timer);
        if(w.waiting.some(function(d){ return d.busy || d.status === 'sending'; })){ timer = setTimeout(function(){ if(alive()){ show(); } }, 6000); }
      }).catch(function(e){ if(alive()){ failed(root, e); } });
    }
    show();
  });
  function draft(root, d, paused, again){
    var c = card(root, d.where + ' draft');
    add(c, el('div', 'mail-to', 'To ' + d.to + (d.cc ? ' · cc ' + d.cc : '')), el('div', 'mail-subject', d.subject || '(no subject)'));
    var text = add(c, el('div', 'mail-body', d.body)).lastChild;
    if(String(d.body || '').length > 320 || String(d.body || '').split('\n').length > 7){
      text.classList.add('short');
      var all = el('button', 'link', 'Show the whole email');
      all.type = 'button';
      all.addEventListener('click', function(){ text.classList.remove('short'); all.remove(); });
      c.appendChild(all);
    }
    c.appendChild(el('p', 'meta', 'Saved ' + when(d.saved) + (d.asked ? ' · a job is waiting on your yes' : '')));
    if(d.note){ c.appendChild(el('p', 'note', d.note)); }
    if(d.busy || d.status === 'sending'){
      c.appendChild(el('p', 'note', d.where === 'Outlook' ? 'Working in Outlook. This takes about a minute.' : 'Working on it…'));
      return;
    }
    var slow = d.where === 'Outlook', a = add(c, el('div', 'btns two')).lastChild;
    a.style.marginTop = '12px';
    function after(r, good){ if(told(r, good)){ again(); } }
    if(!paused){
      twice(a, 'Send', 'Tap again to send', 'main', function(b){
        press('draft_send', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, slow ? 'Sending from Outlook. About a minute.' : r.body.said || 'Sent.'); }).catch(function(){});
      });
      button(a, 'Edit', '', function(){ edit(d, again); });
      button(a, 'Redo with Opus', 'quiet', function(b){
        press('draft_redo', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, 'Opus is rewriting it. The new draft shows up here.'); }).catch(function(){});
      });
    }
    twice(a, 'Discard', 'Tap again', 'danger', function(b){
      press('draft_discard', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, slow ? 'Discarding it in Outlook.' : 'Discarded.'); }).catch(function(){});
    });
  }
  function edit(d, again){
    sheet(function(body, me){
      body.appendChild(el('h3', '', 'Edit, then send'));
      function field(label, value, big){
        var f = add(body, add(el('label', 'field'), el('span', 'label', label))).lastChild;
        var i = el(big ? 'textarea' : 'input', 'input');
        if(!big){ i.type = 'text'; } else { i.rows = 9; }
        i.value = value || ''; i.autocapitalize = big ? 'sentences' : 'off';
        f.appendChild(i);
        return i;
      }
      var to = field('To', d.to), cc = d.where === 'Gmail' ? field('Cc', d.cc) : null, subject = field('Subject', d.subject), text = field('Email', d.body, true);
      var a = add(body, el('div', 'btns two')).lastChild;
      twice(a, 'Send this', 'Tap again to send', 'main', function(b){
        var args = { id: d.id, mark: d.mark, to: to.value, subject: subject.value, body: text.value };
        if(cc){ args.cc = cc.value; }
        press('draft_edit_send', args, b).then(function(r){
          if(told(r, d.where === 'Outlook' ? 'Sending your version from Outlook. About a minute.' : r.body.said || 'Sent.')){ me.close(); again(); }
        }).catch(function(){});
      });
      button(a, 'Cancel', 'quiet', function(){ me.close(); });
    });
  }

  /* =====================================================================
     More, and the pages under it
     ===================================================================== */
  page('more', 'More', 'more', function(root, alive){
    var m = add(root, el('ul', 'list menu')).lastChild;
    var counts = {};
    function item(iconName, title, sub, onTap, side){
      var b = el('button', 'item');
      b.type = 'button';
      b.addEventListener('click', onTap);
      var main = add(el('div', 'item-main'), el('div', 'item-title', title), sub ? el('div', 'item-sub', sub) : null);
      var s = el('span', 'item-side', side || '');
      add(m, add(el('li'), add(b, icon(iconName, 'icon'), main, s, icon('chev', 'chev'))));
      return s;
    }
    item('money', 'Money', 'Left now, the budget, every purchase', function(){ go('money'); });
    item('sun', 'Morning report', 'Today\'s and the last two weeks\'', function(){ go('morning'); });
    counts.cards = item('cards', 'Flashcards', 'Review what is due', function(){ go('cards'); });
    item('idea', 'New idea', 'A sticky note on the Ideas board', function(){ go('idea'); });
    item('power', 'Pause and switches', 'Pause Everything, check-ins, inbox watch', function(){ go('switches'); }, state.paused ? 'Paused' : '');

    var m2 = add(root, el('ul', 'list menu')).lastChild;
    m = m2;
    var openPanel = el('a', 'item');
    openPanel.href = 'panel.html';
    add(m, add(el('li'), add(openPanel, icon('open', 'icon'), add(el('div', 'item-main'), el('div', 'item-title', 'Full panel'), el('div', 'item-sub', 'Brain, Inside, Study plan and library, Ideas board, Misc, Budget editing')), icon('chev', 'chev'))));
    openPanel.style.color = 'inherit'; openPanel.style.textDecoration = 'none';
    item('theme', 'Light or dark', 'Dark unless you pick light', function(e){
      if(window.Pulse){ window.Pulse.flipTheme(e.currentTarget, setThemeColor); return; }
      var now = document.documentElement.getAttribute('data-theme') || 'dark';   /* black unless he picked light */
      var next = now === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try{ localStorage.setItem('theme', next); }catch(e2){}
      setThemeColor();
    });
    var outRow = add(root, el('div', 'btns')).lastChild;
    twice(outRow, 'Sign out of this phone', 'Tap again to sign out', 'quiet wide', function(){ Login.signOut(); signedOut('Signed out.'); });
    root.appendChild(el('p', 'meta', 'Signed in as ' + (state.device || 'this device') + '. Every tap here is in the panel\'s log, like the full panel.'));

    ask('/panel/study').then(function(r){
      if(!alive() || r.status !== 200){ return; }
      var due = (r.body.items || []).reduce(function(n, i){ return n + (i.kind === 'cards' && !i.archived ? i.due || 0 : 0); }, 0);
      counts.cards.textContent = due ? due + ' due' : '';
    }).catch(function(){});
  });

  /* ---------- Money ---------- */
  var moneyMonth = '';
  page('money', 'Money', 'more', function(root, alive){
    skeleton(root, 3);
    ask('/panel/budget' + (moneyMonth ? '?month=' + moneyMonth : '')).then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'That could not be read just now.')); return; }
      var d = r.body;
      if(!d.on){ root.appendChild(el('p', 'empty center', 'The money watch needs the data repo, and it is not set up.')); return; }
      moneyMonth = d.month;
      if(d.months.length > 1){
        var chips = add(root, el('div', 'chips')).lastChild;
        d.months.forEach(function(m){
          var c = el('button', 'chip', monthName(m));
          c.type = 'button';
          c.setAttribute('aria-pressed', m === d.month ? 'true' : 'false');
          c.addEventListener('click', function(){ moneyMonth = m; render(); });
          chips.appendChild(c);
        });
      }
      var top = card(root, d.label);
      add(top, el('div', 'big' + (d.now && d.now.cents < 0 ? ' bad' : ''), d.now ? money(d.now.cents) : '–'),
        el('p', 'meta', d.now ? (d.this_month ? 'Left now, ' : 'Ended the month with, ') + d.now.words + '.' : 'PNC has not given a balance yet.'));
      if(d.orders){ top.appendChild(el('p', 'note', 'Orders not charged yet: ' + money(d.orders) + '. Left minus those is about ' + money(d.estimate) + ' (an estimate).')); }
      var tiles = add(root, el('div', 'tiles')).lastChild;
      function t(label, value, cls){ add(tiles, add(el('div', 'tile'), el('span', 'label', label), el('strong', cls || '', value))); }
      t('Spent', money(d.spent));
      t('Purchases', String(d.count));
      t('Came in', money(d['in'] || 0), d['in'] ? 'ok' : '');
      t('Started with', d.start ? money(d.start.cents) : '–');
      if(d.total){
        var b = card(root, 'Budget');
        var left = d.total - d.spent;
        add(b, add(el('div', 'split'), el('div', 'mid', money(d.spent) + ' of ' + money(d.total, true)), el('span', 'pill ' + (left < 0 ? 'bad' : 'ok'), left < 0 ? money(-left) + ' over' : money(left) + ' left')));
        meter(b, d.spent, d.total, d.this_month ? d.today / d.days_in : null);
        if(d.this_month){ b.appendChild(el('p', 'meta', 'The line marks an even pace for day ' + d.today + ' of ' + d.days_in + '.')); }
      }
      if(d.saved){ root.appendChild(el('p', 'meta', money(d.saved) + ' went to Robinhood this month (savings, not spending).')); }
      var cats = card(root, 'Where it went');
      if(!d.categories.length){ cats.appendChild(el('p', 'empty', 'No spending this month.')); }
      var most = Math.max.apply(null, d.categories.map(function(c){ return c.limit || c.spent; }).concat([1]));
      var list = add(cats, el('ul', 'list')).lastChild;
      d.categories.forEach(function(c){
        var li = add(list, el('li')).lastChild, b = el('button', 'cat');
        b.type = 'button';
        b.setAttribute('aria-expanded', 'false');
        add(b, add(el('div', 'cat-top'), el('span', 'cat-name', c.name), el('span', 'item-side', money(c.spent) + (c.limit ? ' / ' + money(c.limit, true) : ''))));
        add(b, el('div', 'meta', plural(c.count, 'purchase')));
        meter(b, c.spent, c.limit || most);
        var items = el('ul', 'buys');
        items.hidden = true;
        c.items.forEach(function(i){ add(items, add(el('li'), el('span', '', dayText(i.day) + ' · ' + i.desc + (i.pending ? ' (pending)' : '')), el('span', 'item-side', money(i.cents)))); });
        b.addEventListener('click', function(){ items.hidden = !items.hidden; b.setAttribute('aria-expanded', items.hidden ? 'false' : 'true'); });
        add(li, b, c.items.length ? items : null);
      });
      root.appendChild(el('p', 'meta', d.source + '.' + (d.history_through ? ' Up to ' + dayText(d.history_through) + ' it is your saved PNC history.' : '') + ' Change budgets in the full panel or by text.'));
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'more');

  /* ---------- Morning report ---------- */
  var morningDay = '';
  page('morning', 'Morning report', 'more', function(root, alive){
    skeleton(root, 2);
    ask('/panel/morning' + (morningDay ? '?day=' + encodeURIComponent(morningDay) : '')).then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'That could not be read just now.')); return; }
      var m = r.body;
      if(!m.on){ root.appendChild(el('p', 'note', 'The morning report is switched off.')); }
      if(!m.today && m.status){ root.appendChild(el('p', 'meta', 'Today: ' + m.status + '.')); }
      if(!m.days.length){ root.appendChild(el('p', 'empty center', 'No report has been kept yet. The next one shows here as soon as it is texted.')); return; }
      var chips = add(root, el('div', 'chips')).lastChild;
      m.days.forEach(function(d){
        var c = el('button', 'chip', d.name);
        c.type = 'button';
        c.setAttribute('aria-pressed', d.day === m.day ? 'true' : 'false');
        c.addEventListener('click', function(){ morningDay = d.day; render(); });
        chips.appendChild(c);
      });
      var c = card(root, m.name === 'Today' ? 'This morning' : m.name);
      c.appendChild(rich(m.text.replace(/^Morning report[^\n]*\n?/, ''), true));
      c.appendChild(el('p', 'meta', 'Texted ' + when(m.at) + '.'));
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'more');

  /* =====================================================================
     Study: workbooks and flashcards, nearest test first. A workbook opens over the whole screen,
     in the same sealed frame as the panel's, with scratch paper beside or under it.
     ===================================================================== */
  var studyClass = null;
  /* Study: today's sessions and the cards due on top, then the workbooks split the way the panel's Library splits them:
     Open, New and Finished, each its own card, with the class (and, inside a class, the test) picked by chips, and the
     Archive last. Each workbook's ⋯ marks it finished or archives it, with Undo, the same buttons the panel uses. */
  var studyTest = null;
  var STUDY_SPLITS = [['open', 'Open', 'Started, not finished'], ['new', 'New', 'Not started yet'], ['done', 'Finished', 'Marked finished, or every question done']];
  function stageOf(i){ return finished(i) ? 'done' : i.opened || i.done ? 'open' : 'new'; }
  function newestFirst(a, b){
    var ao = a.opened || '', bo = b.opened || '';
    if(ao !== bo){ return !ao ? 1 : !bo ? -1 : ao < bo ? 1 : -1; }
    var aa = a.added || '', ba = b.added || '';
    if(aa !== ba){ return aa < ba ? 1 : -1; }
    return a.title < b.title ? -1 : 1;
  }
  page('study', 'Study', 'study', function(root, alive){
    skeleton(root, 3);
    ask('/panel/study').then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'Study could not be read just now.')); return; }
      if(r.body.on === false){ root.appendChild(el('p', 'empty center', r.body.why || 'The study library is off.')); return; }
      /* the bot's "today" is the date; today's study sessions are the tests marked today, as in the panel */
      var all = r.body.items || [], today = (r.body.tests || []).filter(function(t){ return t.today && t.on && !t.past; });
      /* archived items are put away: only the Archive card shows them */
      var items = all.filter(function(i){ return !i.archived; }), stored = all.filter(function(i){ return i.archived; });
      var due = items.reduce(function(n, i){ return n + (i.kind === 'cards' ? (i.due || 0) : 0); }, 0);
      if(today.length){
        var t = card(root, 'Study today'), tl = add(t, el('ul', 'list')).lastChild;
        today.forEach(function(x){
          add(tl, add(el('li'), add(el('div', 'item'), add(el('div', 'item-main'), el('div', 'item-title', x['class'] + ': ' + x.title),
            el('div', 'item-sub', (x.minutes ? x.minutes + ' min · ' : '') + 'test ' + dayText(x.date))))));
        });
      }
      var fc = tapCard(root, function(){ go('cards'); });
      add(fc, el('p', 'label', 'Flashcards'), el('p', 'mid', due ? due + (due === 1 ? ' card due' : ' cards due') : 'Nothing due'),
          el('p', 'note', due ? 'Tap to review. A card you miss comes back today.' : 'You are caught up.'));
      var books = items.filter(function(i){ return i.kind !== 'cards'; });
      var names = [];
      books.concat(stored).forEach(function(i){ if(i['class'] && names.indexOf(i['class']) < 0){ names.push(i['class']); } });
      names.sort(function(a, b){ return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
      if(studyClass && names.indexOf(studyClass) < 0){ studyClass = null; studyTest = null; }
      if(names.length > 1){
        var chips = add(root, el('div', 'chips')).lastChild;
        [null].concat(names).forEach(function(n){
          var b = button(chips, n || 'All', 'chip', function(){ studyClass = n; studyTest = null; render(); });
          b.setAttribute('aria-pressed', studyClass === n ? 'true' : 'false');
        });
      }
      var mine = books.filter(function(i){ return !studyClass || i['class'] === studyClass; });
      /* inside one class, a second row splits it by test, like the panel's sections across the top */
      if(studyClass){
        var tests = [];
        mine.forEach(function(i){ var x = i.test || ''; if(tests.indexOf(x) < 0){ tests.push(x); } });
        if(studyTest !== null && tests.indexOf(studyTest) < 0){ studyTest = null; }
        if(tests.length > 1){
          var tc = add(root, el('div', 'chips chips-sub')).lastChild;
          [null].concat(tests).forEach(function(x){
            var b = button(tc, x === null ? 'Every test' : x || 'No test', 'chip', function(){ studyTest = x; render(); });
            b.setAttribute('aria-pressed', studyTest === x ? 'true' : 'false');
          });
        }
        mine = mine.filter(function(i){ return studyTest === null || (i.test || '') === studyTest; });
      }
      if(!books.length && !stored.length){
        card(root, 'Workbooks').appendChild(el('p', 'note', 'No workbooks yet. Ask for one by text or in the chat.'));
        return;
      }
      STUDY_SPLITS.forEach(function(k){
        var these = mine.filter(function(i){ return stageOf(i) === k[0]; }).sort(newestFirst);
        var c = card(root, k[1] + ' · ' + these.length);
        c.parentNode.classList.add('split', 'split-' + k[0]);
        if(!these.length){
          c.appendChild(el('p', 'note', k[0] === 'open' ? 'Nothing in progress.' : k[0] === 'new' ? 'Nothing new.' : 'None finished yet. Use ⋯ on a workbook to mark it finished.'));
          return;
        }
        var l = add(c, el('ul', 'list')).lastChild;
        these.forEach(function(i){ bookRow(l, i); });
      });
      var gone = stored.filter(function(i){ return !studyClass || i['class'] === studyClass; })
        .sort(function(a, b){ return (b.archived_at || '') < (a.archived_at || '') ? -1 : 1; });
      var ac = card(root, 'Archive · ' + gone.length);
      ac.parentNode.classList.add('split', 'split-archive');
      if(!gone.length){ ac.appendChild(el('p', 'note', 'Nothing archived. Use ⋯ on a workbook to put it away here.')); return; }
      var al = add(ac, el('ul', 'list')).lastChild;
      gone.forEach(function(i){ bookRow(al, i); });
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  });
  function bookRow(list, i){
    var li = add(list, el('li', 'with-more')).lastChild;
    var b = el('button', 'item'); b.type = 'button';
    b.addEventListener('click', function(){ if(i.kind === 'cards'){ go('cards'); } else{ openWorkbook(i.id); } });
    var side = i.kind === 'cards' ? i.count + ' cards' : i.total ? i.done + '/' + i.total : i.mock ? 'mock' : '';
    add(li, add(b, add(el('div', 'item-main'), el('div', 'item-title', i.title),
      el('div', 'item-sub', [studyClass ? '' : i['class'], i.test, i.test_date ? 'test ' + dayText(i.test_date) : ''].filter(Boolean).join(' · '))),
      side ? el('span', 'count', side) : null, icon('chev', 'chev')));
    var m = el('button', 'row-more', '⋯'); m.type = 'button';
    m.setAttribute('aria-label', 'More for ' + i.title);
    m.addEventListener('click', function(){ bookMenu(i); });
    li.appendChild(m);
  }
  function bookMenu(i){
    sheet(function(body, me){
      body.appendChild(el('p', 'label', i.title));
      var acts = add(body, el('div', 'btns two')).lastChild;
      if(i.archived){
        button(acts, 'Restore from Archive', 'main', function(b){ me.close(); bookSet(i, { archived: false }, b); });
      }
      else{
        if(i.kind !== 'cards' && (i.finished || stageOf(i) !== 'done')){
          button(acts, i.finished ? 'Not finished' : 'Mark finished', 'main', function(b){ me.close(); bookSet(i, { finished: !i.finished }, b); });
        }
        button(acts, 'Archive', '', function(b){ me.close(); bookSet(i, { archived: true }, b); });
      }
      button(acts, 'Cancel', 'quiet', function(){ me.close(); });
    });
  }
  /* one change through the panel's own button, then a toast with Undo that sends the opposite */
  function bookSet(i, change, b){
    var args = { id: i.id }, key = Object.keys(change)[0];
    args[key] = change[key];
    press('study_item_set', args, b).then(function(r){
      if(!told(r)){ return; }
      var said = key === 'finished' ? (change.finished ? 'Moved to Finished.' : 'Back out of Finished.')
                                    : (change.archived ? 'Archived.' : 'Restored.');
      var unpinned = !!r.body.unpinned;
      render();   /* first, since drawing a page clears the toast */
      toast(said, false, { label: 'Undo', run: function(u){
        var back = { id: i.id }; back[key] = !change[key];
        press('study_item_set', back, u).then(function(x){
          if(!told(x)){ return; }
          if(unpinned){ press('study_pin', { id: i.id, pinned: true }).then(function(){ render(); toast('Undone.'); }).catch(function(){}); }
          else{ render(); toast('Undone.'); }
        }).catch(function(){});
      } });
    }).catch(function(){});
  }
  /* finished as the panel counts it: marked finished, or every question done */
  function finished(i){ return !!(i.finished || (i.total && i.done >= i.total)); }
  function openWorkbook(id){
    toast('Opening…');
    ask('/panel/study/workbook?id=' + encodeURIComponent(id)).then(function(r){
      toast('');
      if(r.status !== 200){ toast('That workbook could not be opened just now.', true); return; }
      var book = r.body, pending = null, timer = null, last = '', listener = null;
      edgesSoon();   /* the workbook fills the screen from the top edge down, so measure the edges fresh */
      var shell = el('div', 'wb-full'), bar = el('div', 'wb-bar');
      shell.dataset.book = book.id;
      shell.setAttribute('role', 'dialog'); shell.setAttribute('aria-modal', 'true'); shell.setAttribute('aria-label', book.title);
      var back = button(bar, '', 'wb-btn', function(){ close(false); });
      add(back, icon('back'), el('span', '', 'Study'));
      var names = add(bar, el('div', 'wb-name')).lastChild;
      names.appendChild(el('strong', '', book.title));
      var status = add(names, el('span', '', book.total ? book.done + ' of ' + book.total + ' done' : (book['class'] || ''))).lastChild;
      /* Next question: scrolls the workbook to the question after the last one answered (Amil, Dec 14). The bot
         adds the script that does it to every workbook it serves (assets/study-jump.js in the bot). */
      var jump = button(bar, '', 'wb-btn', function(){
        jump.dataset.waiting = '1';
        frame.contentWindow.postMessage({ study: 'jump' }, '*');
        setTimeout(function(){ if(jump.dataset.waiting){ delete jump.dataset.waiting; toast('This workbook cannot jump yet. Reload it and try again.', true); } }, 2000);
      });
      add(jump, el('span', '', 'Next'), el('span', 'wb-wide', ' question'));   /* "Next" alone on a narrow phone */
      jump.setAttribute('aria-label', 'Go to the question after the last one you answered');
      /* the workbook covers the top bar, so it has its own reload button (Amil could not find one, Dec 13) */
      var rl = button(bar, '', 'wb-btn wb-reload', reloadApp);
      rl.setAttribute('aria-label', 'Reload the app with the latest version');
      rl.appendChild(icon('reload'));
      holdForEdges(rl);
      var scr = button(bar, 'Scratch', 'wb-btn', function(){ scr.setAttribute('aria-pressed', scratch.toggle() ? 'true' : 'false'); });
      shell.appendChild(bar);
      var frame = el('iframe', 'p-frame');
      frame.setAttribute('sandbox', 'allow-scripts');   /* its own scripts and nothing else */
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.title = book.title;
      frame.src = Login.api + book.frame;               /* a one-time address the bot just made for this login */
      shell.appendChild(frame);
      var scratch = window.Scratch.mount(shell, frame, 'wb:' + book.id);
      document.body.appendChild(shell);
      document.documentElement.classList.add('wb-open');
      if(window.Scratch.wanted()){ scratch.toggle(); scr.setAttribute('aria-pressed', 'true'); } else { scr.setAttribute('aria-pressed', 'false'); }
      function save(){
        if(timer){ clearTimeout(timer); timer = null; }
        if(!pending || pending.state === last){ return; }
        var sending = pending; last = sending.state;
        press('workbook_progress', { id: book.id, done: sending.done, total: sending.total, state: sending.state }).then(function(x){
          if(x.status === 200 && x.body.ok){ status.textContent = 'Saved · ' + sending.done + ' of ' + sending.total + ' done'; } else { last = ''; }
        }).catch(function(){ last = ''; });
      }
      function close(leaving){
        save(); window.removeEventListener('message', listener);
        shell.remove(); document.documentElement.classList.remove('wb-open');
        if(leaving){ return; }   /* the router is already moving to another page */
        state.leave = null;
        if(state.route === 'study'){ render(); }
      }
      /* The only thing the workbook can do to this page: send it a message. Nothing in it is trusted. */
      listener = function(e){
        if(e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object'){ return; }
        if(e.data.study === 'ready'){
          var th = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
          frame.contentWindow.postMessage({ study: 'state', state: book.state || '', theme: th }, '*'); return;
        }
        if(e.data.study === 'jumped'){
          delete jump.dataset.waiting;
          if(e.data.found !== true){ toast(e.data.of === 0 ? 'This one has no questions to jump to.' : 'Every question is answered.'); }
          return;
        }
        if(e.data.study !== 'progress'){ return; }
        var done = e.data.done, total = e.data.total, st = e.data.state;
        if(typeof st !== 'string' || st.length > 20000){ return; }
        if(!(Number.isInteger(done) && Number.isInteger(total) && done >= 0 && total >= 0 && total <= 100000)){ return; }
        pending = { done: Math.min(done, total || done), total: total, state: st };
        if(!timer){ timer = setTimeout(save, 15000); }   /* at most one save every 15 seconds */
      };
      window.addEventListener('message', listener);
      state.leave = function(){ close(true); };
    }).catch(function(e){ if(e.message !== 'signed out'){ toast('The bot did not answer.', true); } });
  }

  /* ---------- Notes: the same notebooks as the panel's Notes tab (notes.js) ---------- */
  page('notes', 'Notes', 'notes', function(root){
    var shown = window.NotesApp.mount(root, { ask: ask, press: press, say: function(text, bad){ toast(text, bad); } });
    state.leave = function(){ shown.leave(); if(window.NotesApp.isOpen()){ window.NotesApp.close(); } };
  });

  /* ---------- Scratch: scratch paper on its own, kept on this phone ---------- */
  page('scratch', 'Scratch', 'scratch', function(root){
    root.className = 'scr-sheet';
    var top = document.querySelector('.top');
    function place(){ if(top && window.innerWidth < 700){ root.style.top = top.getBoundingClientRect().bottom + 'px'; } else { root.style.top = ''; } }
    /* after a rotation the bar's height changes as the safe edges are measured again, so look again once it settles */
    function placeSoon(){ place(); setTimeout(place, 300); setTimeout(place, 750); }
    place();
    window.addEventListener('resize', placeSoon);
    window.Scratch.sheet(root, 'phone');
    state.leave = function(){ window.removeEventListener('resize', placeSoon); };
  });

  /* ---------- Flashcards ---------- */
  page('cards', 'Flashcards', 'study', function(root, alive){
    skeleton(root, 2);
    ask('/panel/study').then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'That could not be read just now.')); return; }
      var items = (r.body.items || []).filter(function(i){ return !i.archived; });
      var sets = items.filter(function(i){ return i.kind === 'cards' && i.due; })
        .sort(function(a, b){ return (a.test_date || '9999') < (b.test_date || '9999') ? -1 : 1; });
      if(!sets.length){
        var none = card(root);
        add(none, el('p', 'mid', 'Nothing due'), el('p', 'note', items.some(function(i){ return i.kind === 'cards'; }) ? 'No cards are due today. You can also text "quiz me".' : 'No card sets yet.'));
      }
      var c = sets.length ? card(root, 'Due today') : null;
      var list = c ? add(c, el('ul', 'list')).lastChild : null;
      sets.forEach(function(i){
        var b = el('button', 'item');
        b.type = 'button';
        b.addEventListener('click', function(){ review(root, alive, i.id); });
        add(list, add(el('li'), add(b, add(el('div', 'item-main'), el('div', 'item-title', i.title), el('div', 'item-sub', [i['class'], i.test, i.test_date ? 'test ' + dayText(i.test_date) : ''].filter(Boolean).join(' · '))), el('span', 'count', String(i.due)), icon('chev', 'chev'))));
      });
      root.appendChild(el('p', 'meta', 'A card you miss comes back today. One you know comes back after 1, 2, 4, 7, then 14 days.'));
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'study');
  function review(root, alive, id){
    root.textContent = '';
    skeleton(root);
    ask('/panel/study/cards?set=' + encodeURIComponent(id)).then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'That set could not be read just now.')); return; }
      var set = r.body, queue = set.cards.filter(function(c){ return c.due; });
      if(!queue.length){ queue = set.cards.slice(); }
      queue.sort(function(a, b){ return b.miss - a.miss || a.i - b.i; });
      var right = [], missed = [], again = {}, total = queue.length, saved = false;
      $('title').textContent = set.title;
      $('back').onclick = function(){ render(); };   /* back to the sets; leaving saves what was reviewed */
      var count = add(root, el('p', 'label accent')).lastChild;
      var face = el('button', 'flash'), q = el('div', 'q'), a = el('div', 'a'), hint = el('div', 'hint', 'Tap to see the answer');
      face.type = 'button';
      add(root, add(face, q, a, hint));
      var acts = add(root, el('div', 'btns two')).lastChild;
      var stop = el('button', 'link', 'Stop and save');
      stop.type = 'button';
      add(root, stop);
      stop.addEventListener('click', function(){ queue = []; done(); });
      function save(then){
        if(saved || !(right.length || missed.length)){ if(then){ then(); } return; }
        saved = true;
        press('cards_review', { set: set.id, right: right, missed: missed }).then(function(x){ told(x, 'Saved: ' + right.length + ' right, ' + missed.length + ' missed.'); if(then){ then(); } })
          .catch(function(){ saved = false; });
      }
      state.leave = function(){ save(); };
      function done(){
        state.leave = null;
        face.hidden = true; stop.hidden = true; acts.textContent = '';
        count.textContent = 'Done';
        root.insertBefore(add(el('div', 'card'), add(el('div', 'card-body'), el('p', 'mid', right.length + ' right, ' + missed.length + ' missed'), el('p', 'note', missed.length ? 'The missed ones are due again today.' : 'Nice.'))), acts);
        save(function(){ button(acts, 'Back to the sets', 'main', function(){ render(); }); acts.style.gridTemplateColumns = '1fr'; });
      }
      function reveal(){
        if(!a.hidden){ return; }
        a.hidden = false; hint.hidden = true;
        acts.textContent = '';
        var card = queue[0];
        button(acts, 'Missed it', 'danger', function(){
          queue.shift();
          if(!again[card.i]){ missed.push(card.i); again[card.i] = true; queue.push(card); total++; }
          next();
        });
        button(acts, 'Got it', 'go', function(){ queue.shift(); if(!again[card.i]){ right.push(card.i); } next(); });
      }
      face.addEventListener('click', reveal);
      function next(){
        if(!queue.length){ done(); return; }
        var card = queue[0];
        count.textContent = (total - queue.length + 1) + ' of ' + total + (again[card.i] ? ' · again' : '');
        q.textContent = card.q; a.textContent = card.a;
        a.hidden = true; hint.hidden = false;
        acts.textContent = '';
        button(acts, 'Show answer', 'main', reveal);
        acts.style.gridTemplateColumns = '1fr';
        setTimeout(function(){ acts.style.gridTemplateColumns = ''; }, 0);
      }
      next();
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }

  /* ---------- New idea ---------- */
  var COLORS = ['yellow', 'green', 'blue', 'pink', 'orange', 'white'];
  page('idea', 'New idea', 'more', function(root){
    var c = card(root);
    var input = el('textarea', 'input');
    input.rows = 5; input.maxLength = 600; input.placeholder = 'What is the idea?'; input.setAttribute('aria-label', 'The idea');
    c.appendChild(input);
    var color = 'yellow', chips = add(c, el('div', 'chips')).lastChild;
    chips.style.margin = '12px 0 0'; chips.style.padding = '0';
    COLORS.forEach(function(k){
      var b = el('button', 'chip', k);
      b.type = 'button';
      b.setAttribute('aria-pressed', k === color ? 'true' : 'false');
      b.addEventListener('click', function(){ color = k; Array.prototype.forEach.call(chips.children, function(x){ x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); });
      chips.appendChild(b);
    });
    var a = add(root, el('div', 'btns')).lastChild;
    button(a, 'Save to Ideas', 'main wide', function(b){
      var text = input.value.trim();
      if(!text){ input.focus(); return; }
      press('board_add', { board: 'ideas', text: text, color: color }, b).then(function(r){
        if(told(r, 'Saved to your Ideas board.')){ input.value = ''; }
      }).catch(function(){});
    });
    root.appendChild(el('p', 'meta', 'You can also text it to me. Move and arrange notes on the board in the full panel.'));
    setTimeout(function(){ input.focus(); }, 250);
  }, 'more');

  /* ---------- Pause and switches ---------- */
  page('switches', 'Pause and switches', 'more', function(root, alive){
    skeleton(root, 2);
    function setSwitch(name, value, btn, good){
      press('switch_set', { name: name, value: value }, btn).then(function(r){ told(r, good); render(); }).catch(function(){});
    }
    ask('/panel/switches').then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ root.appendChild(el('p', 'empty center', 'That could not be read just now.')); return; }
      var w = r.body;
      setPaused(w.paused);
      var c = card(root, 'Pause everything');
      c.appendChild(el('p', 'note', w.paused
        ? 'Paused. No agent runs, no email is sent and no check-ins go out. I still answer your texts, and to-dos, the tracker and reminders still work.'
        : 'Stops every agent and every email send until you turn it back on. I still answer your texts, and to-dos, the tracker and reminders keep working.'));
      var a = add(c, el('div', 'btns')).lastChild;
      a.style.marginTop = '12px';
      if(w.paused){
        button(a, 'Turn everything back on', 'go wide', function(b){ press('resume_all', {}, b).then(function(r){ told(r, 'Everything is back on.'); render(); }).catch(function(){}); });
      } else {
        twice(a, 'Pause everything', 'Tap again to pause', 'danger wide', function(b){
          press('pause_all', {}, b).then(function(r){
            told(r, 'Paused.' + ((r.body.stopped || []).length ? ' Stopped ' + plural(r.body.stopped.length, 'running job') + '.' : ''));
            render();
          }).catch(function(){});
        });
      }
      if(w.unsaved){ c.appendChild(el('p', 'note', 'The last change is in place but was not saved (' + w.unsaved + '), so a restart would lose it.')); }

      c = card(root, 'Switches');
      var list = add(c, el('ul', 'list')).lastChild;
      function row(title, sub, on, onFlip){
        var li = add(list, el('li')).lastChild, box = add(li, el('div', 'item')).lastChild;
        add(box, add(el('div', 'item-main'), el('div', 'item-title', title), el('div', 'item-sub', sub)));
        var s = el('button', 'switch');
        s.type = 'button'; s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', on ? 'true' : 'false'); s.setAttribute('aria-label', title);
        s.addEventListener('click', function(){ onFlip(!on, s); });
        box.appendChild(s);
      }
      row('Check-ins', w.heartbeat === 'shadow' ? 'Shadow mode: runs and records, texts nothing.' : w.heartbeat === 'live' ? 'Texts you when it has something.' : 'Off.',
          w.heartbeat !== 'off', function(on, b){ setSwitch('heartbeat', on ? 'live' : 'off', b, on ? 'Check-ins are on.' : 'Check-ins are off.'); });
      var li = add(list, el('li')).lastChild;
      li.style.padding = '12px 0';
      add(li, el('div', 'item-title', 'Inbox watch'), el('div', 'item-sub', 'Hourly: sorts new mail, drafts replies and texts you.'));
      var chips = add(li, el('div', 'chips')).lastChild;
      chips.style.margin = '10px 0 0'; chips.style.padding = '0';
      [['on', 'On'], ['shadow', 'Silent'], ['off', 'Off']].forEach(function(o){
        var b = el('button', 'chip', o[1]);
        b.type = 'button';
        b.setAttribute('aria-pressed', w.inbox_watch === o[0] ? 'true' : 'false');
        b.addEventListener('click', function(){ if(w.inbox_watch !== o[0]){ setSwitch('inbox_watch', o[0], b, 'The inbox watch is ' + (o[0] === 'shadow' ? 'silent' : o[0]) + '.'); } });
        chips.appendChild(b);
      });
      if(w.recipes_on && w.recipes.length){
        c = card(root, 'Recipes');
        list = add(c, el('ul', 'list')).lastChild;
        w.recipes.forEach(function(rc){
          row(rc.name, rc.when + (rc.on && rc.next ? ' · next ' + rc.next : ''), rc.on, function(on, b){
            press('recipe_switch', { number: rc.n, on: on }, b).then(function(x){ told(x, rc.name + (on ? ' is on.' : ' is off.')); render(); }).catch(function(){});
          });
        });
      }
      root.appendChild(el('p', 'meta', 'Check-in hours, texts per day and the spending caps are in the full panel.'));
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'more');

  /* =====================================================================
     Signing in and out
     ===================================================================== */
  function signedOut(message){
    Login.forget();
    closeSheet();
    var composer = document.querySelector('.composer');
    if(composer){ composer.remove(); }
    $('app').hidden = true;
    $('gate').hidden = false;
    form.reset();
    form.say(message || '', false);
  }
  function loadHome(){
    return ask('/panel/home').then(function(r){
      if(r.status !== 200){ throw new Error('status ' + r.status); }
      state.device = r.body.device && r.body.device.label;
      setPaused(r.body.paused);
      return true;
    });
  }
  /* A failed first load is the bot waking up (Render takes up to a minute), not a lost login: only a 401
     shows the password form. Until then a "Waking the bot" screen retries by itself every 5 s for 90 s. */
  function waking(on){
    $('gate').classList.toggle('waking', !!on);
    $('gatetitle').textContent = on ? 'Waking the bot' : 'Sign in';
  }
  /* The screen's safe edges (notch, island, home bar, the open Duo's status strip), measured in pixels.
     iOS Safari keeps the first value of env(safe-area-inset-*) once it is held in a CSS variable, so after turning to
     portrait and back the portrait top edge stayed and left a band at the top (Amil, Dec 13). A probe that uses env()
     directly reads the right numbers, and they go on the page as --top, --bottom, --left and --right.
     A probe that stays on the page can keep an old value too: the band came back after a tab change on the unfolded
     Duo (Dec 13), with the top edge set to what the right edge should have been. So every measure uses a new probe,
     and the edges are measured again on every tab change, workbook open, return to the app, fold, turn and resize. */
  function edges(){
    var probe = el('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
    var cs = getComputedStyle(probe), root = document.documentElement.style, got = {};
    [['top', 'paddingTop'], ['bottom', 'paddingBottom'], ['left', 'paddingLeft'], ['right', 'paddingRight']].forEach(function(e){
      got[e[0]] = parseFloat(cs[e[1]]) || 0;
    });
    probe.remove();
    /* Turned sideways with the island and clock in a strip on one side (the unfolded Duo), nothing sits at the top,
       so the top edge is 0 even if iOS reports one. The raw number is kept for the hold-reload readout.
       The black band above every page on the Duo was not this edge: his readout said top 0 with the app 587 tall on
       a screen about 670 tall (Amil, Dec 13). iOS kept a status bar's height empty above the app, because phone.html
       asked for the "default" status bar. It now asks for "black-translucent", so the app runs to the top of the
       screen and these edges keep everything clear of the island, clock and home bar. */
    got.rawTop = got.top;
    if(window.innerWidth > window.innerHeight && (got.left > 0 || got.right > 0)){ got.top = 0; }
    ['top', 'bottom', 'left', 'right'].forEach(function(k){
      var v = got[k] + 'px';
      if(root.getPropertyValue('--' + k) !== v){ root.setProperty('--' + k, v); }
    });
    return got;
  }
  /* a fold, turn or return settles over a second or so on iOS, so measure now and a few times after */
  var edgeTimers = [];
  function edgesSoon(){
    edges();
    requestAnimationFrame(edges);
    edgeTimers.forEach(clearTimeout);
    edgeTimers = [150, 400, 800, 1500, 3000].map(function(ms){ return setTimeout(edges, ms); });
  }
  window.addEventListener('orientationchange', edgesSoon);
  window.addEventListener('resize', edgesSoon);
  window.addEventListener('pageshow', edgesSoon);
  window.addEventListener('focus', edgesSoon);
  window.addEventListener('hashchange', edgesSoon);
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible'){ edgesSoon(); } });
  if(window.visualViewport){ window.visualViewport.addEventListener('resize', edgesSoon); }
  if(window.screen && screen.orientation && screen.orientation.addEventListener){ screen.orientation.addEventListener('change', edgesSoon); }
  edgesSoon();
  /* Hold a reload button to see the edges as measured, for a screenshot if the band ever comes back */
  function holdForEdges(b){
    var held = null;
    function unselect(){ try{ window.getSelection().removeAllRanges(); }catch(x){} }
    /* while a finger is down on the button nothing on the page can be selected, so iOS has no text nearby to pick */
    function stop(){
      clearTimeout(held); held = null;
      if(document.documentElement.classList.contains('nosel')){ unselect(); setTimeout(function(){ document.documentElement.classList.remove('nosel'); }, 50); }
    }
    b.addEventListener('pointerdown', function(){
      delete b.dataset.held;
      clearTimeout(held);
      document.documentElement.classList.add('nosel');
      held = setTimeout(function(){
        var g = edges();
        b.dataset.held = '1';
        toast('Edges: top ' + g.top + (g.rawTop !== g.top ? ' (iOS says ' + g.rawTop + ')' : '') + ', right ' + g.right + ', bottom ' + g.bottom + ', left ' + g.left +
              ' · app ' + window.innerWidth + ' by ' + window.innerHeight +
              (window.screen ? ' · screen ' + screen.width + ' by ' + screen.height : ''));
        unselect();
      }, 700);
    });
    b.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(t){ b.addEventListener(t, stop); });
  }
  holdForEdges($('reload'));

  function start(){ tryStart(0); }
  function tryStart(tries){
    loadHome().then(function(){
      waking(false);
      $('gate').hidden = true;
      $('app').hidden = false;
      render();
      var again = null;
      try{ again = sessionStorage.getItem('reopenWorkbook'); sessionStorage.removeItem('reopenWorkbook'); }catch(x){}
      if(again && state.route === 'study'){ openWorkbook(again); }
      ask('/panel/waiting').then(function(r){ if(r.status === 200){ setBadge('mail', r.body.waiting.length); } }).catch(function(){});
    }).catch(function(e){
      if(e.message === 'signed out'){ waking(false); return; }
      $('app').hidden = true;
      $('gate').hidden = false;
      if(tries < 18){
        waking(true);
        form.say('This can take up to a minute. You are still signed in.', false);
        setTimeout(function(){ tryStart(tries + 1); }, 5000);
      }else{
        waking(true);
        form.say('The bot did not answer.', true);
        $('retry').hidden = false;
      }
    });
  }
  function setThemeColor(){
    var m = document.querySelector('meta[name="theme-color"]');
    if(m){ m.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#000000'); }
  }

  TABS.forEach(function(t){
    var b = el('button', 'tab');
    b.type = 'button';
    b.dataset.id = t[0];
    add(b, icon(t[0]), el('span', '', t[1]));
    b.addEventListener('click', function(){ go(t[0]); });
    $('tabs').appendChild(b);
  });
  $('back').appendChild(icon('back'));
  $('back').appendChild(el('span', '', 'Back'));

  var form = Login.wire({ form: $('loginform'), label: $('pwlab'), password: $('pw'), code: $('code'),
                          button: $('go'), message: $('loginmsg'), onIn: start });
  $('retry').addEventListener('click', function(){ $('retry').hidden = true; form.say('', false); tryStart(0); });
  setThemeColor();
  if(Login.has()){ start(); } else { $('gate').hidden = false; }
})();
