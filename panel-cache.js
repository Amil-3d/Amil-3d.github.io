/* What makes the phone app and the full panel feel quick on a slow line (Amil, Dec 24: he is often in Japan and the
   bot is in New Jersey, so one question to it takes a third of a second or more).

   PanelCache.wrap(ask): the page's own ask, but it remembers the last answer to each of the reads in KEEP. While a
   view is being drawn (the draw() below) a remembered answer comes back at once, and the same question goes to the
   bot in the background. If the new answer differs, the view is drawn once more from it, never under his finger
   or while the page moves, and not at all once he has pressed or typed anything in that view.
     - While the view stays open, and when he comes back to the app, keepLive() asks its questions again and draws it
       once more only if something changed.
     - Kept in memory only, for ten minutes at most. Nothing is written to the device; closing the app forgets it.
     - Any button press, and signing out, forgets everything, so a view never shows what was true before a press.
     - Reads that must be exact are not in KEEP and always wait for the bot: drafts on the Mail page, switches, chat,
       jobs, live runs.
     - If the bot cannot be reached, the view keeps what it shows, or shows the last answer it has. The few reads that
       offline.js keeps on the device are shown from there when nothing newer is in memory, so opening the app shows its
       pages at once: right away when they are from the last half day and he has pressed nothing since, else after a
       moment (soon() below). The new answer replaces them when it comes.
   PanelCache.need(name): loads one of the big parts only some views use (scratch paper, notebooks, flashcards, the closet),
   once, and resolves when it is ready. PanelCache.later() loads them all quietly after the first view is up, so
   they are normally there before he asks for one. */
