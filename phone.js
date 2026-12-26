/* The Assistant on his phone (phone.html): the panel, made for one hand.
   - Holds no data and no key. Everything shown is fetched from the bot after the same login as the panel
     (assistant-login.js), and every value from the bot goes on the page as text, never as HTML.
   - Every button goes through the bot's one door for buttons (/panel/do/<name>), the same presses the full
     panel makes, so each one is in the panel's log and keeps every rule the bot holds (the send lock, his yes,
     Pause Everything). The Now part of Home (pulse.js, shared with the full panel) reads /panel/pulse and
     uses the same buttons, plus snooze_set for check-ins.
   - Anything not here (Settings, Files, the study library, the Ideas board) opens in the full panel. The internship
     tracker is here too, one tap into Study (Amil, Dec 17). */
(function(){
  'use strict';
  var Login = window.AssistantLogin, Steady = window.Steady;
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
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    more: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',   /* the More tab */
    back: 'M15 5l-7 7 7 7',
    chev: 'M9 5l7 7-7 7',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    heart: 'M12 20.5 4.4 13A4.9 4.9 0 0 1 11.3 6l.7.7.7-.7a4.9 4.9 0 0 1 6.9 7z',   /* pinned */
    homelab: 'M4 4h16v7H4zM4 13h16v7H4zM8 7.5h.01M8 16.5h.01',
    money: 'M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 9v6M18 9v6',
    cards: 'M8 3h12v14H8zM4 7v14h12',
    chat: 'M4 5h16v11H9l-5 4z',
    idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z',
    power: 'M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0',
    open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    theme: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18',
    look: 'M3 17l5-5 4 3 8-8M15 7h5v5',
    skin: 'M4 4h16v16H4zM4 9h16M10 9v11',   /* Look: Board or Clean */
    board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',   /* the Ideas board */
    study: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
    notes: 'M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM6 3v18M9 8h6M9 12h6',
    scratch: 'M4 20c3-1 4-4 6-8s4-6 6-6M14 18l6-6-2-2-6 6-1 3z',
    table: 'M3 5v14h18V5h-4v5H7V5zM3 14.5h18M7 10v9M12 10v9M17 10v9',
    brief: 'M3 8h18v12H3zM9 8V5h6v3M3 13h18',   /* Internships */
    reload: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
    net: 'M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM19 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 8v4M12 12l-6 4M12 12l6 4',   /* Tailscale devices */
    dots: 'M5 12h.01M12 12h.01M19 12h.01',   /* a row's ⋯ menu */
    plus: 'M12 5v14M5 12h14',
    files: 'M3 6h6l2 2h10v11H3z',
    gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',   /* settings: two sliders */
    up: 'M12 19V6M6 11.5l6-6 6 6',   /* send, in the chat */
    down: 'M12 5v13M6 12.5l6 6 6-6',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    closet: 'M12 9V7.6a2.1 2.1 0 1 0-2.1-2.1M12 9 3 15.5V18h18v-2.5z',   /* a hanger */
    bell: 'M6 17v-7a6 6 0 0 1 12 0v7l2 2H4zM10 22h4'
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
  function twice(parent, text, again, cls, onSure){   /* again: the words, or a function that gives them at the tap */
    var armed = 0, finger = false, b = button(parent, text, cls, function(){
      if(finger && Date.now() - armed < 400){ return; }   /* one shaky double tap is not a yes; a hold (motion.js) presses it itself */
      if(Date.now() - armed < 4000){ armed = 0; b.textContent = text; b.classList.remove('armed'); onSure(b); return; }
      armed = Date.now(); b.textContent = typeof again === 'function' ? again() : again; b.classList.add('armed');
      setTimeout(function(){ if(armed && Date.now() - armed >= 4000){ armed = 0; b.textContent = text; b.classList.remove('armed'); } }, 4100);
    });
    b.addEventListener('click', function(e){ finger = e.isTrusted; }, true);
    b.dataset.hold = '1'; b.title = 'Tap twice, or press and hold';   /* hold to confirm: motion.js */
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
  /* Hide amounts: kept on this phone, for when someone is looking over his shoulder */
  var hideMoney = false;
  try{ hideMoney = localStorage.getItem('hide-amounts') === '1'; }catch(e){}
  function money(cents, whole){
    if(cents == null){ return '?'; }
    if(hideMoney){ return '$•••'; }
    var n = Math.abs(cents) / 100;
    return (cents < 0 ? '−' : '') + '$' + n.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  }
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  /* "2026-11-16 14:05" becomes "Nov 16, 2:05 PM". Times are the bot's, in his zone (Eastern unless he set another). */
  function when(stamp){
    var m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/.exec(stamp || '');
    if(!m){ return stamp || ''; }
    var out = MONTHS[+m[2] - 1] + ' ' + (+m[3]);
    if(m[4] != null){ var h = +m[4]; out += ', ' + (h % 12 || 12) + ':' + m[5] + (h < 12 ? ' AM' : ' PM'); }
    return out;
  }
  /* "14:05" becomes "2:05 PM" */
  function hm(t){ var h = +t.slice(0, 2); return (h % 12 || 12) + ':' + t.slice(3, 5) + (h < 12 ? ' AM' : ' PM'); }
  function dayText(iso){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) : (iso || '');
  }
  function monthName(ym){ return new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).toLocaleString('en-US', { month: 'long' }); }
  /* true when the phone asks for less motion */
  function still(){ return !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function plural(n, one, many){ return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  /* ---------- the toast: one line above the tabs ---------- */
  var toastTimer = null;
  function toast(text, bad, action, ms){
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
    toastTimer = setTimeout(function(){ t.className = 'toast' + (bad ? ' bad' : ''); }, ms || (action ? 7000 : bad ? 5000 : 2600));
  }

  /* Keeps a drag that starts on a panel over the page (a sheet, the dim area behind it, the tracker's picker) from
     scrolling the page underneath. iOS hands the drag to the page whenever the panel itself has nowhere to scroll. */
  function roomIn(from, stop, dx, dy){
    for(var n = from; n && n.nodeType === 1; n = n.parentElement){
      var cs = getComputedStyle(n), sideways = Math.abs(dx) > Math.abs(dy);
      if(sideways && /auto|scroll/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 1){ return true; }
      if(!sideways && /auto|scroll/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1 &&
         (dy > 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1)){ return true; }
      if(n === stop){ break; }
    }
    return false;
  }
  function fence(box){
    var at = null;
    box.addEventListener('touchstart', function(e){ at = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
    box.addEventListener('touchmove', function(e){
      if(!at || !e.cancelable || e.target.type === 'range'){ return; }
      var dx = e.touches[0].clientX - at.x, dy = e.touches[0].clientY - at.y;
      if(Math.abs(dx) + Math.abs(dy) > 4 && !roomIn(e.target, box, dx, dy)){ e.preventDefault(); }
    }, { passive: false });
  }

  /* ---------- the sheet: slides up over the page ----------
     The page behind it stays put. Drag it down by its handle, or from anywhere once it is at its top, to close it; a
     short or slow drag springs back. Once something is typed in it, only its own buttons close it,
     unless what he typed is kept anyway (me.kept). */
  var sheetOpen = null;
  function sheet(build){
    closeSheet();
    var scrim = el('div', 'scrim'), s = el('div', 'sheet'), typed = false, born = Date.now();
    s.setAttribute('role', 'dialog');
    s.setAttribute('aria-modal', 'true');
    s.appendChild(el('div', 'grab'));
    var body = add(s, el('div', 'stack')).lastChild;
    document.body.appendChild(scrim);
    document.body.appendChild(s);
    var me = { close: function(){
      if(sheetOpen !== me){ return; }
      sheetOpen = null;
      document.documentElement.classList.remove('sheet-open');
      s.style.transition = s.style.transform = scrim.style.transition = scrim.style.opacity = '';
      scrim.classList.add('closing'); s.classList.add('closing');   /* on its way out it takes no more taps */
      scrim.classList.remove('open'); s.classList.remove('open');
      setTimeout(function(){ scrim.remove(); s.remove(); }, 340);   /* after the slide: --t-slow in style.css */
      if(me.onClose){ me.onClose(); }
      unmark();
    }, back: function(){ return dismiss(); } };
    sheetOpen = me;
    document.documentElement.classList.add('sheet-open');
    function dismiss(){
      if(typed && !me.kept){ toast('Not saved yet. Use the buttons at the bottom to save or cancel.', true); return false; }
      me.close(); return true;
    }
    s.addEventListener('input', function(){ typed = true; });
    /* the second tap of a double tap on the row that opened it is not a tap on the sheet or outside it */
    [scrim, s].forEach(function(n){
      n.addEventListener('click', function(e){ if(e.isTrusted && Date.now() - born < 350){ e.stopPropagation(); e.preventDefault(); } }, true);
    });
    scrim.addEventListener('click', function(){ if(Date.now() - born >= 350){ dismiss(); } });
    fence(scrim); fence(s);
    dragDown(s, scrim, function(){ return typed && !me.kept; }, dismiss);
    build(body, me);
    mark();
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      if(sheetOpen === me){ scrim.classList.add('open'); s.classList.add('open'); }
    }); });
    return me;
  }
  function dragDown(s, scrim, stiff, dismiss){
    var d = null;
    s.addEventListener('touchstart', function(e){
      if(e.touches.length !== 1){ back(); return; }
      var t = e.touches[0], handle = t.clientY - s.getBoundingClientRect().top < 36;
      d = { x: t.clientX, y: t.clientY, handle: handle, on: false, by: 0, trail: [] };
      /* in a text box a drag moves the cursor or its text */
      if(!handle && e.target.closest('input,textarea,select')){ d = null; }
    }, { passive: true });
    s.addEventListener('touchmove', function(e){
      if(!d){ return; }
      var t = e.touches[0], dx = t.clientX - d.x, dy = t.clientY - d.y;
      if(!d.on){
        if(Math.abs(dx) + Math.abs(dy) <= 4){ return; }
        if(!e.cancelable || dy <= Math.abs(dx) || (!d.handle && roomIn(e.target, s, dx, dy))){ d = null; return; }
        d.on = true;
        s.style.transition = scrim.style.transition = 'none';
      }
      if(e.cancelable){ e.preventDefault(); }
      d.by = Math.max(0, dy) * (stiff() ? 0.25 : 1);
      d.trail.push([Date.now(), t.clientY]);
      if(d.trail.length > 6){ d.trail.shift(); }
      s.style.transform = 'translateY(' + d.by + 'px)';
      scrim.style.opacity = String(Math.max(0, 1 - d.by / s.offsetHeight));
    }, { passive: false });
    function back(){
      if(d && d.on){ s.style.transition = s.style.transform = scrim.style.transition = scrim.style.opacity = ''; }
      d = null;
    }
    s.addEventListener('touchend', function(){
      if(!d || !d.on){ d = null; return; }
      var a = d.trail[0], z = d.trail[d.trail.length - 1], still = Date.now() - z[0] > 100;
      var speed = still ? 0 : (z[1] - a[1]) / Math.max(1, z[0] - a[0]);   /* pixels a millisecond, downward */
      var away = d.by > s.offsetHeight * 0.4 || (speed > 0.5 && d.by > 20);
      if(stiff() ? z[1] - d.y > 60 : away){ if(!dismiss()){ back(); } d = null; return; }
      back();
    });
    s.addEventListener('touchcancel', back);
  }
  function closeSheet(){ if(sheetOpen){ sheetOpen.close(); } }

  /* ---------- talking to the bot ---------- */
  /* Bad signal is handled in steady.js: a read is tried again by itself, a press goes again under the same id so it is
     never done twice, and the bar under the title says what is wrong. */
  var failedRead = false;   /* a read on the open page failed: draw it again when the bot is back */
  function ask(path, options){
    return Steady.get(path, options).then(entry, function(e){ failedRead = true; throw e; });
  }
  function entry(r){
    if(r.status === 401){ if(!$('app').hidden || Login.has()){ signedOut('Your login ran out. Sign in again' + (Steady.kept() ? '; what you were typing is kept.' : '.')); } throw new Error('signed out'); }
    if(r.status === 503 && r.body && r.body.error === 'try_again'){ failedRead = true; }
    return r;
  }
  ask = window.PanelCache.wrap(ask, Steady.get);   /* the last answers, shown at once while the bot is asked again (panel-cache.js) */
  var need = window.PanelCache.need;
  /* Every button. The bot writes the press to the panel's log before it answers. */
  function press(name, args, btn){
    if(btn){ btn.disabled = true; if(window.Motion){ window.Motion.busy(btn, true); } }
    function free(){ if(btn){ btn.disabled = false; if(window.Motion){ window.Motion.busy(btn, false); } } }
    return ask.pressing(Steady.press(name, args)).then(entry).then(function(r){
      free();
      if(r.status === 429){ toast('Too many requests. Wait a minute.', true); }
      else if(r.status !== 200){ toast('That did not work (' + (r.body.why || r.body.error || r.status) + ').', true); }
      return r;
    }).catch(function(e){
      free();
      if(e.message !== 'signed out'){ toast(e.message, true, null, 9000); }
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
    failBlock(parent, Steady.state === 'offline' ? 'No signal. This loads by itself when you are back.' : 'The bot did not answer. This loads by itself when it does.');
  }
  /* What could not be loaded, and a button, so he never has to guess what to tap */
  function failBlock(parent, text){
    var box = add(parent, el('div', 'steady-fail')).lastChild;
    box.appendChild(el('p', 'note', text));
    button(box, 'Try again', '', function(){ Steady.retry(); render(); });
  }

  /* ---------- the router ---------- */
  /* Four tabs and More (Dec 15; Dec 17: "fold the notes into the productivity and make money a tab"). Productivity
     holds Study, Notes, scratch paper and Internships; Money is its own tab and still a row on Home. Mail, a new idea
     and the switches are one tap into More, with the switch for scratch paper's periodic table. Chat (Dec 17) is one tap
     into More too, for Claude or the Local model on his Mac and for sending a photo; Claude there is the same as texting.
     Dec 24: the More tab slides up over the page he is on (moreSheet), so every page is two taps from any other. */
  var TABS = [['home', 'Home'], ['day', 'Day'], ['study', 'Productivity'], ['money', 'Money'], ['homelab', 'Homelab'], ['more', 'More']];
  var PAGES = {};
  var COLS = { home: 1, day: 1, mail: 1, more: 1, money: 1, study: 1, internships: 1 };
  var FILL = { scratch: 1 };
  /* pages that may open on the last answers; the rest (mail, switches, chat) always wait for the bot */
  var KEPT = { home: 1, now: 1, news: 1, day: 1, study: 1, coach: 1, money: 1, internships: 1, tailnet: 1, more: 1 };
  var SNUG = { chat: 1, hermes: 1 };   /* pages whose own box sits right on the tabs (the chats) */   /* pages that fill the space between the bars themselves */
  /* drafts: how many wait on his yes. deep: how many pages this one is above the one the app opened on; home: that one is Home. */
  var state = { route: '', run: 0, paused: false, leave: null, shownAt: 0, at: 0, drafts: 0, deep: 0, home: false };
  function page(name, title, tab, render, back){ PAGES[name] = { title: title, tab: tab, render: render, back: back }; }
  function go(name){
    if(dropping){ dropping = function(){ go(name); }; return; }
    if(location.hash.slice(1) === name){ render(); return; }
    if(marked()){ put(name); return; }   /* the page takes the place of the open sheet's own step */
    location.hash = name;
  }
  /* a page in the place of the one in the history now, drawn at once */
  function put(name){
    history.replaceState(null, '', '#' + name);
    render();
    edgesSoon();
  }

  /* ---------- Back closes what is open first ----------
     A sheet, the tracker's picker or a workbook adds one step of its own to the history (over), for the same page. Back,
     a swipe or Android's button takes that step off, and what was open closes while the page stays. Closed any other
     way, the step is taken off again here (unmark), so no Back is ever spent on nothing. */
  var dropping = null, dropTimer = 0, hop = '', hopTimer = 0, skipHash = false, openBook = null;   /* openBook: closes the open workbook */
  function marked(){ return !!(history.state && history.state.over); }
  function onTop(){
    return sheetOpen ? sheetOpen.back : openBook ? openBook : dock ? function(){ dropPicks(); return true; } : null;
  }
  function mark(){
    if(dropping || marked()){ return; }   /* one step is enough for a sheet over a picker */
    try{ history.pushState({ at: state.at, from: (history.state || {}).from || '', deep: state.deep, home: state.home, over: 1 }, ''); }catch(e){}
  }
  function unmark(){
    setTimeout(function(){   /* the tap that closed it may be on its way to another page: go() uses the step up */
      if(dropping || hop || !marked() || onTop()){ return; }
      dropping = function(){};
      dropTimer = setTimeout(dropped, 600);   /* never stuck on a Back that did not come */
      history.back();
    }, 0);
  }
  function dropped(){
    clearTimeout(dropTimer);
    var then = dropping;
    dropping = null;
    if(onTop()){ mark(); }   /* something opened meanwhile */
    if(then){ then(); }
  }
  window.addEventListener('popstate', function(){
    if(hop){ landed(); return; }
    if(dropping){ dropped(); return; }
    var s = history.state;
    if(!s || s.at !== state.at){ return; }   /* another page: render() closes what is open */
    if(s.over){ unmark(); return; }
    var close = onTop();
    if(close){ close(); if(onTop()){ mark(); } }   /* half a sentence in the sheet, or a picker still under it */
  });

  /* Tabs do not pile up: Back from any tab is Home, and the next one leaves the app. A tab takes the place of the tab
     that is open, whatever was opened on top of that one. */
  function toTab(name){
    if(hop){ hop = name; return; }
    if(dropping){ dropping = function(){ toTab(name); }; return; }
    var steps = state.deep + (marked() ? 1 : 0), level = state.home && name !== 'home' ? 1 : 0;
    if(steps < level){ go(name); return; }
    state.swap = true;
    if(steps === level){ put(name); return; }
    hop = name;
    hopTimer = setTimeout(landed, 600);
    history.go(level - steps);
  }
  function landed(){
    var name = hop, was = state.route;
    clearTimeout(hopTimer);
    hop = '';
    skipHash = location.hash.slice(1) !== was;   /* the address changed, so a hashchange for it is on its way */
    setTimeout(function(){ skipHash = false; }, 300);
    if(location.hash.slice(1) === name){ state.swap = false; render(); edgesSoon(); } else { state.swap = true; put(name); }
  }
  /* Back goes to the page he came from, at the height he left it, not always to the page above. Each history entry
     holds its number (at) and the page before it (from), so a swipe back and the Back button do the same thing. */
  var heights = {};
  try{ history.scrollRestoration = 'manual'; }catch(e){}
  function place(name){
    var s = history.state, back = false, swap = state.swap;
    state.swap = false;
    if(s && s.at){ back = s.at !== state.at && heights[s.at] != null; state.at = s.at; state.deep = s.deep || 0; state.home = !!s.home; state.from = s.from || ''; }
    else{
      state.at++;
      if(!swap){ state.from = state.route && state.route !== name ? state.route : ''; if(state.route){ state.deep++; } }
      else { state.deep = state.home && name !== 'home' ? 1 : 0; state.from = state.deep ? 'home' : ''; }
      if(!state.deep){ state.home = name === 'home'; state.from = ''; }
      try{ history.replaceState({ at: state.at, from: state.from, deep: state.deep, home: state.home }, ''); }catch(e){}
      Object.keys(heights).forEach(function(k){ if(+k >= state.at){ delete heights[k]; } });   /* the way forward is gone */
    }
    return back ? heights[state.at] : 0;
  }
  /* The chat, ready to type. iOS opens the keyboard only inside the tap itself, so this draws the page at once
     instead of waiting for the address to change. */
  function writeNow(){
    state.typeNow = true;
    history[marked() ? 'replaceState' : 'pushState'](null, '', '#chat');
    render();
    edgesSoon();
  }
  function goBack(){
    var s = history.state;
    if(s && s.from && PAGES[s.from]){ history.back(); } else { go(PAGES[state.route].back || 'home'); }
  }
  /* The page fills in as the bot answers, so wait until it is tall enough; a touch means he moved on. */
  function returnTo(y, alive){
    var until = Date.now() + 3000;
    function stop(){ until = 0; }
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    window.addEventListener('wheel', stop, { once: true, passive: true });
    (function look(){
      if(!alive() || !until){ return; }
      if(document.documentElement.scrollHeight - window.innerHeight >= y || Date.now() > until){ window.scrollTo(0, y); return; }
      setTimeout(look, 50);
    })();
  }
  function render(){
    var name = location.hash.slice(1);
    if(name === 'apps'){ name = 'homelab'; try{ history.replaceState(history.state, '', '#homelab'); }catch(e){} }   /* its old address */
    if(!PAGES[name]){ name = 'home'; try{ history.replaceState(history.state, '', '#home'); }catch(e){} }
    var moving = !!state.route && state.route !== name;
    if(moving){ heights[state.at] = window.pageYOffset; }
    var y = place(name), here = state.route === name ? window.pageYOffset : 0;
    if(marked()){ unmark(); }   /* reloaded with a sheet open: its step is left over */
    if(state.toTop || FILL[name] || SNUG[name]){ y = 0; } else if(here > 8){ y = here; }   /* a redraw after a press keeps his place */
    if(state.leave){ try{ state.leave(); }catch(e){} state.leave = null; }
    dropOld();
    closeSheet();
    if(moving){ dayState.picked = {}; closeDock(); }   /* picked slots stay behind with their page */
    toast('');
    if(KEPT[name]){ ask.draw($('view'), function(again){ drawPage(name, y, again); }); }
    else{ ask.plain(); drawPage(name, y); }
  }
  /* again: the same page from newer answers, so nothing moves and a toast stays */
  function drawPage(name, y, again){
    if(again){
      if(state.leave){ try{ state.leave(); }catch(e){} state.leave = null; }
      dropOld();
    } else { failedRead = false; }
    var p = PAGES[name], mine = ++state.run;
    var moved = state.route !== name;   /* a new tab, not a redraw after a press */
    state.route = name;
    state.shownAt = Date.now();
    document.body.classList.toggle('scratch-open', name === 'scratch');
    $('title').textContent = typeof p.title === 'function' ? p.title() : p.title;
    $('back').hidden = !p.back;
    $('reload').hidden = !!SNUG[name];   /* a chat keeps itself up to date, and a reload in the middle of one only looks like it would */
    $('paused').hidden = !state.paused || name === 'switches';   /* that page says so itself, and its name needs the room */
    $('back').onclick = goBack;
    Array.prototype.forEach.call($('tabs').children, function(t){
      if(t.dataset.id === p.tab){ t.setAttribute('aria-current', 'page'); } else { t.removeAttribute('aria-current'); }
    });
    var view = $('view');
    /* a redraw of the page he is on (a slot filled, a switch flipped) keeps his place: see holdPlace */
    var old = !moved && !state.toTop && name !== 'home' && window.scrollY > 0 ? view.firstElementChild : null;
    state.toTop = false;
    if(!old){ view.textContent = ''; }
    view.className = 'page' + (FILL[name] ? ' full' : '') + (SNUG[name] ? ' snug' : '');
    /* on a wide screen (600px and up, like the open Duo) these pages lay their cards out in two columns: phone.css */
    var root = add(view, el('div', 'stack pg-' + name + (COLS[name] ? ' cols' : ''))).lastChild;
    if(moved && window.Motion){ window.Motion.arrive(root); }   /* skeleton handoff: cards rise in as they load (motion.css) */
    if(old){ holdPlace(old, root); } else if(!again){ window.scrollTo(0, 0); }
    function alive(){ return mine === state.run && root.isConnected; }
    p.render(root, alive);
    if(y && !old && !again){ returnTo(y, alive); }   /* when the old page is held, his place never moved */
  }
  /* The page as it was stays on screen, not tappable, until the new one has its numbers. Emptying it first made the
     page too short to stay scrolled, so every press on a long page threw him back to the top. */
  var dropOld = function(){};
  function holdPlace(old, root){
    var timer = 0, since = Date.now();
    old.inert = true;
    root.style.left = old.offsetLeft + 'px'; root.style.width = old.offsetWidth + 'px';   /* laid out at its real width, so a row of chips can scroll to its place */
    root.classList.add('loading-behind');
    dropOld = function(){ clearTimeout(timer); dropOld = function(){}; old.remove(); root.classList.remove('loading-behind'); root.style.left = root.style.width = ''; };
    (function look(){
      if((root.children.length && !root.querySelector('.skeleton')) || Date.now() - since > 8000){ dropOld(); return; }
      timer = setTimeout(look, 40);
    })();
  }
  function renderTop(){ state.toTop = true; render(); }
  window.addEventListener('hashchange', function(){ if(skipHash){ skipHash = false; return; } render(); });

  /* Reload: a home screen app has no pull-down to reload. The app opens from the files kept on the phone, so this first
     gets the newest of every file (Offline.newest), then reloads on the same tab. With no signal the page stays.
     The login stays, as it does on any reload. */
  function reloadApp(e){
    var b = e && e.nodeType === 1 ? e : (e && e.currentTarget) || $('reload');   /* button() hands over the button itself */
    if(b.dataset.held){ delete b.dataset.held; return; }   /* a hold showed the edges instead */
    b.disabled = true;
    b.classList.add('spinning');
    toast('Getting the latest version…');
    window.Offline.newest(window.PanelCache.files()).then(function(ok){
      if(!ok){
        b.disabled = false;
        b.classList.remove('spinning');
        toast('Could not get the latest version. Try again when you have signal.', true);
        return;
      }
      /* an open workbook comes back open after the reload */
      var wb = document.querySelector('.wb-full');
      if(wb && wb.dataset.book){ try{ sessionStorage.setItem('reopenWorkbook', wb.dataset.book); }catch(x){} }
      if(state.leave){ try{ state.leave(); }catch(x){} state.leave = null; }   /* a page with work open saves it first */
      location.reload();
    });
  }
  $('reload').appendChild(icon('reload'));
  $('reload').addEventListener('click', reloadApp);
  /* a workbook, half a sentence, a sheet or picked slots: not the moment to draw the page again */
  function inTheMiddle(){
    return $('app').hidden || !!sheetOpen || !!dock || !!SNUG[state.route] || !!document.querySelector('.wb-full,.nb-full') || Steady.typing($('view'));
  }
  /* Home, Day, Money and the like stay live by themselves (panel-cache.js). Now does it in pulse.js; the rest are places
     he works in, so they are left as they are. */
  ask.keepLive(function(){ return /^(home|news|day|money|tailnet|more)$/.test(state.route) && !inTheMiddle(); }, function(){ loadHome().catch(function(){}); });
  /* Back on the phone after a while: show fresh numbers, unless he is typing or in the middle of something */
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState !== 'visible' || inTheMiddle() || KEPT[state.route]){ return; }   /* those keep themselves live, below */
    if(Date.now() - state.shownAt < 60000 || /^(cards|idea|study|notes|scratch|internships|coach)$/.test(state.route)){ return; }
    loadHome().then(function(ok){ if(ok){ render(); } }).catch(function(){});   /* no signal: the bar says so and the page stays */
  });
  /* The bot answers again: draw the page again if something on it had not loaded, unless he is in the middle of something.
     A chat asks again by itself. */
  window.addEventListener('steady:back', function(){
    if(!$('app').hidden){ loadHome().catch(function(){}); }   /* paused may have changed meanwhile */
    if(!failedRead || inTheMiddle()){ return; }
    render();
  });

  /* The changes he made with no signal have gone out: show what the bot has now */
  window.addEventListener('offline:sent', function(e){
    if($('app').hidden){ return; }
    if(e.detail.sent){ toast('Sent ' + plural(e.detail.sent, 'change') + ' you made with no signal.'); }
    if(!/^(home|day|now)$/.test(state.route) || sheetOpen || dock || Steady.typing($('view'))){ return; }
    var says = $('toast').textContent;
    render();
    if(e.detail.sent){ toast(says); }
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
  function setPaused(on){ state.paused = !!on; $('paused').hidden = !on || state.route === 'switches'; }

  /* =====================================================================
     Home: the day at a glance, on one screen (Amil, Dec 17: "make the home tab all fit on the phone screen with no
     scrolling needed to get any info"). Top to bottom (Dec 24): what needs him, the next thing due, the tracker
     now with its Fill button, the to-dos, the newsletter's headlines, three tiles (money, internships, the workbook to go on
     with) and, right over the tabs where his thumb is, a bar for the chat, his drafts and a new idea. What the
     assistant is doing sits beside the date in the title bar and opens the full Now view. fit() takes to-do rows, then
     the tiles' small lines, the tiles, then the headlines off until nothing scrolls, so a smaller phone still sees every other part.
     ===================================================================== */
  var newsState = { items: [], at: 0, day: '' };
  function dateTitle(){ return new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }
  page('home', dateTitle, 'home', function(root, alive){
    var needBox = add(root, el('div', 'hm-need')).lastChild;
    needBox.setAttribute('role', 'group'); needBox.setAttribute('aria-label', 'Needs you');
    var needSays = add(needBox, el('p', 'meta', 'Checking what needs you…')).lastChild, needAsked = 4;
    var dueBox = add(root, el('div', 'hm-due')).lastChild, dayBox = add(root, el('div', 'stack hm-day')).lastChild;
    var newsBox = add(root, el('div', 'hm-news')).lastChild, tiles = add(root, el('div', 'hm-tiles')).lastChild;
    /* each part holds its place until its answer comes, so nothing jumps under his thumb */
    skeleton(dueBox); skeleton(newsBox); skeleton(dayBox, 2);
    var waitingTiles = skeleton(tiles, 3);
    var bar = add(root, el('div', 'hm-bar')).lastChild, mailCount = null;
    (function(){
      var say = el('button', 'hm-say'), mail = el('button', 'hm-round'), idea = el('button', 'hm-round');
      say.type = mail.type = idea.type = 'button';
      add(say, icon('chat'), add(el('span', '', 'Message'), el('span', 'hm-wide', ' your assistant')));
      say.setAttribute('aria-label', 'Message your assistant');
      say.addEventListener('click', writeNow);
      mail.setAttribute('aria-label', 'Mail'); add(mail, icon('mail'), el('small', '', 'Mail'));
      mail.addEventListener('click', function(){ go('mail'); });
      idea.setAttribute('aria-label', 'New idea'); add(idea, icon('idea'), el('small', '', 'Idea'));
      idea.addEventListener('click', function(){ go('idea'); });
      add(bar, say, mail, idea);
      mailCount = function(n){
        mail.setAttribute('aria-label', n ? 'Mail, ' + n + ' waiting' : 'Mail');
      };
    })();
    /* what the assistant is doing, beside the date, only on this page */
    var live = el('button', 'hm-live');
    live.type = 'button'; live.hidden = true;
    live.addEventListener('click', function(){ go('now'); });
    document.querySelector('.top').insertBefore(live, $('reload'));

    /* ---------- what needs him: one tap to each thing, nothing when all is done ---------- */
    function need(order, text, onTap, tone, spoken){
      var old = needBox.querySelector('[data-order="' + order + '"]');
      if(old){ old.remove(); }
      if(text){
        var b = el('button', 'hm-chip' + (tone ? ' ' + tone : ''), text);
        b.type = 'button'; b.dataset.order = order;
        if(spoken){ b.setAttribute('aria-label', spoken); }
        b.addEventListener('click', onTap);
        needBox.insertBefore(b, Array.prototype.filter.call(needBox.querySelectorAll('.hm-chip'), function(x){ return +x.dataset.order > order; })[0] || needSays);
      }
      saysNow();
    }
    var needMissed = false;
    function needDone(ok){ needAsked--; if(!ok){ needMissed = true; } saysNow(); }
    function saysNow(){
      needSays.hidden = !!needBox.querySelector('.hm-chip');
      needSays.textContent = needAsked > 0 ? 'Checking what needs you…' : needMissed ? 'Some of this could not be read just now.' : 'Nothing needs you right now.';
    }
    if(state.paused){ need(0, 'Paused', function(){ go('switches'); }, 'bad'); }
    var today = null, todoMost = 5, timers = [], adding = null, filling = false;   /* adding: the Home to-do box while it is open */
    state.leave = function(){
      timers.forEach(function(t){ clearInterval(t); });
      live.remove();
      if(filling){ dayState.picked = {}; }   /* a slot picked here is not still picked on Day */
    };
    function every(f, ms){ var t = setInterval(function(){ if(!alive()){ clearInterval(t); return; } f(); }, ms); timers.push(t); }

    /* fit: fewer to-dos first (down to 2), then the tiles, the headlines, and the last to-dos. */
    function over(){ return document.documentElement.scrollHeight > window.innerHeight + 1; }
    function fit(){
      if(!alive() || document.body.classList.contains('docked')){ return; }
      tiles.hidden = newsBox.hidden = false;
      root.classList.remove('slim');
      var rows = today && !adding;   /* while he types a to-do, only the other parts go, never the box he is typing in */
      if(rows && todoMost < 5){ drawTodos(5); }   /* start from the most each time, then take off what does not fit */
      while(over() && rows && todoMost > 2 && drawTodos(todoMost - 1)){}
      if(over()){ root.classList.add('slim'); }   /* the tiles' second lines and the extra deadlines */
      if(over()){ tiles.hidden = true; }
      if(over()){ newsBox.hidden = true; }
      while(over() && rows && todoMost > 1 && drawTodos(todoMost - 1)){}
    }
    function refit(){ requestAnimationFrame(fit); }
    window.addEventListener('resize', refit);
    var signal = document.querySelector('.steady-bar'), barMoved = new MutationObserver(refit);   /* the No signal bar takes a row */
    if(signal){ barMoved.observe(signal, { attributes: true, attributeFilter: ['hidden'] }); }
    var left = state.leave;
    state.leave = function(){ window.removeEventListener('resize', refit); barMoved.disconnect(); left(); };

    /* ---------- the next thing due, from the Now view's own numbers ---------- */
    ask('/panel/pulse').then(function(r){
      if(!alive()){ return; }
      dueBox.textContent = '';
      needDone(r.status === 200);
      if(r.status !== 200){ fit(); return; }
      var d = r.body, skew = Date.parse(d.now) - Date.now(), now = function(){ return new Date(Date.now() + (isNaN(skew) ? 0 : skew)); };
      var open = (d.deadlines && Array.isArray(d.deadlines.items) ? d.deadlines.items : []).filter(function(x){ return !x.done; });
      var items = open.filter(function(x){ return new Date(x.due) > now(); });
      /* what is past due and not checked off stays in sight until it is */
      function late(){
        var n = open.filter(function(x){ return new Date(x.due) <= now(); }).length;
        need(0.5, n ? n + ' overdue' : '', function(){ go('now'); }, 'bad');
      }
      late(); every(late, 30000);
      var tests = (Array.isArray(d.tests) ? d.tests : []).map(function(t){ return { title: t.class + ' ' + t.title, due: t.date + 'T' + (t.time || '00:00') + ':00', course: t.final ? 'Final' : 'Test', test: true }; })
        .filter(function(t){ return new Date(t.due) > now(); });
      var coming = items.concat(tests).sort(function(a, b){ return new Date(a.due) - new Date(b.due); }), next = coming[0];
      var doing = d.doing || {}, busy = (doing.jobs || []).some(function(j){ return j.status === 'running'; }) || (doing.long_jobs || []).length > 0;
      var hb = doing.heartbeat || {};
      live.hidden = !!doing.paused;   /* the bar already says Paused */
      live.textContent = '';
      add(live, el('i', busy ? 'on' : ''), el('span', '', busy ? 'Working' : hb.snoozed_until ? 'Snoozed' : 'Idle'));
      live.setAttribute('aria-label', 'The assistant is ' + (busy ? 'working' : hb.snoozed_until ? 'snoozed' : 'idle') + '. Open Now.');
      if(next){
        var b = tapCard(dueBox, function(){ go('now'); }), line = add(b, el('div', 'hm-due-line')).lastChild;
        var count = el('b', 'hm-count'), what = add(el('div', 'hm-due-what'), el('p', 'label', 'Next due'), el('div', 'hm-due-title', next.title), el('p', 'meta', next.course + ' · ' + dueText(new Date(next.due))));
        add(line, count, what);
        var paint = function(){
          var ms = new Date(next.due) - now(), h = Math.floor(ms / 3600000), m = Math.max(0, Math.floor(ms / 60000) % 60);
          count.textContent = ms <= 0 ? 'Now' : h >= 48 ? Math.round(h / 24) + 'd' : h ? h + 'h ' + m + 'm' : m + 'm';
          /* a test asks for more notice, as in the Now view */
          count.className = 'hm-count' + (ms < (next.test ? 24 : 6) * 3600000 ? ' bad' : ms < (next.test ? 72 : 24) * 3600000 ? ' warn' : '');
        };
        paint(); every(paint, 30000);
        /* with room to spare (the open Duo) the two after it are here too; fit() takes them off first */
        coming.slice(1, 3).forEach(function(x){
          add(b, add(el('div', 'hm-due-more'), el('span', '', x.title), el('span', 'meta', dueText(new Date(x.due)))));
        });
      } else {
        add(tapCard(dueBox, function(){ go('now'); }), el('p', 'label', 'Next due'), el('div', 'hm-due-title', 'Nothing coming up'));
      }
      fit();
    }).catch(function(){ if(alive()){ dueBox.textContent = ''; needDone(false); fit(); } });
    function dueText(at){
      var t = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), n = new Date();
      var days = Math.round((new Date(at.toDateString()) - new Date(n.toDateString())) / 86400000);
      return (days === 0 ? 'today' : days === 1 ? 'tomorrow' : at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })) + ' ' + t;
    }

    /* ---------- the newsletter: headlines in a box, under what he has to do; a tap opens the reading page ---------- */
    ask('/panel/newsletter').then(function(r){
      if(!alive()){ return; }
      newsBox.textContent = '';
      if(r.status !== 200 || !r.body.on){ fit(); return; }
      if(!(r.body.items || []).length){
        /* Amil, Dec 17: "where is the news thing?" Until the first morning report brings headlines, the box still
           shows, so he knows where they will be. */
        var w = add(add(newsBox, el('section', 'card hm-news-card hm-news-wait')).lastChild, el('div', 'card-body')).lastChild;
        add(w, add(el('div', 'hm-news-head'), el('span', 'label accent', 'Newsletter')), el('div', 'hm-news-title', 'First headlines come with your next morning report.'));
        fit();
        return;
      }
      newsState.items = r.body.items; newsState.day = r.body.day;
      var at = 0, b = tapCard(newsBox, function(){ newsState.at = at; go('news'); }, 'hm-news-card');
      var dots = el('span', 'hm-dots'), strip = el('div', 'hm-news-strip');
      add(b, add(el('div', 'hm-news-head'), el('span', 'label accent', 'Newsletter'), dots, icon('chev', 'chev')), strip);
      newsState.items.forEach(function(it){ dots.appendChild(el('i')); strip.appendChild(el('div', 'hm-news-title', it.title)); });
      function mark(i){
        at = i;
        Array.prototype.forEach.call(dots.children, function(dot, j){ dot.className = j === i ? 'on' : ''; });
      }
      /* the headlines are a row he can swipe (Amil, Dec 20). They stay where he left them: a line that moves by itself
         under his thumb opens the wrong story. */
      strip.addEventListener('scroll', function(){ mark(Math.max(0, Math.min(newsState.items.length - 1, Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth))))); });
      mark(0);
      fit();
    }).catch(function(){ if(alive()){ newsBox.textContent = ''; fit(); } });

    /* ---------- the tracker now and the to-dos ---------- */
    function drawTodos(most){
      todoMost = most;
      dayBox.textContent = '';
      var t = today;
      if(t.can_fill && Array.isArray(t.slots) && t.now_slot >= 0 && t.slots[t.now_slot]){
        var s = t.slots[t.now_slot];
        /* the row opens Day; Fill docks the same picker as Day for this half hour, without leaving Home */
        var box = add(dayBox, el('section', 'card hm-slim')).lastChild, b = el('button', 'hm-track'), f = el('button', 'btn hm-fill' + (s.value ? '' : ' main'), s.value ? 'Change' : 'Fill');
        b.type = f.type = 'button';
        add(b, el('span', 'label', 'Tracker · ' + s.time),
          el('span', 'hm-now', s.value ? s.value + (keyName(t, s.value) ? ' · ' + keyName(t, s.value) : '') : 'Nothing yet'));
        b.addEventListener('click', function(){ toDay('now'); });
        f.setAttribute('aria-label', (s.value ? 'Change ' : 'Fill ') + s.time + ' in the tracker');
        f.addEventListener('click', function(){
          filling = true;
          dayState.picked = {}; dayState.picked[t.now_slot] = true;
          picker(t);
        });
        add(box, b, f);
      }
      if(Array.isArray(t.todos)){
        var open = t.todos.filter(function(i){ return i.open; });
        var c = card(dayBox, 'To-dos · ' + (open.length ? open.length + ' open' : 'all done'), open.length > most ? (open.length - most) + ' more' : 'All', function(){ toDay('todos'); });
        c.parentNode.querySelector('.more').setAttribute('aria-label', 'All to-dos');
        c.parentNode.classList.add('hm-todos');
        /* Amil, Dec 17: "let me add todo items there in the homepage just have a small + button". It adds to today's
           row through the same todo_add button as the Day page. */
        var head = c.parentNode.querySelector('.card-head'), plus = el('button', 'hm-plus', '+');
        plus.type = 'button'; plus.setAttribute('aria-label', adding ? 'Close the new to-do box' : 'Add a to-do');
        plus.setAttribute('aria-expanded', adding ? 'true' : 'false');
        plus.addEventListener('click', function(){ openAdd(!adding); });
        head.insertBefore(plus, head.querySelector('.more'));
        if(adding){ addBox(c, t); }
        if(!open.length && !adding){ c.appendChild(el('p', 'empty', t.todos.length ? 'All done.' : 'Nothing on the list.')); }
        var list = add(c, el('ul', 'list')).lastChild;
        open.slice(0, most).forEach(function(item){ todoRow(list, t, item, refresh); });
      }
      return true;
    }
    /* Day opens at what he tapped: the first gap with every gap picked, the to-dos, or the half hour it is now */
    function toDay(what){ filling = false; dayState.want = what; dayState.day = ''; dayState.scrolled = ''; go('day'); }
    function openAdd(on){
      adding = on ? { text: adding ? adding.text : '' } : null;
      drawTodos(todoMost);
      if(on){ while(over() && todoMost > 1 && drawTodos(todoMost - 1)){} }   /* room for the box, still one screen */
      fit();
      if(on && over() && todoMost > 0){ drawTodos(0); }   /* a small phone on a busy day: the box alone, "+ n more" */
      var input = dayBox.querySelector('.hm-add .input');
      if(input){ input.focus(); }
    }
    function addBox(c, t){
      var form = add(c, el('form', 'inline-add hm-add')).lastChild, input = el('input', 'input'), btn = el('button', 'btn main', 'Add');
      input.type = 'text'; input.placeholder = 'New to-do for today'; input.maxLength = 120; input.enterKeyHint = 'done';
      input.setAttribute('aria-label', 'New to-do for today');
      Steady.draft(input, 'todo'); adding.text = input.value;
      input.addEventListener('input', function(){ if(adding){ adding.text = input.value; } });
      input.addEventListener('keydown', function(e){ if(e.key === 'Escape'){ openAdd(false); } });
      btn.type = 'submit';
      add(form, input, btn);
      form.addEventListener('submit', function(e){
        e.preventDefault();
        var text = input.value.trim();
        if(!text){ input.focus(); return; }
        if(text.indexOf(',') >= 0){ toast('One item at a time, with no commas in it.', true); return; }
        press('todo_add', { day: t.day, item: text }, btn).then(function(r){
          if(r.status === 200 && !r.body.ok){ toast(r.body.why, true); return; }
          if(r.status === 200){ Steady.sent('todo'); input.value = ''; if(adding){ adding.text = ''; } }
          if(r.status !== 200 || !alive()){ return; }
          adding = null;
          return refresh();
        }).catch(function(){});
      });
    }
    /* only the tracker and to-dos are read again after a tap here, so the rest of Home stays still */
    function refresh(){
      return ask('/panel/today').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200){ if(!today){ dayBox.textContent = ''; } return; }
        today = r.body;
        drawTodos(5);
        fit();
        if(!Array.isArray(today.slots)){ return; }
        var gaps = today.can_fill ? today.slots.slice(0, Math.max(0, today.now_slot)).filter(function(x){ return !x.value; }).length : 0;
        need(2, gaps ? hours(gaps / 2) + ' to log' : '', function(){ toDay('gaps'); }, '', hours(gaps / 2) + ' of the tracker not logged yet');
        return true;
      });
    }
    refresh().then(needDone, function(e){ if(alive()){ failed(dayBox, e); needDone(false); } });

    /* ---------- tiles, in a fixed order whatever answers first ---------- */
    function tile(order, label, big, sub, onTap, tone, subTone){
      waitingTiles[order].remove();
      if(!label){ fit(); return; }
      var b = el('button', 'hm-tile' + (tone ? ' ' + tone : ''));
      b.type = 'button'; b.dataset.order = order;
      b.addEventListener('click', onTap);
      add(b, el('span', 'label', label), el('b', '', big), el('small', subTone || '', sub || ''));
      /* after the lower ones that are already there, before the higher ones and the places still waiting */
      var before = Array.prototype.filter.call(tiles.children, function(x){ return x.dataset.order ? +x.dataset.order > order : waitingTiles.indexOf(x) > order; })[0];
      tiles.insertBefore(b, before || null);
      fit();
    }
    ask('/panel/budget').then(function(r){
      if(!alive()){ return; }
      if(!moneyOn(r)){ tile(0); return; }
      var d = r.body;
      var left = d.total - d.spent, ahead = paceOf(d);
      /* two different amounts: what is in the account, and what is left of the budget */
      tile(0, 'Balance', d.now ? money(d.now.cents, Math.abs(d.now.cents) >= 100000) : '–',
        !d.total ? money(d.spent, true) + ' spent' : left < 0 ? money(-left, true) + ' over budget' : ahead > 0 ? money(ahead, true) + ' over pace' : 'Budget ' + money(left, true) + ' left',
        function(){ go('money'); }, d.now && d.now.cents < 0 ? 'bad' : '', !d.total ? '' : left < 0 ? 'bad' : ahead > 0 ? 'warn' : '');
    }).catch(function(){ if(alive()){ tile(0); } });
    ask('/panel/waiting').then(function(r){
      if(!alive()){ return; }
      if(r.status === 200){
        var n = r.body.waiting.length;
        setBadge('more', n); mailCount(n);   /* on Home the chip is the one that shows it (phone.css) */
        need(1, n ? plural(n, 'email draft') : '', function(){ go('mail'); });
      }
      needDone(r.status === 200);
    }).catch(function(){ if(alive()){ needDone(false); } });
    ask('/panel/internships').then(function(r){
      if(!alive()){ return; }
      needDone(r.status === 200);
      if(r.status !== 200 || !r.body.on){ tile(1); return; }
      var d = r.body, due = (d.due || []).length;
      need(3, due ? plural(due, 'follow-up') : '', function(){ jobState.want = 'due'; go('internships'); }, '', plural(due, 'internship follow-up') + ' due');
      var targets = (d.rows || []).filter(function(x){ return x.tier === 'Target' && x.status === 'Not started' && x.open !== 'closed'; }).length;
      function show(ready){
        tile(1, 'Internships', d.count + ' / ' + d.goal, ready ? ready + ' to review' : targets ? plural(targets, 'target') + ' left' : 'applied', function(){ go('internships'); });
      }
      ask('/panel/apply').then(function(a){ if(alive()){ show(a.status === 200 ? window.Apply.ready(a.body) : 0); } }).catch(function(){ if(alive()){ show(0); } });
    }).catch(function(){ if(alive()){ tile(1); needDone(false); } });
    /* the workbook to go on with: his newest pin, or the last one he opened and has not finished */
    ask('/panel/study').then(function(r){
      if(!alive()){ return; }
      var all = r.status === 200 ? r.body.items || [] : [];
      var book = pinsOf(r.body).concat(all.filter(function(i){ return !i.archived && i.kind !== 'cards' && i.opened && !finished(i); }).sort(newestFirst))[0];
      if(!book){ tile(2); return; }
      tile(2, 'Study', book.kind === 'cards' ? plural(book.count, 'card') : book.total ? book.done + ' / ' + book.total : 'Open', book.title, function(){
        if(book.kind === 'cards'){ state.openSet = book.id; go('cards'); } else { openWorkbook(book.id); }
      });
    }).catch(function(){ if(alive()){ tile(2); } });
  });

  /* The full Now view (pulse.js): every deadline, tests and finals, what the assistant is doing, snooze. From Home's
     "Next due" and Assistant tile. */
  page('now', 'Now', 'home', function(root){
    if(!window.Pulse){ unread(root); return; }
    var stop = window.Pulse.mount(add(root, el('div', 'home-now')).lastChild, { ask: ask, press: press, compact: false, wide: true, noChat: true,
      openTailnet: function(){ go('tailnet'); } });
    state.leave = function(){ if(typeof stop === 'function'){ stop(); } };
  }, 'home');

  /* The newsletter's reading page (Amil, Dec 17: "if i click then you open the page for me to read ... have the page
     it opens be your synopsys with the option for me to open the full page after"). The synopsis his Claude Duet
     assistant wrote, then a button to the source page in a new tab. Only https links come from the bot. */
  page('news', 'Newsletter', 'home', function(root, alive){
    function draw(){
      root.textContent = '';
      var items = newsState.items;
      if(!items.length){ root.appendChild(el('p', 'empty center', 'No newsletter yet today.')); return; }
      var it = items[Math.min(newsState.at, items.length - 1)];
      var c = card(root, 'Newsletter · ' + (newsState.day ? when(newsState.day) + ' · ' : '') + (newsState.at + 1) + ' of ' + items.length);
      add(c, el('h2', 'news-title', it.title));
      (it.synopsis || it.text || '').split(/\n+/).forEach(function(par){ if(par.trim()){ c.appendChild(el('p', 'news-text', par.trim())); } });
      if(it.link && /^https:\/\//.test(it.link)){
        var host = it.link.split('/')[2].replace(/^www\./, '');
        var a = add(c, el('a', 'btn main news-open', 'Open the full page ↗')).lastChild;
        a.href = it.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
        c.appendChild(el('p', 'meta', 'From ' + host + '. Written up by your Claude Duet assistant from the source.'));
      }
      var nav = add(c, el('div', 'btns news-nav')).lastChild;
      if(newsState.at > 0){ button(nav, '‹ Previous', 'quiet', function(){ newsState.at--; draw(); window.scrollTo(0, 0); }); }
      if(newsState.at < items.length - 1){ button(nav, 'Next ›', 'quiet', function(){ newsState.at++; draw(); window.scrollTo(0, 0); }); }
      if(items.length > 1){
        var o = card(root, 'All headlines'), l = add(o, el('ul', 'list')).lastChild;
        items.forEach(function(x, i){
          var b = el('button', 'item');
          b.type = 'button';
          b.addEventListener('click', function(){ newsState.at = i; draw(); window.scrollTo(0, 0); });
          add(l, add(el('li'), add(b, add(el('div', 'item-main'), el('div', 'item-title' + (i === newsState.at ? ' accent' : ''), x.title)), icon('chev', 'chev'))));
        });
      }
    }
    if(newsState.items.length){ draw(); return; }
    skeleton(root, 2);
    ask('/panel/newsletter').then(function(r){
      if(!alive()){ return; }
      if(r.status === 200 && r.body.on){ newsState.items = r.body.items || []; newsState.day = r.body.day; newsState.at = 0; }
      draw();
    }).catch(function(e){ if(alive()){ root.textContent = ''; failed(root, e); } });
  }, 'home');
  /* the money watch is on and its numbers came back: Home's money tile shows only then */
  function moneyOn(r){ return r.status === 200 && !!r.body && !!r.body.on; }
  /* Pinned (Amil, Dec 15): what he pinned from a ⋯ menu in Study, newest pin first like the full panel's Pinned view.
     One card, on Home and first on Study; each row opens the workbook or the cards, and its ⋯ unpins it. */
  function pinsOf(body){
    return (body.items || []).filter(function(i){ return i.pinned && !i.archived; })
      .sort(function(a, b){ return (b.pinned_at || '') < (a.pinned_at || '') ? -1 : 1; });
  }
  function pinnedCard(parent, pins){
    var c = card(parent, 'Pinned · ' + pins.length), l = add(c, el('ul', 'list')).lastChild;
    pins.forEach(function(i){ bookRow(l, i, true); });
    return c.parentNode;
  }
  function linkButton(parent, text, onTap){
    var b = el('button', 'link', text);
    b.type = 'button';
    b.addEventListener('click', onTap);
    parent.appendChild(b);
    return b;
  }
  /* a row of chips, one pressed; each tap calls onPick with its value */
  function chips(parent, options, pressed, onPick, cls){
    var row = add(parent, el('div', 'chips' + (cls ? ' ' + cls : ''))).lastChild;
    options.forEach(function(o){
      var b = button(row, o[1], 'chip', function(){ onPick(o[0], b, row); });
      b.setAttribute('aria-pressed', o[0] === pressed ? 'true' : 'false');
    });
    /* a row wider than the screen opens with the picked one in view */
    requestAnimationFrame(function(){
      var on = row.querySelector('[aria-pressed="true"]');
      if(!on || row.scrollWidth <= row.clientWidth + 1){ return; }
      var a = on.getBoundingClientRect(), z = row.getBoundingClientRect();
      row.scrollLeft += a.left - z.left - (z.width - a.width) / 2;
    });
    return row;
  }
  function press1(row, b){ Array.prototype.forEach.call(row.children, function(x){ x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); }
  function unread(root){ failBlock(root, Steady.state === 'starting' ? 'The bot is starting up. This loads by itself in a minute.' : 'That could not be read just now.'); }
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
  var dayState = { day: '', shown: '', picked: {}, unfolded: {}, scrolled: '', want: '', ends: null };   /* want: what Home sent him for; ends: a run just filled in from its two ends */
  function todoRow(list, t, item, after){
    var li = el('li'), b = el('button', 'todo' + (item.open ? '' : ' done'));
    b.type = 'button';
    b.setAttribute('aria-pressed', item.open ? 'false' : 'true');
    add(b, add(el('span', 'box'), icon('check')), add(el('span', 'item-main'), el('div', 'item-title', item.text), item.unsent ? el('div', 'item-sub unsent', 'Waiting to send') : null));
    b.addEventListener('click', function(){
      /* flip it on the page at once, then let the bot's answer settle it */
      b.classList.toggle('done', item.open);
      b.classList.add('busy');
      press('todo_check', { day: t.day, item: item.text, done: item.open }, b).then(function(r){
        after();   /* a redraw clears the toast, so it comes first */
        if(r.status === 200 && !r.body.ok){ toast(r.body.why, true); return; }
        if(r.status !== 200 || !item.open){ return; }
        toast('Ticked off ' + (item.text.length > 40 ? item.text.slice(0, 39) + '…' : item.text), false, { label: 'Undo', run: function(u){
          press('todo_check', { day: t.day, item: item.text, done: false }, u).then(function(x){
            if(/^(day|home)$/.test(state.route)){ render(); }
            if(x.status === 200){ toast(x.body.ok ? 'Back on the list.' : x.body.why, !x.body.ok); }
          }).catch(function(){});
        } });
      }).catch(function(){ after(); });
    });
    add(list, add(li, b));
  }
  page('day', function(){ return 'Day'; }, 'day', function(root, alive){
    skeleton(root, 3);
    ask('/panel/today' + (dayState.day ? '?day=' + dayState.day : '')).then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ unread(root); dayState.day = ''; return; }
      var t = r.body;
      if(t.day !== dayState.shown){ dayState.picked = {}; }
      dayState.shown = t.day;
      dayState.day = t.now_slot >= 0 ? '' : t.day;   /* today is asked for without a date, the same question Home asks */
      $('title').textContent = t.name;
      var bar = add(root, el('div', 'day-bar')).lastChild;
      if(t.days.length > 1){ chips(bar, t.days.map(function(d){ return [d.day, d.name]; }), t.day, function(v, b, row){ press1(row, b); dayState.day = v; dayState.picked = {}; dayState.want = ''; closeDock(); render(); }); }
      var want = dayState.want; dayState.want = '';
      if(want){ dayState.scrolled = t.day; dayState.picked = {}; }
      var list = todos(root, t);
      var rows = t.can_fill ? tracker(root, t, alive, want === 'now') : null;
      dayJumps(bar, t, list, rows, alive);
      if(want === 'gaps' && rows){ setTimeout(function(){ if(alive()){ pickGaps(t, rows); } }, 60); }
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  });
  /* The half hours that went by with nothing in them. A day before today is all past. */
  function gapsOf(t){
    if(!Array.isArray(t.slots)){ return []; }
    var today = t.days.filter(function(d){ return d.name === 'Today'; })[0];
    var end = t.now_slot >= 0 ? t.now_slot : today && t.day < today.day ? t.slots.length : 0;
    return t.slots.map(function(s, n){ return n; }).filter(function(n){ return n < end && !t.slots[n].value; });
  }
  function showRow(b, calm){ b.scrollIntoView({ block: 'start', behavior: calm || still() ? 'auto' : 'smooth' }); }
  function pickGaps(t, rows){
    var gaps = gapsOf(t);
    if(!gaps.length){ return; }
    dayState.picked = {}; dayState.ends = null;
    gaps.forEach(function(n){ dayState.picked[n] = true; });
    paintPicks(rows);
    picker(t, rows);
    showRow(rows[gaps[0]]);
  }
  function paintPicks(rows){ rows.forEach(function(b, n){ if(dayState.picked[n] && rows.open){ rows.open(n); } b.setAttribute('aria-pressed', dayState.picked[n] ? 'true' : 'false'); }); }
  /* Beside the day chips, always in reach: the to-dos (the page opens past them, at the time it is), the gaps, and now */
  function dayJumps(bar, t, list, rows, alive){
    var open = Array.isArray(t.todos) ? t.todos.filter(function(i){ return i.open; }).length : 0, gaps = gapsOf(t);
    var row = el('div', 'day-jumps');
    function jump(text, count, cls, onTap){
      var b = add(row, el('button', 'day-jump ' + cls, text)).lastChild;
      b.type = 'button';
      if(count){ add(b, el('b', '', count)); }
      b.addEventListener('click', onTap);
    }
    if(rows){ jump('To-dos', open ? open + ' open' : 'all done', 'to-todos', function(){ window.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }); }); }
    if(rows && gaps.length){ jump(gaps.length === 1 ? 'Gap' : 'Gaps', String(gaps.length), '', function(){ pickGaps(t, rows); }); }
    if(rows && t.now_slot >= 0){ jump('Now', '', '', function(){ showRow(rows.at(Math.max(0, t.now_slot - 3))); }); }
    if(row.children.length){ bar.appendChild(row); }
  }
  function hours(n){ return (Math.round(n * 100) / 100) + 'h'; }
  /* One line of totals. A split half hour (5/8) is shared out evenly. */
  function totals(t){
    var sum = {}, order = [];
    t.slots.forEach(function(s){
      var parts = String(s.value || '').split('/').map(function(x){ return x.trim(); }).filter(Boolean);
      parts.forEach(function(p){ if(!(p in sum)){ sum[p] = 0; order.push(p); } sum[p] += 0.5 / parts.length; });
    });
    var out = order.sort(function(a, b){ return sum[b] - sum[a]; }).map(function(p){ return (keyName(t, p) || p) + ' ' + hours(sum[p]); });
    var gaps = gapsOf(t).length;
    if(gaps){ out.push(hours(gaps / 2) + ' not logged'); }
    return out.join(' · ');
  }
  function todos(root, t){
    var c = card(root, 'To-dos');
    if(!Array.isArray(t.todos)){ c.appendChild(el('p', 'empty', 'The to-do list could not be read just now.')); return; }
    if(!t.todos.length){ c.appendChild(el('p', 'empty', 'Nothing on the list.')); }
    var list = add(c, el('ul', 'list')).lastChild;
    t.todos.filter(function(i){ return i.open; }).concat(t.todos.filter(function(i){ return !i.open; }))
      .forEach(function(item){ todoRow(list, t, item, render); });
    var form = add(c, el('form', 'inline-add')).lastChild, input = el('input', 'input'), addBtn = el('button', 'btn main', 'Add');
    input.type = 'text'; input.placeholder = 'Add a to-do'; input.maxLength = 120; input.enterKeyHint = 'done';
    input.setAttribute('aria-label', 'Add a to-do');
    addBtn.type = 'submit';
    Steady.draft(input, 'todo');
    add(form, input, addBtn);
    form.addEventListener('submit', function(e){
      e.preventDefault();
      var text = input.value.trim();
      if(!text){ input.focus(); return; }
      if(text.indexOf(',') >= 0){ toast('One item at a time, with no commas in it.', true); return; }
      press('todo_add', { day: t.day, item: text }, addBtn).then(function(r){
        if(r.status === 200 && !r.body.ok){ toast(r.body.why, true); return; }
        if(r.status === 200){ Steady.sent('todo'); input.value = ''; render(); }
      }).catch(function(){});
    });
  }
  function tracker(root, t, alive, atOnce){
    var c = el('section', 'card');
    add(c, add(el('div', 'card-head'), el('h3', '', 'Tracker')));
    root.appendChild(c);
    if(!Array.isArray(t.slots)){ add(c, add(el('div', 'card-body'), el('p', 'empty', 'The tracker row could not be read just now.'))); return null; }
    var sums = totals(t);
    if(sums){ c.appendChild(el('p', 'meta day-sums', sums)); }
    var list = add(c, el('ul', 'slots')).lastChild, missed = gapsOf(t);
    var buttons = [];
    t.slots.forEach(function(s, n){
      var b = el('button', 'slot' + (n === t.now_slot ? ' now' : '') + (/:00/.test(s.time) ? ' hour' : '') + (missed.indexOf(n) >= 0 ? ' missed' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', dayState.picked[n] ? 'true' : 'false');
      b.setAttribute('aria-label', s.time + ', ' + (s.value || (missed.indexOf(n) >= 0 ? 'not logged' : 'empty')) + (s.note ? ', note: ' + s.note : ''));
      add(b, el('span', 't', s.time), el('span', 'v' + (s.value ? '' : ' none'), s.value || '·'), el('span', 'n' + (s.unsent ? ' unsent' : ''), s.unsent ? 'Waiting to send' : s.note || (s.value ? keyName(t, s.value) : n === t.now_slot ? 'Now, tap to fill' : missed.indexOf(n) >= 0 ? 'Not logged' : '')));
      b.addEventListener('click', function(){
        /* the first tap and the last one are enough for a run of time; after that each tap adds or takes one */
        var was = chosen();
        dayState.ends = null;
        if(dayState.picked[n]){ delete dayState.picked[n]; }
        else {
          if(was.length === 1 && Math.abs(was[0] - n) > 1){ dayState.ends = [was[0], n]; for(var i = Math.min(was[0], n); i < Math.max(was[0], n); i++){ dayState.picked[i] = true; } }
          dayState.picked[n] = true;
        }
        paintPicks(buttons);
        picker(t, buttons);
        /* the picker must not cover the slot just picked */
        var under = dock && dayState.picked[n] ? b.getBoundingClientRect().bottom - dock.el.getBoundingClientRect().top + 12 : 0;
        if(under > 0){ window.scrollBy({ top: under, behavior: 'smooth' }); }
      });
      buttons.push(b);
      add(list, add(el('li'), b));
    });
    /* A run of the same thing (a night of sleep, the empty rest of the day) is one row that opens on a tap */
    var folds = [];
    runsOf(t, missed).forEach(function(r){
      var s = t.slots[r[0]], name = s.value ? keyName(t, s.value) : t.now_slot >= 0 ? 'Rest of the day' : 'Nothing yet', key = t.day + ' ' + s.time + ' ' + s.value;
      if(dayState.unfolded[key]){ return; }
      var b = el('button', 'slot run'), li = el('li'), long = hours((r[1] - r[0] + 1) / 2), text = spanText(t, r[0], r[1]);
      b.type = 'button'; b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-label', text + ', ' + (name || s.value) + ', ' + long + '. Show each half hour');
      add(b, el('span', 't', text), el('span', 'v' + (s.value ? '' : ' none'), s.value || '·'), add(el('span', 'n', (name ? name + ' · ' : '') + long), icon('chev', 'chev')));
      add(li, b);
      list.insertBefore(li, buttons[r[0]].parentNode);
      function hide(on){ for(var i = r[0]; i <= r[1]; i++){ buttons[i].parentNode.hidden = on; } }
      function open(){ dayState.unfolded[key] = true; hide(false); li.remove(); folds.splice(folds.indexOf(f), 1); }
      var f = { a: r[0], z: r[1], row: b, open: open };
      hide(true); folds.push(f);
      b.addEventListener('click', function(){ open(); buttons[r[0]].focus({ preventScroll: true }); });
    });
    function foldAt(n){ return folds.filter(function(f){ return n >= f.a && n <= f.z; })[0]; }
    buttons.open = function(n){ var f = foldAt(n); if(f){ f.open(); } };
    buttons.at = function(n){ var f = foldAt(n); return f ? f.row : buttons[n]; };   /* what is on screen for a half hour */
    chosen().forEach(buttons.open);
    /* open on the current half hour the first time today's row is shown */
    if(t.now_slot >= 0 && (atOnce || dayState.scrolled !== t.day) && buttons[t.now_slot]){
      dayState.scrolled = t.day;
      setTimeout(function(){ if(alive()){ showRow(buttons.at(Math.max(0, t.now_slot - 3))); } }, 60);
    }
    if(Object.keys(dayState.picked).length){ picker(t, buttons); }
    return buttons;
  }
  /* Three or more half hours in a row that hold the same thing, with no note, not the current one, and not a gap to fill */
  function runsOf(t, missed){
    var out = [], from = 0;
    function plain(n){ var s = t.slots[n]; return !s.note && !s.unsent && n !== t.now_slot && missed.indexOf(n) < 0 && (s.value || n > t.now_slot + 2); }
    for(var n = 1; n <= t.slots.length; n++){
      if(n < t.slots.length && plain(n) && plain(from) && t.slots[n].value === t.slots[from].value){ continue; }
      if(plain(from) && n - from >= 3){ out.push([from, n - 1]); }
      from = n;
    }
    return out;
  }
  /* "7:00 to 9:00 AM", up to the end of the last half hour */
  function spanText(t, a, z){
    function at(n){ return n < t.slots.length ? t.slots[n].time : '12:00 AM'; }
    var from = at(a), to = at(z + 1);
    return a === z ? from : (from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from) + ' to ' + to;
  }
  function chosen(){ return Object.keys(dayState.picked).map(Number).sort(function(a, b){ return a - b; }); }
  /* The picker docks above the tabs without covering the list, so more slots can be picked while it is open */
  var dock = null;
  function closeDock(){ if(dock){ dock.el.remove(); dock = null; unmark(); } document.body.classList.remove('docked'); }
  function dropPicks(){
    dayState.picked = {}; dayState.ends = null;
    Array.prototype.forEach.call(document.querySelectorAll('.slot[aria-pressed="true"]'), function(x){ x.setAttribute('aria-pressed', 'false'); });
    closeDock();
  }
  /* What is picked, in words that cannot be read as more than it is: "7:00 to 9:00 AM" only when every half hour in it is */
  function pickedText(t, slots){
    var runs = [];
    slots.forEach(function(n){ var r = runs[runs.length - 1]; if(r && r[1] === n - 1){ r[1] = n; } else { runs.push([n, n]); } });
    return runs.slice(0, 3).map(function(r){ return spanText(t, r[0], r[1]); }).join(', ') + (runs.length > 3 ? ' and ' + (runs.length - 3) + ' more' : '');
  }
  function picker(t, rows){
    var slots = chosen();
    if(!slots.length){ closeDock(); return; }
    if(!dock || dock.day !== t.day){
      closeDock();
      var box = el('div', 'dock');
      box.setAttribute('role', 'region');
      box.setAttribute('aria-label', 'Fill the picked slots');
      dock = { el: box, day: t.day };
      var head = add(box, el('div', 'row')).lastChild;
      dock.title = add(head, el('strong', 'dock-title')).lastChild;
      var cancel = el('button', 'link', 'Cancel');
      cancel.type = 'button';
      cancel.addEventListener('click', dropPicks);
      head.appendChild(cancel);
      dock.tip = add(box, el('div', 'dock-tip')).lastChild;
      dock.notes = add(box, el('p', 'meta')).lastChild;   /* the picked slots' notes, if any */
      var keys = add(box, el('div', 'keys')).lastChild;
      (Array.isArray(t.key) ? t.key : []).forEach(function(k){
        var b = el('button', 'key');
        b.type = 'button';
        add(b, el('strong', '', k.code), el('span', '', k.name));
        b.addEventListener('click', function(){ set(k.code, b); });
        keys.appendChild(b);
      });
      /* away from Set, where a thumb a little off emptied the slots */
      var wipe = add(keys, el('button', 'key wipe')).lastChild;
      wipe.type = 'button';
      add(wipe, el('strong', '', '–'), el('span', '', 'Clear'));
      wipe.addEventListener('click', function(){ set('', wipe); });
      var row = add(box, el('div', 'inline-add')).lastChild, split = el('input', 'input');
      split.type = 'text'; split.placeholder = 'Split, like 5/8'; split.maxLength = 8; split.autocapitalize = 'characters';
      row.appendChild(split);
      button(row, 'Set', '', function(b){ if(split.value.trim()){ set(split.value.trim(), b); } });
      fence(box);
      document.body.appendChild(box);
      document.body.classList.add('docked');
      mark();
    }
    var s = chosen();
    dock.title.textContent = plural(s.length, 'slot') + ' · ' + pickedText(t, s);
    dock.tip.textContent = '';
    var full = s.filter(function(n){ return t.slots[n].value; }).length;
    if(rows && s.length === 1){ dock.tip.appendChild(el('span', '', 'Tap another half hour to pick everything up to it.')); }
    else if(full && s.length > 1){ dock.tip.appendChild(el('span', '', (full === s.length ? 'All' : full) + ' of these already ' + (full === 1 ? 'has' : 'have') + ' something.')); }
    if(rows && dayState.ends){
      linkButton(dock.tip, 'Only the two ends', function(){
        var e = dayState.ends;
        dayState.picked = {}; dayState.ends = null;
        e.forEach(function(n){ dayState.picked[n] = true; });
        paintPicks(rows); picker(t, rows);
      });
    }
    dock.tip.hidden = !dock.tip.firstChild;
    dock.notes.textContent = s.filter(function(n){ return t.slots[n].note; }).map(function(n){ return t.slots[n].time + ': ' + t.slots[n].note; }).join(' · ');
    dock.notes.hidden = !dock.notes.textContent;
    document.body.style.setProperty('--dock', dock.el.offsetHeight + 'px');   /* the page leaves this much room under the last slot */
    function set(code, btn){
      press('slot_set', { day: t.day, slots: chosen(), code: code }, btn).then(function(r){
        if(r.status !== 200){ return; }
        if(!r.body.ok){ toast(r.body.why, true); return; }
        dayState.picked = {};
        closeDock();
        var changed = r.body.changed || [];
        render();
        if(!changed.length){ toast('Those slots already held that.'); return; }
        toast('Changed ' + plural(changed.length, 'slot') + (code ? ' to ' + code : ' to empty') + (r.body.queued ? ' on this phone. It sends when you have signal.' : '.'), false, { label: 'Undo', run: function(b){
          var back = {}, expect = {};
          changed.forEach(function(x){ back[x.slot] = x.old; expect[x.slot] = x.new; });
          press('slot_undo', { day: t.day, back: back, expect: expect }, b).then(function(u){
            if(u.status === 200 && !u.body.ok){ toast(u.body.why, true); return; }
            if(u.status === 200){ if(state.route === 'day' || state.route === 'home'){ render(); } toast('Put back.'); }
          }).catch(function(){});
        } });
      }).catch(function(){});
    }
  }

  /* =====================================================================
     Mail: drafts waiting on his yes
     ===================================================================== */
  page('mail', 'Waiting on you', 'more', function(root, alive){
    var timer = null;
    state.leave = function(){ clearTimeout(timer); };
    skeleton(root, 2);
    function show(){
      ask('/panel/waiting').then(function(r){
        if(!alive()){ return; }
        root.textContent = '';
        if(r.status !== 200){ unread(root); return; }
        var w = r.body;
        setBadge('more', w.waiting.length);
        if(w.paused){ root.appendChild(el('p', 'note', 'Paused: nothing can be sent or redone until you turn it back on under More.')); }
        if(!w.waiting.length){ add(card(root), el('p', 'mid', 'All clear'), el('p', 'note', 'No drafts waiting on your yes.')); }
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
              add(el('div', 'item-main'), el('div', 'item-title', d.subject || '(no subject)'), el('div', 'item-sub', 'To ' + d.to + ' · ' + when(d.saved)), d.note ? el('div', 'item-sub', d.note) : null),
              el('span', 'pill ' + kind, d.status))));
          });
        }
        clearTimeout(timer);
        if(w.waiting.some(function(d){ return d.busy || d.status === 'sending'; })){ timer = setTimeout(function(){ if(alive()){ show(); } }, 6000); }
      }).catch(function(e){ if(alive()){ failed(root, e); } });
    }
    show();
  }, 'more');
  /* Who it goes to, short enough for a button */
  function goesTo(to, cc){
    var all = String(to || '').split(',').concat(String(cc || '').split(',')).map(function(x){ return x.trim(); }).filter(Boolean);
    var first = (all[0] || 'nobody').replace(/^.*<([^>]+)>.*$/, '$1');
    return 'Tap again: send to ' + (first.length > 34 ? first.slice(0, 33) + '…' : first) + (all.length > 1 ? ' and ' + (all.length - 1) + ' more' : '');
  }
  function mailKey(d, name){ return 'mail:' + d.id + ':' + name; }
  /* His own version, typed in Edit and not sent, is still on this phone (steady.js keeps it) */
  function mailEdited(d){
    return [['To', d.to], ['Cc', d.cc], ['Subject', d.subject], ['Email', d.body]].some(function(x){
      try{ var k = JSON.parse(localStorage.getItem('draft:' + mailKey(d, x[0]))); return !!k && k.base === String(x[1] || '').replace(/\r\n?/g, '\n') && k.v !== k.base; }catch(e){ return false; }
    });
  }
  var mailRead = {};   /* long ones he has opened, so a redraw does not fold them again */
  /* the email this draft answers, read only when he opens it */
  function answered(c, d){
    var box = add(c, el('details', 'mail-reply')).lastChild, asked = false;
    box.appendChild(el('summary', '', 'See the email you are answering'));
    var inside = add(box, el('div', 'meta')).lastChild;
    box.addEventListener('toggle', function(){
      if(!box.open || asked){ return; }
      asked = true; inside.textContent = 'Reading it…';
      function no(why){ asked = false; inside.textContent = why; }
      ask('/panel/waiting/original?id=' + encodeURIComponent(d.id)).then(function(r){
        if(r.status !== 200){ no(r.status === 404 ? 'That email is not there any more.' : 'That email could not be read just now.'); return; }
        inside.textContent = '';
        add(inside, el('p', 'meta', r.body.from + ' · ' + r.body.date), el('div', 'mail-body', r.body.text + (r.body.cut ? '\n\nThe rest is in Gmail.' : '')));
      }).catch(function(){ no('That email could not be read just now. Close this and open it to try again.'); });
    });
  }
  function draft(root, d, paused, again){
    var c = card(root, d.where + ' draft'), edited = mailEdited(d);
    c.setAttribute('role', 'group'); c.setAttribute('aria-label', 'Draft: ' + (d.subject || 'no subject'));   /* four cards of the same buttons, told apart by voice */
    c.parentNode.querySelector('.card-head').appendChild(el('span', 'pill' + (edited ? ' warn' : ''), d.busy || d.status === 'sending' ? 'Working on it' : edited ? 'Edited, not sent' : 'Not sent'));
    add(c, el('div', 'mail-to', 'To ' + d.to + (d.cc ? ' · cc ' + d.cc : '')), el('div', 'mail-subject', d.subject || '(no subject)'));
    var text = add(c, el('div', 'mail-body', d.body)).lastChild;
    var all = null, whole = null, readKey = d.id + ':' + d.mark;
    if(!mailRead[readKey] && (String(d.body || '').length > 320 || String(d.body || '').split('\n').length > 7)){
      text.classList.add('short');
      whole = function(){ mailRead[readKey] = true; whole = null; text.classList.remove('short'); all.remove(); if(send){ send.textContent = 'Send'; } };
      all = linkButton(c, 'Show the whole email', function(){ whole(); });
    }
    if(d.reply){ answered(c, d); }
    c.appendChild(el('p', 'meta', 'Saved ' + when(d.saved) + (d.asked ? ' · a job is waiting for you to send this' : '')));
    if(d.note){ c.appendChild(el('p', 'note', d.note)); }
    if(d.busy || d.status === 'sending'){
      c.appendChild(el('p', 'note', d.where === 'Outlook' ? 'Working in Outlook. This takes about a minute.' : 'Working on it…'));
      return;
    }
    if(edited){ c.appendChild(el('p', 'note', 'You changed this on this phone and have not sent it. Edit opens your version. Send sends the one above.')); }
    var slow = d.where === 'Outlook', a = add(c, el('div', 'btns mail-acts gap')).lastChild, send = null;
    function after(r, good){ if(told(r, good)){ again(); } }
    if(!paused){
      send = twice(a, 'Send', function(){ return goesTo(d.to, d.cc); }, 'main', function(b){
        press('draft_send', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, slow ? 'Sending from Outlook. About a minute.' : r.body.said || 'Sent.'); }).catch(function(){});
      });
      /* nothing goes out with its end never on screen: the first tap opens the rest */
      if(whole){
        send.textContent = 'Read it all, then send';
        send.addEventListener('click', function(e){ if(whole){ e.stopImmediatePropagation(); whole(); } }, true);
      }
      button(a, 'Edit', '', function(){ edit(d, again); });
      twice(a, 'Rewrite', 'Tap again', 'quiet', function(b){
        press('draft_redo', { id: d.id, mark: d.mark }, b).then(function(r){ after(r, 'Rewriting it. The new draft shows up here.'); }).catch(function(){});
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
        Steady.draft(i, mailKey(d, label));
        f.appendChild(i);
        return i;
      }
      me.kept = true;   /* what he types stays on this phone, so the sheet may close at any time */
      var had = mailEdited(d), done = false;
      me.onClose = function(){
        if(done){ return; }
        var now = mailEdited(d);
        if(now !== had && state.route === 'mail'){ again(); }
        if(now){ toast('Not sent. Your changes are kept on this phone.'); }
      };
      var to = field('To', d.to), cc = d.where === 'Gmail' ? field('Cc', d.cc) : null, subject = field('Subject', d.subject), text = field('Email', d.body, true);
      var a = add(body, el('div', 'btns mail-acts')).lastChild;
      twice(a, 'Send this', function(){ return goesTo(to.value, cc ? cc.value : ''); }, 'main', function(b){
        var args = { id: d.id, mark: d.mark, to: to.value, subject: subject.value, body: text.value };
        if(cc){ args.cc = cc.value; }
        press('draft_edit_send', args, b).then(function(r){
          if(told(r, d.where === 'Outlook' ? 'Sending your version from Outlook. About a minute.' : r.body.said || 'Sent.')){ done = true; Steady.sent(mailKey(d, '*')); me.close(); again(); }
        }).catch(function(){});
      });
      button(a, 'Close, keep my changes', '', function(){ me.close(); });
      twice(a, 'Start over', 'Tap again to undo your changes', 'quiet', function(){ done = true; Steady.sent(mailKey(d, '*')); me.close(); again(); toast('Back to the draft as it was.'); });
    });
  }

  /* =====================================================================
     More, and the pages under it. The tab opens it as a sheet over the page he is on, no taller than two thirds of the
     screen so the shortcuts sit where his thumb is; #more (from the panel's own bar, and on a wide screen) is the same
     list as a page. The parts that only the full panel has open there with ?app, so the app's bar stays.
     ===================================================================== */
  page('more', 'More', 'more', function(root, alive){ moreList(root, alive); });
  function moreSheet(){
    sheet(function(body){ body.classList.add('pg-more'); moreList(body, function(){ return body.isConnected; }); });
    var s = document.querySelector('.sheet:last-of-type');
    s.classList.add('more-sheet'); s.setAttribute('aria-label', 'More');
  }
  function moreList(root, alive){
    var m;
    function list(title){ if(title){ root.appendChild(el('p', 'label more-label', title)); } m = add(root, el('ul', 'list menu')).lastChild; }
    function item(iconName, title, sub, onTap, side, href, stays){   /* stays: it changes something right here, so no arrow */
      var b = el(href ? 'a' : 'button', 'item' + (href ? ' plain' : ''));
      if(href){ b.href = href; } else { b.type = 'button'; b.addEventListener('click', onTap); }
      var s = el('span', 'item-side', side || '');
      add(m, add(el('li'), add(b, icon(iconName, 'icon'), add(el('div', 'item-main'), el('div', 'item-title', title), sub ? el('div', 'item-sub', sub) : null), s, stays ? null : icon('chev', 'chev'))));
      return s;
    }
    /* a setting that is on or off, changed right here */
    function flip(into, iconName, title, sub, on, onFlip){
      var b = el('button', 'switch');
      b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', title); b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.addEventListener('click', function(){ on = !on; b.setAttribute('aria-checked', on ? 'true' : 'false'); onFlip(on, b); });
      add(into, add(el('li'), add(el('div', 'item'), icon(iconName, 'icon'), add(el('div', 'item-main'), el('div', 'item-title', title), sub ? el('div', 'item-sub', sub) : null), b)));
    }
    /* the pages that are not tabs, each one tap from here */
    var grid = add(root, el('div', 'more-grid')).lastChild, mail = null;
    [['chat', 'Chat', 'chat'], ['mail', 'Mail', 'mail'], ['idea', 'New idea', 'idea'], ['now', 'Now', 'look'],
     ['notes', 'Notes', 'notes'], ['cards', 'Flashcards', 'cards'], ['scratch', 'Scratch', 'scratch'], ['internships', 'Internships', 'brief']].forEach(function(x){
      var b = el('button', 'more-tile');
      b.type = 'button';
      add(b, icon(x[2]), el('span', '', x[1]));
      b.addEventListener('click', function(){ go(x[0]); });
      if(x[0] === 'mail'){ mail = b; }
      grid.appendChild(b);
    });

    list();
    item('closet', 'Closet', 'Outfits for today, and all your clothes', function(){ go('closet'); });
    item('power', 'Pause and switches', 'Check-ins, inbox watch, time zone, recipes', function(){ go('switches'); }, state.paused ? 'Paused' : '');

    list('This phone');
    item('bell', 'Notifications', 'What shows up on this phone', function(){ go('alerts'); });
    flip(m, 'theme', 'Light mode', '', document.documentElement.getAttribute('data-theme') === 'light', function(on, b){   /* black unless he picked light */
      if(window.Pulse){ window.Pulse.flipTheme(b, setThemeColor); return; }
      document.documentElement.setAttribute('data-theme', on ? 'light' : 'dark');
      try{ localStorage.setItem('theme', on ? 'light' : 'dark'); }catch(e){}
      setThemeColor();
    });
    /* Board or Clean (Dec 16): the whole site's look, shared with the panel and the portfolio by look.js */
    if(window.Look){
      var lookSide = item('skin', 'Look', 'Circuit board style or clean, on all your pages', function(){
        window.Look.flip(); lookSide.textContent = window.Look.name(); setThemeColor();
        toast(window.Look.name() + ' look on, here and on your other pages.');
      }, window.Look.name(), '', true);
    }
    /* Scratch paper's periodic table tool can be switched off here (Amil, Dec 15). Kept on this phone, like the paper. */
    var looks = m;
    function tableRow(){
      if(!alive()){ return; }
      flip(looks, 'table', 'Periodic table in Scratch', 'A tool on scratch paper, next to the calculator', window.ScratchTools.tableOn(), function(on){
        window.ScratchTools.setTableOn(on);
        toast(on ? 'The periodic table is back in Scratch.' : 'The periodic table is off in Scratch.');
      });
    }
    if(window.ScratchTools){ tableRow(); } else{ need('scratch').then(tableRow, function(){}); }

    list('In the full panel');
    item('board', 'Ideas board', '', null, '', 'panel.html?app#ideas');
    item('files', 'Files', '', null, '', 'panel.html?app#misc');
    item('study', 'Study library and schedule', '', null, '', 'panel.html?app#study/library');
    item('gear', 'Settings', 'Texts per day, caps, logins, memory, skills, log', null, '', 'panel.html?app#settings');
    item('open', 'Everything', 'The full panel as on your computer', null, '', 'panel.html');

    var unsent = Offline.count();
    if(unsent){ root.appendChild(el('p', 'note', plural(unsent, 'change') + ' on this phone still waiting to be sent. Signing out throws ' + (unsent === 1 ? 'it' : 'them') + ' away.')); }
    twice(add(root, el('div', 'btns')).lastChild, 'Sign out of this phone', 'Tap again to sign out', 'quiet wide', function(){ Login.signOut(); Steady.forget(); signedOut('Signed out.'); });
    root.appendChild(el('p', 'meta', 'Signed in as ' + (state.device || 'this device') + '.'));

    ask('/panel/waiting').then(function(r){
      if(!alive() || r.status !== 200){ return; }
      var n = r.body.waiting.length;
      if(n){ add(mail, el('span', 'badge', n > 9 ? '9+' : String(n))); mail.setAttribute('aria-label', 'Mail, ' + n + ' waiting'); }
      setBadge('more', n);
    }).catch(function(){});
  }

  /* =====================================================================
     Homelab (Amil, Dec 23: "Make homelab a tab on the app and move all the ai and the other home lab stuff into there"):
     first what is up, what is down and since when (homelab.js, Dec 24), then the Local AI lab's views. Those are the panel's own, opened
     with ?app so the app's bar stays at the bottom (panel.js).
     ===================================================================== */
  page('homelab', 'Homelab', 'homelab', function(root, alive){
    function item(into, iconName, title, sub, onTap, href){
      var b = el(href ? 'a' : 'button', 'item' + (href ? ' plain' : ''));
      if(href){ b.href = href; } else { b.type = 'button'; b.addEventListener('click', onTap); }
      var s = el('span', 'item-side');
      add(into, add(el('li'), add(b, icon(iconName, 'icon'), add(el('div', 'item-main'), el('div', 'item-title', title), el('div', 'item-sub', sub)), s, icon('chev', 'chev'))));
      return s;
    }
    window.Homelab.mount(root, { ask: ask, press: press, done: function(text, undo){ toast(text, false, { label: 'Undo', run: undo }); }, alive: alive, openDevices: function(){ go('tailnet'); }, card: function(parent, title){ return card(parent, title); },
      openMachine: function(id){ return id === 'mac' ? function(){ location.href = 'panel.html?app#mac'; } : null; },
      aiMore: function(parent){   /* one Local AI card: homelab.js says who does the small jobs, these open under it */
        var ai = add(parent, el('ul', 'list menu')).lastChild;
        item(ai, 'look', 'Now', 'What the machines are doing', null, 'panel.html?app#lab/now');
        item(ai, 'power', 'Live run', 'The run going on, with its numbers', null, 'panel.html?app#lab/live');
        item(ai, 'table', 'History', 'Past runs', null, 'panel.html?app#lab/history');
        item(ai, 'chat', 'Chat with Hermes', 'Or a model at home', function(){ go('hermes'); });
        item(ai, 'scratch', 'Mac', 'What the Mac has loaded', null, 'panel.html?app#mac');
      } });
  });

  /* ---------- Tailscale devices (Amil, Dec 18) ---------- */
  function ago(iso){
    var t = Date.parse(iso || '');
    if(isNaN(t)){ return ''; }
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if(m < 60){ return m + ' min ago'; }
    if(m < 48 * 60){ return Math.round(m / 60) + ' h ago'; }
    return Math.round(m / 1440) + ' days ago';
  }
  /* What is off comes first, then a key about to run out. A tap copies the address. Asked again every 30 seconds, like the
     Homelab tab, and it says how old the MateBook's own list is. */
  page('tailnet', 'Tailscale', 'homelab', function(root, alive){
    var timer = null, d = null, at = 0, words = null;
    skeleton(root, 2);
    function seen(){ document.removeEventListener('visibilitychange', look); clearInterval(timer); }
    function look(){ if(!alive()){ seen(); return; } if(!document.hidden){ read(); } }
    state.leave = seen;
    timer = setInterval(look, 30000);
    document.addEventListener('visibilitychange', look);
    function age(){
      var m = Math.round((d.age_s || 0) / 60 + (Date.now() - at) / 60000);
      return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago';
    }
    function keyDays(x){ var t = Date.parse(x.key_expires || ''); return isNaN(t) ? null : Math.ceil((t - Date.now()) / 86400000); }
    function runsOut(x){ var n = keyDays(x); return n != null && n <= 14; }
    function read(){
      ask('/panel/tailnet').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200){ if(!d){ root.textContent = ''; unread(root); } return; }
        d = r.body; at = Date.now();
        draw();
      }).catch(function(e){ if(!alive()){ return; } if(!d){ failed(root, e); } else if(words){ words.textContent = 'Could not check just now. The list is from ' + age() + '.'; } });
    }
    function draw(){
      root.textContent = ''; words = null;
      if(!d.on){ root.appendChild(el('p', 'empty center', 'No device list right now. It checks again every 30 seconds. The backup server never has one.')); return; }
      if(d.stale){ root.appendChild(el('p', 'note warn', 'This is how it was ' + age() + '. The MateBook has not reported since.')); }
      var up = d.devices.filter(function(x){ return x.online; }).length;
      var c = card(root, up + ' of ' + d.devices.length + (d.stale ? ' were online' : ' online'));
      var list = add(c, el('ul', 'list')).lastChild;
      function rank(x){ return !x.online ? 0 : runsOut(x) ? 1 : 2; }
      d.devices.map(function(x, i){ return [x, i]; }).sort(function(a, b){ return rank(a[0]) - rank(b[0]) || a[1] - b[1]; }).forEach(function(pair){
        var x = pair[0], sub = [x.os];
        if(x.self){ sub.push('this is the server'); }
        else if(x.online){ sub.push(x.how || 'connected'); }
        else if(x.last_seen){ sub.push('last seen ' + ago(x.last_seen)); }
        if(x.exit_node){ sub.push('your exit node now'); } else if(x.offers_exit){ sub.push('can be an exit node'); }
        var left = keyDays(x), soon = runsOut(x);
        if(x.key_expires && !soon){ sub.push('key runs out ' + dayText(x.key_expires)); }
        var row = el(x.ip ? 'button' : 'div', 'item');
        if(x.ip){ row.type = 'button'; row.addEventListener('click', function(){ copyText(x.ip, x.name + '\'s address'); }); }
        add(list, add(el('li'), add(row,
          add(el('div', 'item-main'), el('div', 'item-title', x.name), el('div', 'item-sub', sub.filter(Boolean).join(' · ')),
            soon ? el('div', 'item-sub warn', left < 0 ? 'Its key has run out' : left < 1 ? 'Its key runs out today' : 'Its key runs out in ' + plural(left, 'day')) : null,
            x.ip ? add(el('div', 'item-sub ip', x.ip), icon('copy')) : null),
          el('span', 'pill ' + (x.online && !d.stale ? 'ok' : ''), (d.stale ? 'was ' : '') + (x.online ? 'online' : 'offline')))));
      });
      words = add(root, el('p', 'meta', d.stale ? '' : 'The MateBook reported this ' + age() + '. Tap a device to copy its address.')).lastChild;
    }
    read();
  }, 'homelab');

  /* ---------- Money ---------- */
  var moneyMonth = '';
  /* Move (Amil, Dec 18): one tap puts a shop under another category for good. It is the same budget_word button as
     the panel's "Stores you sorted": his word always beats the home model's guess, and the model learns from it. */
  var BUILT_IN = ['food', 'groceries', 'gas', 'transport', 'subscriptions', 'shopping', 'people'];
  function moveNames(categories){
    var out = [];
    categories.map(function(c){ return c.name; }).concat(BUILT_IN).forEach(function(n){
      if(n && n !== 'other' && out.indexOf(n) < 0){ out.push(n); }
    });
    return out;
  }
  function storeWord(desc){
    /* the shop's name up to its first number or #, so it matches every charge there */
    var w = String(desc || '').split(/[0-9#*]/)[0].replace(/\s+/g, ' ').trim().toLowerCase();
    return w.slice(0, 30).trim();
  }
  /* How much more than an even pace this month's spending is, in cents (less than 0: under it), or 0 without a budget */
  function paceOf(d){ return d.total && d.this_month && d.days_in ? Math.round(d.spent - d.total * d.today / d.days_in) : 0; }
  var moneyOpen = {};   /* the categories he has open, kept through a redraw */
  function buyRow(i, current, names, words){
    var li = el('li', 'buy');
    var top = add(el('div', 'buy-top'), el('span', '', dayText(i.day) + ' · ' + i.desc + (i.pending ? ' (pending)' : '') +
      (i.guessed ? ' · guessed' : '')), el('span', 'item-side', money(i.cents)));
    li.appendChild(top);
    var word = storeWord(i.desc);
    if(word.length >= 3){
      var pick = null;
      var move = button(top, 'Move', 'chip buy-move', function(){
        if(pick){ pick.remove(); pick = null; move.setAttribute('aria-expanded', 'false'); return; }
        move.setAttribute('aria-expanded', 'true');
        pick = chips(li, names.filter(function(n){ return n !== current; }).map(function(n){ return [n, n]; }), '', function(name, b){
          press('budget_word', { word: word, name: name }, b).then(function(r){
            if(!told(r)){ return; }
            render();
            /* back the way it was: under his own word if he had one, else to where it went by itself */
            var before = words.filter(function(w){ return w.word === word; })[0];
            toast('Every "' + word + '" charge now goes under ' + name + '.', false, { label: 'Undo', run: function(u){
              press(before ? 'budget_word' : 'budget_unword', before ? { word: word, name: before.name } : { word: word }, u).then(function(x){
                if(told(x)){ if(state.route === 'money'){ render(); } toast('Put back.'); }
              }).catch(function(){});
            } });
          }).catch(function(){});
        }, 'inset');
      });
      move.setAttribute('aria-expanded', 'false');
      move.setAttribute('aria-label', 'Move ' + word + ' to another category');
    }
    return li;
  }
  /* Every purchase of the month by date (Amil, Dec 26), under its day. Newest first; the head's button turns it round. */
  var oldFirst = false;
  try{ oldFirst = localStorage.getItem('buys-old-first') === '1'; }catch(e){}
  function weekday(iso){ return new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).toLocaleString('en-US', { weekday: 'short' }); }
  function byDate(root, d){
    var all = [];
    d.categories.forEach(function(c){ c.items.forEach(function(i){ all.push({ i: i, cat: c.name }); }); });
    if(!all.length){ return; }
    all.sort(function(a, b){ return a.i.day < b.i.day ? -1 : a.i.day > b.i.day ? 1 : (a.i.time || 0) - (b.i.time || 0); });
    function words(){ return oldFirst ? 'Oldest first' : 'Newest first'; }
    var c = card(root, 'Purchases by date', words(), function(e){
      oldFirst = !oldFirst;
      try{ if(oldFirst){ localStorage.setItem('buys-old-first', '1'); } else { localStorage.removeItem('buys-old-first'); } }catch(x){}
      e.currentTarget.textContent = words();
      fill();
    });
    var box = add(c, el('div')).lastChild;
    function fill(){
      box.textContent = '';
      var day = '', list = null;
      (oldFirst ? all : all.slice().reverse()).forEach(function(x){
        var i = x.i;
        if(i.day !== day){
          day = i.day;
          var sum = all.reduce(function(n, y){ return n + (y.i.day === day ? y.i.cents : 0); }, 0);
          add(box, add(el('h4', 'buy-day'), el('span', '', weekday(day) + ', ' + dayText(day)), el('span', '', money(sum))));
          list = add(box, el('ul', 'list')).lastChild;
        }
        add(list, add(el('li', 'buy-one'),
          add(el('div', 'item-main'), el('div', 'item-title', i.desc),
            el('div', 'item-sub', x.cat + (i.guessed ? ' · guessed' : '') + (i.pending ? ' · pending' : ''))),
          el('span', 'item-side', money(i.cents))));
      });
    }
    fill();
  }
  page('money', 'Money', 'money', function(root, alive){
    skeleton(root, 3);
    ask('/panel/budget' + (moneyMonth ? '?month=' + moneyMonth : '')).then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ unread(root); return; }
      var d = r.body;
      if(!d.on){ root.appendChild(el('p', 'empty center', 'The money watch needs the data repo, and it is not set up.')); return; }
      moneyMonth = d.this_month ? '' : d.month;   /* this month is asked for without a name, the same question Home asks */
      if(d.months.length > 1){ chips(root, d.months.map(function(m){ return [m, monthName(m)]; }), d.month, function(m, b, row){ press1(row, b); moneyMonth = m; render(); }); }
      var top = card(root, d.label, hideMoney ? 'Show amounts' : 'Hide amounts', function(){
        hideMoney = !hideMoney;
        try{ if(hideMoney){ localStorage.setItem('hide-amounts', '1'); } else { localStorage.removeItem('hide-amounts'); } }catch(e){}
        render();
      });
      add(top, el('div', 'big' + (d.now && d.now.cents < 0 ? ' bad' : ''), d.now ? money(d.now.cents) : '–'),
        el('p', 'meta', d.now ? (d.this_month ? 'In the account now: ' : 'In the account at the end of the month: ') + d.now.words + '.' : 'PNC has not given a balance yet.'));
      if(d.orders){ top.appendChild(el('p', 'note', 'About ' + money(d.estimate) + ' after ' + money(d.orders) + ' in orders not charged yet (an estimate).')); }
      top.appendChild(el('p', 'meta', [money(d.spent) + ' spent', plural(d.count, 'purchase'), money(d['in'] || 0) + ' came in',
        'started with ' + (d.start ? money(d.start.cents) : '–')].join(' · ')));
      if(d.total){
        var b = card(root, 'Budget');
        var left = d.total - d.spent, ahead = paceOf(d);
        add(b, add(el('div', 'row'), el('div', 'mid', money(d.spent) + ' of ' + money(d.total, true)), el('span', 'pill ' + (left < 0 ? 'bad' : ahead > 0 ? 'warn' : 'ok'), left < 0 ? money(-left) + ' over budget' : money(left) + ' of budget left')));
        meter(b, d.spent, d.total, d.this_month ? d.today / d.days_in : null).classList.toggle('ahead', ahead > 0);
        if(d.this_month){
          var days = d.days_in - d.today + 1;   /* today counts */
          if(left > 0){ b.appendChild(el('p', 'note', (left / days >= 100 ? money(Math.floor(left / days / 100) * 100, true) : money(Math.floor(left / days))) + ' a day from today keeps you inside it.')); }
          b.appendChild(el('p', 'meta', (ahead > 0 ? money(ahead, true) + ' over pace' : ahead < 0 ? money(-ahead, true) + ' under pace' : 'Right on pace') +
            ' for day ' + d.today + ' of ' + d.days_in + '. The line on the bar is an even pace.'));
        }
      }
      if(d.saved){ root.appendChild(el('p', 'meta', money(d.saved) + ' went to Robinhood this month (savings, not spending).')); }
      var cats = card(root, 'Where it went');
      if(!d.categories.length){ cats.appendChild(el('p', 'empty', 'No spending this month.')); }
      var list = add(cats, el('ul', 'list')).lastChild;
      var names = moveNames(d.categories);
      d.categories.forEach(function(c){
        var li = add(list, el('li')).lastChild, opens = c.items.length > 0, b = el(opens ? 'button' : 'div', 'cat');
        var items = el('ul', 'buys');
        add(b, add(el('div', 'cat-top'), el('span', 'cat-name', c.name), el('span', 'item-side', money(c.spent) + (c.limit ? ' / ' + money(c.limit, true) : '')), opens ? icon('chev', 'chev') : null));
        add(b, el('div', 'meta', plural(c.count, 'purchase') + (c.limit ? '' : ' · no limit set')));
        if(c.limit){ meter(b, c.spent, c.limit, d.this_month ? d.today / d.days_in : null).classList.toggle('ahead', d.this_month && c.spent > c.limit * d.today / d.days_in); }   /* a bar only where there is something to fill */
        c.items.forEach(function(i){ items.appendChild(buyRow(i, c.name, names, d.words || [])); });
        if(opens){
          b.type = 'button';
          var show = function(on){ items.hidden = !on; b.setAttribute('aria-expanded', on ? 'true' : 'false'); };
          show(!!moneyOpen[c.name]);
          b.addEventListener('click', function(){ moneyOpen[c.name] = items.hidden; show(items.hidden); });
        }
        add(li, b, c.items.length ? items : null);
      });
      byDate(root, d);
      root.appendChild(el('p', 'meta', d.source + '.' + (d.history_through ? ' Up to ' + dayText(d.history_through) + ' it is your saved PNC history.' : '') + ' Budgets change in the full panel or by text; Move puts every charge from a shop under another category.'));
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'more');

  /* =====================================================================
     Study: workbooks and flashcards, nearest test first. A workbook opens over the whole screen,
     in the same sealed frame as the panel's, with scratch paper beside or under it.
     ===================================================================== */
  var studyClass = null;
  /* Study: today's sessions and the flashcards row on top, then the workbooks split the way the panel's Library splits them:
     Open, New and Finished (only the ones with something in them), with the class (and, inside a class, the test)
     picked by chips, and the Archive last. Each workbook's ⋯ marks it finished or archives it, with Undo, the same
     buttons the panel uses. */
  var studyTest = null, wholeArchived = [], studyJump = false;   /* studyJump: show the workbooks once drawn */
  var STAGES = [['open', 'Open'], ['new', 'New'], ['done', 'Finished']];
  function stageOf(i){ return finished(i) ? 'done' : i.opened || i.done ? 'open' : 'new'; }
  function newestFirst(a, b){
    var ao = a.opened || '', bo = b.opened || '';
    if(ao !== bo){ return !ao ? 1 : !bo ? -1 : ao < bo ? 1 : -1; }
    var aa = a.added || '', ba = b.added || '';
    if(aa !== ba){ return aa < ba ? 1 : -1; }
    return a.title < b.title ? -1 : 1;
  }
  page('study', 'Productivity', 'study', function(root, alive){
    skeleton(root, 3);
    ask('/panel/study').then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ unread(root); return; }
      if(r.body.on === false){ root.appendChild(el('p', 'empty center', r.body.why || 'The study library is off.')); return; }
      /* the bot's "today" is the date; today's study sessions are the tests marked today, as in the panel */
      var all = r.body.items || [], today = (r.body.tests || []).filter(function(t){ return t.today && t.on && !t.past; });
      /* archived items are put away: only the Archive card shows them */
      var items = all.filter(function(i){ return !i.archived; }), stored = all.filter(function(i){ return i.archived; });
      /* a whole notebook he archived (Amil, Dec 16) gets no chip; its pages wait in the Archive card */
      wholeArchived = (r.body.archived_classes || []).map(function(x){ return x.label; });
      var pins = pinsOf(r.body);
      var sets = items.filter(function(i){ return i.kind === 'cards'; }).length;
      /* in two columns the tall Pinned card takes the left side, with Study today and the two rows under it on the
         right, each stretched to fill ("beside"), so no hole is left next to it (Amil, Dec 15: "This blank space is
         a little off putting") */
      if(pins.length){ pinnedCard(root, pins).classList.toggle('tall', today.length > 0); }
      if(today.length){
        var t = card(root, 'Study today'), tl = add(t, el('ul', 'list')).lastChild;
        t.parentNode.classList.toggle('beside', pins.length > 0);
        today.forEach(function(x){
          /* the row opens what there is for that test: the one thing, or the library narrowed to it (as on the desk) */
          var mine = items.filter(function(i){ return i['class'] === x['class']; }), own = mine.filter(function(i){ return i.test && i.test === x.title; });
          var from = own.length ? own : mine, books = from.filter(function(i){ return i.kind !== 'cards'; });
          var words = add(el('div', 'item-main'), el('div', 'item-title', x['class'] + ': ' + x.title),
            el('div', 'item-sub', (x.minutes ? x.minutes + ' min · ' : '') + 'test ' + dayText(x.date) +
              (from.length === 1 ? ' · ' + from[0].title : from.length ? ' · ' + from.length + ' to study from' : ' · nothing in the library yet')));
          if(!from.length){ add(tl, add(el('li'), add(el('div', 'item'), words))); return; }
          var b = el('button', 'item');
          b.type = 'button';
          b.addEventListener('click', function(){
            if(from.length === 1 || !books.length){ openItem(from[0]); return; }
            studyClass = x['class'];
            studyTest = own.length && books[0].test === x.title ? x.title : null;
            studyJump = true;
            render();
          });
          add(tl, add(el('li'), add(b, words, icon('chev', 'chev'))));
        });
      }
      var fc = add(root, el('ul', 'list menu' + (pins.length ? ' beside' : ''))).lastChild, fb = el('button', 'item');
      /* the class coach (coach.js): today's practice, exams, weak spots */
      var cb = el('button', 'item');
      cb.type = 'button';
      cb.addEventListener('click', function(){ go('coach'); });
      add(fc, add(el('li'), add(cb, icon('check', 'icon'), add(el('div', 'item-main'), el('div', 'item-title', 'Coach'), el('div', 'item-sub', "Today's practice, exams, weak spots")), icon('chev', 'chev'))));
      /* Notes (his GoodNotes replacement), folded in from its own tab (Amil, Dec 17) */
      var nb = el('button', 'item');
      nb.type = 'button';
      nb.addEventListener('click', function(){ go('notes'); });
      add(fc, add(el('li'), add(nb, icon('notes', 'icon'), add(el('div', 'item-main'), el('div', 'item-title', 'Notes'), el('div', 'item-sub', 'Your notebooks')), icon('chev', 'chev'))));
      fb.type = 'button';
      fb.addEventListener('click', function(){ go('cards'); });
      add(fc, add(el('li'), add(fb, icon('cards', 'icon'), add(el('div', 'item-main'), el('div', 'item-title', 'Flashcards'), el('div', 'item-sub', sets ? plural(sets, 'set') : 'No sets yet')),
        icon('chev', 'chev'))));
      var sb = el('button', 'item');
      sb.type = 'button';
      sb.addEventListener('click', function(){ go('scratch'); });
      add(fc, add(el('li'), add(sb, icon('scratch', 'icon'), add(el('div', 'item-main'), el('div', 'item-title', 'Scratch paper'), el('div', 'item-sub', 'Kept on this phone')), icon('chev', 'chev'))));
      /* the internship tracker (the full panel's Productivity > Internships), with how many he has applied to */
      var ib = el('button', 'item'), isub = el('div', 'item-sub', 'Applications, follow-ups, daily picks');
      ib.type = 'button';
      ib.addEventListener('click', function(){ go('internships'); });
      add(fc, add(el('li'), add(ib, icon('brief', 'icon'), add(el('div', 'item-main'), el('div', 'item-title', 'Internships'), isub), icon('chev', 'chev'))));
      ask('/panel/internships').then(function(x){
        if(alive() && x.status === 200 && x.body.on !== false && x.body.goal){ isub.textContent = x.body.count + ' of ' + x.body.goal + ' applied'; }
      }).catch(function(){});
      var books = items.filter(function(i){ return i.kind !== 'cards'; });
      var names = [];
      books.concat(stored.filter(function(i){ return wholeArchived.indexOf(i['class']) < 0; }))
        .forEach(function(i){ if(i['class'] && names.indexOf(i['class']) < 0){ names.push(i['class']); } });
      names.sort(function(a, b){ return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
      if(studyClass && names.indexOf(studyClass) < 0){ studyClass = null; studyTest = null; }
      if(names.length > 1){
        chips(root, [[null, 'All']].concat(names.map(function(n){ return [n, n]; })), studyClass, function(n){ studyClass = n; studyTest = null; render(); }, 'study-class');
      }
      var mine = books.filter(function(i){ return !studyClass || i['class'] === studyClass; });
      /* inside one class, a second row splits it by test, like the panel's sections across the top */
      if(studyClass){
        var tests = [];
        mine.forEach(function(i){ var x = i.test || ''; if(tests.indexOf(x) < 0){ tests.push(x); } });
        if(studyTest !== null && tests.indexOf(studyTest) < 0){ studyTest = null; }
        if(tests.length > 1){
          chips(root, [[null, 'Every test']].concat(tests.map(function(x){ return [x, x || 'No test']; })), studyTest, function(x){ studyTest = x; render(); });
        }
        mine = mine.filter(function(i){ return studyTest === null || (i.test || '') === studyTest; });
      }
      if(!books.length && !stored.length){
        card(root, 'Workbooks').appendChild(el('p', 'note', 'No workbooks yet. Ask for one by text.'));
        return;
      }
      var gone = stored.filter(function(i){ return !studyClass || i['class'] === studyClass; })
        .sort(function(a, b){ return (b.archived_at || '') < (a.archived_at || '') ? -1 : 1; });
      STAGES.concat([['archive', 'Archive']]).forEach(function(k){
        var these = k[0] === 'archive' ? gone : mine.filter(function(i){ return stageOf(i) === k[0]; }).sort(newestFirst);
        if(!these.length){ return; }
        var c = card(root, k[1] + ' · ' + these.length);
        c.parentNode.classList.add('stage', 'stage-' + k[0]);
        var l = add(c, el('ul', 'list')).lastChild;
        these.forEach(function(i){ bookRow(l, i); });
      });
      /* he tapped a test under Study today: down to what there is for it */
      if(studyJump){
        studyJump = false;
        var to = root.querySelector('.study-class') || root.querySelector('.stage');
        if(to){ to.scrollIntoView({ block: 'start' }); }
      }
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  });
  function openItem(i){ if(i.kind === 'cards'){ state.openSet = i.id; go('cards'); } else { openWorkbook(i.id); } }
  /* inPins: a row on the Pinned card, which says Pinned once in its heading and always names the class */
  function bookRow(list, i, inPins){
    var li = add(list, el('li', 'with-more')).lastChild;
    var b = el('button', 'item'); b.type = 'button';
    b.addEventListener('click', function(){ openItem(i); });
    var side = i.kind === 'cards' ? (i.known ? i.known + ' of ' + i.count + ' known' : i.count + ' cards') : i.total ? i.done + '/' + i.total : i.mock ? 'mock' : '';
    add(li, add(b, add(el('div', 'item-main'), el('div', 'item-title', i.title),
      el('div', 'item-sub', [i.pinned && !i.archived && !inPins ? 'Pinned' : '', studyClass && !inPins ? '' : i['class'], i.test, i.test_date ? 'test ' + dayText(i.test_date) : ''].filter(Boolean).join(' · '))),
      side ? el('span', 'count', side) : null, i.archived ? icon('chev', 'chev') : null));
    /* the heart pins or unpins in one tap (reel idea, Dec 25); it fills at once and goes back if the bot says no */
    if(!i.archived){
      var h = add(li, el('button', 'pin-heart' + (i.pinned ? ' on' : ''))).lastChild;
      h.type = 'button'; h.setAttribute('aria-label', 'Pin ' + i.title); h.setAttribute('aria-pressed', i.pinned ? 'true' : 'false');
      h.appendChild(icon('heart'));
      h.addEventListener('click', function(){
        function fill(on){ h.classList.toggle('on', on); h.setAttribute('aria-pressed', on ? 'true' : 'false'); }
        fill(!i.pinned);
        press('study_pin', { id: i.id, pinned: !i.pinned }, h).then(function(r){
          if(!told(r)){ fill(!!i.pinned); return; }
          render(); toast(i.pinned ? 'Unpinned.' : 'Pinned.');
        }).catch(function(){ fill(!!i.pinned); });
      });
    }
    var m = el('button', 'row-more'); m.type = 'button'; m.appendChild(icon('dots'));   /* unslop item 12: an icon like the rest, not a text glyph */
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
        /* the whole notebook comes back as it was, through the panel's own button */
        if(wholeArchived.indexOf(i['class']) >= 0){
          button(acts, 'Restore all of ' + i['class'], '', function(b){
            me.close();
            press('study_class_archive', { label: i['class'], archived: false }, b).then(function(r){
              if(told(r)){ render(); toast('Restored ' + i['class'] + '.'); }
            }).catch(function(){});
          });
        }
      }
      else{
        /* Pin as on the full panel's Library menu (the phone menu never had it; Amil asked, Dec 15) */
        button(acts, i.pinned ? 'Unpin' : 'Pin', '', function(b){
          me.close();
          press('study_pin', { id: i.id, pinned: !i.pinned }, b).then(function(r){
            if(told(r)){ render(); toast(i.pinned ? 'Unpinned.' : 'Pinned.'); }   /* drawing the page clears the toast, so draw first */
          }).catch(function(){});
        });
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
  var opening = false;
  function openWorkbook(id){
    if(opening || document.querySelector('.wb-full')){ return; }   /* a double tap opened it twice, one over the other */
    opening = true;
    toast('Opening…');
    Promise.all([ask('/panel/study/workbook?id=' + encodeURIComponent(id)), need('scratch')]).then(function(got){
      var r = got[0];
      opening = false;
      toast('');
      if(r.status !== 200){ toast('That workbook could not be opened just now.', true); return; }
      var book = r.body, pending = null, timer = null, last = '', listener = null, had = book.state || '';
      var kept = Steady.keptWork(book.id, had);   /* answers from last time that never reached the bot */
      if(kept){ pending = kept; book.state = kept.state; book.done = kept.done; }
      edgesSoon();   /* the workbook fills the screen from the top edge down, so measure the edges fresh */
      var shell = el('div', 'wb-full'), bar = el('div', 'wb-bar');
      shell.dataset.book = book.id;
      shell.setAttribute('role', 'dialog'); shell.setAttribute('aria-modal', 'true'); shell.setAttribute('aria-label', book.title);
      var back = button(bar, '', 'wb-btn', function(){ close(false); });
      add(back, icon('back'), el('span', '', state.route === 'home' ? 'Home' : 'Study'));   /* a pinned workbook can open from Home */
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
      var scratch = window.Scratch.mount(shell, frame, 'wb:' + book.id, false, { calc: true, table: true });   /* with the calculator and periodic table (scratch-tools.js) */
      document.body.appendChild(shell);
      openBook = function(){ close(false); return true; };
      mark();
      document.documentElement.classList.add('wb-open');
      if(window.Scratch.wanted()){ scratch.toggle(); scr.setAttribute('aria-pressed', 'true'); } else { scr.setAttribute('aria-pressed', 'false'); }
      function save(){
        if(timer){ clearTimeout(timer); timer = null; }
        if(!pending || pending.state === last){ return; }
        var sending = pending; last = sending.state;
        press('workbook_progress', { id: book.id, done: sending.done, total: sending.total, state: sending.state }).then(function(x){
          if(x.status === 200 && x.body.ok){
            status.textContent = 'Saved · ' + sending.done + ' of ' + sending.total + ' done';
            had = sending.state;
            Steady.keepWork(book.id, pending.state === sending.state ? null : pending, had);
          } else { unsaved(); }
        }).catch(unsaved);
      }
      function unsaved(){ last = ''; status.textContent = 'Kept on this phone, not saved yet'; }
      window.addEventListener('steady:back', save);
      function close(leaving){
        save(); window.removeEventListener('message', listener); window.removeEventListener('steady:back', save);
        shell.remove(); document.documentElement.classList.remove('wb-open');
        openBook = null; unmark();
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
        if(st !== had){ Steady.keepWork(book.id, pending, had); }
        if(!timer){ timer = setTimeout(save, 15000); }   /* at most one save every 15 seconds */
      };
      window.addEventListener('message', listener);
      state.leave = function(){ close(true); };
      if(kept){ save(); }
    }).catch(function(e){ opening = false; if(e.message !== 'signed out'){ toast(Steady.why() || 'The bot did not answer.', true); } });
  }

  /* ---------- Notes: the same notebooks as the panel's Notes tab (notes.js) ---------- */
  page('notes', 'Notes', 'study', function(root, alive){
    skeleton(root, 2);
    need('notes').then(function(){
      if(!alive()){ return; }
      root.textContent = '';
      var shown = window.NotesApp.mount(root, { ask: ask, press: press, say: function(text, bad){ toast(text, bad); } });
      state.leave = function(){ shown.leave(); if(window.NotesApp.isOpen()){ window.NotesApp.close(); } };
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'study');

  /* ---------- Scratch: scratch paper on its own, kept on this phone ---------- */
  page('scratch', 'Scratch', 'study', function(root, alive){
    root.className = 'scr-sheet';
    var top = document.querySelector('.top');
    function place(){ if(top && window.innerWidth < 700){ root.style.top = top.getBoundingClientRect().bottom + 'px'; } else { root.style.top = ''; } }
    /* after a rotation the bar's height changes as the safe edges are measured again, so look again once it settles */
    function placeSoon(){ place(); setTimeout(place, 300); setTimeout(place, 750); }
    place();
    window.addEventListener('resize', placeSoon);
    need('scratch').then(function(){
      if(alive()){ window.Scratch.sheet(root, 'phone', { calc: true, table: true }); }   /* with the calculator and the periodic table (scratch-tools.js) */
    }).catch(function(e){ if(alive()){ failed(root, e); } });
    state.leave = function(){ window.removeEventListener('resize', placeSoon); };
  }, 'study');

  /* ---------- Flashcards ---------- */
  /* Every card set, nearest test first (no due dates: Amil, Dec 15); a set opens its study page: Flashcards, Learn,
     Test and Match (study-cards.js, the same page the panel shows). */
  page('cards', 'Flashcards', 'study', function(root, alive){
    if(state.openSet){ var asked = state.openSet; state.openSet = null; study(root, asked); return; }   /* a set tapped on Study */
    skeleton(root, 2);
    ask('/panel/study').then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ unread(root); return; }
      var all = (r.body.items || []).filter(function(i){ return i.kind === 'cards' && !i.archived; })
        .sort(function(a, b){ return (a.test_date || '9999') < (b.test_date || '9999') ? -1 : 1; });
      if(!all.length){
        add(card(root), el('p', 'mid', 'No card sets yet'), el('p', 'note', 'Card sets you export to the study library land here.'));
        return;
      }
      var ul = add(card(root, 'Your sets'), el('ul', 'list')).lastChild;
      all.forEach(function(i){
        var b = el('button', 'item');
        b.type = 'button';
        b.addEventListener('click', function(){ study(root, i.id); });
        var sub = [i['class'], i.test, i.test_date ? 'test ' + dayText(i.test_date) : ''].filter(Boolean).join(' \u00b7 ');
        add(ul, add(el('li'), add(b, add(el('div', 'item-main'), el('div', 'item-title', i.title), el('div', 'item-sub', sub)), el('span', 'count', i.known ? i.known + ' of ' + i.count + ' known' : i.count + ' cards'), icon('chev', 'chev'))));
      });
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'study');
  function study(root, id){
    window.scrollTo(0, 0);
    $('back').onclick = renderTop;   /* back to the sets; leaving saves what was studied */
    var mine = state.run;
    if(!window.StudyCards){ root.textContent = ''; skeleton(root, 2); }
    need('cards').then(function(){
      if(mine !== state.run){ return; }
      window.StudyCards.open(root, id, {
        ask: ask,
        press: function(name, args){ return press(name, args); },
        say: function(text, bad){ toast(text, bad); },
        exit: renderTop,
        setLeave: function(fn){ state.leave = fn; },
        ownBack: true            /* the phone's top bar already has Back, so the set page does not add a second one */
      });
    }).catch(function(e){ if(mine === state.run){ failed(root, e); } });
  }

  /* ---------- the class coach (coach.js, shared with the full panel) ---------- */
  page('coach', 'Coach', 'study', function(root, alive){
    window.Coach.mount(root, { ask: ask, press: press, say: toast, alive: alive, card: function(parent, title){ return card(parent, title); }, btn: 'btn',
      open: function(m){ if(m.kind === 'cards'){ state.openSet = m.id; go('cards'); } else { openWorkbook(m.id); } },
      setLeave: function(fn){ state.leave = fn; } });
  }, 'study');

  /* ---------- Internships ---------- */
  /* His summer internship tracker on the phone (Amil, Dec 17), one tap into Productivity: the count toward his goal,
     the follow-ups that came due, and every internship as a card he swipes through, Target first, then Reach, then
     Safety. Each card is a workspace: the portal (a new tab, since career sites can't be shown inside another page),
     what it pays and needs, quick actions, his materials from Misc, a "why this company" draft and ready answers to
     copy, and a button that asks for answers tailored to that posting. Everything is copy only: nothing is filled in
     or submitted anywhere. The same buttons as the full panel's Internships tab, so each press is in the log.
     Sorted by due date, by how much he'd like it (stars) or by tier (Amil, Dec 17), with the one the bot keeps on his
     to-do list shown at the top. */
  var jobState = { tier: 'All', filter: 'All', find: '', at: null, want: '' };   /* want: what to scroll to once the page is drawn: the follow-ups (due) or the card picked (card) */
  var JOB_FIELDS = [['company', 'Company', 60], ['role', 'Role or program', 90], ['field', 'Field', 60],
                    ['place', 'Location', 60], ['freshman', 'Freshman friendly?', 80], ['when', 'When to apply', 60],
                    ['where', 'Where to apply', 30], ['pay', 'Pay', 40], ['needs', 'What it needs', 160],
                    ['contact', 'Contact or referral', 120]];
  var JOB_SORTS = { best: 'Best bet', due: 'Due date', like: "I'd like it", tier: 'Tier' };
  function jobStars(c, r){
    /* 1 to 5 stars: a tap sets his own, a tap on his own number puts the bot's guess back */
    var box = add(c, el('div', 'job-stars')).lastChild;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'How much you would like it: ' + r.interest + ' of 5' + (r.interest_mine ? ', set by you' : ', a guess from the field'));
    [1, 2, 3, 4, 5].forEach(function(n){
      var b = button(box, n <= r.interest ? '★' : '☆', 'quiet job-star' + (n <= r.interest ? ' on' : ''), function(btn){
        var back = r.interest_mine && n === r.interest;
        jobAct({ id: r.id, interest: back ? 0 : n }, btn, back ? 'Back to the bot\'s guess.' : n + ' of 5 for ' + r.company + '.');
      });
      b.setAttribute('aria-label', n + ' of 5');
      b.setAttribute('aria-pressed', n <= r.interest ? 'true' : 'false');
    });
    box.appendChild(el('span', 'meta', r.interest_mine ? 'yours' : 'guess'));
  }
  function jobKind(status){ return status === 'Offer' ? 'ok' : status === 'Not moving forward' || status === 'Withdrawn' ? 'bad' : ''; }
  function laterDay(days){
    var d = new Date(); d.setDate(d.getDate() + days);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function copyText(text, what){
    function fallback(){
      var t = el('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); toast((what || 'It') + ' is copied.'); } catch(e){ toast('Press and hold the text to copy it.', true); }
      t.remove();
    }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){ toast((what || 'It') + ' is copied.'); }).catch(fallback);
    } else { fallback(); }
  }
  function copyBlock(parent, title, text, what){
    var b = add(parent, el('div', 'job-copy')).lastChild;
    var top = add(b, el('div', 'job-copy-top')).lastChild;
    top.appendChild(el('span', 'label', title));
    button(top, 'Copy', 'quiet job-small', function(){ copyText(text, what); });
    b.appendChild(el('p', 'job-copy-text', text));
    return b;
  }
  function jobFile(f, b){
    b.disabled = true;
    ask('/panel/misc/file?id=' + encodeURIComponent(f.id)).then(function(r){
      b.disabled = false;
      if(r.status !== 200 || !r.body.data){ toast('That file could not be fetched.', true); return; }
      var raw = atob(r.body.data), bytes = new Uint8Array(raw.length);
      for(var i = 0; i < raw.length; i++){ bytes[i] = raw.charCodeAt(i); }
      var url = URL.createObjectURL(new Blob([bytes], { type: r.body.type || 'application/octet-stream' }));
      var link = el('a');
      link.href = url; link.download = r.body.name || f.name;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 10000);
    }).catch(function(e){ b.disabled = false; if(e.message !== 'signed out'){ toast('The bot did not answer. Try again in a minute.', true); } });
  }
  function jobRow(list, r){
    var b = el('button', 'item');
    b.type = 'button';
    b.addEventListener('click', function(){ jobState.tier = 'All'; jobState.filter = 'All'; jobState.find = ''; jobState.at = r.id; jobState.want = 'card'; render(); });
    var sub = [r.role, r.applied ? 'applied ' + dayText(r.applied) : r.when].filter(Boolean).join(' · ');
    var side = add(el('div', 'job-side'), el('span', 'pill bad', 'Follow up'));
    add(list, add(el('li'), add(b, add(el('div', 'item-main'), el('div', 'item-title', r.company), sub ? el('div', 'item-sub', sub) : null), side)));
  }
  function jobAct(args, b, good){
    press('internships_edit', args, b).then(function(x){ if(told(x)){ jobState.at = args.id; render(); toast(good); } }).catch(function(){});
  }
  /* a new status in one press, with the way back: the follow-up and the interview mark as they were */
  function jobStatus(r, to, b, good){
    press('internships_edit', { id: r.id, status: to }, b).then(function(x){
      if(!told(x)){ return; }
      jobState.at = r.id; render();
      toast(good, false, { label: 'Undo', run: function(u){
        press('internships_edit', { id: r.id, status: r.status, follow_up: r.follow_up || '', interviewed: !!r.interviewed }, u).then(function(y){
          if(told(y)){ jobState.at = r.id; render(); toast(r.company + ' is back to ' + r.status + '.'); }
        }).catch(function(){});
      } });
    }).catch(function(){});
  }
  function jobHelp(r, b){
    press('internships_help', { id: r.id }, b).then(function(x){
      if(told(x)){ jobState.at = r.id; render(); toast('Asked. You get a text when the answers are back.'); }
    }).catch(function(){});
  }
  function jobCard(deck, r, d, at, total){
    var c = add(deck, el('article', 'job-card')).lastChild;
    c.setAttribute('data-job', r.id);
    c.setAttribute('aria-label', r.company + ', ' + (at + 1) + ' of ' + total);
    var top = add(c, el('div', 'job-top')).lastChild;
    top.appendChild(el('span', 'job-tier ' + (r.tier || 'reach').toLowerCase(), r.tier || 'No tier'));
    top.appendChild(el('span', 'meta', (at + 1) + ' of ' + total));
    c.appendChild(el('h3', 'job-name', r.company));
    var sub = [r.role, r.place].filter(Boolean).join(' · ');
    if(sub){ c.appendChild(el('p', 'item-sub', sub)); }
    var pills = add(c, el('div', 'job-pills')).lastChild;
    pills.appendChild(el('span', 'pill ' + jobKind(r.status), r.status || 'Not started'));
    if(r.open === 'open'){ pills.appendChild(el('span', 'pill ok', 'Open now')); }
    if(r.open === 'closed'){ pills.appendChild(el('span', 'pill bad', 'Closed')); }
    if(r.due){ pills.appendChild(el('span', 'pill bad', 'Follow-up due')); }
    if(r.summer_words){ pills.appendChild(el('span', 'pill ' + (r.summer === 'yes' ? 'ok' : r.summer === 'no' || r.summer === 'ineligible' ? 'bad' : ''), r.summer_words)); }
    if(r.on_todo){ pills.appendChild(el('span', 'pill ok', 'On your to-do list')); }
    if(r.interest){ jobStars(c, r); }
    var facts = add(c, el('dl', 'job-facts')).lastChild;
    [['Due', r.deadline ? dayText(r.deadline) : ''], ['When', r.when], ['Freshmen', r.freshman], ['Pay', r.pay], ['Needs', r.needs], ['Contact', r.contact],
     ['Applied', r.applied ? dayText(r.applied) : ''], ['Follow up', r.follow_up ? dayText(r.follow_up) : '']].forEach(function(f){
      if(!f[1]){ return; }
      facts.appendChild(el('dt', '', f[0])); facts.appendChild(el('dd', '', f[1]));
    });
    var a = add(c, el('div', 'btns job-acts')).lastChild;
    if(r.link && /^https:\/\//.test(r.link)){
      var link = el('a', 'btn main', 'Open portal ↗');
      link.href = r.link; link.target = '_blank'; link.rel = 'noopener noreferrer';
      a.appendChild(link);
    }
    if(r.status === 'Not started'){ button(a, 'Mark started', 'quiet', function(b){ jobAct({ id: r.id, status: 'Started' }, b, r.company + ': started.'); }); }
    if(r.status === 'Not started' || r.status === 'Started'){ button(a, 'I applied', 'quiet', function(b){ jobAct({ id: r.id, status: 'Applied' }, b, 'Counted ' + r.company + '.'); }); }
    if(r.status === 'Applied'){ button(a, 'Interview', 'quiet', function(b){ jobStatus(r, 'Interviewing', b, r.company + ': interviewing.'); }); }
    if(r.status === 'Interviewing'){ button(a, 'Offer', 'quiet', function(b){ jobStatus(r, 'Offer', b, 'An offer from ' + r.company + '.'); }); }
    if(r.status === 'Applied' || r.status === 'Interviewing'){
      button(a, 'Said no', 'quiet', function(b){ jobStatus(r, 'Not moving forward', b, r.company + ' is closed.'); });
      button(a, 'Follow up in 1 wk', 'quiet', function(b){ jobAct({ id: r.id, follow_up: laterDay(7) }, b, 'Follow-up set.'); });
      button(a, '2 wk', 'quiet', function(b){ jobAct({ id: r.id, follow_up: laterDay(14) }, b, 'Follow-up set.'); });
    }
    button(a, 'Edit', 'quiet', function(){ jobSheet(r, d); });
    var m = d.materials || {};
    var files = add(c, el('div', 'job-files')).lastChild;
    files.appendChild(el('span', 'label', 'Your materials'));
    if(!m.on || !(m.files || []).length){ files.appendChild(el('span', 'meta', 'Add your resume under More, Files and it shows here.')); }
    (m.files || []).forEach(function(f){ button(files, f.name + ' ↓', 'quiet job-small', function(b){ jobFile(f, b); }); });
    if(r.why){ copyBlock(c, 'Why this company (draft)', r.why, 'The answer'); }
    var h = r.help || {}, help = add(c, el('div', 'job-help')).lastChild;
    if(window.Apply.line(help, machine(function(){ return c.isConnected; }), applyNow, r.id, r.status)){ /* the machine has it */ }
    else if(h.job){
      help.appendChild(el('p', 'meta', 'Tailored answers asked for ' + when(h.at) + '.'));
      button(help, 'Read them', 'quiet', function(b){
        b.disabled = true;
        ask('/panel/jobs?id=' + encodeURIComponent(h.job)).then(function(x){
          b.disabled = false;
          if(x.status !== 200){ toast('That could not be read just now.', true); return; }
          if(x.body.status !== 'done' || !x.body.text){ toast(x.body.status === 'late' ? 'It is taking longer than usual.' : 'Not back yet.'); return; }
          var old = help.querySelector('.job-copy'); if(old){ old.remove(); }
          copyBlock(help, 'Tailored answers (drafts)', x.body.text, 'The tailored answers');
        }).catch(function(e){ b.disabled = false; if(e.message !== 'signed out'){ toast('The bot did not answer. Try again in a minute.', true); } });
      });
    } else if(d.help_ready){
      button(help, 'Get tailored answers', 'quiet', function(b){ jobHelp(r, b); });
      help.appendChild(el('p', 'meta', 'Drafts answers to this posting\'s questions in your voice. Nothing is sent anywhere.'));
    }
    var answers = d.answers || [];
    if(answers.length){
      var more = add(c, el('details', 'job-more')).lastChild;
      more.appendChild(el('summary', '', 'Ready answers (' + answers.length + ')'));
      more.addEventListener('toggle', function(){
        if(!more.open || more.getAttribute('data-filled')){ return; }
        more.setAttribute('data-filled', '1');
        answers.forEach(function(x){ copyBlock(more, x.q, x.a, 'The answer'); });
      });
    }
    if(r.notes){ c.appendChild(el('p', 'note', r.notes)); }
  }
  function jobSheet(r, d){
    sheet(function(body, me){
      body.appendChild(el('h3', '', r.company));
      if(r.role){ body.appendChild(el('p', 'meta', r.role)); }
      var inputs = {};
      function field(name, label, most, type){
        var f = add(body, add(el('label', 'field'), el('span', 'label', label))).lastChild;
        var i = el('input', 'input');
        i.type = type || 'text';
        if(most){ i.maxLength = most; }
        i.value = r[name] || '';
        i.autocapitalize = 'off';
        f.appendChild(i);
        inputs[name] = i;
      }
      function choose(name, label, options){
        var f = add(body, add(el('label', 'field'), el('span', 'label', label))).lastChild;
        var sel = el('select', 'input');
        options.forEach(function(o){ var op = el('option', '', o || '–'); op.value = o; sel.appendChild(op); });
        sel.value = r[name] || options[0];
        f.appendChild(sel);
        inputs[name] = sel;
      }
      function area(name, label, most){
        var f = add(body, add(el('label', 'field'), el('span', 'label', label))).lastChild, t = el('textarea', 'input');
        t.rows = 4; t.maxLength = most; t.value = r[name] || '';
        f.appendChild(t);
        inputs[name] = t;
      }
      choose('status', 'Status', d.statuses);
      choose('tier', 'Tier', d.tiers || []);
      field('deadline', 'Due date', 10, 'date');
      var sw = add(body, add(el('label', 'field'), el('span', 'label', 'Summer 2027'))).lastChild, summer = el('select', 'input');
      Object.keys(d.summers || {}).forEach(function(k){ var op = el('option', '', d.summers[k]); op.value = k; summer.appendChild(op); });
      summer.value = r.summer || '';
      sw.appendChild(summer);
      field('applied', 'Date applied', 10, 'date');
      field('follow_up', 'Follow-up date', 10, 'date');
      area('notes', 'Notes', 600);
      var check = add(body, el('label', 'job-check')).lastChild, cb = el('input');
      cb.type = 'checkbox'; cb.checked = !!r.interviewed;
      add(check, cb, el('span', '', 'Had an interview'));
      /* the rest of the row, folded away: most changes are the status and the dates */
      var more = el('details', 'job-more');
      add(more, el('summary', '', 'More details'));
      var keep = body;
      body = more;
      JOB_FIELDS.forEach(function(f){ field(f[0], f[1], f[2]); });
      field('link', 'Portal link (https)', 300, 'url');
      area('why', 'Why this company (your draft)', 900);
      body = keep;
      body.appendChild(more);
      var mine = 'job:' + r.id + ':';
      Object.keys(inputs).forEach(function(k){ if(inputs[k].tagName !== 'SELECT' && inputs[k].type !== 'date'){ Steady.draft(inputs[k], mine + k); } });
      var a = add(body, el('div', 'btns two')).lastChild;
      button(a, 'Save', 'main', function(b){
        var args = { id: r.id, interviewed: cb.checked };
        Object.keys(inputs).forEach(function(k){ args[k] = inputs[k].value; });
        /* a due date or Summer 2027 mark is sent only when he changed it, so the bot's own stays the bot's */
        if(args.deadline === (r.deadline || '')){ delete args.deadline; }
        if(summer.value !== (r.summer || '')){ args.summer = summer.value; }
        press('internships_edit', args, b).then(function(x){ if(told(x)){ Steady.sent(mine + '*'); me.close(); jobState.at = r.id; render(); toast('Saved.'); } }).catch(function(){});
      });
      button(a, 'Cancel', 'quiet', function(){ Steady.sent(mine + '*'); me.close(); });
      var c = add(body, el('div', 'btns')).lastChild;
      twice(c, 'Remove', 'Tap again to remove', 'danger', function(b){
        press('internships_remove', { id: r.id }, b).then(function(x){ if(told(x)){ me.close(); jobState.at = null; render(); toast('Removed ' + r.company + '.'); } }).catch(function(){});
      });
    });
  }
  function jobAdd(d){
    sheet(function(body, me){
      body.appendChild(el('h3', '', 'Add an internship'));
      var inputs = {};
      [['company', 'Company', 60, 'text'], ['role', 'Role or program', 90, 'text'], ['link', 'Portal link (https)', 300, 'url'], ['notes', 'Notes', 600, 'text']].forEach(function(f){
        var w = add(body, add(el('label', 'field'), el('span', 'label', f[1]))).lastChild, i = el('input', 'input');
        i.type = f[3]; i.maxLength = f[2];
        w.appendChild(i);
        inputs[f[0]] = i;
        Steady.draft(i, 'job:new:' + f[0]);
      });
      [['tier', 'Tier', d.tiers || []], ['status', 'Status', d.statuses]].forEach(function(f){
        var sw = add(body, add(el('label', 'field'), el('span', 'label', f[1]))).lastChild, sel = el('select', 'input');
        f[2].forEach(function(o){ var op = el('option', '', o); op.value = o; sel.appendChild(op); });
        if(f[0] === 'tier'){ sel.value = 'Reach'; }
        sw.appendChild(sel);
        inputs[f[0]] = sel;
      });
      var a = add(body, el('div', 'btns two')).lastChild;
      button(a, 'Add', 'main', function(b){
        var args = {};
        Object.keys(inputs).forEach(function(k){ args[k] = inputs[k].value; });
        if(!args.company.trim()){ inputs.company.focus(); return; }
        press('internships_add', args, b).then(function(x){
          if(told(x)){ Steady.sent('job:new:*'); me.close(); jobState = { tier: 'All', filter: 'All', find: '', at: x.body.id }; render(); toast('Added ' + args.company.trim() + '.'); }
        }).catch(function(){});
      });
      button(a, 'Cancel', 'quiet', function(){ Steady.sent('job:new:*'); me.close(); });
      setTimeout(function(){ inputs.company.focus(); }, 250);
    });
  }
  /* The internship machine (apply.js): what is ready to review sits on top of the tracker, and one opens as its own page */
  var applyNow = null;
  function machine(alive){
    return { ask: ask, press: press, told: told, say: toast, button: button, twice: twice, input: 'input', linkClass: 'btn main', share: true,
      card: function(parent, title){ return card(parent, title); }, alive: alive, again: function(){ render(); },
      open: function(id){ state.applyId = id; go('apply'); }, close: function(){ goBack(); } };
  }
  page('apply', 'Review', 'study', function(root, alive){
    if(!state.applyId){ state.applyId = window.Apply.last(); }   /* reloaded here: the one he had open */
    if(!state.applyId){ go('internships'); return; }
    window.Apply.review(root, machine(alive), state.applyId);
  }, 'internships');
  page('internships', 'Internships', 'study', function(root, alive){
    skeleton(root, 3);
    Promise.all([ask('/panel/internships'), ask('/panel/apply').catch(function(){ return { status: 0 }; })]).then(function(both){
      var x = both[0];
      if(!alive()){ return; }
      applyNow = both[1].status === 200 ? both[1].body : null;
      root.textContent = '';
      if(x.status !== 200){ unread(root); return; }
      var d = x.body;
      if(d.on === false){ root.appendChild(el('p', 'empty center', 'Internships are switched off on the bot.')); return; }
      var rows = d.rows || [], picks = d.picks || [], tiers = d.tiers || [];
      window.Apply.queue(root, machine(alive), applyNow);
      /* the count */
      var top = card(root, 'Applications', 'Add', function(){ jobAdd(d); });
      add(top, el('div', 'big', d.count + ' of ' + d.goal));
      meter(top, Math.min(d.count, d.goal), d.goal);
      top.appendChild(el('p', 'meta', 'This week ' + d.this_week + ' · interviews ' + d.interviews + ' · offers ' + d.offers));
      var due = rows.filter(function(r){ return r.due; });
      if(due.length){
        var dc = card(root, due.length === 1 ? 'Follow-up due' : due.length + ' follow-ups due'), dl = add(dc, el('ul', 'list')).lastChild;
        due.forEach(function(r){ jobRow(dl, r); });
      } else if(d.next_follow_up){
        top.appendChild(el('p', 'meta', 'Next follow-up: ' + d.next_follow_up.company + ' on ' + dayText(d.next_follow_up.day)));
      }
      /* the one the bot keeps on his to-do list */
      if(d.todo && d.sorts){
        var t = d.todo, first = rows.filter(function(r){ return r.id === d.top; })[0];
        var oc = card(root, 'On your to-do list', t.on ? 'Turn off' : 'Turn on', function(){
          press('internships_todo', { on: !t.on }, null).then(function(x){ if(told(x)){ render(); toast(t.on ? 'Off. It comes off your list.' : 'On.'); } }).catch(function(){});
        });
        if(!t.on){ oc.appendChild(el('p', 'note', 'Off. No internship is put on your to-do list.')); }
        else if(!first){ oc.appendChild(el('p', 'empty', 'Nothing left to apply to.')); }
        else {
          var ob = el('button', 'item job-todo');
          ob.type = 'button';
          ob.addEventListener('click', function(){ jobState.tier = 'All'; jobState.filter = 'All'; jobState.find = ''; jobState.at = first.id; jobState.want = 'card'; render(); });
          add(oc, add(el('ul', 'list'), add(el('li'), add(ob, add(el('div', 'item-main'), el('div', 'item-title', t.wanted || first.company),
            el('div', 'item-sub', t.problem ? 'Could not be written to your list: ' + t.problem :
              t.text === t.wanted && t.checked ? 'On today\'s list. Check it off there when you apply.' : 'Goes on today\'s list within 10 minutes.'))))));
        }
        chips(oc, [['target', 'Soonest-due target'], ['sort', 'Top of my sort']], t.on ? t.pick : '', function(v, b, row){
          press('internships_todo', { pick: v, on: true }, b).then(function(x){ if(told(x)){ press1(row, b); render(); toast('Changed.'); } }).catch(function(){});
        }, 'inset job-chips');
      }
      /* the cards */
      if(tiers.indexOf(jobState.tier) < 0){ jobState.tier = 'All'; }
      var statuses = ['All'].concat((d.statuses || []).filter(function(s){ return rows.some(function(r){ return r.status === s; }); }));
      if(statuses.indexOf(jobState.filter) < 0){ jobState.filter = 'All'; }
      var tc = card(root, 'Internships · ' + rows.length);
      /* One button for the sort, the tiers and the statuses (from the reels Amil sent: the fewer choices on
         screen, the faster the pick). It names what is on, and the sheet it opens holds all three. */
      var fb = button(tc, '', 'wide job-filter', filters);
      function count(key, v, none){ return rows.filter(function(r){ return (r[key] || none) === v; }).length; }
      function nameFilter(){
        var on = [d.sorts ? JOB_SORTS[d.sort] || d.sort : '', jobState.tier === 'All' ? '' : jobState.tier, jobState.filter === 'All' ? '' : jobState.filter];
        fb.textContent = 'Sort and filter: ' + (on.filter(Boolean).join(' · ') || 'all');
      }
      function filters(){
        sheet(function(body, me){
          function group(title, options, now, pick){
            add(body, el('p', 'label', title));
            chips(body, options, now, function(v, b, row){ if(v !== now){ now = v; pick(v, b, row); } }, 'inset');
          }
          function local(key){
            return function(v, b, row){ jobState[key] = v; jobState.at = null; press1(row, b); nameFilter(); fill(); };
          }
          if(d.sorts){
            group('Sort', d.sorts.map(function(h){ return [h, JOB_SORTS[h] || h]; }), d.sort, function(h, b){
              press('internships_sort', { sort: h }, b).then(function(x){ if(told(x)){ jobState.at = null; render(); } }).catch(function(){});
            });
          }
          group('Tier', [['All', 'All ' + rows.length]].concat(tiers.map(function(v){ return [v, v + ' ' + count('tier', v, 'Reach')]; })), jobState.tier, local('tier'));
          group('Status', statuses.map(function(v){ return [v, v === 'All' ? 'Any status ' + rows.length : v + ' ' + count('status', v)]; }), jobState.filter, local('filter'));
          button(add(body, el('div', 'btns')).lastChild, 'Done', 'main wide', function(){ me.close(); });
        });
      }
      nameFilter();
      var find = el('input', 'input job-find');
      find.type = 'search'; find.placeholder = 'Find a company, field or place'; find.value = jobState.find;
      find.setAttribute('aria-label', 'Find in the tracker');
      tc.appendChild(find);
      var holder = add(tc, el('div')).lastChild;
      function fill(){
        holder.textContent = '';
        var q = jobState.find.trim().toLowerCase();
        var shown = rows.filter(function(r){
          if(jobState.tier !== 'All' && (r.tier || 'Reach') !== jobState.tier){ return false; }
          if(jobState.filter !== 'All' && r.status !== jobState.filter){ return false; }
          return !q || [r.company, r.role, r.field, r.place, r.notes, r.needs].join(' ').toLowerCase().indexOf(q) >= 0;
        });
        if(!shown.length){ holder.appendChild(el('p', 'empty', 'Nothing here.')); return; }
        var nav = add(holder, el('div', 'job-nav')).lastChild;
        var deck = el('div', 'job-deck');
        button(nav, '‹', 'quiet job-arrow', function(){ step(-1); }).setAttribute('aria-label', 'Previous internship');
        var where = add(nav, el('span', 'meta job-where')).lastChild;
        button(nav, '›', 'quiet job-arrow', function(){ step(1); }).setAttribute('aria-label', 'Next internship');
        holder.appendChild(deck);
        shown.forEach(function(r, i){ jobCard(deck, r, d, i, shown.length); });
        function current(){
          var w = deck.firstChild ? deck.firstChild.getBoundingClientRect().width + 10 : 0;
          return w ? Math.max(0, Math.min(shown.length - 1, Math.round(deck.scrollLeft / w))) : 0;
        }
        function mark(i){ where.textContent = shown[i].company + ' · ' + (i + 1) + ' of ' + shown.length; jobState.at = shown[i].id; }
        function step(by){
          var i = Math.max(0, Math.min(shown.length - 1, current() + by));
          deck.scrollTo({ left: deck.children[i].offsetLeft - deck.firstChild.offsetLeft, behavior: 'smooth' });
        }
        deck.addEventListener('scroll', function(){ clearTimeout(deck.t); deck.t = setTimeout(function(){ mark(current()); }, 80); });
        var start = Math.max(0, shown.map(function(r){ return r.id; }).indexOf(jobState.at));
        mark(start);
        if(start > 0){ setTimeout(function(){ deck.scrollLeft = deck.children[start].offsetLeft - deck.firstChild.offsetLeft; }, 0); }
      }
      find.addEventListener('input', function(){ jobState.find = find.value; jobState.at = null; fill(); });
      fill();
      /* the ready answers, to copy */
      var answers = d.answers || [];
      if(answers.length){
        var ac = card(root, 'Ready answers');
        ac.appendChild(el('p', 'note', 'Drafted in your voice from your resume. Copy one into a form and change what fits. You can edit them in the full panel.'));
        answers.forEach(function(x){
          var dt = add(ac, el('details', 'job-more')).lastChild;
          dt.appendChild(el('summary', '', x.q));
          copyBlock(dt, 'Your answer', x.a, 'The answer');
        });
      }
      /* the daily picks */
      var pc = card(root, 'Daily picks');
      var h = d.pick_hours || [], t = function(a, b){ return (a % 12 || 12) + ':' + (b < 10 ? '0' : '') + b + (a < 12 ? ' AM' : ' PM'); };
      pc.appendChild(el('p', 'note', d.break_on && h.length === 4 ?
        'On break weekdays, one internship is texted to you between ' + t(h[0], h[1]) + ' and ' + t(h[2], h[3]) + '.' :
        'The daily pick only runs over a break.'));
      if(!picks.length){ pc.appendChild(el('p', 'empty', 'No picks yet.')); }
      else {
        var pl = add(pc, el('ul', 'list')).lastChild;
        picks.slice(0, 6).forEach(function(p){
          var li = add(pl, el('li', 'padded')).lastChild;
          var line = add(el('div', 'row'), add(el('div', 'item-main'), el('div', 'item-title', (p.role ? p.role + ' at ' : '') + p.company),
            el('div', 'item-sub', [dayText(p.day), p.pay, p.place].filter(Boolean).join(' · '))));
          li.appendChild(line);
          if(p.answer === 'applied'){ line.appendChild(el('span', 'pill ok', 'Applied')); }
          else {
            button(line, 'I applied', 'quiet job-small', function(b){
              press('internships_pick_applied', { id: p.id }, b).then(function(x){ if(told(x)){ render(); toast('Counted.'); } }).catch(function(){});
            });
          }
        });
      }
      root.appendChild(el('p', 'meta', 'You can also text the Assistant "applied to …".'));
      var to = jobState.want === 'due' ? dc : jobState.want === 'card' ? tc : null;
      jobState.want = '';
      if(to){ setTimeout(function(){ if(alive()){ showRow(to.parentNode); } }, 80); }   /* after a held page is let go (holdPlace) */
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'study');

  /* ---------- New idea ---------- */
  var COLORS = ['yellow', 'green', 'blue', 'pink', 'orange', 'white'];
  page('idea', 'New idea', 'more', function(root){
    var c = card(root);
    var input = el('textarea', 'input');
    input.rows = 5; input.maxLength = 600; input.placeholder = 'What is the idea?'; input.setAttribute('aria-label', 'The idea');
    Steady.draft(input, 'idea');
    c.appendChild(input);
    var color = 'yellow';
    chips(c, COLORS.map(function(k){ return [k, k]; }), color, function(k, b, row){ color = k; press1(row, b); }, 'inset');
    var a = add(root, el('div', 'btns')).lastChild;
    button(a, 'Save to Ideas', 'main wide', function(b){
      var text = input.value.trim();
      if(!text){ input.focus(); return; }
      press('board_add', { board: 'ideas', text: text, color: color }, b).then(function(r){
        if(told(r, r.body.queued ? 'Saved on this phone. It goes to your Ideas board when you have signal.' : 'Saved to your Ideas board.')){ Steady.sent('idea'); input.value = ''; }
      }).catch(function(){});
    });
    root.appendChild(el('p', 'meta', 'Arrange the board in the full panel.'));
    setTimeout(function(){ input.focus(); }, 250);
  }, 'more');

  /* ---------- Chat: the Assistant, and Hermes or a model at home ----------
     Both are chat-view.js, the same chat the panel has (Amil, Dec 24). Past chats and New chat sit in the top bar. */
  function chatPage(name, title, tab, back, what){
    page(name, title, tab, function(root, alive){
      state.leave = window.ChatView[what](root, { ask: ask, press: press, say: toast, alive: alive, tools: document.querySelector('.top'), focus: state.typeNow });
      state.typeNow = false;
    }, back);
  }
  chatPage('chat', 'Chat', 'more', 'more', 'assistant');
  chatPage('hermes', 'Hermes', 'homelab', 'homelab', 'lab');

  /* ---------- the closet (closet.js), and one piece with what goes with it ---------- */
  function closet(view){
    return function(root, alive){
      root.classList.add('cl-root');
      skeleton(root, 2);
      need('closet').then(function(){
        if(!alive()){ return; }
        root.textContent = '';
        window.Closet[view](root, { ask: ask, press: press, say: toast, alive: alive, sheet: sheet, twice: twice, btn: 'btn', chip: 'chip', input: 'input',
          open: function(){ if(state.route === 'piece'){ render(); } else { go('piece'); } }, back: goBack });
      }).catch(function(e){ if(alive()){ failed(root, e); } });
    };
  }
  page('closet', 'Closet', 'more', closet('mount'), 'more');
  page('piece', 'Closet', 'more', closet('piece'), 'closet');

  /* ---------- Notifications (phone-push.js) ---------- */
  page('alerts', 'Notifications', 'more', function(root, alive){
    window.PhonePush.page(root, alive, { el: el, add: add, ask: ask, press: press, told: told, toast: toast, card: card,
      button: button, skeleton: skeleton, unread: unread, failed: failed, render: render });
  }, 'more');

  /* ---------- Pause and switches ---------- */
  page('switches', 'Switches', 'more', function(root, alive){
    skeleton(root, 2);
    function setSwitch(name, value, btn, good){
      press('switch_set', { name: name, value: value }, btn).then(function(r){ render(); told(r, good); }).catch(function(){});
    }
    ask('/panel/switches').then(function(r){
      if(!alive()){ return; }
      root.textContent = '';
      if(r.status !== 200){ unread(root); return; }
      var w = r.body;
      setPaused(w.paused);
      var c = card(root, 'Pause everything');
      c.appendChild(el('p', 'note', (w.paused ? 'Stopped now' : 'Stops') + ': agent runs, sending email, check-ins.'));
      c.appendChild(el('p', 'note', 'Keeps working: texts, to-dos, the tracker, reminders.'));
      var a = add(c, el('div', 'btns gap')).lastChild;
      if(w.paused){
        button(a, 'Turn everything back on', 'go wide', function(b){ press('resume_all', {}, b).then(function(r){ render(); told(r, 'Everything is back on.'); }).catch(function(){}); });
      } else {
        twice(a, 'Pause everything', 'Tap again to pause', 'danger wide', function(b){
          press('pause_all', {}, b).then(function(r){
            render();   /* a redraw clears the toast, so it comes first */
            told(r, 'Paused.' + ((r.body.stopped || []).length ? ' Stopped ' + plural(r.body.stopped.length, 'running job') + '.' : ''));
          }).catch(function(){});
        });
      }
      if(w.unsaved){ c.appendChild(el('p', 'note', 'The last change is in place but was not saved (' + w.unsaved + '), so a restart would lose it.')); }

      if(w.gaming && w.gaming.available){
        var gm = w.gaming, gway = gm.state !== 'off';
        c = card(root, 'Gaming mode');
        c.appendChild(el('p', 'note', ({off: 'Moves the bot to the Mac, then reboots the desktop into Windows. Use Back to Linux there and the bot moves back by itself after a test job.',
          going: 'Moving the bot to the Mac. The desktop reboots once the Mac has it.', reboot: 'The Mac has the bot. The desktop is rebooting into Windows.',
          windows: 'In Windows. The Mac has the bot, with no alarms. Back to Linux brings it back.'})[gm.state] || gm.state));
        var ga = add(c, el('div', 'btns gap')).lastChild;
        if(gway){
          button(ga, gm.state === 'windows' ? 'Stop waiting quietly' : 'Call it off', 'wide', function(b){
            press('gaming_mode', { on: false }, b).then(function(r){ render(); told(r, 'Gaming mode is off.'); }).catch(function(){});
          });
        } else {
          twice(ga, 'Gaming mode', 'Tap again to start', 'go wide', function(b){
            press('gaming_mode', { on: true }, b).then(function(r){ render(); told(r, 'Moving the bot to the Mac first.'); }).catch(function(){});
          });
        }
      }

      c = card(root, 'Switches');
      var list = add(c, el('ul', 'list')).lastChild;
      if(w.paused){ c.insertBefore(el('p', 'note', 'Everything is paused, so none of these run. They go back to what is set here when you turn it on again.'), list); }
      function row(title, sub, on, onFlip){
        var li = add(list, el('li', w.paused ? 'resting' : '')).lastChild, box = add(li, el('div', 'item')).lastChild;
        add(box, add(el('div', 'item-main'), el('div', 'item-title', title), el('div', 'item-sub', sub)));
        var s = el('button', 'switch');
        s.type = 'button'; s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', on ? 'true' : 'false'); s.setAttribute('aria-label', title);
        s.addEventListener('click', function(){ onFlip(!on, s); });
        box.appendChild(s);
      }
      row('Check-ins', w.heartbeat === 'live' ? 'Texts you when it has something.' : w.heartbeat === 'off' ? 'Off.' : 'Not on or off right now. Tap to turn it on.',
          w.heartbeat === 'live', function(on, b){ setSwitch('heartbeat', on ? 'live' : 'off', b, on ? 'Check-ins are on.' : 'Check-ins are off.'); });
      /* On or off is one kind of switch everywhere. Only a setting with a third value gets chips. */
      function setting(title, sub, name, now, words, third){
        function say(v){ return words + (v === 'on' ? ' is on.' : v === 'off' ? ' is off.' : ' only watches.'); }
        if(now === 'on' || now === 'off'){ row(title, sub, now === 'on', function(on, b){ setSwitch(name, on ? 'on' : 'off', b, say(on ? 'on' : 'off')); }); return; }
        var li = add(list, el('li', 'padded' + (w.paused ? ' resting' : ''))).lastChild;
        add(li, el('div', 'item-title', title), el('div', 'item-sub', sub));
        chips(li, [['on', 'On']].concat(third && third[0] === now ? [third] : [], [['off', 'Off']]), now, function(v, b){   /* any other mode: neither chip is on */
          if(now !== v){ setSwitch(name, v, b, say(v)); }
        }, 'inset');
      }
      setting('Inbox watch', 'Sorts new mail, drafts replies, texts you.', 'inbox_watch', w.inbox_watch, 'The inbox watch');
      if(w.precheck){ setting('Pre-check', 'Skips a check-in run when the local model sees nothing new.', 'heartbeat_precheck', w.precheck, 'Pre-check', ['shadow', 'Watch only']); }   /* only where the bot has a local model */
      if(w.art){ setting('Themed backgrounds', 'Art from the Mac behind the morning card. Words stay drawn by code.', 'art', w.art, 'The themed background'); }   /* only where the bot knows the Mac's art service (Dec 17) */
      if(w.zone){
        var z = w.zone;
        c = card(root, 'Time zone');
        c.appendChild(el('p', 'note', 'Now ' + z.label + ', ' + hm(z.now.slice(11)) + ' there' +
          (z.away ? '. Class times stay Eastern and show in this zone (' + hm(z.school_now.slice(11)) + ' at school).' : '.')));
        var zones = (z.choices || []).map(function(o){ return [o.zone, o.label]; });
        if(!zones.some(function(o){ return o[0] === z.zone; })){ zones.unshift([z.zone, z.label]); }
        chips(c, zones, z.zone, function(v, b, row){
          if(z.zone !== v){ press1(row, b); setSwitch('time_zone', v === 'America/New_York' ? '' : v, b, 'Times now follow ' + b.textContent + '.'); }
        }, 'inset');
      }
      if(w.recipes_on && w.recipes.length){
        c = card(root, 'Recipes');
        list = add(c, el('ul', 'list')).lastChild;
        w.recipes.forEach(function(rc){
          row(rc.name, rc.when + (rc.on && rc.next ? ' · next ' + rc.next : ''), rc.on, function(on, b){
            press('recipe_switch', { number: rc.n, on: on }, b).then(function(x){ render(); told(x, rc.name + (on ? ' is on.' : ' is off.')); }).catch(function(){});
          });
        });
      }
      var more = add(root, el('ul', 'list menu')).lastChild, caps = el('a', 'item plain');
      caps.href = 'panel.html?app#settings';
      add(more, add(el('li'), add(caps, icon('gear', 'icon'), add(el('div', 'item-main'), el('div', 'item-title', 'Texts per day and spending caps'), el('div', 'item-sub', 'In the full panel')), icon('chev', 'chev'))));
    }).catch(function(e){ if(alive()){ failed(root, e); } });
  }, 'more');

  /* =====================================================================
     Signing in and out
     ===================================================================== */
  function signedOut(message){
    Login.forget();
    ask.forget();
    ask.plain();
    Steady.quiet();
    waking(false);
    closeSheet();
    $('app').hidden = true;
    $('gate').hidden = false;
    form.reset();
    form.say(message || '', false);
  }
  function loadHome(){
    return ask('/panel/home').then(function(r){
      if(r.status !== 200){ failedRead = true; throw new Error('status ' + r.status); }
      state.device = r.body.device && r.body.device.label;
      setPaused(r.body.paused);
      state.old = !!r.body.kept;   /* the kept answer (offline.js): the bot did not give a new one */
      return true;
    });
  }
  /* A failed first load is no signal or the bot starting up, not a lost login: only a 401 shows the password form.
     Until then this screen says which one it is and starts by itself when the bot answers. */
  function waking(on){
    $('gate').classList.toggle('waking', !!on);
    $('gatetitle').textContent = !on ? 'Sign in' : Steady.state === 'offline' ? 'No signal' : 'Waking the bot';
    $('retry').hidden = !on;
  }

  /* The screen's safe edges (notch, island, home bar, the open Duo's status strip), measured in pixels and set as
     --top, --bottom, --left and --right. iOS keeps a stale env(safe-area-inset-*) in a CSS variable after a turn or
     fold (Amil, Dec 13), so each measure uses a fresh probe, again on every tab change, workbook open, return, fold,
     turn and resize. */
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
    /* Sideways with the island in a side strip (the unfolded Duo), nothing sits at the top, so the top edge is 0
       even if iOS reports one. The raw number is kept for the hold-reload readout. (phone.html asks for the
       "black-translucent" status bar, so the app runs to the top of the screen.) */
    got.rawTop = got.top;
    var strip = window.innerWidth > window.innerHeight && (got.left > 0 || got.right > 0);
    if(strip){ got.top = 0; }
    /* With nothing at the top, a bar along the top edge runs into the screen's round corners (Amil, Dec 15: the
       workbook's Study button at the top left got cut off), so phone.css keeps such bars clear of them */
    document.documentElement.classList.toggle('side-strip', strip);
    ['top', 'bottom', 'left', 'right'].forEach(function(k){
      var v = got[k] + 'px';
      if(root.getPropertyValue('--' + k) !== v){ root.setProperty('--' + k, v); }
    });
    return got;
  }
  /* The iPhone's keyboard covers the page instead of shortening it, so a sheet's buttons and the tracker's Split box sat
     under it. --kb is how much of the bottom it covers and --vvh the height left; phone.css lifts them (html.keyed). */
  function keyboardRoom(){
    var v = window.visualViewport, root = document.documentElement, a = document.activeElement;
    var typing = !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    var keyed = typing && v.scale < 1.05 && root.clientHeight - v.height > 80;
    root.classList.toggle('keyed', keyed);
    if(!keyed){ root.style.removeProperty('--kb'); root.style.removeProperty('--vvh'); return; }
    root.style.setProperty('--kb', Math.max(0, Math.round(root.clientHeight - v.height - v.offsetTop)) + 'px');
    root.style.setProperty('--vvh', Math.round(v.height) + 'px');
    var box = a.closest('.sheet,.dock');
    if(!box){ return; }
    var r = a.getBoundingClientRect(), z = box.getBoundingClientRect();
    if(r.bottom > z.bottom - 12){ box.scrollTop += Math.min(r.bottom - z.bottom + 12, r.top - z.top - 12); }
    else if(r.top < z.top + 12){ box.scrollTop -= z.top + 12 - r.top; }
  }
  if(window.visualViewport){
    visualViewport.addEventListener('resize', keyboardRoom);
    visualViewport.addEventListener('scroll', keyboardRoom);
    document.addEventListener('focusin', keyboardRoom);
    document.addEventListener('focusout', function(){ setTimeout(keyboardRoom, 60); });
  }
  /* a fold, turn or return settles over a second or so on iOS, so measure now and a few times after */
  var edgeTimers = [];
  /* Unfolding sends a burst of resize events, one or more a frame for half a second. Measuring forces the whole
     page to lay out, so it happens at most once a frame (Amil, Dec 17: "it freezes when I unfold sometimes"). */
  var edgeFrame = 0;
  function edgesSoon(){
    if(!edgeFrame){ edgeFrame = requestAnimationFrame(function(){ edgeFrame = 0; edges(); }); }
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

  /* Signed in before: the page is drawn at the same time as the login is checked, not after it, which saves a whole
     round trip to the bot. If the login has run out or the bot is down, the way below takes over as before. */
  var early = false, startTimer = null;
  function start(){
    clearTimeout(startTimer);
    if(Login.has() && !$('gate').classList.contains('waking')){
      early = true;
      $('gate').hidden = true;
      $('app').hidden = false;
      render();
    }
    loadHome().then(function(){
      waking(false);
      $('gate').hidden = true;
      $('app').hidden = false;
      if(!early || (state.paused && /^(home|more)$/.test(state.route))){ render(); }   /* those two say when he paused everything */
      early = false;
      window.PanelCache.later();
      window.Homelab.ahead(ask);   /* Home has asked for the other tabs' */
      window.PhonePush.start(ask);
      askAgain();
      var again = null;
      try{ again = sessionStorage.getItem('reopenWorkbook'); sessionStorage.removeItem('reopenWorkbook'); }catch(x){}
      if(again && state.route === 'study'){ openWorkbook(again); }
      if(!/^(home|more|mail)$/.test(state.route)){ ask('/panel/waiting').then(function(r){ if(r.status === 200){ setBadge('more', r.body.waiting.length); } }).catch(function(){}); }   /* those three set it themselves */
    }).catch(function(e){
      early = false;
      if(e.message === 'signed out'){ waking(false); return; }
      $('app').hidden = true;
      $('gate').hidden = false;
      waitForBot();
      startTimer = setTimeout(start, 15000);   /* steady:back starts it sooner */
    });
  }
  /* Opened on the kept answers while the bot answers with errors: ask again until it is well. (With no answer at all,
     steady:back does this.) */
  function askAgain(){
    clearTimeout(startTimer);
    if(!state.old){ return; }
    startTimer = setTimeout(function(){
      if($('app').hidden){ return; }
      if(Steady.state !== 'ok' || document.hidden || inTheMiddle()){ askAgain(); return; }
      loadHome().then(function(){ if(state.old){ askAgain(); } else{ render(); } }, askAgain);
    }, 15000);
  }
  function waitForBot(){
    waking(true);
    form.say(Steady.state === 'offline' ? 'It opens by itself when you are back. You are still signed in.' : 'This can take up to a minute. You are still signed in.', false);
  }
  window.addEventListener('steady:state', function(){ if($('gate').classList.contains('waking')){ waitForBot(); } });
  window.addEventListener('steady:back', function(){ if($('gate').classList.contains('waking')){ start(); } });
  function setThemeColor(){
    var m = document.querySelector('meta[name="theme-color"]');
    if(m){ m.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#000000'); }
  }

  /* The tab that is open: back to the top of the page first, then a fresh look. More opens over the page. */
  function tapTab(id){
    if(id === 'more' && window.innerWidth < 700){ moreSheet(); return; }
    if(id === state.route && window.pageYOffset > 8){
      var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      return;
    }
    if(id === state.route && Date.now() - state.shownAt < 700){ return; }   /* a burst of taps asks the bot once */
    state.toTop = true;
    if(id === 'day'){ dayState.want = ''; }
    if(id === state.route){ render(); } else { toTab(id); }
  }
  TABS.forEach(function(t){
    var b = el('button', 'tab');
    b.type = 'button';
    b.dataset.id = t[0];
    add(b, icon(t[0]), el('span', '', t[1]));
    b.addEventListener('click', function(){ tapTab(t[0]); });
    $('tabs').appendChild(b);
  });
  $('back').appendChild(icon('back'));
  $('back').appendChild(el('span', '', 'Back'));

  var form = Login.wire({ form: $('loginform'), label: $('pwlab'), password: $('pw'), code: $('code'),
                          button: $('go'), message: $('loginmsg'), onIn: start });
  $('retry').addEventListener('click', function(){ form.say('Trying…', false); start(); });
  Steady.bar($('view'));
  setThemeColor();
  if(Login.has()){ start(); } else { $('gate').hidden = false; }
})();
