/* Bad signal, handled once for the phone app (phone.html) and the full panel (panel.html) (Amil, Dec 24).
   Holds no data and no key. It sits between the pages and AssistantLogin.call:

   - Steady.get(path, options)   a read. Tried again by itself when the signal drops for a moment.
   - Steady.press(name, args)    a button. Every press carries an id (?once=). When the answer is lost the same press goes
                                 again with the same id, and the bot gives its first answer back instead of doing it twice
                                 (once.py in the bot). The id is kept on this device until the answer is known, so it is
                                 the same press even after a reload.
   - Steady.draft(input, key)    keeps what he typed on this device, through a redraw, a reload or a login that ran out,
     Steady.sent(key)            until it was sent or cancelled. Signing out wipes all of it.
   - no signal at all            the last answers and the changes he makes meanwhile are offline.js's.
   - the bar                     one line that says what is wrong (no signal, the bot is not answering, starting up) and
                                 that it is trying again. Steady.bar(before) says where it sits.
   - "steady:back" on window     the bot answers again. The pages draw the open view again if a read had failed. */
window.Steady = (function(){
  'use strict';
  var Login = window.AssistantLogin, Offline = window.Offline;
  var PRESS_TRY_MS = 60000;               /* how long a press keeps trying before it says so */
  var PENDING = 'steady-pending', PENDING_MS = 45 * 60000;   /* the bot keeps ids for an hour */
  var DRAFT = 'draft:', DRAFT_MS = 7 * 86400000;
  var state = 'ok';                       /* ok, offline (no signal here), down (the bot), starting */
  var lastOk = 0, repeats = false, probing = false, probeTimer = null, probes = 0, waiters = [], flying = {}, slow = 0, holding = 0, redraw = null, woke = 0;

  function read(key, other){ try{ var v = localStorage.getItem(key); return v === null ? other : JSON.parse(v); }catch(e){ return other; } }
  function write(key, value){ try{ if(value === null){ localStorage.removeItem(key); } else{ localStorage.setItem(key, JSON.stringify(value)); } return true; }catch(e){ return false; } }
  function wait(ms){ return new Promise(function(done){ setTimeout(done, ms); }); }
  function starting(r){ return r.status === 503 && !!r.body && r.body.error === 'try_again'; }
  /* a button's own delay, or sooner if the bot answers again first */
  function waitOrBack(ms){ return new Promise(function(done){ var t = setTimeout(done, ms); waiters.push(function(){ clearTimeout(t); done(); }); }); }

  /* ---------- the state and the bar ---------- */
  var bar = null, words = null, tryBtn = null, hideTimer = null, slowTimer = null;
  var TEXT = {
    offline: 'No signal.',
    down: 'Bot not answering.',
    starting: 'The bot is starting up.',
    slow: 'Still loading. The signal is weak.',
    old: 'Not up to date yet.',
    back: 'Back online.',
    unread: 'Part of this page did not load.'
  };
  function clock(ms){
    var d = new Date(ms), o = { hour: 'numeric', minute: '2-digit' };
    if(d.toDateString() !== new Date().toDateString()){ o.weekday = 'short'; }
    return d.toLocaleString('en-US', o);
  }
  function why(){ return state === 'ok' ? '' : TEXT[state]; }
  function makeBar(before){
    bar = document.createElement('div');
    bar.className = 'steady-bar';
    bar.setAttribute('role', 'status');
    bar.hidden = true;
    words = document.createElement('span');
    tryBtn = document.createElement('button');
    tryBtn.type = 'button';
    tryBtn.textContent = 'Try now';
    tryBtn.addEventListener('click', function(){
      if(bar.dataset.kind === 'trouble'){ Offline.trouble(''); return; }
      if(state === 'ok' && redraw){ redraw(); return; }
      words.textContent = 'Trying…';
      probe(true);
    });
    bar.appendChild(words); bar.appendChild(tryBtn);
    before.parentNode.insertBefore(bar, before);
    paint();
  }
  function paint(kind){
    if(!bar){ return; }
    clearTimeout(hideTimer);
    var from = Offline.from(), left = Offline.count(), text;
    kind = kind || (state !== 'ok' ? state : Offline.trouble() ? 'trouble' : slow && Date.now() - lastOk > 5000 ? 'slow' : Offline.failed() ? 'old' : redraw ? 'unread' : '');
    bar.hidden = !kind;
    if(!kind){ return; }
    text = kind === 'trouble' ? Offline.trouble() : TEXT[kind];
    if(from && kind !== 'back' && kind !== 'trouble'){ text += ' This is from ' + clock(from) + '.'; }
    if(state !== 'ok' && holding){ text += ' Waiting to send.'; }   /* a button he pressed is still trying */
    else if(state !== 'ok' && left){ text += ' ' + left + ' change' + (left === 1 ? '' : 's') + ' waiting to send.'; }
    else if(!from && lastOk && (kind === 'offline' || kind === 'down')){ text += ' Last answer ' + clock(lastOk) + '.'; }
    if(words.textContent !== text){ words.textContent = text; }
    bar.dataset.kind = kind;
    tryBtn.hidden = kind === 'slow' || kind === 'old' || kind === 'back';
    tryBtn.textContent = kind === 'trouble' ? 'OK' : 'Try now';
    if(kind === 'back'){ hideTimer = setTimeout(function(){ paint(); }, 2500); }
  }
  function set(next){
    var was = state;
    state = next;
    if(next === 'ok'){
      lastOk = Date.now();
      clearTimeout(probeTimer); probeTimer = null; probes = 0;
      if(was !== 'ok'){
        paint('back');
        var go = waiters; waiters = [];
        go.forEach(function(f){ f(); });
        window.dispatchEvent(new Event('steady:back'));
      }
      else if(bar && bar.dataset.kind === 'slow' && !bar.hidden){ paint(); }   /* something got through, so the signal is fine */
      if(Offline.count()){ Offline.send(); }
    } else {
      if(was !== next){ paint(); window.dispatchEvent(new Event('steady:state')); }
      probeSoon();
    }
  }
  function got(r){ if(starting(r)){ set('starting'); } else { set('ok'); } return r; }
  /* No answer at all. Is it the phone or the bot? A small picture from this site answers that. */
  function lost(){
    if(navigator.onLine === false){ set('offline'); return; }
    if(state === 'ok'){ set('down'); }
    var img = new Image(), over = false, t = setTimeout(function(){ end(false); }, 8000);
    function end(ok){ if(over){ return; } over = true; clearTimeout(t); if(state === 'down' || state === 'offline'){ set(ok ? 'down' : 'offline'); } }
    img.onload = function(){ end(true); };
    img.onerror = function(){ end(false); };
    img.src = 'favicon.png?' + Date.now();
  }
  /* While something is wrong: ask the bot again now and then, only while the page is looked at */
  function probeSoon(){
    if(probeTimer || !Login.has()){ return; }
    probeTimer = setTimeout(function(){ probeTimer = null; probe(false); }, [2500, 4000, 6000, 10000][Math.min(probes++, 3)]);
  }
  function probe(now){
    if(state === 'ok' || probing){ return; }
    if(!now && document.visibilityState === 'hidden'){ return; }   /* visibilitychange starts it again */
    clearTimeout(probeTimer); probeTimer = null;
    probing = true;
    Login.call('/panel/home', { wait: 10000 }).then(function(r){ probing = false; learn('/panel/home', r); got(r); }, function(){ probing = false; lost(); paint(); probeSoon(); });
  }
  window.addEventListener('online', function(){ probes = 0; probe(true); });
  window.addEventListener('offline', function(){ if(Login.has()){ set('offline'); } });
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible'){ woke = Date.now(); probes = 0; probe(true); } });

  /* ---------- reads ---------- */
  function learn(path, r){ if(path === '/panel/home' && r.status === 200 && r.body){ repeats = r.body.once === true; } }
  function call(path, options){
    var late = setTimeout(function(){ late = null; slow++; paint(); }, 5000);
    function over(){ if(late){ clearTimeout(late); } else { slow = Math.max(0, slow - 1); paint(); } }
    return Login.call(path, options).then(function(r){ over(); learn(path, r); return r; }, function(e){ over(); throw e; });
  }
  function get(path, options){
    var tries = 0;
    function go(){
      var o = {};
      Object.keys(options || {}).forEach(function(k){ o[k] = options[k]; });
      if(!o.wait){ o.wait = tries ? 30000 : Date.now() - woke < 4000 ? 4000 : 10000; }   /* a stuck connection is dropped and made again; right after he comes back to the app it often is one */
      return call(path, o).then(function(r){
        got(r);
        if(starting(r) && ++tries < 3){ return waitOrBack(3000).then(go); }
        return r;
      }, function(e){
        /* already known to be down: one try is enough, the bar and the probe do the rest */
        if(state !== 'ok' || navigator.onLine === false || ++tries > 2){ lost(); throw e; }
        return wait(tries * 900).then(go);
      });
    }
    return go();
  }

  /* One try, for offline.js, which tries again by itself */
  function once(path, options){
    options = options || {};
    options.wait = options.wait || 20000;
    return call(path, options).then(got, function(e){ lost(); throw e; });
  }

  /* ---------- presses ---------- */
  function print(text){   /* a short fingerprint, so what was pressed is not kept, only that it was (cyrb53) */
    var a = 0xdeadbeef, b = 0x41c6ce57;
    for(var i = 0; i < text.length; i++){ var c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '-' + text.length;
  }
  function newId(){
    var n = new Uint8Array(16);
    crypto.getRandomValues(n);
    return Array.prototype.map.call(n, function(x){ return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function pending(change){
    var all = read(PENDING, {}), now = Date.now();
    Object.keys(all).forEach(function(k){ if(now - all[k].at > PENDING_MS){ delete all[k]; } });
    change(all);
    write(PENDING, Object.keys(all).length ? all : null);
    return all;
  }
  /* Buttons that only set something to a value: doing one twice changes nothing, and what he set may have been changed
     since, here or on another device. So a new press is always a new press. With an old id, Pause Everything pressed
     again after a resume got the first answer back and paused nothing. The chat checks its own state in the bot. (Retries within one press still share its id.) */
  var SETS = /^(pause_all|resume_all|push_on|push_off|push_set|switch_set|snooze_set|cap_set|recipe_switch|lab_switch|apply_(auto|skip|restore|edit|resume)|slot_set|todo_check|study_pin|cards_star|workbook_progress|coach_(set|done|rate|read)|q?chat_(stop|again|clear|open|delete|rename)|closet_(edit|wear|outfit))$/;
  /* after one of these, an undo is about a new change */
  var UNDO_OF = { slot_undo: /^slot_set$/, board_undo: /^board_(add|edit|move|delete)$/, memory_undo: /^memory_(line|restore)$/ };
  /* Resolves with the bot's answer {status, body}. Rejects when it could not be known: e.message is what to tell him. */
  function press(name, args){
    var mark = name + ':' + print(JSON.stringify(args || {})), again = /_again$/.test(name);   /* asked twice on purpose is two */
    if(flying[mark] && !again){ return flying[mark]; }
    /* a change that can wait is kept and sent later, after the ones already waiting */
    var waits = Offline.takes(name);
    if(waits && (state === 'offline' || state === 'down' || navigator.onLine === false || Offline.count())){
      if(navigator.onLine === false){ set('offline'); }
      return Offline.add(name, args, newId(), false);
    }
    var id = null, sent = false, laters = 0, held = false, began = Date.now(), asked = 0;
    pending(function(all){
      /* the same press whose answer never came back keeps its id; anything else pressed on that button lets it go */
      if(all[mark] && !flying[mark] && !SETS.test(name)){ id = all[mark].id; }
      id = id || newId();
      Object.keys(all).forEach(function(k){
        var was = all[k].name;
        if((was === name && k !== mark || UNDO_OF[was] && UNDO_OF[was].test(name)) && !flying[k]){ delete all[k]; }
      });
      all[mark] = { id: id, name: name, at: Date.now() };
    });
    function known(){ pending(function(all){ if(all[mark] && all[mark].id === id){ delete all[mark]; } }); }
    function go(){
      if(navigator.onLine === false && !sent){ set('offline'); return later(); }   /* certainly not sent yet */
      sent = true;
      return call('/panel/do/' + name + '?once=' + id, { json: args || {}, stay: true, wait: waits ? 12000 : repeats ? 20000 : 45000 }).then(function(r){
        got(r);
        if(starting(r) && waits){ known(); return Offline.add(name, args, id, false); }
        if(starting(r)){ sent = false; return later(r); }          /* turned away at the door, so not done */
        if(r.status === 409 && r.body.error === 'still_working'){
          if(++asked > 20){ throw new Error('The bot is still working on that. Look again in a minute.'); }
          return wait(1500).then(go);
        }
        known();
        if(r.status === 409 && r.body.error === 'already_done'){ return { status: 200, body: { ok: true, started: true, repeated: true } }; }
        if(r.status === 409 && r.body.error === 'unsure'){ throw new Error('The bot restarted in the middle of that. Check whether it went through before you press it again.'); }
        if(r.status === 200 && r.body.ok !== false){ Offline.did(name, args); }
        return r;
      }, function(e){
        lost();
        if(waits){ known(); return Offline.add(name, args, id, true); }
        if(!repeats){ known(); throw new Error('No answer, so it may or may not have gone through. Check before you press it again.'); }
        return later();
      });
    }
    function later(r){
      if(Date.now() - began > PRESS_TRY_MS){
        if(r){ known(); throw new Error('The bot is starting up. Try again in a moment.'); }
        if(!sent){ known(); throw new Error('No signal, so nothing was sent. Try again when you are back.'); }
        throw new Error('No answer yet. Press it again when you have signal. It will not be done twice.');
      }
      if(!held){ held = true; holding++; paint(); }
      return waitOrBack(laters++ ? 3000 : 800).then(function(){
        /* the backup bot took over while this one was away: it can't know what the first one did */
        if(sent && Login.api !== host){ known(); throw new Error('The backup bot took over. Check whether that went through before you press it again.'); }
        return go();
      });
    }
    var host = Login.api;
    var p = go();
    flying[mark] = p;
    function landed(){ if(held){ held = false; holding--; if(state !== 'ok'){ paint(); } } if(flying[mark] === p){ delete flying[mark]; } }
    p.then(landed, landed);
    return p;
  }

  /* ---------- what he typed ---------- */
  /* base is what the box held when he began. When the box now starts with something else (the note was changed somewhere
     else since), the kept words are old and are let go. */
  function draft(input, key){
    var base = input.value, kept = read(DRAFT + key, null);
    if(kept && (kept.base !== base || Date.now() - kept.at > DRAFT_MS)){ write(DRAFT + key, null); kept = null; }
    input.addEventListener('input', function(){
      write(DRAFT + key, input.value === base ? null : { v: input.value, base: base, at: Date.now() });
    });
    if(kept && kept.v !== base){
      input.value = kept.v;
      Promise.resolve().then(function(){ if(input.value === kept.v){ input.dispatchEvent(new Event('input', { bubbles: true })); } });   /* the page grows the box, wakes its button */
    }
    return input;
  }
  /* key, or several boxes at once with "job:12:*" */
  function sent(key){
    if(key.slice(-1) !== '*'){ write(DRAFT + key, null); return; }
    wipe(DRAFT + key.slice(0, -1));
  }
  function wipe(start){
    try{
      Object.keys(localStorage).forEach(function(k){ if(k.indexOf(start) === 0){ localStorage.removeItem(k); } });
    }catch(e){}
  }
  /* A workbook's answers that did not reach the bot. base is the state the bot had when it was opened. */
  function keepWork(id, work, base){ write(DRAFT + 'workbook:' + id, work ? { v: work, base: base || '', at: Date.now() } : null); }
  function keptWork(id, base){
    var k = read(DRAFT + 'workbook:' + id, null);
    if(!k || !k.v || k.base !== (base || '') || Date.now() - k.at > DRAFT_MS){ return null; }
    return k.v;
  }
  /* Is he in the middle of something that a redraw would throw away? */
  function typing(root){
    var a = document.activeElement;
    if(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && root.contains(a)){ return true; }
    return Array.prototype.some.call(root.querySelectorAll('textarea,input'), function(i){
      return !/^(checkbox|radio|file|hidden|button|submit|range|color)$/.test(i.type) && i.value !== '' && !i.readOnly;
    });
  }

  return { get: get, once: once, show: function(){ if(state === 'ok' && navigator.onLine === false && Login.has()){ set('offline'); } else{ paint(); } }, press: press, draft: draft, sent: sent, keepWork: keepWork, keptWork: keptWork, typing: typing, why: why, bar: makeBar,
           retry: function(){ probe(true); },
           /* the bot answered but could not read something: the bar offers to draw the view again; null takes it away */
           unread: function(again){ redraw = again; paint(); },
           kept: function(){ try{ return Object.keys(localStorage).some(function(k){ return k.indexOf(DRAFT) === 0; }); }catch(e){ return false; } },
           get state(){ return state; },
           /* he signed out on purpose: nothing he typed stays on this device */
           forget: function(){ wipe(DRAFT); write(PENDING, null); },
           quiet: function(){ clearTimeout(probeTimer); probeTimer = null; state = 'ok'; redraw = null; paint(); } };
})();