window.PanelCache = (function(){
  'use strict';
  var MOST_AGE = 600000, RECENT = 12 * 3600000;
  /* path -> the parts of the answer that change on every ask and mean nothing on their own */
  var KEEP = { '/panel/pulse': ['now'], '/panel/newsletter': [], '/panel/today': [], '/panel/budget': [], '/panel/waiting': [],
               '/panel/internships': [], '/panel/apply': [], '/panel/study': [], '/panel/coach': [], '/panel/apps': ['at'], '/panel/tailnet': ['age_s'],
               '/panel/misc': [], '/panel/texts': [] };

  /* askAhead: what ahead() asks with, so a tab he has not opened puts no warning on the one he is on */
  function wrap(askBot, askAhead){
    var Offline = window.Offline;
    /* The bot's answer, kept for later. With no answer: the last one kept on the device, if there is one. */
    function through(how){
      return function(path, options){
        return how(path, options).then(function(r){
          if(r.status === 200){ Offline.save(path, r.body); return r; }
          return r.status >= 500 && stale(path) || r;
        }, function(e){
          var r = e && e.message === 'signed out' ? null : stale(path);
          if(r){ return r; }
          throw e;
        });
      };
    }
    /* kept: the bot did not give this just now. at: when it did (Now says so instead of "just now"). */
    function stale(path, coming){ var body = Offline.last(path, coming); return body && { status: 200, body: body, kept: true, coming: !!coming, at: Offline.when(path) || Offline.from() || 0 }; }
    var ask = through(askBot);
    askAhead = through(askAhead);
    var kept = {}, flying = {}, era = 0, pressed = 0, drawing = '', view = null;

    function forget(){ kept = {}; flying = {}; era++; pressed = Date.now(); }
    /* the answer as text without its changing parts, to tell whether it is news */
    function gist(path, body){
      var skip = KEEP[path.split('?')[0]];
      if(!skip.length || !body){ return JSON.stringify(body); }
      return JSON.stringify(body, function(k, v){ return this === body && skip.indexOf(k) >= 0 ? undefined : v; });
    }
    /* a fresh copy each time, since a view may change the answer it was given */
    function copy(path){
      var k = kept[path], body = JSON.parse(k.text);
      /* the bot's clock moved on while the answer was kept, or every countdown would be late by its age */
      if(body && path === '/panel/pulse'){ body.now = new Date(Date.parse(body.now) + Date.now() - k.at).toISOString(); }
      return { status: 200, body: body, at: k.at };
    }
    function has(path){ return !!kept[path] && Date.now() - kept[path].at < MOST_AGE; }
    /* asks the bot; two askers at once share one question. Says whether the answer was news. */
    function fetchIt(path, quiet){
      if(flying[path]){ return flying[path]; }
      var mine = era, p = (quiet ? askAhead : ask)(path).then(function(r){
        if(flying[path] === p){ delete flying[path]; }
        if(r.status !== 200 || r.kept || mine !== era){ return { r: r, news: false }; }
        var g = gist(path, r.body), news = !kept[path] || kept[path].gist !== g;
        kept[path] = { at: Date.now(), text: JSON.stringify(r.body), gist: g };
        return { r: r, news: news };
      }, function(e){
        if(flying[path] === p){ delete flying[path]; }
        if(e && e.message === 'signed out'){ forget(); }
        throw e;
      });
      flying[path] = p;
      return p;
    }
    function fresh(path){
      return fetchIt(path).then(function(x){ return { status: x.r.status, kept: x.r.kept, coming: x.r.coming, at: x.r.at, body: JSON.parse(JSON.stringify(x.r.body)) }; },
        function(e){ if(kept[path]){ var c = copy(path); c.kept = true; return c; } throw e; });
    }

    /* Nothing in memory, but something on the device: that, at once if it is recent and from after his last press,
       else when the bot takes longer than a moment. The new answer is drawn when it comes, if it says anything new. */
    function soon(path, p){
      if(!Offline.has(path)){ return p; }
      var v = view, answered = false, at = Offline.when(path);
      if(v && KEEP[path.split('?')[0]] && Date.now() - at < RECENT && at > pressed){
        var r = stale(path, true), was = gist(path, r.body);
        v.old = true;
        p.then(function(x){ if(!x.kept && x.status === 200 && v === view && gist(path, x.body) !== was){ again(v); } }, function(){ stale(path); });
        return Promise.resolve(r);
      }
      p.then(function(){ answered = true; }, function(){ answered = true; });
      return Promise.race([p, new Promise(function(ok){
        setTimeout(function(){
          var r = !answered && stale(path, true);
          if(!r){ return; }
          ok(r);
          if(v){ v.old = true; }   /* must be drawn again, also when he has tapped something in it */
          p.then(function(x){ if(!x.kept && x.status === 200 && v && v === view){ again(v); } }, function(){ stale(path); });   /* no answer after all: now the bar says how old it is */
        }, navigator.onLine === false || window.Steady.why() ? 300 : 2500);
      })]);
    }
    /* his changes that are still waiting to be sent show on every answer about that day */
    function mine(path, p){
      return path.split('?')[0] !== '/panel/today' ? p : p.then(function(r){ if(r.status === 200){ Offline.change(r.body); } return r; });
    }
    /* a press on its way: what was true before it may not be now, both while it runs and after */
    function pressing(p){
      forget();
      return p.then(function(r){ forget(); return r; }, function(e){ forget(); throw e; });
    }
    function quick(path, options){
      if(options){ return pressing(ask(path, options)); }
      if(view && KEEP[path.split('?')[0]] && view.asked.indexOf(path) < 0){ view.asked.push(path); }
      if(!KEEP[path.split('?')[0]]){ return /^\/panel\/study\/cards\?/.test(path) ? soon(path, ask(path)) : ask(path); }
      if(!drawing || !has(path)){ return mine(path, soon(path, fresh(path))); }
      if(drawing === 'first'){
        var v = view;
        fetchIt(path).then(function(x){ if(x.news && v === view){ again(v); } }, function(){});
      }
      return mine(path, Promise.resolve(copy(path)));
    }
    window.addEventListener('offline:sent', forget);

    /* ---------- drawing a view ---------- */
    function again(v){
      clearTimeout(v.timer);
      v.timer = setTimeout(function(){
        if(v !== view){ return; }
        if(v.used || document.querySelector('[aria-modal="true"]')){
          if(!v.old && !v.live){ return; }
          if(document.querySelector('[aria-modal="true"]') || !free()){ v.timer = setTimeout(function(){ again(v); }, 2000); return; }   /* when he is done */
        }
        if(down || Date.now() - moved < 400 || document.visibilityState !== 'visible'){ again(v); return; }
        redraw(v);
      }, 150);
    }
    function redraw(v){
      var y = window.pageYOffset;
      draw(v.root, v.how, 'again');
      /* the kept answers land before the next frame, so the place is put back before anything is painted */
      requestAnimationFrame(function(){ window.scrollTo(0, y); });
    }
    /* Runs how(quiet), which draws a view into root. The answers it asks for while drawing may be kept ones. */
    function draw(root, how, mode){
      if(view){ clearTimeout(view.timer); }
      if(!mode && !window.Steady.why()){ Offline.seen(); }   /* how old the last view was says nothing about this one */
      view = { root: root, how: how, timer: 0, used: false, old: false, live: false, asked: [] };
      var mine = view;
      drawing = mode || 'first';
      try{ how(drawing === 'again'); }
      finally{ setTimeout(function(){ if(view === mine){ drawing = ''; } }, 0); }   /* after the kept answers and what they ask for */
    }
    /* What the open view shows, asked again. News draws it once more. */
    function refresh(){
      var v = view;
      if(!v){ return; }
      flying = {};   /* a question from before the phone slept may never be answered */
      v.asked.slice().forEach(function(path){
        fetchIt(path, true).then(function(x){ if(v === view && (x.news || v.old) && x.r.status === 200 && !x.r.kept){ v.live = true; again(v); } }, function(){});
      });
    }
    /* Keeps the open view live: when he comes back to the app, when the bot answers again, and every minute.
       isFree(): he is not in the middle of something that drawing the view again would throw away.
       first(): the page's own part, asked at the same moments. */
    var free = function(){ return false; };
    function keepLive(isFree, first){
      var last = Date.now();
      free = isFree;
      function go(least){
        if(document.visibilityState !== 'visible' || window.Steady.why() || !window.AssistantLogin.has() || Date.now() - last < least || !free()){ return; }
        last = Date.now();
        if(first){ first(); }
        refresh();
      }
      document.addEventListener('visibilitychange', function(){ go(3000); });
      window.addEventListener('pageshow', function(e){ if(e.persisted){ go(3000); } });
      window.addEventListener('steady:back', function(){ go(0); });
      setInterval(function(){ go(55000); }, 5000);
    }
    /* A view that must not use kept answers */
    function plain(){ if(!window.Steady.why()){ Offline.seen(); } if(view){ clearTimeout(view.timer); } view = null; drawing = ''; }

    /* once he has pressed or typed something in a view it is his: a workbook, a card set or a form may be open in it */
    ['click', 'input'].forEach(function(t){
      document.addEventListener(t, function(e){ if(view && view.root.contains(e.target)){ view.used = true; } }, true);
    });

    /* What the other tabs will ask for, asked once the first view is up, so their first opening is quick too */
    function ahead(paths){ return Promise.all(paths.map(function(path){ return has(path) ? null : fetchIt(path, true).catch(function(){}); })); }
    /* What is already here, or null: the search box looks through it and asks the bot nothing on each key */
    function peek(path){ return has(path) ? copy(path).body : null; }

    quick.ahead = ahead; quick.peek = peek; quick.draw = draw; quick.pressing = pressing; quick.plain = plain; quick.forget = forget; quick.keepLive = keepLive;
    return quick;
  }

  /* his finger or the mouse button is down, or the page just moved: not the moment to draw anything again */
  var down = false, moved = 0;
  document.addEventListener('pointerdown', function(){ down = true; }, { passive: true, capture: true });
  ['pointerup', 'pointercancel'].forEach(function(t){
    document.addEventListener(t, function(){ down = false; moved = Date.now(); }, { passive: true, capture: true });
  });
  window.addEventListener('scroll', function(){ moved = Date.now(); }, { passive: true, capture: true });

  /* ---------- the big parts ---------- */
  var PARTS = { scratch: ['scratch-tools.js', 'panel-scratch.js'], notes: ['notes-store.js', 'notes-ink.js', 'notes-pdf.js', 'notes.js'],
                cards: ['study-cards.js'], closet: ['closet.js'] };
  /* the calculator and the periodic table are on the phone's scratch paper only */
  function files(name){ return PARTS[name].filter(function(f){ return f !== 'scratch-tools.js' || !window.Panel; }); }
  var loaded = {};
  function script(src){
    return new Promise(function(ok, no){
      var s = document.createElement('script');
      s.src = src; s.async = false;   /* in the order they were added */
      s.onload = ok;
      s.onerror = function(){ s.remove(); no(new Error('could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function need(name){
    if(!loaded[name]){
      loaded[name] = Promise.all(files(name).map(script));
      loaded[name].catch(function(){ delete loaded[name]; });   /* the next ask tries again */
    }
    return loaded[name];
  }
  function later(){
    setTimeout(function(){
      Object.keys(PARTS).reduce(function(before, name){ return before.then(function(){ return need(name); }); }, Promise.resolve())
        .then(function(){ window.Offline.files(all()); }).catch(function(){});
    }, 1500);
  }
  /* every file above, for the reload buttons, which fetch the newest copy of each */
  function all(){ return Object.keys(PARTS).reduce(function(out, name){ return out.concat(files(name)); }, []); }
  return { wrap: wrap, need: need, later: later, files: all };
})();
