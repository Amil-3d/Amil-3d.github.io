/* What makes the phone app and the full panel feel quick on a slow line (Amil, Dec 24: he is often in Japan and the
   bot is in New Jersey, so one question to it takes a third of a second or more).

   PanelCache.wrap(ask): the page's own ask, but it remembers the last answer to each of the reads in KEEP. While a
   view is being drawn (the draw() below) a remembered answer comes back at once, and the same question goes to the
   bot in the background. If the new answer differs, the view is drawn once more from it, never under his finger
   or while the page moves, and not at all once he has pressed or typed anything in that view.
     - Kept in memory only, for ten minutes at most. Nothing is written to the device; closing the app forgets it.
     - Any button press, and signing out, forgets everything, so a view never shows what was true before a press.
     - Reads that must be exact are not in KEEP and always wait for the bot: drafts on the Mail page, switches, chat,
       jobs, live runs.
     - If the bot cannot be reached, the view keeps what it shows, or shows the last answer it has.
   PanelCache.need(name): loads one of the big parts only some views use (scratch paper, notebooks, flashcards),
   once, and resolves when it is ready. PanelCache.later() loads them all quietly after the first view is up, so
   they are normally there before he asks for one. */
window.PanelCache = (function(){
  'use strict';
  var MOST_AGE = 600000;
  /* path -> the parts of the answer that change on every ask and mean nothing on their own */
  var KEEP = { '/panel/pulse': ['now'], '/panel/newsletter': [], '/panel/today': [], '/panel/budget': [], '/panel/waiting': [],
               '/panel/internships': [], '/panel/study': [], '/panel/apps': ['at'], '/panel/tailnet': ['age_s'],
               '/panel/misc': [], '/panel/texts': [] };

  function wrap(ask){
    var kept = {}, flying = {}, era = 0, drawing = '', view = null, asked = [], pressed = false, turn = 0;

    function forget(){ kept = {}; flying = {}; era++; }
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
      return { status: 200, body: body };
    }
    function has(path){ return !!kept[path] && Date.now() - kept[path].at < MOST_AGE; }
    /* asks the bot; two askers at once share one question. Says whether the answer was news. */
    function fetchIt(path){
      if(flying[path]){ return flying[path]; }
      var mine = era, p = ask(path).then(function(r){
        if(flying[path] === p){ delete flying[path]; }
        if(r.status !== 200 || mine !== era){ return { r: r, news: false }; }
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
      return fetchIt(path).then(function(x){ return { status: x.r.status, body: JSON.parse(JSON.stringify(x.r.body)) }; },
        function(e){ if(kept[path]){ return copy(path); } throw e; });
    }

    function quick(path, options){
      if(options){   /* a press: what was true before it may not be now, both while it runs and after */
        forget();
        pressed = true;
        return ask(path, options).then(function(r){ forget(); return r; }, function(e){ forget(); throw e; });
      }
      if(!KEEP[path.split('?')[0]]){ return ask(path); }
      if(drawing && asked.indexOf(path) < 0){ asked.push(path); }
      if(!drawing || !has(path)){ return fresh(path); }
      if(drawing === 'first'){
        var v = view;
        fetchIt(path).then(function(x){ if(x.news && v === view){ again(v); } }, function(){});
      }
      return Promise.resolve(copy(path));
    }

    /* ---------- drawing a view ---------- */
    function again(v){
      clearTimeout(v.timer);
      v.timer = setTimeout(function(){
        if(v !== view || v.used || document.querySelector('[aria-modal="true"]')){ return; }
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
      view = { root: root, how: how, timer: 0, used: false };
      var mine = view;
      drawing = mode || 'first'; asked = []; pressed = false; turn++;
      try{ how(drawing === 'again'); }
      finally{ setTimeout(function(){ if(view === mine){ drawing = ''; } }, 0); }   /* after the kept answers and what they ask for */
    }
    /* The same view again after a press, or after he was away (back): the page stays as it is until the new answers
       are here, instead of going blank and back to the top. False when a plain draw() is what is needed. */
    function refresh(root, how, back){
      var paths = asked.slice(), mine = ++turn;
      if(!view || !paths.length || !(pressed || back)){ return false; }
      Promise.all(paths.map(fetchIt)).then(function(xs){
        if(mine !== turn){ return; }
        if(xs.every(function(x){ return x.r.status === 200; })){ redraw({ root: root, how: how }); } else if(!back){ draw(root, how); }
      }, function(){ if(mine === turn && !back){ draw(root, how); } });
      return true;
    }
    /* A view that must not use kept answers */
    function plain(){ if(view){ clearTimeout(view.timer); } view = null; drawing = ''; asked = []; turn++; }

    /* once he has pressed or typed something in a view it is his: a workbook, a card set or a form may be open in it */
    ['click', 'input'].forEach(function(t){
      document.addEventListener(t, function(e){ if(view && view.root.contains(e.target)){ view.used = true; } }, true);
    });

    /* What the other tabs will ask for, asked once the first view is up, so their first opening is quick too */
    function ahead(paths){ paths.forEach(function(path){ if(!has(path)){ fetchIt(path).catch(function(){}); } }); }

    quick.ahead = ahead; quick.draw = draw; quick.refresh = refresh; quick.plain = plain; quick.forget = forget;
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
                cards: ['study-cards.js'] };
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
      Object.keys(PARTS).reduce(function(before, name){ return before.then(function(){ return need(name); }); }, Promise.resolve()).catch(function(){});
    }, 1500);
  }
  /* every file above, for the reload buttons, which fetch the newest copy of each */
  function all(){ return Object.keys(PARTS).reduce(function(out, name){ return out.concat(files(name)); }, []); }
  return { wrap: wrap, need: need, later: later, files: all };
})();
