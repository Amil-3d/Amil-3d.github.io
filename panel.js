/* The Assistant panel. Holds no data: everything shown is fetched from the bot after the login,
   and every value from the bot is put on the page as text, never as HTML.
   The panel is a shell with sections. A section is added with Panel.section({...}), so later
   phases add their own without changing this shell. Every button goes through Panel.press(),
   which is the bot's one door for buttons, so every press is in the log. */
(function(){
  var Login = window.AssistantLogin;
  var sections = [], current = null, home = null;

  try{
    var theme = localStorage.getItem('theme');   /* the same choice as the rest of the site */
    if(theme){ document.documentElement.setAttribute('data-theme', theme); }
  }catch(e){}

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
  /* The result of a press shows as a toast fixed above the tabs, so it is seen wherever the button was on the page.
     It goes away by itself (6 s, or 12 s for a problem) or when tapped; role="status" still reads it out. */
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
    b.addEventListener('click', function(){ onClick(b); });
    parent.appendChild(b);
    return b;
  }
  /* A button for anything that removes or signs out: it acts only on a second tap within 4 seconds */
  function twice(parent, text, again, kind, onSure){
    var armed = 0, b = button(parent, text, kind, function(){
      if(Date.now() - armed < 4000){ armed = 0; b.textContent = text; onSure(b); return; }
      armed = Date.now();
      b.textContent = again;
      setTimeout(function(){ if(armed && Date.now() - armed >= 4000){ armed = 0; b.textContent = text; } }, 4100);
    });
    return b;
  }

  /* ---------- talking to the bot ---------- */
  function signedOut(message){
    Login.forget();
    home = null;
    $('app').hidden = true;
    $('tabs').hidden = true;
    $('signout').hidden = true;
    $('device').textContent = '';
    $('banner').hidden = true;
    $('gate').hidden = false;
    form.reset();
    form.say(message || '', false);
  }
  function ask(path, options){
    return Login.call(path, options).then(function(r){
      if(r.status === 401){ signedOut('Your login ran out. Enter the password again.'); throw new Error('signed out'); }
      return r;
    });
  }
  /* Every button in the panel. The bot writes the press to the log before it answers. */
  function press(name, args, btn){
    if(btn){ btn.disabled = true; }
    return ask('/panel/do/' + name, { json: args || {} }).then(function(r){
      if(btn){ btn.disabled = false; }
      if(r.status === 429){ say('Too many requests. Wait a minute.', true); }
      else if(r.status !== 200){ say('That did not work (' + (r.body.why || r.body.error || r.status) + ').', true); }
      return r;
    }).catch(function(e){
      if(btn){ btn.disabled = false; }
      if(e.message !== 'signed out'){ say('The bot did not answer. Try again in a minute.', true); }
      throw e;
    });
  }

  /* ---------- the shell ---------- */
  function show(id){
    var want = String(id || '').split('/')[0];   /* "assistant/today" is the Assistant section, on its Today view */
    var s = sections.filter(function(x){ return x.id === want; })[0] || sections[0];
    current = s.id;
    $('ptitle').textContent = 'Assistant panel: ' + s.title;
    if(String(id || '').indexOf('/') < 0){ try{ history.replaceState(null, '', '#' + s.id); }catch(e){} }
    Array.prototype.forEach.call($('tabs').children, function(t){
      if(t.dataset.id === s.id){
        t.setAttribute('aria-current', 'page');
        /* on a phone the tab row can scroll sideways: keep the open tab in sight */
        var bar = $('tabs');
        if(bar.scrollWidth > bar.clientWidth){ bar.scrollLeft = Math.max(0, t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2); }
      } else { t.removeAttribute('aria-current'); }
    });
    var view = $('view');
    view.textContent = '';
    say('');
    var stack = el('div', 'p-stack');
    view.appendChild(stack);
    s.render(stack, home);
    window.scrollTo(0, 0);
  }
  function buildTabs(){
    $('tabs').textContent = '';
    sections.forEach(function(s){
      var t = el('button', 'p-tab', s.title);
      t.type = 'button';
      t.dataset.id = s.id;
      t.addEventListener('click', function(){
        if(s.id === 'assistant' && +t.dataset.waiting > 0 && current !== 'assistant'){ location.hash = 'assistant/waiting'; return; }
        show(s.id);
      });
      $('tabs').appendChild(t);
    });
  }
  function load(){
    return ask('/panel/home').then(function(r){
      if(r.status !== 200){ throw new Error('status ' + r.status); }
      home = r.body;
      load.tries = 0;
      $('gate').hidden = true;
      $('app').hidden = false;
      $('tabs').hidden = false;
      $('signout').hidden = false;
      $('device').textContent = home.device.label;
      paused(home.paused);
      show(current || location.hash.slice(1));
      waitingBadge();
    }).catch(function(e){
      if(e.message === 'signed out'){ return; }
      if($('app').hidden){
        $('gate').hidden = false;
        /* signed in but the bot is starting up (Render takes up to a minute): try again by itself for 90 s */
        if(Login.has() && (load.tries || 0) < 18){
          load.tries = (load.tries || 0) + 1;
          form.say('Waking the bot. This can take up to a minute; you are still signed in.', false);
          setTimeout(load, 5000);
        }else{ load.tries = 0; form.say('The bot did not answer. Try again in a minute.', true); }
      }
      else{ say('Could not refresh just now.', true); }
    });
  }
  /* Drafts waiting on his yes are the one thing that needs him: a count on the Assistant tab, which then opens Waiting */
  function waitingBadge(){
    ask('/panel/waiting').then(function(r){
      var t = document.querySelector('.p-tab[data-id="assistant"]');
      if(!t || r.status !== 200 || !r.body || !Array.isArray(r.body.waiting)){ return; }
      var n = r.body.waiting.length, b = t.querySelector('.p-badge');
      t.dataset.waiting = n;
      if(!n){ if(b){ b.remove(); } t.removeAttribute('aria-label'); return; }
      if(!b){ b = el('span', 'p-badge'); b.setAttribute('aria-hidden', 'true'); t.appendChild(b); }
      b.textContent = n > 9 ? '9+' : String(n);
      t.setAttribute('aria-label', t.firstChild.textContent + ', ' + n + ' draft' + (n === 1 ? '' : 's') + ' waiting on you');
    }).catch(function(){});
  }

  /* The line across the top while Pause Everything is on */
  function paused(on){ $('banner').hidden = !on; }

  var form = Login.wire({ form: $('loginform'), label: $('pwlab'), password: $('pw'), code: $('code'),
                          button: $('go'), message: $('loginmsg'), onIn: load });
  $('signout').addEventListener('click', function(){
    Login.signOut();
    signedOut('Signed out.');
  });

  window.Panel = {
    /* A section with an id that is already there takes that one's place, in the same spot */
    section: function(s){
      for(var i = 0; i < sections.length; i++){ if(sections[i].id === s.id){ sections[i] = s; return; } }
      /* "first" puts it at the front, so the panel opens on it */
      if(s.first){ sections.unshift(s); return; }
      /* "after" names the section this one sits behind in the tabs; without it, it goes last */
      for(i = 0; i < sections.length; i++){ if(s.after && sections[i].id === s.after){ sections.splice(i + 1, 0, s); return; } }
      sections.push(s);
    },
    press: press, ask: ask, reload: load, say: say, paused: paused,
    el: el, card: card, rows: rows, row: row, pill: pill, button: button, twice: twice, when: when
  };

  /* ---------- sections ---------- */
  Panel.section({ id: 'assistant', title: 'Assistant', render: function(root){
    var c = card(root, 'Assistant');
    c.appendChild(el('p', 'p-empty', 'This part of the panel did not load. Reload the page.'));
    var a = el('div', 'p-actions');
    var link = el('a', 'p-btn', 'Open the dashboard');
    link.href = 'assistant.html#private';
    a.appendChild(link);
    c.appendChild(a);
  }});

  Panel.section({ id: 'study', title: 'Study', render: function(root){
    var c = card(root, 'Study');
    c.appendChild(el('p', 'p-empty', 'The study library, flashcards and workbooks arrive here in a later phase.'));
  }});

  Panel.section({ id: 'log', title: 'Log', render: function(root){
    var c = card(root, 'Every button pressed');
    var note = el('p', 'p-empty', 'Loading…');
    c.appendChild(note);
    ask('/panel/log').then(function(r){
      if(r.status !== 200){ note.textContent = 'The log could not be read just now.'; return; }
      var entries = r.body.entries || [];
      if(!entries.length){ note.textContent = 'Nothing yet this month.'; return; }
      note.remove();
      var list = rows(c);
      entries.forEach(function(e){
        var li = row(list, e.what, when(e.at), e.detail, e.device + (e.saved ? '' : ' · not saved yet'));
        var bad = e.result !== 'ok';
        pill(li.querySelector('.p-row-meta'), e.result, bad ? 'bad' : 'ok');
      });
    }).catch(function(e){ if(e.message !== 'signed out'){ note.textContent = 'The bot did not answer.'; } });
  }});

  Panel.section({ id: 'system', title: 'System', render: function(root, h){
    /* the data repo */
    var repo = h.data_repo || {}, c = card(root, 'Data repo');
    var list = rows(c);
    var li = row(list, repo.on ? repo.repo : 'Not connected', '', repo.on ? '' : 'Set ASSISTANT_DATA_TOKEN on Render to connect it.',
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

    /* the settings file */
    var s = h.settings || {};
    c = card(root, 'Settings file');
    c.appendChild(el('p', 'p-note', s.source === 'file'
      ? 'Read from settings/switches.json when the bot last started. A switch that is not in the file keeps its Render setting.'
      : 'Using the Render settings, because ' + (s.why || 'the file was not read') + '.'));
    list = rows(c);
    (s.switches || []).forEach(function(w){
      var r = row(list, w.name.replace(/_/g, ' '), w.value, w.note || '', 'from ' + w.from);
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
    row(list, 'Heartbeat snapshots', k.last_snapshot ? when(k.last_snapshot) : 'none since the bot started',
        'What each heartbeat run saw. ' + k.snapshot_days + ' days are kept.', k.snapshot_problem ? 'Last problem: ' + k.snapshot_problem : '');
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

  /* A link or the back button that only changes the part after # */
  window.addEventListener('hashchange', function(){ if(home){ show(location.hash.slice(1)); } });

  /* ---------- start ---------- */
  /* Waits for the page to finish loading, so sections added by later files are in the tabs too */
  /* The screen's safe edges, as --top, --right, --bottom and --left, the same way the phone app measures them:
     a new probe each time (iOS can keep an old env() value in an element that stays), measured again on every turn,
     fold, resize and return. Turned sideways with the island and clock in a strip on one side (the unfolded Duo),
     nothing sits at the top, so the top edge is 0 there. */
  function edges(){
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
  function edgesSoon(){
    edges();
    requestAnimationFrame(edges);
    edgeTimers.forEach(clearTimeout);
    edgeTimers = [150, 400, 800, 1500, 3000].map(function(ms){ return setTimeout(edges, ms); });
  }
  ['orientationchange', 'resize', 'pageshow', 'focus', 'hashchange'].forEach(function(t){ window.addEventListener(t, edgesSoon); });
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
    if(Login.has()){ load(); } else { $('gate').hidden = false; }
  });
})();
