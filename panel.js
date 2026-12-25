/* The Assistant panel. Holds no data: everything shown is fetched from the bot after the login,
   and every value from the bot is put on the page as text, never as HTML.
   The panel is a shell with sections. A section is added with Panel.section({id, render}) by its own file;
   AREAS below says where each of its views sits in the navigation. Every button goes through Panel.press(),
   which is the bot's one door for buttons, so every press is in the log. */
(function(){
  var Login = window.AssistantLogin, Steady = window.Steady;
  var sections = {}, current = null, home = null, lastIn = {};

  /* The seven areas down the rail, and the views in each, shown as tabs under the area's title.
     A view's id is its address after the #: the section, then the section's own view ("assistant/today").
     Old addresses still work: "#inside" opens inside/why, "#study/cards" opens Pinned, the old morning report page opens Day. */
  var AREAS = [
    { id: 'now', title: 'Now', views: [['now', 'Now']] },
    { id: 'today', title: 'Today', views: [['assistant/today', 'Day'], ['assistant/chat', 'Chat'], ['texts', 'Texts'], ['closet', 'Closet']] },
    { id: 'inbox', title: 'Inbox', views: [['assistant/waiting', 'Waiting on you'], ['assistant/jobs', 'Long jobs']] },
    { id: 'study', title: 'Productivity', views: [['study/plan', 'Schedule'], ['coach', 'Coach'], ['internships', 'Internships'], ['study/library', 'Library'], ['study/pinned', 'Pinned'], ['study/archive', 'Archive'], ['notes', 'Notes']] },
    { id: 'money', title: 'Money', views: [['budget', 'Budget'], ['inside/spend', 'Assistant spend']] },
    { id: 'files', title: 'Ideas & files', views: [['ideas', 'Ideas'], ['misc', 'Files']] },
    { id: 'homelab', title: 'Homelab', views: [['apps', 'Overview'], ['tailnet', 'Devices'], ['lab/now', 'AI now'], ['lab/live', 'Live run'], ['lab/history', 'History'], ['qchat', 'Chat'], ['mac', 'Mac']] },
    { id: 'settings', title: 'Settings', views: [['assistant/switches', 'Switches'], ['inside/why', 'Check-ins'], ['inside/logins', 'Logins'],
      ['brain/memory', 'Memory'], ['brain/recipes', 'Recipes'], ['brain/skills', 'Skills'], ['log', 'Log'], ['system', 'System']] }
  ];
  var OLD = { 'lab/chat': 'qchat', lab: 'lab/now', assistant: 'assistant/today', 'assistant/morning': 'assistant/today', inside: 'inside/why', brain: 'brain/memory', 'study/cards': 'study/pinned' };
  /* Notes and the Ideas board use the whole width; everything else keeps to a readable width */
  var WIDE = { notes: true, ideas: true };

  try{
    var theme = localStorage.getItem('theme');   /* the same choice as the rest of the site */
    if(theme){ document.documentElement.setAttribute('data-theme', theme); }
  }catch(e){}
  /* Several tabs open at once: light or dark, signing out and signing in again all carry over to the others */
  window.addEventListener('storage', function(e){
    if(e.key === 'theme' && e.newValue){ document.documentElement.setAttribute('data-theme', e.newValue); }
    if(e.key !== Login.key && e.key !== null){ return; }
    if(!Login.has() && home){ leaveView(); signedOut('Signed out in another tab.'); }
    else if(Login.has() && !home){ load(); }
  });

  function $(id){ return document.getElementById(id); }
  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  /* "2026-11-16 14:05" becomes "Nov 16, 2:05 PM". Times are the bot's, Eastern. */
  function when(stamp){
    var m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/.exec(stamp || '');
    if(!m){ return stamp || ''; }
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var out = months[+m[2] - 1] + ' ' + (+m[3]);
    if(m[4] != null){
      var h = +m[4];
      out += ', ' + (h % 12 || 12) + ':' + m[5] + (h < 12 ? ' AM' : ' PM');
    }
    return out;
  }
  /* The result of a press: on a desk a line in the page header, which stays in view; on a phone a note at the
     foot of the screen. It goes away by itself (6 s, or 12 s for a problem) or when clicked; role="status" reads it out. */
  var sayTimer = null;
  /* undo, when given, is a function: the toast then has an Undo button and stays 10 s, long enough to reach it */
  function say(text, bad, undo){
    var m = $('appmsg');
    clearTimeout(sayTimer);
    m.textContent = text || '';
    m.className = 'msg' + (bad ? ' bad' : '');
    if(text && typeof undo === 'function'){
      var u = document.createElement('button');
      u.type = 'button';
      u.className = 'p-undo-btn';
      u.textContent = 'Undo';
      u.addEventListener('click', function(e){ e.stopPropagation(); say(''); undo(); });
      m.appendChild(document.createTextNode(' '));
      m.appendChild(u);
    }
    if(text){ sayTimer = setTimeout(function(){ m.textContent = ''; }, bad ? 12000 : undo ? 10000 : 6000); }
  }
  $('appmsg').addEventListener('click', function(){ say(''); });
  function card(parent, title){
    var c = el('section', 'p-card');
    c.appendChild(el('h2', '', title));
    parent.appendChild(c);
    return c;
  }
  /* n columns that each pack their own cards; they fold into fewer when there is no room */
  function columns(parent, n){
    var box = el('div', 'p-cols'), out = [];
    for(var i = 0; i < n; i++){ out.push(el('div', 'p-col')); box.appendChild(out[i]); }
    parent.appendChild(box);
    return out;
  }
  /* A read that failed: said where the page would be, with a button, so "Loading…" never stays */
  function failedCard(parent, title, text, again){
    parent.textContent = '';
    var c = card(parent, title);
    c.appendChild(el('p', 'p-empty', text));
    var a = el('div', 'p-actions');
    button(a, 'Try again', '', function(b){ b.disabled = true; b.textContent = 'Trying…'; again(); });
    c.appendChild(a);
    return c;
  }
  function rows(parent){ var u = el('ul', 'p-rows'); parent.appendChild(u); return u; }
  function row(list, main, side, sub, meta){
    var li = el('li'), top = el('div', 'p-row-top');
    top.appendChild(el('span', 'p-row-main', main));
    if(side){ top.appendChild(el('span', 'p-row-side', side)); }
    li.appendChild(top);
    if(sub){ li.appendChild(el('div', 'p-row-sub', sub)); }
    if(meta){ li.appendChild(el('div', 'p-row-meta', meta)); }
    list.appendChild(li);
    return li;
  }
  function pill(parent, text, kind){ var p = el('span', 'p-pill' + (kind ? ' ' + kind : ''), text); parent.appendChild(p); return p; }
  function button(parent, text, kind, onClick){
    var b = el('button', 'p-btn' + (kind ? ' ' + kind : ''), text);
    b.type = 'button';
    b.addEventListener('click', function(e){ onClick(b, e); });
    parent.appendChild(b);
    return b;
  }
  /* An on and off switch. onChange gets the wanted state and the switch. */
  function toggle(parent, on, label, onChange){
    var b = el('button', 'p-switch');
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', on ? 'true' : 'false');
    b.setAttribute('aria-label', label);
    b.appendChild(el('span', 'p-switch-knob'));
    b.addEventListener('click', function(){ onChange(!on, b); });
    parent.appendChild(b);
    return b;
  }
  /* The second half of a double click is not a second tap: it comes too soon to have read "Tap again".
     The clicks motion.js makes for press and hold are not from a mouse, so they pass. */
  function tooSoon(armed, e){ return !!(e && e.isTrusted && Date.now() - armed < 400); }
  /* A button for anything that removes or signs out: it acts only on a second tap within 4 seconds */
  function twice(parent, text, again, kind, onSure){
    var armed = 0, b = button(parent, text, kind, function(b, e){
      if(tooSoon(armed, e)){ return; }
      if(Date.now() - armed < 4000){ armed = 0; b.textContent = text; onSure(b); return; }
      armed = Date.now();
      b.textContent = again;
      setTimeout(function(){ if(armed && Date.now() - armed >= 4000){ armed = 0; b.textContent = text; } }, 4100);
    });
    b.dataset.hold = '1'; b.title = 'Tap twice, or press and hold';   /* hold to confirm: motion.js */
    return b;
  }

  /* ---------- talking to the bot ---------- */
  function signedOut(message){
    Login.forget();
    ask.forget();
    ask.plain();
    early = false;
    Steady.quiet();
    waking(false);
    home = null;
    $('app').hidden = true;
    $('tabs').hidden = true;
    $('subtabs').hidden = true;
    $('signout').hidden = true;
    $('device').textContent = '';
    $('banner').hidden = true;
    $('view').textContent = '';   /* nothing of theirs stays in the page, and the timers of the open view stop */
    $('gate').hidden = false;
    form.reset();
    form.say(message || '', false);
    tell('panel:out');
  }
  /* Bad signal is handled in steady.js: a read is tried again by itself, a press goes again under the same id so it is
     never done twice, and the bar in the page header says what is wrong. */
  var unreadPath = '';
  var failedRead = false;   /* a read on the open view failed: draw it again when the bot is back */
  function ask(path, options){
    return Steady.get(path, options).then(function(r){
      if(r.status >= 500 && !$('app').hidden){ unreadPath = path; Steady.unread(tryAgain); tried('Still not loading (' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ').'); }
      else if(path === unreadPath){ unreadPath = ''; tried(); Steady.unread(null); }   /* a view that asks again by itself got it */
      return entry(r);
    }, function(e){ failedRead = true; tried(); throw e; });
  }
  /* "Try now" on that bar: the bar stays and says it is trying, then either goes or says it still does not load.
     Before, it went away and came back the same, so the button looked dead (critic 199, Dec 25). */
  var trying = '';
  function barPart(tag){ return document.querySelector('.p-head .steady-bar ' + tag); }
  function tryAgain(){
    trying = current;
    show(current, window.scrollY);
    barPart('span').textContent = 'Trying…';
    barPart('button').disabled = true;
    setTimeout(function(){ if(trying){ tried(); Steady.unread(null); } }, 15000);   /* the view no longer asks for what had failed */
  }
  function tried(words){
    if(!trying){ return; }
    trying = '';
    barPart('button').disabled = false;
    if(words){ barPart('span').textContent = words; }
  }
  function entry(r){
    if(r.status === 401){
      /* a late answer after they have signed out must not clear the login form they are filling in */
      if(home || Login.has()){ leaveView(); signedOut('Your login ran out. Sign in again' + (Steady.kept() ? '; what you were typing is kept.' : '.')); }
      throw new Error('signed out');
    }
    if(r.status === 503 && r.body && r.body.error === 'try_again'){ failedRead = true; }
    return r;
  }
  ask = window.PanelCache.wrap(ask, Steady.get);   /* the last answers, shown at once while the bot is asked again (panel-cache.js) */
  /* Every button in the panel. The bot writes the press to the log before it answers. */
  function press(name, args, btn){
    var had = btn && document.activeElement === btn;
    function free(){
      if(!btn){ return; }
      btn.disabled = false;
      if(window.Motion){ window.Motion.busy(btn, false); }
      /* a button loses the keyboard while it is off: give it back unless they have moved on */
      if(had && btn.isConnected && document.activeElement === document.body){ btn.focus({ preventScroll: true }); }
    }
    if(btn){ btn.disabled = true; if(window.Motion){ window.Motion.busy(btn, true); } }
    return ask.pressing(Steady.press(name, args)).then(entry).then(function(r){
      free();
      if(r.status === 429){ say('Too many requests. Wait a minute.', true); }
      else if(r.status !== 200){ say(r.body.why ? 'Not done: ' + String(r.body.why).replace(/\.$/, '') + '.' : r.status >= 500 ? 'Not saved: the bot had an error. Try again.' : 'Not saved: the bot did not take that. Reload the panel and try again.', true); }
      return r;
    }).catch(function(e){
      free();
      if(e.message !== 'signed out'){ say(e.message, true); }
      throw e;
    });
  }

  /* ---------- the shell ---------- */
  /* Every view whose section is loaded, in rail order */
  function views(){
    var out = [];
    AREAS.forEach(function(a){
      a.views.forEach(function(v){
        var sec = v[0].split('/')[0];
        if(sections[sec]){ out.push({ id: v[0], title: v[1], section: sec, area: a }); }
      });
    });
    return out;
  }
  function resolve(hash){
    hash = String(hash || '').replace(/^#/, '');
    hash = OLD[hash] || hash;
    var all = views(), pick = function(f){ return all.filter(f)[0]; };
    var area = AREAS.filter(function(a){ return a.id === hash; })[0];
    return pick(function(v){ return v.id === hash; }) ||
      (area && (pick(function(v){ return v.id === lastIn[area.id]; }) || pick(function(v){ return v.area === area; }))) ||
      pick(function(v){ return v.id === OLD[hash.split('/')[0]]; }) ||
      pick(function(v){ return v.section === hash.split('/')[0]; }) || all[0];
  }
  function link(parent, cls, href, text){
    var a = el('a', cls, text);
    a.href = '#' + href;
    /* a click on the view that is open draws it again (Memory goes back to its list); other views come by hashchange.
       An area's own link counts as its open view, or each click on it would add a step for the Back button. */
    a.addEventListener('click', function(e){
      if(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (resolve(href) || {}).id !== current){ return; }
      e.preventDefault();
      show(href);
    });
    parent.appendChild(a);
    return a;
  }
  function tell(name){ document.dispatchEvent(new CustomEvent(name)); }
  /* The open section is told before another view is drawn, so a workbook or a notebook that covers the window is
     saved and closed by the Back button too, not only by its own */
  var drawn = null;
  function leaveView(){
    var s = drawn;
    drawn = null;
    if(s && s.leave){ s.leave(); }
  }
  /* Back and forward return to the place they had scrolled to. Each step in the history has a number (in
     history.state) and its place is kept here; the page is held at it while the view loads, until they move. */
  var life = Date.now().toString(36) + '.', steps = 0, step = '', places = {}, holding = null;
  try{ history.scrollRestoration = 'manual'; }catch(e){}
  function letGo(){ if(holding){ holding.watch.disconnect(); clearTimeout(holding.timer); holding = null; } }
  function holdPlace(y){
    letGo();
    if(!y || !window.ResizeObserver){ return; }
    holding = { watch: new ResizeObserver(function(){ window.scrollTo(0, y); }), timer: setTimeout(letGo, 3000) };
    holding.watch.observe($('view'));
  }
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function(t){ window.addEventListener(t, letGo, { passive: true, capture: true }); });
  window.addEventListener('scroll', function(){ if(!holding && step){ places[step] = window.scrollY; } }, { passive: true });

  /* A row of tabs too long for the window: the open one is brought into view (the page itself does not move), and a
     mouse wheel moves the row, which has no scroll bar to drag */
  function reveal(){
    [[$('tabs'), $('tabs')], [document.querySelector('.p-side'), $('tabs')], [$('subtabs'), $('subtabs')]].forEach(function(p){
      var box = p[0], on = Array.prototype.filter.call(p[1].querySelectorAll('[aria-current="page"]'), function(n){ return n.offsetWidth; }).pop();
      if(!box || !on || !on.offsetWidth){ return; }
      var b = box.getBoundingClientRect(), r = on.getBoundingClientRect();
      if(box.scrollWidth > box.clientWidth && (r.left < b.left || r.right > b.right)){ box.scrollLeft += r.left - b.left - (b.width - r.width) / 2; }
      if(box.scrollHeight > box.clientHeight && (r.top < b.top || r.bottom > b.bottom)){ box.scrollTop += r.top - b.top - (b.height - r.height) / 2; }
    });
  }
  window.addEventListener('resize', function(){ requestAnimationFrame(reveal); });
  ['tabs', 'subtabs'].forEach(function(id){
    $(id).addEventListener('wheel', function(e){
      var bar = $(id);
      if(e.ctrlKey || bar.scrollWidth <= bar.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)){ return; }
      e.preventDefault();
      bar.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    }, { passive: false });
  });

  /* Keyboard: most presses draw the view again, which used to drop them back at the top of the page. The same
     button (by its words and its turn among those) gets the keyboard back. Only while they are using the keys. */
  (function(){
    var view = $('view'), keys = false, last = null;
    function words(n){ return n.getAttribute('aria-label') || n.placeholder || n.textContent.replace(/^✓/, ''); }
    function alike(n, f){ return Array.prototype.filter.call(view.querySelectorAll(n.tagName), f); }
    window.addEventListener('keydown', function(){ keys = !window.matchMedia('(pointer: coarse)').matches; }, true);
    window.addEventListener('pointerdown', function(){ keys = false; last = null; }, true);
    document.addEventListener('focusin', function(e){
      var n = e.target;
      last = null;
      if(!keys || !view.contains(n)){ return; }
      var w = words(n), k = n.className;
      last = { n: n, words: w, kind: k, turn: alike(n, function(x){ return words(x) === w; }).indexOf(n),
               place: alike(n, function(x){ return x.className === k; }).indexOf(n) };
    });
    new MutationObserver(function(){
      if(!last || last.n.isConnected || document.activeElement !== document.body){ return; }
      var it = last, same = alike(it.n, function(x){ return words(x) === it.words && !x.disabled && x.offsetParent; }), to = same[Math.min(it.turn, same.length - 1)];
      if(!to){ to = alike(it.n, function(x){ return x.className === it.kind && !x.disabled && x.offsetParent; })[it.place]; }
      if(to){ to.focus({ preventScroll: true }); }
    }).observe(view, { childList: true, subtree: true });
  })();

  /* Views that may open on the last answers; the rest (waiting drafts, switches, chat, live runs) always wait for the bot */
  var KEPT = /^(now|assistant\/today|texts|study\/.*|coach|internships|budget|misc|apps|tailnet)$/;
  /* Views that show the bot's own /panel/home answer, so they cannot be drawn before it is here */
  var NEEDS_HOME = /^(system|brain\/.*)$/;
  function show(hash, y){
    var v = resolve(hash);
    if(!v){ return; }
    leaveView();
    if(KEPT.test(v.id)){ ask.draw($('view'), function(again){ if(again){ leaveView(); } drawView(v, again, y); }); }
    else{ ask.plain(); drawView(v, false, y); }
  }
  /* again: the same view from newer answers, so nothing moves or fades */
  function drawView(v, again, y){
    current = v.id;
    lastIn[v.area.id] = v.id;
    /* the section reads its own view from the address, so it is set before the section draws */
    step = (history.state && history.state.step) || life + (++steps);
    try{ history.replaceState({ step: step }, '', '#' + v.id); }catch(e){}
    $('ptitle').textContent = v.area.title;
    pageTitle = v.area.title + (v.area.views.length > 1 ? ': ' + v.title : '') + ' · Assistant panel';
    showTitle();
    Array.prototype.forEach.call($('tabs').children, function(t){
      if(t.dataset.id === (FROM_APP ? (v.area.id === 'homelab' ? 'app-homelab' : 'app-more') : v.area.id)){ t.setAttribute('aria-current', 'page'); }
      else { t.removeAttribute('aria-current'); }
    });
    var sub = $('subtabs'), onTab = sub.contains(document.activeElement);
    sub.textContent = '';
    sub.hidden = v.area.views.length < 2;
    views().filter(function(x){ return x.area === v.area; }).forEach(function(x){
      var a = link(sub, 'p-subtab', x.id, x.title);
      if(x.id === v.id){ a.setAttribute('aria-current', 'page'); if(onTab){ a.focus({ preventScroll: true }); } }
    });
    reveal();
    var view = $('view');
    view.textContent = '';
    $('app').classList.toggle('p-wide', !!WIDE[v.section]);
    if(!again){ say(''); failedRead = false; if(trying !== v.id){ tried(); Steady.unread(null); } }
    var stack = el('div', 'p-stack');
    if(again){ stack.style.animation = 'none'; }
    view.appendChild(stack);
    drawn = sections[v.section];
    if(NEEDS_HOME.test(v.id) && home && home.kept){ drawn = null; stack.appendChild(el('p', 'p-empty', 'This view needs signal. It opens by itself when you are back.')); }
    else{ drawn.render(stack, home); }
    if(!again){ window.scrollTo(0, 0); holdPlace(y); }
    tell('panel:view');   /* the desk's sidebar, header and docked chat follow it (panel-desk.js) */
  }
  /* Opened from the phone app's Homelab tab (panel.html?app#...): the bar at the bottom is the app's own, so he is
     never left in the full panel. Each tab goes back to the app; Homelab is the open one for its own views, and More for
     the rest (the Ideas board, Files, the study library, Settings), which its More list opens. */
  var FROM_APP = /[?&]app\b/.test(location.search);
  var APP_TABS = [['home', 'Home'], ['day', 'Day'], ['study', 'Productivity'], ['money', 'Money'], ['homelab', 'Homelab'], ['more', 'More']];
  function appTabs(){
    var bar = $('tabs');
    bar.textContent = '';
    bar.classList.add('p-app-tabs');
    APP_TABS.forEach(function(t){
      var a = el('a', 'p-tab', t[1]);
      a.href = 'phone.html#' + t[0];
      a.dataset.id = 'app-' + t[0];
      bar.appendChild(a);
    });
  }
  function buildTabs(){
    if(FROM_APP){ appTabs(); return; }
    $('tabs').textContent = '';
    var have = views();
    AREAS.forEach(function(a){
      if(!have.some(function(v){ return v.area === a; })){ return; }
      link($('tabs'), 'p-tab', a.id, a.title).dataset.id = a.id;
    });
  }
  /* Signed in before: the frame and the view are drawn at the same time as the login is checked, not after it, which
     saves a whole round trip to the bot. If the login has run out or the bot is down, load() puts the gate back. */
  var early = false;
  function frame(){
    $('gate').hidden = true;
    $('app').hidden = false;
    $('tabs').hidden = false;
    $('signout').hidden = false;
  }
  function start(){
    var v = resolve(location.hash);
    if(v && !NEEDS_HOME.test(v.id)){ early = true; frame(); show(location.hash); }
    load();
  }
  function load(){
    return ask('/panel/home').then(function(r){
      if(r.status !== 200){ throw new Error('status ' + r.status); }
      home = r.body;
      clearTimeout(load.timer);
      waking(false);
      frame();
      $('device').textContent = home.device.label;
      paused(home.paused);
      if(!early || NEEDS_HOME.test(current)){ show(current || location.hash); }
      early = false;
      waitingBadge();
      askAgain();
      window.PanelCache.later();
      ask.ahead(['/panel/today', '/panel/budget', '/panel/internships', '/panel/study']);
    }).catch(function(e){
      if(e.message === 'signed out'){ return; }
      if(early){ early = false; $('app').hidden = true; $('tabs').hidden = true; $('signout').hidden = true; }
      if($('app').hidden){
        /* signed in, but no signal or the bot is starting up: say which, and start by itself when it answers */
        $('gate').hidden = false;
        waitForBot();
        clearTimeout(load.timer);
        load.timer = setTimeout(load, 15000);   /* steady:back starts it sooner */
      }
      else{ say('Could not refresh just now.', true); }
    });
  }
  /* in the middle of something that drawing the view again would throw away */
  function busy(){
    return $('app').hidden || Steady.typing($('view')) || !!document.querySelector('#view .cv,.nb-full') || document.documentElement.classList.contains('p-book-open') || !!(drawn && drawn.busy && drawn.busy());
  }
  /* These stay live by themselves (panel-cache.js); Now does it in pulse.js, and the rest are places he works in */
  ask.keepLive(function(){ return /^(assistant\/today|texts|budget|misc|apps|tailnet)$/.test(current) && !busy(); });
  /* Opened on the kept answers while the bot answers with errors: ask again until it is well */
  function askAgain(){
    clearTimeout(load.timer);
    if(home && home.kept){ load.timer = setTimeout(function(){ if(Steady.state !== 'ok' || document.hidden || busy()){ askAgain(); } else{ load(); } }, 15000); }
  }
  function waking(on){
    $('gate').classList.toggle('waking', !!on);
    $('gatetitle').textContent = !on ? 'Sign in' : Steady.state === 'offline' ? 'No signal' : 'Waking the bot';
  }
  function waitForBot(){
    waking(true);
    form.say(Steady.state === 'offline' ? 'It opens by itself when you are back. You are still signed in.' : 'This can take up to a minute. You are still signed in.', false);
  }
  window.addEventListener('steady:state', function(){ if($('gate').classList.contains('waking')){ waitForBot(); } });
  /* The bot answers again: draw the view again if something on it had not loaded, unless he is in the middle of something.
     A chat asks again by itself. */
  window.addEventListener('steady:back', function(){
    if($('gate').classList.contains('waking')){ load(); return; }
    if(home && home.kept && !busy()){ load(); return; }   /* opened with no signal: load it properly now */
    if(!home || $('app').hidden || !failedRead || document.querySelector('#view .cv') || document.documentElement.classList.contains('p-book-open') || document.querySelector('.nb-full') || Steady.typing($('view'))){ return; }
    if(drawn && drawn.busy && drawn.busy()){ return; }   /* a card set is open */
    show(current, window.scrollY);
  });
  /* The changes he made with no signal have gone out: show what the bot has now */
  window.addEventListener('offline:sent', function(e){
    if(!home || $('app').hidden){ return; }
    if(/^(now|assistant\/today)$/.test(current) && !Steady.typing($('view'))){ show(current, window.scrollY); }
    if(e.detail.sent){ say('Sent ' + e.detail.sent + (e.detail.sent === 1 ? ' change' : ' changes') + ' you made with no signal.'); }
  });
  /* Drafts waiting on his yes are the one thing that needs him: a count on Inbox, which opens on Waiting */
  function waitingBadge(){
    ask('/panel/waiting').then(function(r){
      if(r.status === 200 && r.body && Array.isArray(r.body.waiting)){ badge(r.body.waiting.length); }
    }).catch(function(){});
  }
  /* How many drafts wait, in front of the page's title: he sees it with the panel behind another window */
  var pageTitle = document.title, drafts = 0;
  function showTitle(){ document.title = (drafts ? '(' + drafts + ') ' : '') + pageTitle; }
  setInterval(function(){ if(home && Steady.state === 'ok' && !/^(now|assistant\/waiting)$/.test(current)){ waitingBadge(); } }, 180000);
  document.addEventListener('pulse:waiting', function(e){ badge(e.detail); });   /* the Now view has just read them */
  /* The Waiting view calls this too, each time it reads the drafts, so the count goes down as they answer them */
  function badge(n){
    drafts = n;
    showTitle();
    var t = document.querySelector('.p-tab[data-id="inbox"]');
    if(!t){ return; }
    var b = t.querySelector('.p-badge');
    if(!n){ if(b){ b.remove(); } t.removeAttribute('aria-label'); return; }
    if(current !== 'assistant/jobs'){ lastIn.inbox = 'assistant/waiting'; }   /* Inbox opens on Waiting while drafts wait */
    if(!b){ b = el('span', 'p-badge'); b.setAttribute('aria-hidden', 'true'); t.appendChild(b); }
    b.textContent = n > 9 ? '9+' : String(n);
    t.setAttribute('aria-label', t.firstChild.textContent + ', ' + n + ' draft' + (n === 1 ? '' : 's') + ' waiting on you');
  }

  /* The line across the top while Pause Everything is on */
  function paused(on){ $('banner').hidden = !on; }

  var form = Login.wire({ form: $('loginform'), label: $('pwlab'), password: $('pw'), code: $('code'),
                          button: $('go'), message: $('loginmsg'), onIn: load });
  /* Asks twice, like signing out another device: it also throws away what he typed and what is waiting to be sent */
  var outArmed = 0, outBtn = $('signout');
  outBtn.addEventListener('click', function(e){
    if(tooSoon(outArmed, e)){ return; }
    if(Date.now() - outArmed >= 4000){
      outArmed = Date.now();
      outBtn.textContent = 'Tap again';
      if(window.Offline.count()){ say('Changes still waiting to be sent would be lost.', true); }
      setTimeout(function(){ if(Date.now() - outArmed >= 4000){ outBtn.textContent = 'Sign out'; } }, 4100);
      return;
    }
    outArmed = 0;
    outBtn.textContent = 'Sign out';
    signOut();
  });
  function signOut(){
    tell('panel:signout');
    leaveView();
    Login.signOut();
    Steady.forget();
    signedOut('Signed out.');
  }
  /* the header gets an edge once the page is under it: in light it is the same color as the page */
  function edge(){ document.documentElement.classList.toggle('p-scrolled', window.scrollY > 4); }
  window.addEventListener('scroll', edge, { passive: true });

  /* a button, not a link: the part of the address after # picks the view */
  $('skip').addEventListener('click', function(){ $('view').focus({ preventScroll: true }); window.scrollTo(0, 0); });
  $('retry').addEventListener('click', function(){ form.say('Trying…', false); load(); });
  Steady.bar($('subtabs'));

  window.Panel = {
    /* A section with an id that is already there takes that one's place, in the same spot */
    /* where a section's views sit in the rail is AREAS above; a section with an id that is already there replaces it */
    /* s.leave, when there is one, runs before another view is drawn */
    section: function(s){ sections[s.id] = s; },
    press: press, ask: ask, say: say, paused: paused, waiting: badge, tooSoon: tooSoon, reveal: reveal, signOut: signOut,
    /* where he can go: every loaded view, the open one, and opening one by its address */
    views: views, view: function(){ return views().filter(function(v){ return v.id === current; })[0]; },
    go: function(id){ if('#' + id === location.hash){ show(id); } else { location.hash = id; } },
    el: el, card: card, columns: columns, failed: failedCard, rows: rows, row: row, pill: pill, button: button, twice: twice, toggle: toggle, when: when
  };

  /* The height of the bar across the top on a phone, so the page header can stick right under it (it was a guessed
     57px, which is wrong under a notch). Measured again when the window changes. */
  (function(){
    var side = document.querySelector('.p-side'), head = document.querySelector('.p-head');
    if(!side){ return; }
    function measure(){
      var root = document.documentElement.style, phone = window.innerWidth < 700;
      root.setProperty('--p-side-h', side.offsetHeight + 'px');
      /* everything that sticks to the top, so a bar or an anchor can stop right under it */
      root.setProperty('--p-under', (head.offsetHeight + (phone ? side.offsetHeight : 0)) + 'px');
    }
    measure();
    if(window.ResizeObserver){ var ro = new ResizeObserver(measure); ro.observe(side); ro.observe(head); }
    window.addEventListener('resize', measure);
  })();

  /* ---------- sections ---------- */
  Panel.section({ id: 'log', render: function(root){
    var c = card(root, 'Every button pressed');
    var note = el('p', 'p-empty', 'Loading…');
    c.appendChild(note);
    ask('/panel/log').then(function(r){
      if(r.status !== 200){ note.textContent = 'The log could not be read just now.'; return; }
      var entries = r.body.entries || [];
      if(!entries.length){ note.textContent = 'Nothing yet this month.'; return; }
      note.remove();
      var failed = entries.filter(function(e){ return e.result !== 'ok'; }), only = false, pick = el('div', 'p-chips p-log-pick'), list;
      function draw(){
        if(list){ list.remove(); }
        list = rows(c);
        (only ? failed : entries).forEach(function(e){
          var li = row(list, e.what, when(e.at), e.detail, e.device + (e.saved ? '' : ' · not saved yet'));
          var bad = e.result !== 'ok';
          pill(li.querySelector('.p-row-meta'), e.result, bad ? 'bad' : 'ok');
        });
        pick.childNodes.forEach(function(b, i){ b.setAttribute('aria-pressed', !!i === only ? 'true' : 'false'); });
      }
      button(pick, 'All ' + entries.length, 'p-chip', function(){ only = false; draw(); });
      button(pick, 'Failed ' + failed.length, 'p-chip', function(){ only = true; draw(); }).disabled = !failed.length;
      c.appendChild(pick);
      draw();
    }).catch(function(e){ if(e.message !== 'signed out'){ note.textContent = 'The bot did not answer.'; } });
  }});

  Panel.section({ id: 'system', render: function(root, h){
    /* the MateBook (Dec 17): its own numbers, written every minute on the server. Absent on the Render backup. */
    var sv = h.server || {};
    if(sv.on){
      var sc = card(root, 'MateBook');
      var sl = rows(sc);
      var hot = sv.temp_c != null && sv.temp_c > 80;
      var tr = row(sl, 'Temperature', sv.temp_c != null ? Math.round(sv.temp_c) + ' °C' : 'unknown', 'Texts you if it stays over 80 °C.', '');
      pill(tr.querySelector('.p-row-top'), hot ? 'hot' : 'ok', hot ? 'bad' : 'ok');
      row(sl, 'Load', sv.load_1 != null ? sv.load_1.toFixed(2) + ' (' + sv.cpus + ' cores)' : '', 'Average over the last minute.', '');
      var usedGb = ((sv.mem_total_mb - sv.mem_free_mb) / 1024).toFixed(1), totalGb = (sv.mem_total_mb / 1024).toFixed(0);
      row(sl, 'Memory', usedGb + ' of ' + totalGb + ' GB in use', '', '');
      row(sl, 'Disk', sv.disk_used_gb + ' of ' + sv.disk_total_gb + ' GB used', '', '');
      var br = row(sl, 'Battery', sv.battery != null ? Math.round(sv.battery) + '%' : 'unknown',
                   sv.on_power ? 'Plugged in, held at 75–80% to spare the battery.' : 'On battery: unplugged or a power cut. It shuts down cleanly at 10%.', '');
      pill(br.querySelector('.p-row-top'), sv.on_power ? 'plugged in' : 'on battery', sv.on_power ? 'ok' : 'bad');
      var up = Math.floor((sv.uptime_s || 0) / 3600);
      var run = sv.running || {}, parts = [['bot', 'bot'], ['browser', 'browser'], ['ollama', 'local model']]
        .filter(function(p){ return p[0] !== 'ollama' || run.ollama; })   /* the models moved to other machines: only named if one runs here */
        .map(function(p){ return p[1] + (run[p[0]] ? ' running' : ' stopped'); }).join(', ');
      row(sl, 'Up for', up >= 48 ? Math.floor(up / 24) + ' days' : up + ' hours', parts + '.', '');
      if(sv.age_s > 180){ sc.appendChild(el('p', 'msg bad', 'These numbers are ' + Math.round(sv.age_s / 60) + ' minutes old.')); }
    }
    /* the data repo */
    var repo = h.data_repo || {}, c = card(root, 'Data repo');
    var list = rows(c);
    var li = row(list, repo.on ? repo.repo : 'Not connected', '', repo.on ? '' : 'The data repo is not connected.',
                 repo.error ? 'Last problem: ' + repo.error : '');
    pill(li.querySelector('.p-row-top'), !repo.on ? 'off' : (repo.ok === false ? 'failing' : 'connected'), !repo.on || repo.ok === false ? 'bad' : 'ok');
    var a = el('div', 'p-actions');
    button(a, 'Check the data repo', '', function(b){
      press('check_data_repo', {}, b).then(function(r){
        if(r.status === 200 && r.body.ok){ say(r.body.made.length ? 'Connected. Made: ' + r.body.made.join(', ') : 'Connected. Every folder is there.'); }
        else if(r.status === 200){ say(r.body.why, true); }
      }).catch(function(){});
    });
    c.appendChild(a);
    c.appendChild(el('p', 'p-row-meta', 'Checks the connection and makes any folder that is missing. It never changes or deletes a file.'));

    /* the settings file */
    var s = h.settings || {};
    c = card(root, 'Settings file');
    c.appendChild(el('p', 'p-note', s.source === 'file'
      ? 'Read from settings/switches.json when the bot last started. A switch that is not in the file keeps the bot\'s own setting.'
      : 'Using the bot\'s own settings, because ' + (s.why || 'the file was not read') + '.'));
    list = rows(c);
    var NAMES = { heartbeat: 'Check-ins', inbox_watch: 'Inbox watch', heartbeat_precheck: 'Pre-check', art: 'Themed backgrounds' };
    var WORDS = { live: 'On', on: 'On', off: 'Off', shadow: 'Watch only' };
    (s.switches || []).forEach(function(w){
      /* the ones he can change have the name and the words they have on Switches, and a way there */
      var known = NAMES[w.name], r = row(list, known || w.name.replace(/_/g, ' '), known && WORDS[w.value] || w.value, w.note || '', 'from ' + w.from);
      if(known){ var to = el('a', 'p-a', 'Change in Switches'); to.href = '#assistant/switches'; r.querySelector('.p-row-meta').appendChild(to); }
      r.querySelector('.p-row-side').classList.add('p-setting');   /* a long value wraps */
      if(w.from === 'file'){ r.querySelector('.p-row-side').classList.add('p-from-file'); }
    });
    if((s.ignored || []).length){ c.appendChild(el('p', 'msg bad', 'Ignored in the file: ' + s.ignored.join(', '))); }

    /* the copies */
    var k = h.copies || {};
    c = card(root, 'Copies');
    list = rows(c);
    row(list, 'Memory copy', k.day ? when(k.at) : 'none yet',
        k.on ? 'Every day at ' + k.copy_time + '. ' + k.keep_days + ' days are kept.' : 'Off until the data repo is connected.',
        k.day ? k.files + ' files' + ((k.problems || []).length ? ' · could not read: ' + k.problems.join(', ') : '') : '');
    row(list, 'Check-in snapshots', k.last_snapshot ? when(k.last_snapshot) : 'none since the bot started',
        'What each check-in run saw. ' + k.snapshot_days + ' days are kept.', k.snapshot_problem ? 'Last problem: ' + k.snapshot_problem : '');
    a = el('div', 'p-actions');
    button(a, 'Copy memory now', '', function(b){
      press('copy_memory', {}, b).then(function(r){
        if(r.status === 200){ say(r.body.started ? 'Copy started. Give it a minute, then reopen this tab.' : 'Not started: ' + r.body.why + '.', !r.body.started); }
      }).catch(function(){});
    });
    c.appendChild(a);

    /* devices */
    c = card(root, 'Signed-in devices');
    list = rows(c);
    (h.devices || []).forEach(function(d){
      var mine = d.id === h.device.id;
      var r = row(list, d.label + (mine ? ' (this one)' : ''), '', 'Signed in ' + when(d.first) + ', until ' + when(d.until), 'Last used ' + when(d.last));
      if(!mine){
        r.className = 'p-row-with-btn';
        var wrap = el('div');
        while(r.firstChild){ wrap.appendChild(r.firstChild); }
        r.appendChild(wrap);
        twice(r, 'Sign out', 'Tap again to sign out', 'danger', function(b){
          press('sign_out_device', { id: d.id }, b).then(function(){ load(); }).catch(function(){});
        });
      }
    });
  }});

  /* Notebooks are a big part of the panel that few visits open: notes.js is loaded when they are, and puts its own
     section in this one's place */
  Panel.section({ id: 'notes', render: function(root){
    var note = el('p', 'p-empty', 'Loading…');
    root.appendChild(note);
    window.PanelCache.need('notes').then(function(){
      if(root.isConnected){ root.textContent = ''; sections.notes.render(root); }
    }).catch(function(){ note.textContent = 'The notebooks could not be loaded. Open the tab again to try again.'; });
  }});

  /* A link or the back button that only changes the part after # */
  window.addEventListener('hashchange', function(){ if(home || early){ show(location.hash.slice(1), places[(history.state || {}).step]); } });

  /* ---------- start ---------- */
  /* Waits for the page to finish loading, so sections added by later files are in the tabs too */
  /* The screen's safe edges, as --top, --right, --bottom and --left, the same way the phone app measures them:
     a new probe each time (iOS can keep an old env() value in an element that stays), measured again on every turn,
     fold, resize and return. Turned sideways with the island and clock in a strip on one side (the unfolded Duo),
     nothing sits at the top, so the top edge is 0 there. */
  var measuredAt = '';
  function screenNow(){ return [window.innerWidth, window.innerHeight, window.devicePixelRatio].join(' '); }
  function edges(){
    measuredAt = screenNow();
    if(!document.body){ return {top: 0, right: 0, bottom: 0, left: 0, rawTop: 0}; }
    var probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
    var cs = getComputedStyle(probe), got = {
      top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0
    };
    probe.remove();
    got.rawTop = got.top;
    if(window.innerWidth > window.innerHeight && (got.left > 0 || got.right > 0)){ got.top = 0; }
    var root = document.documentElement.style;
    ['top', 'right', 'bottom', 'left'].forEach(function(k){
      var v = got[k] + 'px';
      if(root.getPropertyValue('--' + k) !== v){ root.setProperty('--' + k, v); }
    });
    return got;
  }
  var edgeTimers = [];
  /* Unfolding sends a burst of resize events, one or more a frame for half a second. Measuring forces the whole
     page to lay out, so it happens at most once a frame (Amil, Dec 17: "it freezes when I unfold sometimes"). */
  var edgeFrame = 0;
  function edgesSoon(){
    if(!edgeFrame){ edgeFrame = requestAnimationFrame(function(){ edgeFrame = 0; edges(); }); }
    edgeTimers.forEach(clearTimeout);
    edgeTimers = [150, 400, 800, 1500, 3000].map(function(ms){ return setTimeout(edges, ms); });
  }
  ['orientationchange', 'resize', 'pageshow', 'focus'].forEach(function(t){ window.addEventListener(t, edgesSoon); });
  /* Switching views does not move the edges, and measuring six times after each switch cost a third of its time
     (Dec 25): only if the screen is not the size it was measured at */
  window.addEventListener('hashchange', function(){ if(screenNow() !== measuredAt){ edgesSoon(); } });
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible'){ edgesSoon(); } });
  if(window.visualViewport){ window.visualViewport.addEventListener('resize', edgesSoon); }
  window.PanelEdges = edgesSoon;   /* the workbook calls it when it opens over the whole screen */

  /* Reload: a home screen app has no pull-down to reload, and the phone app's reload button is not on this page
     (Amil, Dec 14). This asks the site again for every file the panel is made of, skipping the copies the phone kept
     (GitHub Pages lets it keep them 10 minutes), then reloads. If a file cannot be fetched it reloads anyway.
     The login stays, as it does on any reload. Hold the button to see the edges as measured instead. */
  var RELOAD_PATH = 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5';
  function reloadPanel(b){
    if(b.dataset.held){ delete b.dataset.held; return; }
    b.disabled = true;
    b.classList.add('spinning');
    say('Getting the latest version…');
    var files = [location.pathname.split('/').pop() || 'panel.html'];
    [].forEach.call(document.querySelectorAll('script[src],link[rel="stylesheet"][href]'), function(n){
      var u = n.getAttribute('src') || n.getAttribute('href');
      if(u && !/^[a-z]+:|^\/\//i.test(u)){ files.push(u); }   /* this site's own files only */
    });
    window.PanelCache.files().forEach(function(f){ if(files.indexOf(f) < 0){ files.push(f); } });
    var done = false;
    function go(){ if(done){ return; } done = true; location.reload(); }
    setTimeout(go, 6000);   /* never stuck on a slow file */
    Promise.all(window.fetch ? files.map(function(f){ return fetch(f, { cache: 'reload' }).catch(function(){}); }) : []).then(go, go);
  }
  function reloadButton(b){
    if(b.dataset.reload){ return b; }   /* set up once */
    b.dataset.reload = '1';
    if(!b.querySelector('svg')){
      var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      path.setAttribute('d', RELOAD_PATH);
      svg.appendChild(path);
      b.appendChild(svg);
    }
    b.classList.add('p-reload');
    b.setAttribute('aria-label', 'Reload the panel with the latest version');
    var held = null;
    function unselect(){ try{ window.getSelection().removeAllRanges(); }catch(x){} }
    function stop(){
      clearTimeout(held); held = null;
      if(document.documentElement.classList.contains('p-nosel')){
        unselect();
        setTimeout(function(){ document.documentElement.classList.remove('p-nosel'); }, 50);
      }
    }
    b.addEventListener('pointerdown', function(){
      delete b.dataset.held;
      clearTimeout(held);
      document.documentElement.classList.add('p-nosel');   /* nothing nearby gets selected while the finger is down */
      held = setTimeout(function(){
        var g = edges();
        b.dataset.held = '1';
        say('Edges: top ' + g.top + (g.rawTop !== g.top ? ' (iOS says ' + g.rawTop + ')' : '') + ', right ' + g.right +
            ', bottom ' + g.bottom + ', left ' + g.left + ' · app ' + window.innerWidth + ' by ' + window.innerHeight +
            (window.screen ? ' · screen ' + screen.width + ' by ' + screen.height : ''));
        unselect();
      }, 700);
    });
    b.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(t){ b.addEventListener(t, stop); });
    b.addEventListener('click', function(){ reloadPanel(b); });
    return b;
  }
  window.Panel.reloadButton = reloadButton;

  document.addEventListener('DOMContentLoaded', function(){
    edgesSoon();
    if($('reloadbtn')){ reloadButton($('reloadbtn')); }
    buildTabs();
    if(Login.has()){ start(); } else { $('gate').hidden = false; }
    /* A file dropped where nothing takes files: the browser would open it in place of the panel. Added last, so a
       view that does take files (Files, or any file box) answers first. */
    ['dragover', 'drop'].forEach(function(t){
      window.addEventListener(t, function(e){
        var files = e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0;
        if(!files || e.defaultPrevented || (e.target.closest && e.target.closest('input[type="file"]'))){ return; }
        e.preventDefault();
        e.dataTransfer.dropEffect = 'none';
      });
    });
  });
})();
