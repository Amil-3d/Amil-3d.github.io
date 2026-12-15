/* Keeps his place when the window changes size (Amil, Dec 15 2026: "when the app is resized, from the scratch work
   or using 2 apps, it scrolls up on its own so I lose where I was").

   Why it happened: when the app gets narrower (two apps side by side, the Duo folded, scratch paper opening beside
   a workbook) the page reflows longer, and when it gets wider it reflows shorter. iOS keeps the same distance from
   the top in pixels, so after the reflow that distance points at earlier text, often a screen or more up.

   What this does: while he scrolls it notes which line of the page is a little below the top bar (an element and
   how far into it), and when the window changes size it scrolls so that same line is back where it was. It keeps
   doing that for three seconds while the app settles (the safe edges and the bars are measured again over that
   time), and stops at once if he touches, scrolls or types. At the very top it leaves the page at the top.

   The same file runs in the phone app (phone.html) and the full panel (panel.html). The bot puts a copy of it into
   every workbook it serves (assets/study-keep.js in the bot), because a workbook scrolls inside its own sealed frame
   and nothing from this site can reach in. Change both together. */
(function(){
  'use strict';
  if(window.ScrollKeep){ return; }
  var doc = document.documentElement;
  var SETTLE = 3200;              /* ms after the last size change while the place is held */
  var YS = [0.3, 0.4, 0.22, 0.5, 0.6, 0.15, 0.72];   /* where down the screen to look for a line, in order */
  var known = size(), anchor = null, holding = false, holdTimer = 0, timers = [], raf = 0;

  /* the layout's size: unlike innerWidth, a pinch zoom does not change it */
  function size(){ return { w: doc.clientWidth, h: doc.clientHeight }; }
  function scrollTop(){ return window.pageYOffset || doc.scrollTop || 0; }
  function pinned(n){
    for(; n && n !== document.body && n !== doc; n = n.parentElement){
      var p = getComputedStyle(n).position;
      if(p === 'fixed' || p === 'sticky'){ return true; }
    }
    return false;
  }
  function editing(){
    var a = document.activeElement;
    return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)));
  }

  /* Note the line he is reading: the first element, at one of the heights in YS, that scrolls with the page (not a
     bar or a rail) and is not much taller than the screen. */
  function note(){
    raf = 0;
    if(holding){ return; }
    if(scrollTop() < 4){ anchor = null; return; }   /* at the top: stay at the top */
    var s = size(), x = s.w / 2, best = null;
    for(var i = 0; i < YS.length; i++){
      var y = Math.round(s.h * YS[i]), n = document.elementFromPoint(x, y);
      if(!n || n === doc || n === document.body || pinned(n)){ continue; }
      var r = n.getBoundingClientRect();
      if(!r.height){ continue; }
      var a = { el: n, y: y, at: (y - r.top) / r.height };
      if(r.height <= s.h * 1.5){ anchor = a; return; }
      if(!best){ best = a; }   /* a tall block will do if nothing smaller is there */
    }
    if(best){ anchor = best; }   /* all covered (a workbook or notebook over the page): keep the last place */
  }
  function noteSoon(){ if(!raf){ raf = requestAnimationFrame(note); } }

  /* Put the noted line back at the height it was at (or higher, if the window got much shorter) */
  function restore(){
    if(!anchor || !anchor.el.isConnected){ return; }
    var r = anchor.el.getBoundingClientRect();
    if(!r.height && !r.width){ return; }   /* hidden for now, as under a page that covers it */
    var y = Math.min(anchor.y, size().h * 0.8), by = r.top + anchor.at * r.height - y;
    if(Math.abs(by) >= 1){ window.scrollBy(0, by); }
  }
  function letGo(){
    holding = false;
    clearTimeout(holdTimer);
    timers.forEach(clearTimeout); timers = [];
  }
  function hold(){
    holding = true;
    restore();
    requestAnimationFrame(restore);
    timers.forEach(clearTimeout);
    timers = [60, 150, 300, 500, 800, 1200, 1600, 2200, 3000].map(function(ms){ return setTimeout(restore, ms); });
    clearTimeout(holdTimer);
    holdTimer = setTimeout(function(){ letGo(); noteSoon(); }, SETTLE);
  }
  function resized(){
    var s = size();
    if(s.w === known.w && s.h === known.h){ return false; }
    var keyboard = s.w === known.w && editing();   /* the keyboard opening or closing: iOS keeps the box he types in */
    known = s;
    if(!keyboard){ hold(); }
    return true;
  }

  window.addEventListener('scroll', function(){
    /* iOS can scroll the page as it shrinks, before it says the window changed size; that is not him */
    if(resized() || holding){ return; }
    noteSoon();
  }, { passive: true });
  window.addEventListener('resize', resized);
  window.addEventListener('orientationchange', function(){ setTimeout(resized, 0); });
  if(window.visualViewport){ window.visualViewport.addEventListener('resize', resized); }
  if(window.ResizeObserver){ new ResizeObserver(resized).observe(doc); }
  /* he moves the page himself: stop holding the old place */
  ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function(t){
    window.addEventListener(t, function(){ if(holding){ letGo(); noteSoon(); } }, { passive: true, capture: true });
  });
  /* a new page or view swaps the content out: look again once it is drawn */
  window.addEventListener('hashchange', function(){ anchor = null; setTimeout(noteSoon, 400); });

  window.ScrollKeep = { note: note, restore: restore, anchor: function(){ return anchor; } };
})();
