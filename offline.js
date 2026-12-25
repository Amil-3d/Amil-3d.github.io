/* The phone app and the full panel with no signal (Amil, Dec 25: "I want the panel to work with no signal").
   Holds no key. Two things live here, and the page files themselves are kept by assistant-sw.js:

   1. The last answers. The reads in KEEP are saved on this device as the bot answers them, and given again, with a bar
      that says how old they are, when the bot can't be reached (panel-cache.js asks for them).
        - Only what is in KEEP, cut down by its own function: to-dos, tracker, deadlines, tests, the newsletter, the study
          list and the card sets he opened. On his phone also ON_PHONE: money, internships, the coach, drafts, texts and the open
          chat (Amil, Dec 25: "you can leave money and stuff on my phone"). He said that about the phone only, so a
          computer never keeps those.
        - At most a week old. Wiped when he signs out and when the login runs out (AssistantLogin does it).
   2. The changes he makes meanwhile (QUEUE). Each one shows on the page at once and is sent, in order, when the bot
      answers again. Nothing else can wait: a draft is never sent later by itself.
        - A tracker slot is written only if it still holds what it held when he changed it; a to-do that is already on
          the list is not added twice. What could not be done is said in the bar until he taps it away. */
window.Offline = (function(){
  'use strict';
  var Login = window.AssistantLogin;
  var READ = 'kept:', LIST = 'offline-changes', TROUBLE = 'offline-trouble';   /* AssistantLogin wipes these by name */
  var MOST_AGE = 7 * 86400000, MOST_SETS = 12, MOST_CHANGES = 300;

  function get(key){ try{ return JSON.parse(localStorage.getItem(key)); }catch(e){ return null; } }
  function put(key, value){
    try{ if(value === null){ localStorage.removeItem(key); } else{ localStorage.setItem(key, JSON.stringify(value)); } return true; }catch(e){ return false; }
  }
  function keys(start){ try{ return Object.keys(localStorage).filter(function(k){ return k.indexOf(start) === 0; }); }catch(e){ return []; } }
  function pick(o, names){ var out = {}; names.forEach(function(n){ if(o[n] !== undefined){ out[n] = o[n]; } }); return out; }
  function same(b){ return b; }

  /* ---------- the last answers ---------- */
  var KEEP = {
    '/panel/home': function(b){ return { device: { label: b.device && b.device.label }, paused: b.paused, kept: true }; },
    '/panel/today': same,
    '/panel/pulse': function(b){ return pick(b, ['now', 'zone', 'school_zone', 'deadlines', 'tests']); },   /* not his texts or what the bot is doing */
    '/panel/newsletter': same,
    '/panel/study': same,
    '/panel/study/cards': same
  };
  var ON_PHONE = {
    '/panel/budget': same,
    '/panel/internships': same,
    '/panel/apply': same,      /* what is ready to review; an application itself needs signal */
    '/panel/coach': function(b){ return Object.assign({}, b, { read: Object.assign({}, b.read, { running: false }) }); },
    '/panel/waiting': same,
    '/panel/texts': same,
    '/panel/chat': function(b){ return Object.assign({}, b, { busy: false, live: null }); }   /* nothing is being written while there is no signal */
  };
  var WHOLE = /^\/panel\/(waiting|texts|chat|internships|apply|coach)$/;   /* kept only as asked without a ?: the latest, not an older page or a half-written reply */
  if(/iPhone|Android.+Mobile/.test(navigator.userAgent)){ Object.keys(ON_PHONE).forEach(function(k){ KEEP[k] = ON_PHONE[k]; }); }
  function cutter(path){ return path !== base(path) && WHOLE.test(base(path)) ? undefined : KEEP[base(path)]; }
  function base(path){ return path.split('?')[0]; }
  /* today's row is kept under its date, so it is still found, as yesterday's, after midnight */
  function keyOf(path, body){
    if(base(path) !== '/panel/today'){ return READ + path; }
    var day = body ? body.day : (path.match(/day=([\d-]+)/) || [])[1] || clock().day;
    return READ + '/panel/today?day=' + day;
  }
  function save(path, body){
    if(shown[path]){ delete shown[path]; window.Steady.show(); }
    var cut = cutter(path);
    if(!cut || !body || body.on === false || !Login.has()){ return; }
    if(base(path) === '/panel/today' && !Array.isArray(body.todos) && !Array.isArray(body.slots)){ return; }   /* unreadable just now: the older one is better */
    if(!put(keyOf(path, body), { at: Date.now(), body: cut(body) })){ drop(1); put(keyOf(path, body), { at: Date.now(), body: cut(body) }); }
    if(base(path) === '/panel/study/cards'){ drop(MOST_SETS); }
  }
  /* card sets are the big ones: only the last few he opened stay */
  function drop(most){
    keys(READ + '/panel/study/cards').map(function(k){ return [k, (get(k) || {}).at || 0]; }).sort(function(a, b){ return b[1] - a[1]; })
      .slice(most).forEach(function(x){ put(x[0], null); });
  }
  function old(){ keys(READ).forEach(function(k){ var x = get(k); if(!x || Date.now() - x.at > MOST_AGE){ put(k, null); } }); }

  /* The day and half hour it is now where the bot counts his days */
  function clock(){
    var p = get(READ + '/panel/pulse'), o = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, f;
    try{ o.timeZone = p && p.body.zone || undefined; f = new Intl.DateTimeFormat('en-US', o); }catch(e){ delete o.timeZone; f = new Intl.DateTimeFormat('en-US', o); }
    var t = {};
    f.formatToParts(new Date()).forEach(function(x){ t[x.type] = x.value; });
    return { day: t.year + '-' + t.month + '-' + t.day, slot: (+t.hour % 24) * 2 + (+t.minute >= 30 ? 1 : 0) };
  }
  function gap(a, b){ return Math.round((Date.parse(a) - Date.parse(b)) / 86400000); }
  function dayName(day){
    var n = gap(day, clock().day);
    return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : new Date(day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function days(){ return keys(READ + '/panel/today?day=').map(function(k){ return k.split('day=')[1]; }).sort(); }
  /* A kept row as it would read now: "Today" and the current half hour move on while there is no signal */
  function asOfNow(body){
    var c = clock();
    body.name = dayName(body.day);
    body.now_slot = body.day === c.day ? c.slot : -1;
    body.days = days().filter(function(d){ return Math.abs(gap(d, c.day)) <= 1 || d === body.day; }).map(function(d){ return { day: d, name: dayName(d) }; });
    body.can_fill = Array.isArray(body.slots) && body.slots.length > 0 && gap(c.day, body.day) >= 0 && gap(c.day, body.day) <= 1;
    return body;
  }
  function find(path){
    if(!cutter(path) || !Login.has()){ return null; }
    var x = get(keyOf(path));
    if(!x && path === '/panel/today'){ x = get(READ + '/panel/today?day=' + (days().filter(function(d){ return d < clock().day; }).pop() || days()[0])); }   /* today's was never read: the last one before it, under its own name */
    return x && Date.now() - x.at < MOST_AGE ? x : null;
  }
  /* The kept answer to a read, or null. The bar says how old it is until the bot has answered that read.
     coming: the bot is only slow and its answer is still on the way, so there is nothing to warn about yet. */
  var shown = {};
  function last(path, coming){
    var x = find(path);
    if(!x){ return null; }
    if(path !== '/panel/home'){ shown[path] = { at: x.at, coming: !!coming }; window.Steady.show(); }
    if(path === '/panel/pulse'){ x.body.now = new Date().toISOString(); }
    return base(path) === '/panel/today' ? asOfNow(x.body) : x.body;
  }
  /* When the kept answer to exactly this read was saved, or 0. Not another day's row standing in for today's. */
  function when(path){ var x = find(path); return x && (path !== '/panel/today' || x.body.day === clock().day) ? x.at : 0; }
  /* since when what is on the page is from, or 0 */
  function from(){ return Object.keys(shown).reduce(function(a, k){ return a ? Math.min(a, shown[k].at) : shown[k].at; }, 0); }
  /* is any of it there because the bot did not give an answer? */
  function failed(){ return Object.keys(shown).some(function(k){ return !shown[k].coming; }); }
  function seen(){ if(from()){ shown = {}; window.Steady.show(); } }

  /* ---------- the changes ---------- */
  var QUEUE = /^(todo_add|todo_check|slot_set|slot_undo|board_add|cards_review|cards_star|cards_match)$/;
  function list(){ return get(LIST) || []; }
  function count(){ return list().length; }
  function takes(name){ return QUEUE.test(name); }
  function row(day){ var x = get(READ + '/panel/today?day=' + day); return x ? change(x.body) : null; }

  /* what one change does to a row of the tracker and its to-dos */
  function apply(body, c){
    var a = c.args;
    if(a.day !== body.day){ return; }
    if(Array.isArray(body.todos)){
      if(c.name === 'todo_add' && !body.todos.some(function(i){ return i.open && i.text === a.item; })){ body.todos.push({ text: a.item, open: true, unsent: !c.did }); }
      if(c.name === 'todo_check'){ body.todos.forEach(function(i){ if(i.text === a.item){ i.open = !a.done; if(!c.did){ i.unsent = true; } } }); }
    }
    if(Array.isArray(body.slots)){
      var to = c.name === 'slot_undo' ? a.back : {};
      if(c.name === 'slot_set'){ a.slots.forEach(function(n){ to[n] = a.code; }); }
      Object.keys(to).forEach(function(n){ if(body.slots[n]){ body.slots[n].value = to[n]; if(!c.did){ body.slots[n].unsent = true; } } });
    }
  }
  /* his own changes on top of an answer to /panel/today, whether it is kept or new */
  function change(body){ if(body && body.day){ list().forEach(function(c){ apply(body, c); }); } return body; }
  /* a press that went straight through: the kept row learns it too */
  function did(name, args){
    var key = READ + '/panel/today?day=' + (args || {}).day, x = /^(todo|slot)_/.test(name) && get(key);
    if(x){ apply(x.body, { name: name, args: args, did: true }); put(key, x); }
  }

  /* Keeps a change for later and answers like the bot would. id: the press's own id. unsure: it was sent and no answer came. */
  function add(name, args, id, unsure){
    var all = list(), c = { id: id, name: name, args: JSON.parse(JSON.stringify(args || {})), at: Date.now(), unsure: !!unsure }, answer = { ok: true, queued: true }, r = null;
    if(name === 'slot_set'){
      r = row(args.day);
      if(r && Array.isArray(r.slots)){
        c.was = {};
        answer.changed = [];
        args.slots.forEach(function(n){
          c.was[n] = r.slots[n].value;
          if(r.slots[n].value !== args.code){ answer.changed.push({ slot: n, time: r.slots[n].time, old: r.slots[n].value, 'new': args.code }); }
        });
      } else{ answer.changed = args.slots.map(function(n){ return { slot: n, time: '', old: '', 'new': args.code }; }); }
    }
    /* the opposite of a change that has not left yet: neither is sent */
    var open = all.filter(function(x){ return !x.unsure && !x.sending; }).pop(), gone = false;
    if(open && !unsure && open === all[all.length - 1]){
      gone = name === 'slot_undo' && open.name === 'slot_set' && open.args.day === args.day && open.args.slots.every(function(n){ return n in args.back; }) ||
        name === 'todo_check' && open.name === 'todo_check' && open.args.day === args.day && open.args.item === args.item && open.args.done !== args.done;
    }
    if(gone){ all.pop(); } else{ all.push(c); }
    if(all.length > MOST_CHANGES || !put(LIST, all.length ? all : null)){ return Promise.reject(new Error('This phone has no room to keep that. Try again when you have signal.')); }
    window.Steady.show();
    if(window.Steady.state === 'ok'){ setTimeout(send, 0); }
    return Promise.resolve({ status: 200, body: answer });
  }

  /* ---------- sending them ---------- */
  function trouble(text){ if(text === undefined){ return get(TROUBLE) || ''; } put(TROUBLE, text || null); window.Steady.show(); }
  function short(text){ text = String(text || ''); return '"' + (text.length > 40 ? text.slice(0, 39) + '…' : text) + '"'; }
  function what(c){
    return c.name === 'todo_add' ? 'The to-do ' + short(c.args.item) : c.name === 'todo_check' ? 'The check on ' + short(c.args.item) : c.name === 'board_add' ? 'The idea ' + short(c.args.text) :
      /^slot/.test(c.name) ? 'A tracker change for ' + dayName(c.args.day).toLowerCase() : 'Some flashcard progress';
  }
  var sending = false, again = null, quiet = 0;
  function send(){
    if(sending || !count() || !Login.has() || Date.now() < quiet){ return; }
    sending = true;
    clearTimeout(again);
    /* the phone app and the panel may both be open: one of them sends */
    var run = navigator.locks ? navigator.locks.request('offline-changes', { ifAvailable: true }, function(lock){ return lock ? all() : null; }) : all();
    Promise.resolve(run).catch(function(){}).then(function(){ sending = false; });
  }
  function all(){
    var sent = 0, wrong = [];
    function done(){
      if(wrong.length){ trouble((trouble() ? trouble() + ' ' : '') + wrong.join(' ')); }
      window.Steady.show();
      if(sent || wrong.length){ window.dispatchEvent(new CustomEvent('offline:sent', { detail: { sent: sent } })); }
    }
    function set(id, how){ var l = list(); l = l.filter(function(x){ return x.id !== id || how(x) !== false; }); put(LIST, l.length ? l : null); }
    function next(){
      var c = list()[0];
      if(!c || !Login.has()){ return; }
      if(c.sending){ c.unsure = true; }   /* the app was closed while it was on its way */
      return ready(c).then(function(r){
        if(r.skip){ return r.skip === true ? {} : { why: r.skip }; }
        set(c.id, function(x){ x.sending = true; });
        return push(c, r.args || c.args, 0).then(function(x){ return r.why && !x.why ? { why: r.why } : x; });
      }).then(function(x){
        if(x.why){ wrong.push(what(c) + ' did not go through: ' + x.why.replace(/\.$/, '') + '.'); } else{ sent++; did(c.name, c.args); }
        set(c.id, function(){ return false; });
        return next();
      });
    }
    return next().then(done, function(e){
      /* no signal again, or the bot is not ready: what is left waits for the next time */
      if(list()[0]){ set(list()[0].id, function(x){ x.sending = false; if(e && e.lost){ x.unsure = true; } if(e && e.hiccup){ x.tries = (x.tries || 0) + 1; } }); }
      done();
      quiet = Date.now() + 7000;
      again = setTimeout(send, 8000);
    });
  }
  function fail(how){ var e = new Error('later'); e[how] = true; return e; }
  function ask(path){
    return window.Steady.once(path).then(function(r){ if(r.status === 503 || r.status >= 500 || r.status === 401 || r.status === 429){ throw fail('later'); } return r; });
  }
  /* Looks at the row first where the bot can't tell by itself that something moved on meanwhile */
  function ready(c){
    if(!/^(todo_add|slot_set)$/.test(c.name) || (c.name === 'todo_add' && !c.unsure && c.args.day >= clock().day)){ return Promise.resolve({}); }
    return ask('/panel/today?day=' + c.args.day).then(function(r){
      if(r.status !== 200){
        /* the bot only takes yesterday, today and tomorrow. An older to-do goes on today's list. */
        if(c.name !== 'todo_add'){ return { skip: 'that day can no longer be changed' }; }
        return ask('/panel/today').then(function(t){ if(t.status !== 200){ throw fail('later'); } return { args: { day: t.body.day, item: c.args.item } }; });
      }
      if(c.name === 'todo_add'){
        if(!Array.isArray(r.body.todos)){ throw fail('hiccup'); }
        return { skip: c.unsure && r.body.todos.some(function(i){ return i.text === c.args.item; }) };
      }
      if(!Array.isArray(r.body.slots) || !r.body.slots.length){ throw fail('hiccup'); }
      if(!c.was){ return {}; }
      var moved = c.args.slots.filter(function(n){ var v = r.body.slots[n].value; return v !== c.was[n] && v !== c.args.code; });
      var left = c.args.slots.filter(function(n){ return moved.indexOf(n) < 0; });
      var why = moved.length ? moved.map(function(n){ return r.body.slots[n].time; }).join(', ') + ' had already been changed to something else, so I left ' + (moved.length > 1 ? 'them' : 'it') : '';
      return left.length ? { args: { day: c.args.day, slots: left, code: c.args.code }, why: why } : { skip: why };
    }).catch(function(e){ if(e.hiccup && (c.tries || 0) >= 4){ return { skip: 'the sheet could not be read' }; } if(!e.hiccup){ delete e.lost; e = fail('later'); } throw e; });
  }
  function push(c, args, tries){
    return window.Steady.once('/panel/do/' + c.name + '?once=' + c.id, { json: args, stay: true }).catch(function(){ throw fail('lost'); }).then(function(r){
      var b = r.body || {};
      if(r.status === 409 && b.error === 'still_working' && tries < 15){ return new Promise(function(ok){ setTimeout(ok, 1500); }).then(function(){ return push(c, args, tries + 1); }); }
      if(r.status === 409 && b.error === 'already_done'){ return {}; }
      if(r.status === 409){ return { why: 'the bot restarted in the middle of it, so check whether it is there' }; }
      if(r.status === 401 || r.status === 429 || (r.status === 503 && b.error === 'try_again')){ throw fail('later'); }
      if(r.status >= 500 && (c.tries || 0) < 3){ throw fail('hiccup'); }
      if(r.status !== 200 || b.ok === false){ return { why: b.why || b.error || 'error ' + r.status }; }
      return {};
    });
  }
  window.addEventListener('steady:back', function(){ seen(); quiet = 0; send(); });

  /* ---------- the page's own files ---------- */
  /* Tells the service worker which files this page is made of, once it is up with a fresh copy, so it opens with no
     signal too. The same file and scope as phone-push.js: his notifications hang on it. */
  function names(more){
    var page = location.pathname.split('/').pop(), list = [page];
    Array.prototype.forEach.call(document.querySelectorAll('script[src],link[rel="stylesheet"],link[rel="manifest"],link[rel*="icon"]'), function(n){
      var u = n.getAttribute('src') || n.getAttribute('href');
      if(u && !/^[a-z]+:|^\/\//i.test(u)){ list.push(u); }
    });
    var home = location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
    (window.performance && performance.getEntriesByType ? performance.getEntriesByType('resource') : []).forEach(function(r){   /* icons the stylesheets asked for */
      if(r.name.indexOf(home) === 0 && /\.(js|css|svg|png|webmanifest)$/.test(r.name)){ list.push(r.name.slice(home.length)); }
    });
    return list.concat(more || []).filter(function(n, i, a){ return a.indexOf(n) === i; });
  }
  function files(more){
    if(!('serviceWorker' in navigator)){ return; }
    var all = names(more);
    navigator.serviceWorker.register('assistant-sw.js', { scope: './' }).then(function(){ return navigator.serviceWorker.ready; })
      .then(function(reg){ if(navigator.onLine !== false && reg.active){ reg.active.postMessage({ keep: all[0], files: all }); } }).catch(function(){});
  }
  /* The reload buttons: the newest version of every file, before the page is loaded again. The page opens from its kept
     set (assistant-sw.js), so this must have a newer one there first. Resolves true when it is there, or when the page
     will come from the site itself; false when the site could not be reached, and then the page stays as it is. */
  function newest(more){
    var all = names(more), w = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
    if(!w || !window.MessageChannel){ return byHand(all); }
    return new Promise(function(ok){
      var ch = new MessageChannel(), t = setTimeout(function(){ ok(byHand(all)); }, 4000);   /* an older worker does not answer */
      ch.port1.onmessage = function(e){
        clearTimeout(t);
        if(e.data.began){ t = setTimeout(function(){ ok(false); }, 25000); } else{ ok(!!e.data.ok); }
      };
      w.postMessage({ keep: all[0], files: all, now: true }, [ch.port2]);
    });
  }
  /* Without the worker's help: past the copies the browser may use for 10 minutes, and the kept sets go, so the page comes from the site */
  function byHand(all){
    return Promise.all(all.map(function(f){ return fetch(f, { cache: 'reload' }).then(function(r){ return r.ok; }, function(){ return false; }); })).then(function(got){
      if(!got[0]){ return false; }
      if(!window.caches){ return true; }
      return caches.keys().then(function(k){ return Promise.all(k.filter(function(n){ return n.indexOf('app:' + all[0] + ':') === 0; }).map(function(n){ return caches.delete(n); })); })
        .then(function(){ return true; }, function(){ return true; });
    });
  }

  /* he signed out on purpose: nothing of his stays. Changes that were waiting go too; the button says so first. */
  function forget(){ keys(READ).forEach(function(k){ put(k, null); }); put(LIST, null); put(TROUBLE, null); shown = {}; }

  old();
  return { save: save, last: last, has: function(path){ return !!find(path); }, when: when, from: from, failed: failed, seen: seen, takes: takes, add: add, did: did, change: change,
           count: count, send: send, trouble: trouble, files: files, newest: newest, forget: forget };
})();
