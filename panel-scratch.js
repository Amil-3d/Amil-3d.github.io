/* Scratch paper beside a workbook (Amil, Dec 13 2026).
   The workbook runs in a sealed frame that cannot store anything, so the scratch pad lives on the panel's own page,
   next to the frame: side by side when the screen is wider than tall (a laptop, the Duo open on its side), one above
   the other when it is taller (the Duo held upright). The line between them can be dragged.

   What he writes stays on this device only (localStorage, one key per workbook); nothing is sent to the bot.
   Strokes are kept as points scaled to the pad's width, so the page keeps its shape when the pad is resized.
   With a pencil, fingers stop drawing (palm rejection) and only scroll; without one, a finger draws.

   Scratch.mount(shell, frame, key) wraps the frame and returns { toggle(), on() }. */
(function(){
  'use strict';
  var KEEP = 'scratch:', SPLIT = 'scratch-split', MAXPTS = 60000;

  function el(tag, cls, text){ var e = document.createElement(tag); if(cls){ e.className = cls; } if(text){ e.textContent = text; } return e; }
  function load(k, fallback){ try{ var v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); }catch(e){ return fallback; } }
  function store(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }

  function mount(shell, frame, key){
    var wrap = el('div', 'p-scr-wrap'), pane = el('div', 'p-scr'), grip = el('div', 'p-scr-grip');
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-label', 'Drag to change how much room the scratch paper gets');
    grip.tabIndex = 0;
    frame.parentNode.insertBefore(wrap, frame);
    wrap.appendChild(frame); wrap.appendChild(grip); wrap.appendChild(pane);

    var tools = el('div', 'p-scr-tools'), page = el('div', 'p-scr-page'), cv = el('canvas', 'p-scr-cv');
    page.tabIndex = 0; page.setAttribute('aria-label', 'Scratch paper, scrolls down');
    cv.setAttribute('aria-label', 'Scratch paper. Draw with a pencil, a finger or the mouse.');
    page.appendChild(cv);
    pane.appendChild(tools); pane.appendChild(page);

    var saved = load(KEEP + key, null);
    var strokes = (saved && Array.isArray(saved.s)) ? saved.s : [];     /* {c:'ink'|'acc'|'bad', w:width, p:[x,y,x,y...]} in pad widths */
    var tall = (saved && saved.h) || 2;                                 /* page height, in pad widths: grows as he writes */
    var undo = [], mode = 'pen', color = 'ink', penSeen = false, cur = null, warned = false;

    function tool(label, fn, pressed){
      var b = el('button', 'p-scr-btn', label); b.type = 'button';
      if(pressed !== undefined){ b.setAttribute('aria-pressed', pressed ? 'true' : 'false'); }
      b.addEventListener('click', function(){ fn(b); });
      tools.appendChild(b); return b;
    }
    var bPen = tool('Pen', function(){ setMode('pen', 'ink'); }, true);
    var bGreen = tool('Green', function(){ setMode('pen', 'acc'); }, false);
    var bErase = tool('Eraser', function(){ setMode('erase'); }, false);
    tool('Undo', function(){ var a = undo.pop(); if(!a){ return; } a(); draw(); keep(); });
    var clearArmed = 0;
    var bClear = tool('Clear', function(b){
      if(Date.now() - clearArmed > 4000){ clearArmed = Date.now(); b.textContent = 'Tap again to clear'; setTimeout(function(){ b.textContent = 'Clear'; }, 4000); return; }
      clearArmed = 0; b.textContent = 'Clear';
      var was = strokes, h = tall; strokes = []; tall = 2; undo.push(function(){ strokes = was; tall = h; size(); });
      size(); keep();
    });
    var note = el('span', 'p-scr-note', 'Saved on this device');
    tools.appendChild(note);
    function setMode(m, c){
      mode = m; if(c){ color = c; }
      bPen.setAttribute('aria-pressed', m === 'pen' && color === 'ink' ? 'true' : 'false');
      bGreen.setAttribute('aria-pressed', m === 'pen' && color === 'acc' ? 'true' : 'false');
      bErase.setAttribute('aria-pressed', m === 'erase' ? 'true' : 'false');
      cv.style.cursor = m === 'erase' ? 'cell' : 'crosshair';
    }

    /* ---- drawing ---- */
    var W = 1, ctx = cv.getContext('2d');
    function css(name){ return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888'; }
    function size(){
      W = Math.max(1, page.clientWidth);
      var dpr = Math.min(window.devicePixelRatio || 1, 3), H = Math.round(W * tall);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }
    function line(s){
      var p = s.p; if(p.length < 2){ return; }
      ctx.strokeStyle = s.c === 'acc' ? css('--p-accent') : s.c === 'bad' ? css('--p-bad') : css('--p-ink');
      ctx.lineWidth = s.w * W / 600; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(p[0] * W, p[1] * W);
      if(p.length === 2){ ctx.lineTo(p[0] * W + .01, p[1] * W); }
      for(var i = 2; i < p.length; i += 2){ ctx.lineTo(p[i] * W, p[i + 1] * W); }
      ctx.stroke();
    }
    function draw(){ ctx.clearRect(0, 0, W, W * tall); strokes.forEach(line); if(cur){ line(cur); } }
    function keep(){
      var n = 0; strokes.forEach(function(s){ n += s.p.length; });
      var ok = n < MAXPTS && store(KEEP + key, { s: strokes.map(function(s){ return { c: s.c, w: s.w, p: s.p.map(function(v){ return Math.round(v * 10000) / 10000; }) }; }), h: tall });
      note.textContent = ok ? 'Saved on this device' : 'Too full to save: clear some';
      if(!ok && !warned){ warned = true; }
    }
    function at(e){ var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / W, (e.clientY - r.top) / W]; }
    function eraseAt(x, y){
      var hit = [], r = 14 / W;
      strokes.forEach(function(s, i){
        for(var j = 0; j < s.p.length; j += 2){ var dx = s.p[j] - x, dy = s.p[j + 1] - y; if(dx * dx + dy * dy < r * r){ hit.push(i); return; } }
      });
      if(!hit.length){ return; }
      var was = strokes.slice(); strokes = strokes.filter(function(s, i){ return hit.indexOf(i) < 0; });
      undo.push(function(){ strokes = was; });
      draw();
    }
    cv.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'pen'){ penSeen = true; }
      if(e.pointerType === 'touch' && penSeen){ return; }             /* his palm, while he writes with the pencil */
      e.preventDefault();
      try{ cv.setPointerCapture(e.pointerId); }catch(x){}
      var q = at(e);
      if(mode === 'erase'){ cur = { erase: true, id: e.pointerId }; eraseAt(q[0], q[1]); return; }
      var w = e.pointerType === 'pen' ? 1.2 + 2.6 * (e.pressure || .5) : e.pointerType === 'touch' ? 2.6 : 2.2;
      cur = { c: color, w: w * (color === 'acc' ? 1.5 : 1), p: [q[0], q[1]], id: e.pointerId };
      draw();
    });
    cv.addEventListener('pointermove', function(e){
      if(!cur || cur.id !== e.pointerId){ return; }
      var list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      list.forEach(function(ev){
        var q = at(ev);
        if(cur.erase){ eraseAt(q[0], q[1]); return; }
        var n = cur.p.length, dx = q[0] - cur.p[n - 2], dy = q[1] - cur.p[n - 1];
        if((dx * dx + dy * dy) * W * W > 1.5){ cur.p.push(q[0], q[1]); }
      });
      if(!cur.erase){ draw(); }
    });
    function end(e){
      if(!cur || cur.id !== e.pointerId){ return; }
      if(!cur.erase){
        strokes.push({ c: cur.c, w: cur.w, p: cur.p });
        undo.push(function(){ strokes.pop(); });
        var low = 0; for(var i = 1; i < cur.p.length; i += 2){ low = Math.max(low, cur.p[i]); }
        if(low > tall - .5){ var h = tall; tall = Math.ceil(low + 1); undo[undo.length - 1] = (function(prev){ return function(){ strokes.pop(); tall = prev; size(); }; })(h); cur = null; size(); keep(); return; }
      }
      cur = null; draw(); keep();
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);

    /* ---- the split ---- */
    var split = load(SPLIT, 50);
    function setSplit(v){
      split = Math.min(80, Math.max(20, v)); wrap.style.setProperty('--scr', split + '%');
      grip.setAttribute('aria-valuenow', String(Math.round(split)));
    }
    grip.setAttribute('aria-valuemin', '20'); grip.setAttribute('aria-valuemax', '80');
    setSplit(split);
    grip.addEventListener('pointerdown', function(e){
      e.preventDefault(); grip.setPointerCapture(e.pointerId); wrap.classList.add('p-scr-dragging');
      function move(ev){
        var r = wrap.getBoundingClientRect(), side = r.width >= r.height;
        setSplit(side ? (r.right - ev.clientX) / r.width * 100 : (r.bottom - ev.clientY) / r.height * 100);
      }
      function up(){ grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
        wrap.classList.remove('p-scr-dragging'); store(SPLIT, split); size(); }
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    grip.addEventListener('keydown', function(e){
      var side = wrap.clientWidth >= wrap.clientHeight, d = 0;
      if(e.key === (side ? 'ArrowLeft' : 'ArrowUp')){ d = 5; } else if(e.key === (side ? 'ArrowRight' : 'ArrowDown')){ d = -5; } else{ return; }
      e.preventDefault(); setSplit(split + d); store(SPLIT, split); size();
    });

    var open = false, ro = window.ResizeObserver ? new ResizeObserver(function(){ if(open){ size(); } }) : null;
    if(ro){ ro.observe(page); } else{ window.addEventListener('resize', function(){ if(open){ size(); } }); }
    /* a theme switch repaints the ink in the new colors */
    new MutationObserver(function(){ if(open){ draw(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return {
      on: function(){ return open; },
      toggle: function(){
        open = !open;
        wrap.classList.toggle('p-scr-open', open);
        store(KEEP + 'open', open);
        if(open){ size(); }
        return open;
      }
    };
  }
  /* Whether he had scratch paper open last time, so the next workbook opens the same way */
  window.Scratch = { mount: mount, wanted: function(){ return load(KEEP + 'open', false) === true; } };
})();
