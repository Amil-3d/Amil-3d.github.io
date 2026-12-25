/* The Homelab overview (Amil, Dec 24): what is up, what is down, since when, and whether he has to do anything.
   Shared by the phone app (its Homelab tab) and the full panel (Homelab, Overview), like pulse.js.
   - Reads GET /panel/homelab every 30 seconds while it is on screen. The one button that
     changes anything is Done, on what earlier lab work left for him (Dec 25).
   - The bot decides what is a problem and writes the words, because it knows what the data can show. An offline machine
     may be asleep, off or off the Wi-Fi, and this page never picks one of them by itself.
   - Every value from the bot is put on the page as text, never as HTML. App links come from the bot.
   - A bot that does not have the route yet (404) gives the plain lists from /panel/tailnet and /panel/apps. */
window.Homelab = (function(){
  'use strict';
  var EVERY = 30000;
  var gone = {};     /* what he just marked done, so an answer already on its way cannot bring it back */
  var last = null;   /* { body, at }: shown at once when he comes back to the tab, then refreshed */

  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }

  /* ---------- times, in the zone of the device he holds ---------- */
  function clock(s){
    var d = new Date(s * 1000), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + t;
  }
  function length(s){
    var m = Math.max(1, Math.round(s / 60));
    return m < 60 ? m + ' min' : m < 48 * 60 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' days';
  }
  function list(names){ return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }

  /* the plain lists, for a bot without the overview: online or not, and nothing more is claimed */
  function plain(ask){
    return Promise.all([ask('/panel/tailnet'), ask('/panel/apps')]).then(function(rs){
      var t = rs[0].status === 200 && rs[0].body.on ? rs[0].body : null, a = rs[1].status === 200 && rs[1].body.on ? rs[1].body : null;
      if(!t && !a){ return { status: rs[0].status === 200 ? 200 : rs[0].status, body: { on: false } }; }
      var devices = t ? t.devices : [], now = Math.round(Date.now() / 1000);
      return { status: 200, body: { on: true, at: t ? now - (t.age_s || 0) : a.at, now: now, stale: !!(t && t.stale), level: 'plain', do: null,
        line: t ? devices.filter(function(x){ return x.online; }).length + ' of ' + devices.length + ' devices online' : 'No list of devices',
        machines: devices.map(function(x){
          return { name: x.name, what: x.self ? 'The server' : x.os, state: x.online ? 'online' : 'offline', level: x.online ? 'ok' : 'off',
                   since: x.online ? null : Date.parse(x.last_seen || '') / 1000 || null };
        }),
        apps: a ? a.apps.map(function(x){ return { id: x.id, name: x.name, what: x.what, url: x.url, up: x.up, level: x.up ? 'ok' : 'down' }; }) : [] } };
    });
  }
  function read(ask){
    return ask('/panel/homelab').then(function(r){ return r.status === 404 ? plain(ask) : r; });
  }

  /* opts: ask(path), press(name, args, button), done(text, undo) to say it worked, card(parent, title) giving the card's inside, alive(), and when the page has them:
       openAi(), openDevices()
       openMachine(id)    a function that opens the page of that machine ('server', 'desktop', 'mac'), or null when it has none
       aiMore(parent)     adds the page's own rows about the local AI, so there is one Local AI card and not two */
  var FIRST = { down: 0, part: 1, wait: 2 };
  function worst(rows){   /* what needs a look comes first; the rest stays in the bot's order */
    function rank(m){ return m.level in FIRST ? FIRST[m.level] : 3; }
    return rows.slice().sort(function(x, y){ return rank(x) - rank(y); });
  }
  function mount(root, opts){
    var box = add(add(root, el('div', 'hl-box')).lastChild, el('div', 'hl')).lastChild, timer = null, drawn = '', problem = '', busy = false;
    var slots = {};
    ['top', 'machines', 'apps', 'ai'].forEach(function(k){ slots[k] = add(box, el('div', 'hl-slot hl-slot-' + k)).lastChild; });
    function alive(){ return box.isConnected && (!opts.alive || opts.alive()); }
    function serverNow(){ return last.body.now + (Date.now() - last.at) / 1000; }
    function since(t){ return clock(t) + ', ' + length(serverNow() - t) + ' ago'; }
    function dot(level){ var d = el('i', 'hl-dot is-' + level); d.setAttribute('aria-hidden', 'true'); return d; }

    function top(b){
      var c = opts.card(slots.top, ''), head = add(c, el('div', 'hl-line')).lastChild;
      add(head, dot(b.level), el('h2', '', b.line));
      if(b.stale){ add(c, el('p', 'hl-say', 'The server answers, but its monitor has not reported since ' + since(b.at) + '. What is below is from then.')); }
      else if(b.do && b.do.length){
        var ul = add(c, el('ul', 'hl-do')).lastChild;
        b.do.forEach(function(x){ add(ul, el('li', '', x)); });
      }
      else if(b.level === 'wait'){ add(c, el('p', 'hl-say', 'Nothing for you to do yet. Give it 10 minutes.')); }
      else if(b.do){ add(c, el('p', 'hl-say', 'Nothing for you to do.')); }
      var foot = [];
      if(!b.stale){ foot.push('Checked ' + clock(b.at)); }
      if(b.drop){ foot.push('Internet at home dropped ' + clock(b.drop.from) + ' for ' + length(b.drop.to - b.drop.from)); }
      if(foot.length){ add(c, el('p', 'hl-foot', foot.join(' · '))); }
      if(problem){ add(c, el('p', 'hl-foot hl-problem', problem)); }
    }
    function machines(b){
      if(!b.machines.length){ return; }
      var c = opts.card(slots.machines, 'Machines'), ul = add(c, el('ul', 'hl-rows')).lastChild;
      worst(b.machines).forEach(function(m){
        var open = m.id && opts.openMachine ? opts.openMachine(m.id) : null, tag = open ? 'span' : 'div';
        var up = m.state === 'online', li = el('li', 'hl-row is-' + m.level), main = el(tag, 'hl-main');
        var word = b.stale ? (m.state === 'no Tailscale' ? 'was offline' : 'was ' + m.state) : m.state;
        add(main, add(el(tag, 'hl-name'), el('b', '', m.name), el('span', 'hl-state', word)));
        add(main, el(tag, 'hl-sub', [m.what, m.detail, up && m.since && !b.stale ? 'online again for ' + length(serverNow() - m.since) : ''].filter(Boolean).join(' · ')));
        if(!up && m.since){ add(main, el(tag, 'hl-sub', (m.state === 'gaming mode' ? 'Since ' : 'Last seen ') + since(m.since))); }
        if(m.why && !b.stale){ add(main, el(tag, 'hl-why', m.why)); }
        if(open){
          var go = el('button', 'hl-open');
          go.type = 'button'; go.dataset.key = 'machine-' + m.id;
          go.addEventListener('click', open);
          li.classList.add('opens');
          add(ul, add(li, add(go, dot(m.level), main, el('i', 'hl-chev'))));
        } else { add(ul, add(li, dot(m.level), main)); }
      });
      if(opts.openDevices){
        var more = el('button', 'hl-more', 'All Tailscale devices');
        more.type = 'button'; more.dataset.key = 'devices';
        more.addEventListener('click', opts.openDevices);
        add(c, more);
      }
    }
    function apps(b){
      if(!b.apps.length){ return; }
      var c = opts.card(slots.apps, 'Apps');
      add(c, el('p', 'hl-need', 'They open only with Tailscale on.'));
      var grid = add(c, el('div', 'hl-apps')).lastChild;
      worst(b.apps).forEach(function(a){
        var ok = /^https:\/\//.test(a.url || ''), t = el(ok ? 'a' : 'div', 'hl-app is-' + a.level);
        if(ok){ t.href = a.url; t.target = '_blank'; t.rel = 'noopener'; t.dataset.key = 'app-' + a.id; }
        add(t, add(el('div', 'hl-name'), dot(a.level), el('b', '', a.name)), el('div', 'hl-sub', a.what));
        if(!a.up){ add(t, el('div', 'hl-why', a.since ? 'Down since ' + clock(a.since) : 'No answer just now')); }
        else { t.setAttribute('aria-label', a.name + ', ' + a.what + ', up'); }
        add(grid, t);
      });
      var off = b.off || [];
      if(off.length){ add(c, el('p', 'hl-foot', list(off) + (off.length === 1 ? ' is' : ' are') + ' switched off on purpose.')); }
    }
    function ai(b){
      if(!b.ai){ only(); return; }
      var c = opts.card(slots.ai, 'Local AI'), a = b.ai, left = (a.needs || []).filter(function(n){ return !gone[n.key]; });
      add(c, el('p', 'hl-say', a.lab_off ? 'The lab is switched off, so small jobs go to Claude.' : 'Small jobs go to ' + (a.route === 'Mac' ? 'the Mac' : a.route) + (a.why && a.route !== 'Mac' ? ' (' + a.why + ')' : '') + '.'));
      if(!a.lab_off && a.run != null){ add(c, el('p', 'hl-foot', a.run ? 'A test run is going.' : 'No test run going.')); }
      if(left.length){
        add(c, el('p', 'hl-foot', 'Left for you by earlier lab work:'));
        var ul = add(c, el('ul', 'hl-do hl-notes')).lastChild;
        left.forEach(function(n){ add(ul, need(n)); });
      }
      if(opts.openAi){
        var more = el('button', 'hl-more', 'What the AI is doing now');
        more.type = 'button'; more.dataset.key = 'ai';
        more.addEventListener('click', opts.openAi);
        add(c, more);
      }
      rows(c);
    }
    /* one thing left for him, with its Done button; a bot that gives no key cannot take a Done yet */
    function need(n){
      var li = add(el('li'), add(el('div', 'hl-main', n.what), n.since ? el('span', 'hl-sub', ' ' + clock(n.since)) : null));
      if(!n.key || !opts.press){ return li; }
      var b = add(li, el('button', 'hl-done', 'Done')).lastChild;
      b.type = 'button'; b.dataset.key = 'need-' + n.key.replace(/[^\w-]/g, '-');
      b.setAttribute('aria-label', 'Mark done: ' + n.what);
      b.addEventListener('click', function(){ mark(n, true, b); });
      return li;
    }
    function mark(n, done, b){
      opts.press('lab_need_done', { key: n.key, done: done }, b).then(function(r){
        if(r.status !== 200 || (r.body && r.body.ok === false)){ return; }
        if(done){ gone[n.key] = true; } else { delete gone[n.key]; }
        if(alive()){ draw(); if(!done){ poll(); } }
        if(done && opts.done){ opts.done('Marked done.', function(){ mark(n, false); }); }
      }).catch(function(){});   /* the page has said why */
    }
    function rows(c){
      if(!opts.aiMore){ return; }
      opts.aiMore(c);
      Array.prototype.forEach.call(c.querySelectorAll('a,button'), function(n, i){ if(!n.dataset.key){ n.dataset.key = 'ai-' + i; } });   /* keeps the focus over a redraw */
    }
    /* the page's own rows stay reachable when there is no word from home */
    function only(){ if(opts.aiMore && !slots.ai.firstChild){ rows(opts.card(slots.ai, 'Local AI')); } }
    function empty(line, words){
      drawn = '';
      Object.keys(slots).forEach(function(k){ slots[k].textContent = ''; });
      var c = opts.card(slots.top, '');
      add(c, add(el('div', 'hl-line'), dot('old'), el('h2', '', line)), el('p', 'hl-say', words));
      var again = el('button', 'hl-more', 'Try again');
      again.type = 'button';
      again.addEventListener('click', function(){ again.disabled = true; poll(); });
      add(c, again);
      only();
    }
    function draw(){
      var b = last.body;
      if(!b.on){ empty('No report from home', 'Either this is the backup copy, which cannot see home, or the server has only just started.'); return; }
      /* nothing new and the same minute: leave the page alone, so nothing under his finger is swapped */
      var key = JSON.stringify([b.level, b.line, b.do, b.stale, b.machines, b.apps, b.off, b.drop, b.ai, Object.keys(gone), problem, clock(b.at), Math.floor(Date.now() / 60000)]);
      if(key === drawn){ return; }
      drawn = key;
      var held = box.contains(document.activeElement) ? document.activeElement.dataset.key : '';
      Object.keys(slots).forEach(function(k){ slots[k].textContent = ''; });
      top(b); machines(b); apps(b); ai(b);
      if(held){ var again = box.querySelector('[data-key="' + held + '"]'); if(again){ again.focus({ preventScroll: true }); } }
      box.classList.add('hl-settled');   /* later draws do not rise in again */
    }
    function failed(){
      if(last && last.body.on){ problem = 'Could not refresh just now. This is from ' + clock(last.at / 1000) + '.'; draw(); return; }
      if(navigator.onLine === false){ empty('This device is offline', 'It has no internet, so home cannot be checked from here.'); }
      else { empty('Could not check on home', 'The bot did not give a report. That alone does not say whether anything at home is down.'); }
    }
    function poll(){
      clearTimeout(timer);
      if(!alive()){ stop(); return; }
      if(busy){ return; }
      busy = true;
      read(opts.ask).then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200 || !r.body || typeof r.body.on !== 'boolean'){ failed(); return; }
        last = { body: r.body, at: Date.now() }; problem = '';
        draw();
      }).catch(function(e){ if(alive() && !(e && e.message === 'signed out')){ failed(); } })
        .then(function(){ busy = false; if(alive() && !document.hidden){ timer = setTimeout(poll, EVERY); } });
    }
    function seen(){ if(!alive()){ stop(); } else if(!document.hidden){ poll(); } }
    function stop(){ clearTimeout(timer); document.removeEventListener('visibilitychange', seen); }
    document.addEventListener('visibilitychange', seen);
    if(last){ draw(); }
    else { add(opts.card(slots.top, ''), add(el('div', 'hl-line'), dot('old'), el('h2', '', 'Checking on home…'))); only(); }
    poll();
  }
  /* read before he opens it, so the first opening is not a wait */
  function ahead(ask){
    if(last){ return; }
    read(ask).then(function(r){ if(!last && r.status === 200 && r.body && typeof r.body.on === 'boolean'){ last = { body: r.body, at: Date.now() }; } }).catch(function(){});
  }
  return { mount: mount, ahead: ahead, forget: function(){ last = null; } };
})();
