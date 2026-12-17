/* Scratch paper beside a workbook (Amil, Dec 13 2026; drawing app rebuilt the same day, after Concepts and GoodNotes).
   The workbook runs in a sealed frame that cannot store anything, so the scratch pad lives on the panel's own page,
   next to the frame: side by side when the screen is wider than tall (a laptop, the Duo open on its side), one above
   the other when it is taller (the Duo held upright). The line between them can be dragged.

   What he writes stays on this device only (localStorage, one key per workbook); nothing is sent to the bot.

   The pad is an endless sheet with its own zoom. Points are kept in "pad widths" (1 = the pad's width at 100%), so a
   page saved by the first version opens unchanged.
     Tools: pen (pencil pressure, or speed for a finger or mouse), highlighter (drawn under the ink), eraser (part of a
     line, or whole lines), lasso (circle lines, then drag to move, drag the corner dot to resize, delete or copy).
     Hold a finger still for half a second with any tool and it becomes the lasso for that one loop, like Concepts
     (Amil, Dec 14); the lines it circles can then be dragged with a finger or the pencil, and a touch elsewhere drops them.
     Shapes: hold still at the end of a line, circle, triangle or box and it snaps clean; a snapped line keeps
     following the finger until it lifts.
     Fingers: two-finger tap undoes, three-finger tap redoes, holding two (or three) fingers keeps going; pinch zooms (or lock it)
     and two fingers move the sheet. A second finger that lands just after the first cancels that stroke instead of
     leaving a mark. Once a pencil is used, fingers stop drawing (palm rejection) and one finger moves the sheet.
     Mouse and keyboard: wheel moves, Ctrl or pinch on a trackpad zooms, Space or the middle button drags the sheet,
     Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y) undo and redo, Delete removes a lasso selection, Escape drops it.
     More: paper (blank, dots, grid, lines), fingers draw or only move, fit the drawing to the screen, save as a
     picture (share sheet on a phone, a download elsewhere) and clear (asks twice, and Undo brings it back).

   Scratch.mount(shell, frame, key) wraps the frame and returns { toggle(), on() }.
   The phone app also asks for a calculator and a periodic table in the tool bar (scratch-tools.js, Dec 15). */
(function(){
  'use strict';
  var KEEP = 'scratch:', SPLIT = 'scratch-split', PREFS = 'scratch-prefs', MAXNUMS = 200000, HIST = 200;
  var NS = 'http://www.w3.org/2000/svg';
  /* Pen colors: a CSS variable follows light and dark; a # color is the same on both. Bright ones in their own row under
     the tools, so the tool bar fits without scrolling (Amil, Dec 13); twenty of them, in rainbow order, and the row
     scrolls sideways (Amil, Dec 14). The old keys stay so saved lines keep their color. */
  var COLORS = { ink: '--p-ink', red: '#ff3b3b', bad: '--p-bad', yel: '--p-pen-yellow', lime: '#b6f03c', acc: '--p-accent',
                 cyan: '#22d3ee', blue: '--p-pen-blue', purple: '#b36bff', pink: '#ff5cc8',
                 rose: '#ff3d7f', coral: '#ff7a59', amber: '#ffb020', mint: '#4dffb4', teal: '#14d3b0',
                 sky: '#38bdf8', indigo: '#6b7bff', violet: '#8b5cf6', magenta: '#e040fb', peach: '#ffb38a',
                 orange: '#ff8c1a', lavender: '#d2b8ff', white: '#f4f5f2', black: '#16181b' };
  var NAMES = { ink: 'White', red: 'Red', bad: 'Orange', yel: 'Yellow', lime: 'Lime', acc: 'Green',
                cyan: 'Cyan', blue: 'Blue', purple: 'Purple', pink: 'Pink',
                rose: 'Rose', coral: 'Coral', amber: 'Amber', mint: 'Mint', teal: 'Teal',
                sky: 'Sky', indigo: 'Indigo', violet: 'Violet', magenta: 'Magenta', peach: 'Peach',
                orange: 'Orange', lavender: 'Lavender', white: 'White', black: 'Black' };
  /* The colors in the row: white and black first, so there is a pen that shows on either paper, then ten that each
     look clearly different (Amil, Dec 14: twenty had pairs that looked the same). Picked by color distance
     (CIEDE2000): no two of the ten closer than about 16, where the twenty had pairs at 5 to 10. The other colors,
     and "ink" (white on dark, black on light), stay in COLORS so lines drawn with them keep their color. */
  var PEN_C = ['white', 'black', 'red', 'orange', 'yel', 'lime', 'acc', 'cyan', 'blue', 'purple', 'pink', 'lavender'], HL_C = PEN_C;
  /* the pen that shows on the paper in use: white on dark, black on light. Picked when nothing else is, and in place
     of "ink", which the row no longer shows */
  function inkPen(){ return document.documentElement.getAttribute('data-theme') === 'light' ? 'black' : 'white'; }
  var PEN_W = [1.6, 2.6, 4.4], HL_W = [10, 16, 26], ER_R = [7, 14, 26];   /* pen widths in 1/600 of a pad width; eraser in screen px */
  var SIZE_NAMES = ['Fine', 'Medium', 'Bold'];
  var ICON = {
    pen: 'M4 20l1.2-4.6L15.6 5a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z M13.8 6.8l3.4 3.4',
    hl: 'M4 20h6 M8.5 15.5l-2 2 2.5 1 1.5-1.5 M8.5 15.5l3.5 3.5 M8.5 15.5l8-8 3.5 3.5-8 8',
    erase: 'M9 20h11 M3.8 14.6l9.4-9.4a1.5 1.5 0 0 1 2.1 0l4.2 4.2a1.5 1.5 0 0 1 0 2.1L11.6 19.4a2 2 0 0 1-2.8 0z M8.4 10l6.3 6.3',
    lasso: 'M12 4c4.6 0 8 2.3 8 5.2s-3.4 5.2-8 5.2-8-2.3-8-5.2S7.4 4 12 4z M7.4 13.4c-1.3 1.6-.9 3.6 1 3.9s1.9 2.3.4 3.7',
    undo: 'M8.5 5L4 9.5 8.5 14 M4 9.5h10.5a5.5 5.5 0 0 1 0 11H12',
    redo: 'M15.5 5L20 9.5 15.5 14 M20 9.5H9.5a5.5 5.5 0 0 0 0 11H12',
    more: 'M5.5 12h.01 M12 12h.01 M18.5 12h.01',
    calc: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8.5 7.5h7 M8.5 12h.01 M12 12h.01 M15.5 12h.01 M8.5 16.5h.01 M12 16.5h.01 M15.5 16.5h.01',
    table: 'M3 5v14h18V5h-4v5H7V5z M3 14.5h18 M7 10v9 M12 10v9 M17 10v9'
  };

  function el(tag, cls, text){ var e = document.createElement(tag); if(cls){ e.className = cls; } if(text){ e.textContent = text; } return e; }
  function load(k, fallback){ try{ var v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); }catch(e){ return fallback; } }
  function store(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
  function icon(name){
    var s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    p.setAttribute('d', ICON[name]); s.appendChild(p); return s;
  }
  function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
  function r4(v){ return Math.round(v * 10000) / 10000; }
  function now(){ return Date.now(); }
  function pick(v, list, fallback){ return list.indexOf(v) >= 0 ? v : fallback; }

  /* unsaved pads are written out when the page goes away */
  var unsaved = new Set();
  window.addEventListener('pagehide', function(){ unsaved.forEach(function(fn){ fn(); }); });

  /* ---------- geometry ---------- */
  var boxes = new WeakMap();
  function bboxOf(s){
    var b = boxes.get(s); if(b){ return b; }
    var p = s.p, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, hw = s.w / 1200;
    for(var i = 0; i < p.length; i += 2){ if(p[i] < x0){ x0 = p[i]; } if(p[i] > x1){ x1 = p[i]; } if(p[i + 1] < y0){ y0 = p[i + 1]; } if(p[i + 1] > y1){ y1 = p[i + 1]; } }
    b = [x0 - hw, y0 - hw, x1 + hw, y1 + hw]; boxes.set(s, b); return b;
  }
  function segDist2(px, py, ax, ay, bx, by){
    var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var ex = ax + t * dx - px, ey = ay + t * dy - py; return ex * ex + ey * ey;
  }
  function hits(s, x, y, r){
    var p = s.p, rr = r * r;
    if(p.length === 2){ var dx = p[0] - x, dy = p[1] - y; return dx * dx + dy * dy <= rr; }
    for(var i = 2; i < p.length; i += 2){ if(segDist2(x, y, p[i - 2], p[i - 1], p[i], p[i + 1]) <= rr){ return true; } }
    return false;
  }
  /* more points along long straight bits, so the eraser can cut anywhere along them */
  function densify(p, f, step){
    var op = [p[0], p[1]], of = f ? [f[0]] : null;
    for(var i = 2; i < p.length; i += 2){
      var ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], k = Math.ceil(Math.hypot(bx - ax, by - ay) / step);
      for(var j = 1; j <= k; j++){
        var t = j / k; op.push(ax + (bx - ax) * t, ay + (by - ay) * t);
        if(of){ of.push(f[i / 2 - 1] + (f[i / 2] - f[i / 2 - 1]) * t); }
      }
    }
    return { p: op, f: of };
  }
  function inPoly(x, y, poly){
    var inside = false;
    for(var i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2){
      var xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
      if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi){ inside = !inside; }
    }
    return inside;
  }
  function rdp(pts, eps){
    if(pts.length < 3){ return pts.slice(); }
    var keep = pts.map(function(){ return false; }), stack = [[0, pts.length - 1]];
    keep[0] = keep[pts.length - 1] = true;
    while(stack.length){
      var se = stack.pop(), a = se[0], b = se[1], md = 0, mi = -1;
      for(var i = a + 1; i < b; i++){
        var d = Math.sqrt(segDist2(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]));
        if(d > md){ md = d; mi = i; }
      }
      if(md > eps){ keep[mi] = true; stack.push([a, mi], [mi, b]); }
    }
    return pts.filter(function(q, i){ return keep[i]; });
  }
  /* a line within 7 degrees of level or upright is made exactly level or upright */
  function snapAngle(ax, ay, bx, by){
    var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), q = Math.PI / 2;
    var near = Math.round(ang / q) * q;
    if(Math.abs(ang - near) < 7 * Math.PI / 180){ return [ax + Math.cos(near) * len, ay + Math.sin(near) * len]; }
    return [bx, by];
  }
  /* What a held stroke looks like: a line, a circle or oval, a triangle, a box or four-sided shape, or nothing. */
  function recognize(p, z){
    var pts = [], n = p.length / 2, i;
    if(n < 5){ return null; }
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
    for(i = 0; i < p.length; i += 2){
      pts.push([p[i], p[i + 1]]);
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
      if(i){ len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); }
    }
    var w = x1 - x0, h = y1 - y0, diag = Math.hypot(w, h);
    if(diag * z < 24){ return null; }
    var a = pts[0], b = pts[pts.length - 1], gap = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if(gap > diag * 0.3){
      var md = 0;
      pts.forEach(function(q){ md = Math.max(md, Math.sqrt(segDist2(q[0], q[1], a[0], a[1], b[0], b[1]))); });
      if(md < 0.07 * gap && len < gap * 1.15){ return { kind: 'line', a: a, b: snapAngle(a[0], a[1], b[0], b[1]) }; }
      return null;
    }
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = w / 2, ry = h / 2;
    if(rx <= 0 || ry <= 0){ return null; }
    var err = 0;
    pts.forEach(function(q){ err += Math.abs(Math.hypot((q[0] - cx) / rx, (q[1] - cy) / ry) - 1); });
    err /= pts.length;
    if(err < 0.085){
      if(Math.abs(rx - ry) / Math.max(rx, ry) < 0.15){ rx = ry = (rx + ry) / 2; }
      return { kind: rx === ry ? 'circle' : 'oval', cx: cx, cy: cy, rx: rx, ry: ry };
    }
    var v = rdp(pts.concat([pts[0]]), diag * 0.09); v.pop();
    /* drop corners that are really the middle of a side (often where the stroke began) */
    var changed = true;
    while(changed && v.length > 3){
      changed = false;
      for(i = 0; i < v.length; i++){
        var pv = v[(i + v.length - 1) % v.length], nx = v[(i + 1) % v.length];
        if(Math.sqrt(segDist2(v[i][0], v[i][1], pv[0], pv[1], nx[0], nx[1])) < diag * 0.07){ v.splice(i, 1); changed = true; break; }
      }
    }
    if(v.length !== 3 && v.length !== 4){ return null; }
    var fit = 0;
    pts.forEach(function(q){
      var best = Infinity;
      for(var k = 0; k < v.length; k++){ var c = v[k], d = v[(k + 1) % v.length]; best = Math.min(best, segDist2(q[0], q[1], c[0], c[1], d[0], d[1])); }
      fit += Math.sqrt(best);
    });
    if(fit / pts.length > diag * 0.05){ return null; }
    if(v.length === 4){
      var square = v.every(function(c, k){
        var d = v[(k + 1) % 4], ang = Math.abs(Math.atan2(d[1] - c[1], d[0] - c[0])) % (Math.PI / 2);
        return Math.min(ang, Math.PI / 2 - ang) < 12 * Math.PI / 180;
      });
      if(square){ v = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
      return { kind: square ? 'box' : 'shape', v: v };
    }
    return { kind: 'triangle', v: v };
  }
  function shapePoints(sh, step){
    var out = [], i;
    if(sh.kind === 'line'){ return densify([sh.a[0], sh.a[1], sh.b[0], sh.b[1]], null, step).p; }
    if(sh.kind === 'circle' || sh.kind === 'oval'){
      var per = Math.PI * (sh.rx + sh.ry), m = Math.max(48, Math.min(720, Math.ceil(per / step)));
      for(i = 0; i <= m; i++){ var t = i / m * Math.PI * 2 - Math.PI / 2; out.push(sh.cx + Math.cos(t) * sh.rx, sh.cy + Math.sin(t) * sh.ry); }
      return out;
    }
    sh.v.forEach(function(c){ out.push(c[0], c[1]); });
    out.push(sh.v[0][0], sh.v[0][1]);
    return densify(out, null, step).p;
  }

  /* extra: tools from scratch-tools.js the page asks for (the phone app only): { calc: true } adds the calculator,
     { table: true } the periodic table, unless he switched that off on the phone's More tab */
  function mount(shell, frame, key, solo, extra){
    var wrap = el('div', 'p-scr-wrap'), pane = el('div', 'p-scr'), grip = el('div', 'p-scr-grip');
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-label', 'Drag to change how much room the scratch paper gets');
    grip.tabIndex = 0;
    frame.parentNode.insertBefore(wrap, frame);
    wrap.appendChild(frame); wrap.appendChild(grip); wrap.appendChild(pane);

    var tools = el('div', 'p-scr-tools'), pal = el('div', 'p-scr-pal'), page = el('div', 'p-scr-page'), cv = el('canvas', 'p-scr-cv');
    page.tabIndex = 0; page.setAttribute('aria-label', 'Scratch paper');
    cv.setAttribute('aria-label', 'Scratch paper. Draw with a pencil, a finger or the mouse. Two-finger tap undoes, three-finger tap redoes, pinch zooms.');
    var selbar = el('div', 'p-scr-selbar'), toast = el('div', 'p-scr-toast'), menu = el('div', 'p-scr-menu');
    selbar.hidden = true; menu.hidden = true;
    toast.setAttribute('role', 'status');
    page.appendChild(cv); page.appendChild(selbar); page.appendChild(toast);
    pane.appendChild(tools); pane.appendChild(pal); pane.appendChild(page); pane.appendChild(menu);

    /* ---------- what is kept ---------- */
    var pr = load(PREFS, null) || {};
    function size3(v){ return v === 0 || v === 1 || v === 2 ? v : 1; }
    var prefs = {
      tool: pick(pr.tool, ['pen', 'hl', 'erase'], 'pen'),
      pc: pick(pr.pc, PEN_C, inkPen()), hc: pick(pr.hc, HL_C, 'yel'),
      ps: size3(pr.ps), hs: size3(pr.hs), es: size3(pr.es), er: pr.er === 'whole' ? 'whole' : 'part',
      paper: pick(pr.paper, ['blank', 'dots', 'grid', 'lines'], 'dots'),
      fingers: pick(pr.fingers, ['auto', 'draw', 'move'], 'auto'),
      zoom: pr.zoom === 'lock' ? 'lock' : 'on'
    };
    function keepPrefs(){ var o = {}; Object.keys(prefs).forEach(function(k){ o[k] = prefs[k]; }); if(o.tool === 'lasso'){ o.tool = 'pen'; } store(PREFS, o); }

    var saved = load(KEEP + key, null), strokes = [];
    if(saved && Array.isArray(saved.s)){
      saved.s.forEach(function(s){
        if(!s || !Array.isArray(s.p) || s.p.length < 2 || s.p.length % 2){ return; }
        var o = { t: s.t === 'h' ? 'h' : 'p', c: COLORS[s.c] ? s.c : 'ink', w: +s.w > 0 ? +s.w : 2.2, p: s.p };
        if(Array.isArray(s.f) && s.f.length * 2 === s.p.length){ o.f = s.f; }
        strokes.push(o);
      });
    }
    var view = (saved && saved.view && isFinite(saved.view.x) && isFinite(saved.view.y) && saved.view.k > 0) ?
      { x: +saved.view.x, y: +saved.view.y, k: clamp(+saved.view.k, 0.1, 12) } : { x: 0, y: 0, k: 1 };
    var undos = [], redos = [], sel = null, penSeen = false;

    var saveT = 0;
    function keep(){ clearTimeout(saveT); saveT = setTimeout(keepNow, 400); unsaved.add(keepNow); }
    function keepNow(){
      clearTimeout(saveT); saveT = 0; unsaved.delete(keepNow);
      var n = 0; strokes.forEach(function(s){ n += s.p.length + (s.f ? s.f.length : 0); });
      var ok = n < MAXNUMS && store(KEEP + key, {
        v: 2, view: { x: r4(view.x), y: r4(view.y), k: r4(view.k) },
        s: strokes.map(function(s){
          var o = { t: s.t, c: s.c, w: Math.round(s.w * 100) / 100, p: s.p.map(r4) };
          if(s.f){ o.f = s.f.map(function(v){ return Math.round(v * 100) / 100; }); }
          return o;
        })
      });
      savedNote.textContent = ok ? 'Saved on this device only.' : 'Too full to save: clear some, or erase a few lines.';
      savedNote.classList.toggle('p-scr-bad', !ok);
      if(!ok){ say('Too full to save'); }
    }

    /* every change is a new list of strokes (strokes themselves never change), so undo is just the list before */
    function commit(next, keepSel){
      undos.push(strokes); if(undos.length > HIST){ undos.shift(); }
      redos = []; strokes = next;
      if(!keepSel){ sel = null; }
      refresh(); keep(); buttons();
    }
    function undo(){
      sel = null;
      var s = undos.pop(); if(!s){ say('Nothing to undo'); return false; }
      redos.push(strokes); strokes = s; refresh(); keep(); buttons(); return true;
    }
    function redo(){
      sel = null;
      var s = redos.pop(); if(!s){ say('Nothing to redo'); return false; }
      undos.push(strokes); strokes = s; refresh(); keep(); buttons(); return true;
    }

    /* ---------- tool bar ---------- */
    var bar = el('div', 'p-scr-bar'), fixed = el('div', 'p-scr-fixed'), opts = el('div', 'p-scr-opts');
    tools.appendChild(bar); tools.appendChild(fixed);
    function btn(parent, label, cls, fn){
      var b = el('button', 'p-scr-btn' + (cls ? ' ' + cls : '')); b.type = 'button';
      b.setAttribute('aria-label', label); b.title = label;
      b.addEventListener('click', function(){ fn(b); });
      parent.appendChild(b); return b;
    }
    function iconBtn(parent, name, label, fn){ var b = btn(parent, label, 'p-scr-ico', fn); b.appendChild(icon(name)); return b; }
    function textBtn(parent, text, label, fn){ var b = btn(parent, label || text, '', fn); b.textContent = text; return b; }
    var toolBtns = {};
    [['pen', 'Pen'], ['hl', 'Highlighter'], ['erase', 'Eraser'], ['lasso', 'Lasso: circle lines to move, resize or delete them']].forEach(function(t){
      toolBtns[t[0]] = iconBtn(bar, t[0], t[1], function(){ setTool(t[0]); });
    });
    /* the calculator and the periodic table open over the paper; a second tap on the button closes them */
    var kit = extra && window.ScratchTools;
    function panelBtn(name, label, make){
      var shown = null, b = iconBtn(bar, name, label, function(){
        if(!shown){ shown = make(function(on){ b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
        showMenu(false); shown.toggle();
      });
      b.setAttribute('aria-pressed', 'false');
      return b;
    }
    if(kit && extra.calc){ panelBtn('calc', 'Calculator', function(told){ return kit.calc(pane, wrap, told); }); }
    if(kit && extra.table && kit.tableOn()){ panelBtn('table', 'Periodic table', function(told){ return kit.table(page, told); }); }
    bar.appendChild(opts);
    var zoomChip = textBtn(fixed, '100%', 'Zoom. Tap to go back to 100%', function(){ zoomTo(1); });
    zoomChip.classList.add('p-scr-zoom');
    var bUndo = iconBtn(fixed, 'undo', 'Undo (or tap with two fingers)', undo);
    var bRedo = iconBtn(fixed, 'redo', 'Redo (or tap with three fingers)', redo);
    var bMore = iconBtn(fixed, 'more', 'More: paper, fingers, save as a picture, clear', function(){ showMenu(menu.hidden); });
    bMore.setAttribute('aria-expanded', 'false');

    function setTool(t){
      prefs.tool = t; keepPrefs();
      if(t !== 'lasso' && sel){ sel = null; show(); }
      Object.keys(toolBtns).forEach(function(k){ toolBtns[k].setAttribute('aria-pressed', k === t ? 'true' : 'false'); });
      cursor();
      if(t !== 'erase' && eraserAt){ eraserAt = null; show(); }
      fillOpts(); fillPal();
    }
    /* the color row: one tap picks the color; from the eraser or lasso it goes back to the pen */
    function fillPal(){
      var keep = pal.scrollLeft, first = !pal.childNodes.length, picked = null;   /* a tap far along the row must not jump it back */
      pal.textContent = '';
      var hl = prefs.tool === 'hl', cur = hl ? prefs.hc : prefs.pc;
      PEN_C.forEach(function(c){
        var b = btn(pal, NAMES[c] + (hl ? ' highlighter' : ' pen'), 'p-scr-sw', function(){
          if(hl){ prefs.hc = c; } else { prefs.pc = c; }
          keepPrefs();
          if(prefs.tool !== 'pen' && prefs.tool !== 'hl'){ setTool('pen'); } else { fillPal(); }
        });
        var dot = el('span'); dot.style.background = COLORS[c].charAt(0) === '#' ? COLORS[c] : 'var(' + COLORS[c] + ')';
        if(hl){ dot.style.opacity = '.6'; }
        b.appendChild(dot);
        b.setAttribute('aria-pressed', c === cur && (prefs.tool === 'pen' || hl) ? 'true' : 'false');
        if(c === cur){ picked = b; }
      });
      pal.scrollLeft = keep;
      /* the first time, bring the picked color into view if it sits past the edge */
      if(first && picked){ requestAnimationFrame(function(){
        if(picked.offsetLeft + picked.offsetWidth > pal.scrollLeft + pal.clientWidth){ pal.scrollLeft = picked.offsetLeft - 8; }
      }); }
    }
    function cursor(){ var t = prefs.tool; cv.style.cursor = spaceDown ? 'grab' : t === 'erase' ? 'cell' : t === 'lasso' ? 'default' : 'crosshair'; }
    function fillOpts(){
      opts.textContent = '';
      var t = prefs.tool;
      /* the colors are in their own row (fillPal) */
      if(t === 'erase'){
        [['part', 'Part', 'Erase only where you rub'], ['whole', 'Whole', 'Erase whole lines you touch']].forEach(function(m){
          var b = textBtn(opts, m[1], m[2], function(){ prefs.er = m[0]; keepPrefs(); fillOpts(); });
          b.setAttribute('aria-pressed', prefs.er === m[0] ? 'true' : 'false');
        });
      }
      if(t === 'lasso'){ opts.appendChild(el('span', 'p-scr-hint', 'Circle lines to move them')); return; }
      var k2 = t === 'pen' ? 'ps' : t === 'hl' ? 'hs' : 'es';
      [0, 1, 2].forEach(function(i){
        var b = btn(opts, SIZE_NAMES[i] + (t === 'erase' ? ' eraser' : ' line'), 'p-scr-sz', function(){ prefs[k2] = i; keepPrefs(); fillOpts(); });
        var dot = el('span'), d = [5, 9, 14][i]; dot.style.width = d + 'px'; dot.style.height = d + 'px';
        if(t === 'erase'){ dot.className = 'p-scr-ring'; }
        b.appendChild(dot); b.setAttribute('aria-pressed', prefs[k2] === i ? 'true' : 'false');
      });
    }
    function buttons(){ bUndo.disabled = !undos.length; bRedo.disabled = !redos.length; }

    /* ---------- the More menu ---------- */
    function group(title){ menu.appendChild(el('h3', '', title)); var r = el('div', 'p-scr-row'); menu.appendChild(r); return r; }
    var paperRow = group('Paper'), paperBtns = {};
    [['blank', 'Blank'], ['dots', 'Dots'], ['grid', 'Grid'], ['lines', 'Lines']].forEach(function(p){
      paperBtns[p[0]] = textBtn(paperRow, p[1], p[1] + ' paper', function(){ prefs.paper = p[0]; keepPrefs(); menuState(); refresh(); });
    });
    var fingRow = group('Fingers');
    var fingDraw = textBtn(fingRow, 'Draw', 'Fingers draw', function(){ prefs.fingers = 'draw'; keepPrefs(); menuState(); });
    var fingMove = textBtn(fingRow, 'Only move', 'Fingers only move the paper (for a pencil)', function(){ prefs.fingers = 'move'; keepPrefs(); menuState(); });
    var fingNote = el('p', 'p-scr-small'); menu.appendChild(fingNote);
    var zoomRow = group('Pinch');
    var zoomOn = textBtn(zoomRow, 'Zooms', 'Pinching zooms', function(){ prefs.zoom = 'on'; keepPrefs(); menuState(); });
    var zoomLock = textBtn(zoomRow, 'Zoom locked', 'Lock the zoom: two fingers only move the paper', function(){ prefs.zoom = 'lock'; keepPrefs(); menuState(); });
    var actRow = group('Page');
    textBtn(actRow, 'Fit to screen', 'Zoom so the whole drawing fits', function(){ fit(); showMenu(false); });
    textBtn(actRow, 'Save as picture', 'Save the drawing as a picture', function(){ exportPng(); showMenu(false); });
    var clearArmed = 0;
    var bClear = textBtn(actRow, 'Clear', 'Clear the page (Undo brings it back)', function(b){
      if(now() - clearArmed > 4000){ clearArmed = now(); b.textContent = 'Tap again to clear'; setTimeout(function(){ b.textContent = 'Clear'; }, 4000); return; }
      clearArmed = 0; b.textContent = 'Clear';
      if(strokes.length){ commit([]); say('Cleared. Undo brings it back'); }
      showMenu(false);
    });
    bClear.classList.add('p-scr-danger');
    menu.appendChild(el('h3', '', 'Gestures'));
    var hints = el('ul', 'p-scr-hints');
    ['Tap with two fingers to undo, three to redo. Hold them down to keep going.',
     'Pinch to zoom. Two fingers move the paper.',
     'Hold still at the end of a line, circle, triangle or box and it snaps clean.',
     'The lasso circles lines. Drag them, drag the corner dot to resize, or delete or copy them.',
     'Hold a finger still for a moment to lasso with any tool. Touch anywhere else to let go.'].forEach(function(t){ hints.appendChild(el('li', '', t)); });
    menu.appendChild(hints);
    var savedNote = el('p', 'p-scr-small', 'Saved on this device only.'); menu.appendChild(savedNote);
    function menuState(){
      Object.keys(paperBtns).forEach(function(k){ paperBtns[k].setAttribute('aria-pressed', prefs.paper === k ? 'true' : 'false'); });
      var draws = fingersDraw();
      fingDraw.setAttribute('aria-pressed', draws ? 'true' : 'false');
      fingMove.setAttribute('aria-pressed', draws ? 'false' : 'true');
      zoomOn.setAttribute('aria-pressed', prefs.zoom === 'on' ? 'true' : 'false');
      zoomLock.setAttribute('aria-pressed', prefs.zoom === 'lock' ? 'true' : 'false');
      fingNote.textContent = prefs.fingers === 'auto' ? (penSeen ? 'A pencil was used, so fingers only move the paper.' : 'Fingers stop drawing once you use a pencil.') : '';
    }
    function showMenu(on){
      menu.hidden = !on; bMore.setAttribute('aria-expanded', on ? 'true' : 'false');
      if(on){ menu.style.top = (tools.offsetHeight + 6) + 'px'; menuState(); }
    }
    pane.addEventListener('pointerdown', function(e){
      if(!menu.hidden && !menu.contains(e.target) && !bMore.contains(e.target)){ showMenu(false); }
    }, true);
    function fingersDraw(){ return prefs.fingers === 'draw' || (prefs.fingers === 'auto' && !penSeen); }

    var toastT = 0;
    function say(text){
      toast.textContent = text; toast.classList.add('on');
      clearTimeout(toastT); toastT = setTimeout(function(){ toast.classList.remove('on'); }, 1000);
    }

    /* ---------- drawing ---------- */
    var W = 1, H = 1, dpr = 1, ctx = cv.getContext('2d'), base = document.createElement('canvas'), bctx = base.getContext('2d');
    var baseView = { x: 0, y: 0, k: 1 }, baseStale = true, raf = 0, rebaseCost = 0, open = false, hidden = null;
    var cols = {};
    function z(){ return view.k * W; }
    function readColors(){
      var cs = getComputedStyle(document.documentElement);
      Object.keys(COLORS).forEach(function(k){ cols[k] = COLORS[k].charAt(0) === '#' ? COLORS[k] : (cs.getPropertyValue(COLORS[k]).trim() || '#888'); });
      cols.grid = cs.getPropertyValue('--p-grid').trim() || 'rgba(128,128,128,.2)';
      cols.bg = cs.getPropertyValue('--p-bg').trim() || '#000';
      cols.sel = cs.getPropertyValue('--p-accent').trim() || '#2fd968';
      cols.hl = document.documentElement.getAttribute('data-theme') === 'light' ? 0.38 : 0.45;
    }
    function size(){
      W = Math.max(1, page.clientWidth); H = Math.max(1, page.clientHeight);
      /* under 7 million pixels a canvas, and a new size only when it changed (see notes-ink.js: unfolding froze) */
      dpr = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(7e6 / (W * H)));
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      var pw = Math.round(W * dpr), ph = Math.round(H * dpr);
      if(cv.width !== pw || cv.height !== ph){ cv.width = base.width = pw; cv.height = base.height = ph; }
      zoomChip.textContent = Math.round(view.k * 100) + '%';
      refresh();
    }
    function trace(c, p){
      var n = p.length / 2;
      c.moveTo(p[0], p[1]);
      if(n === 1){ c.lineTo(p[0] + 1e-5, p[1]); return; }
      for(var i = 1; i < n - 1; i++){ c.quadraticCurveTo(p[2 * i], p[2 * i + 1], (p[2 * i] + p[2 * i + 2]) / 2, (p[2 * i + 1] + p[2 * i + 3]) / 2); }
      c.lineTo(p[2 * n - 2], p[2 * n - 1]);
    }
    function paint(c, s){
      var p = s.p, n = p.length / 2, w = s.w / 600, f = s.f;
      c.strokeStyle = c.fillStyle = cols[s.c] || cols.ink;
      c.lineCap = 'round'; c.lineJoin = 'round';
      if(s.t === 'h'){ c.globalAlpha = cols.hl; c.lineWidth = w; c.beginPath(); trace(c, p); c.stroke(); c.globalAlpha = 1; return; }
      if(!f || n < 3){ c.lineWidth = w * (f ? f[0] : 1); c.beginPath(); trace(c, p); c.stroke(); return; }
      /* a width per point: one short curve at a time */
      var sx = p[0], sy = p[1];
      for(var i = 1; i < n - 1; i++){
        var mx = (p[2 * i] + p[2 * i + 2]) / 2, my = (p[2 * i + 1] + p[2 * i + 3]) / 2;
        c.lineWidth = w * f[i]; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(p[2 * i], p[2 * i + 1], mx, my); c.stroke();
        sx = mx; sy = my;
      }
      c.lineWidth = w * f[n - 1]; c.beginPath(); c.moveTo(sx, sy); c.lineTo(p[2 * n - 2], p[2 * n - 1]); c.stroke();
    }
    /* the paper is drawn on the canvas so it zooms with the ink; it thins out instead of crowding when zoomed out */
    function paper(c){
      if(prefs.paper === 'blank'){ return; }
      var zz = z(), s = 0.06, px = s * zz;
      while(px < 12){ s *= 5; px *= 5; } while(px > 120){ s /= 5; px /= 5; }
      if(prefs.paper === 'lines'){ s *= 1.5; }
      var gx = Math.floor(view.x / s) * s, gy = Math.floor(view.y / s) * s, xe = view.x + W / zz, ye = view.y + H / zz, x, y, sx, sy;
      c.fillStyle = c.strokeStyle = cols.grid; c.lineWidth = dpr;
      if(prefs.paper === 'dots'){
        var d = Math.max(1, Math.round(1.6 * dpr));
        for(x = gx; x <= xe; x += s){ sx = Math.round((x - view.x) * zz * dpr);
          for(y = gy; y <= ye; y += s){ sy = Math.round((y - view.y) * zz * dpr); c.fillRect(sx - d / 2, sy - d / 2, d, d); } }
        return;
      }
      c.beginPath();
      for(y = gy; y <= ye; y += s){ sy = Math.round((y - view.y) * zz * dpr) + .5; c.moveTo(0, sy); c.lineTo(W * dpr, sy); }
      if(prefs.paper === 'grid'){ for(x = gx; x <= xe; x += s){ sx = Math.round((x - view.x) * zz * dpr) + .5; c.moveTo(sx, 0); c.lineTo(sx, H * dpr); } }
      c.stroke();
    }
    function worldOn(c, v){ var zz = v.k * W; c.setTransform(dpr * zz, 0, 0, dpr * zz, -v.x * zz * dpr, -v.y * zz * dpr); }
    function rebase(){
      var t0 = performance.now();
      baseStale = false; readColors();
      bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.clearRect(0, 0, base.width, base.height);
      paper(bctx);
      worldOn(bctx, view);
      var zz = z(), x0 = view.x, y0 = view.y, x1 = view.x + W / zz, y1 = view.y + H / zz;
      ['h', 'p'].forEach(function(t){      /* highlighter first, so ink stays crisp on top */
        strokes.forEach(function(s){
          if(s.t !== t || (hidden && hidden.has(s))){ return; }
          var b = bboxOf(s); if(b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1){ return; }
          paint(bctx, s);
        });
      });
      baseView = { x: view.x, y: view.y, k: view.k };
      rebaseCost = performance.now() - t0;
    }
    function dragPt(x, y){
      if(!drag){ return [x, y]; }
      if(drag.mode === 'move'){ return [x + drag.dx, y + drag.dy]; }
      return [drag.ax + (x - drag.ax) * drag.s, drag.ay + (y - drag.ay) * drag.s];
    }
    function present(){
      raf = 0; if(!open){ return; }
      if(baseStale){ rebase(); }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      var s = view.k / baseView.k, dx = (baseView.x - view.x) * z() * dpr, dy = (baseView.y - view.y) * z() * dpr;
      ctx.setTransform(s, 0, 0, s, dx, dy); ctx.drawImage(base, 0, 0);
      worldOn(ctx, view);
      var zz = z();
      if(cur && cur.s){ paint(ctx, cur.s); }
      if(lasso && lasso.p.length > 2){
        ctx.save(); ctx.strokeStyle = cols.sel; ctx.lineWidth = 1.5 / zz; ctx.setLineDash([6 / zz, 5 / zz]);
        ctx.beginPath(); trace(ctx, lasso.p); ctx.stroke(); ctx.restore();
      }
      if(sel){
        if(drag){
          ctx.save();
          if(drag.mode === 'move'){ ctx.translate(drag.dx, drag.dy); } else{ ctx.translate(drag.ax, drag.ay); ctx.scale(drag.s, drag.s); ctx.translate(-drag.ax, -drag.ay); }
          ['h', 'p'].forEach(function(t){ sel.list.forEach(function(st){ if(st.t === t){ paint(ctx, st); } }); });
          ctx.restore();
        }
        var bx = selBox(), a = dragPt(bx[0], bx[1]), b = dragPt(bx[2], bx[3]);
        ctx.save(); ctx.strokeStyle = cols.sel; ctx.lineWidth = 1.5 / zz; ctx.setLineDash([6 / zz, 5 / zz]);
        ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
        ctx.setLineDash([]); ctx.fillStyle = cols.sel; ctx.beginPath(); ctx.arc(b[0], b[1], 8 / zz, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      if(eraserAt){
        ctx.save(); ctx.strokeStyle = cols.ink; ctx.globalAlpha = .6; ctx.lineWidth = 1 / zz;
        ctx.beginPath(); ctx.arc(eraserAt[0], eraserAt[1], ER_R[prefs.es] / zz, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      placeSelbar();
    }
    function show(){ if(!raf && open){ raf = requestAnimationFrame(present); } }
    function refresh(){ baseStale = true; show(); }
    var settleT = 0;
    function viewChanged(){
      zoomChip.textContent = Math.round(view.k * 100) + '%';
      if(rebaseCost < 10){ baseStale = true; }       /* cheap enough to redraw every frame; otherwise stretch the last picture until it settles */
      show();
      clearTimeout(settleT); settleT = setTimeout(function(){ refresh(); keep(); }, 140);
    }
    function zoomAt(k, sx, sy){
      var zz = z(), wx = sx / zz + view.x, wy = sy / zz + view.y;
      view.k = clamp(k, 0.1, 12); var nz = z();
      view.x = wx - sx / nz; view.y = wy - sy / nz; viewChanged();
    }
    function zoomTo(k){ zoomAt(k, W / 2, H / 2); }
    function allBox(list){
      var b = [Infinity, Infinity, -Infinity, -Infinity];
      list.forEach(function(s){ var q = bboxOf(s); b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]); });
      return b;
    }
    function fit(){
      if(!strokes.length){ view = { x: 0, y: 0, k: 1 }; viewChanged(); return; }
      var b = allBox(strokes), bw = Math.max(b[2] - b[0], 1e-3), bh = Math.max(b[3] - b[1], 1e-3);
      var nz = clamp(Math.min(W / (bw * 1.15), H / (bh * 1.15)), 0.1 * W, 4 * W);
      view.k = nz / W; view.x = (b[0] + b[2]) / 2 - W / 2 / nz; view.y = (b[1] + b[3]) / 2 - H / 2 / nz; viewChanged();
    }

    /* ---------- save as a picture ---------- */
    function exportPng(){
      if(!strokes.length){ say('Nothing to save yet'); return; }
      readColors();
      var b = allBox(strokes), pad = 0.04, bw = b[2] - b[0] + pad * 2, bh = b[3] - b[1] + pad * 2;
      var zz = Math.min(2400 / bw, 2400 / bh, 3 * W * dpr);
      var c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = Math.max(1, Math.round(bw * zz)); c.height = Math.max(1, Math.round(bh * zz));
      x.fillStyle = cols.bg; x.fillRect(0, 0, c.width, c.height);
      x.setTransform(zz, 0, 0, zz, -(b[0] - pad) * zz, -(b[1] - pad) * zz);
      ['h', 'p'].forEach(function(t){ strokes.forEach(function(s){ if(s.t === t){ paint(x, s); } }); });
      /* made right away (not in a callback) so a phone still counts it as part of the tap and opens the share sheet */
      var bin = atob(c.toDataURL('image/png').split(',')[1]), bytes = new Uint8Array(bin.length);
      for(var i = 0; i < bin.length; i++){ bytes[i] = bin.charCodeAt(i); }
      var blob = new Blob([bytes], { type: 'image/png' }), name = 'scratch-' + new Date().toISOString().slice(0, 10) + '.png';
      function download(){
        var a = el('a'), url = URL.createObjectURL(blob);
        a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(url); }, 10000);
        say('Saved as a picture');
      }
      var file = null; try{ file = new File([blob], name, { type: 'image/png' }); }catch(e){}
      if(file && navigator.canShare && navigator.canShare({ files: [file] })){
        navigator.share({ files: [file] }).catch(function(e){ if(!e || e.name !== 'AbortError'){ download(); } });
        return;
      }
      download();
    }

    /* ---------- the lasso selection ---------- */
    var drag = null, lasso = null;
    function selBox(){ var b = allBox(sel.list), m = 6 / z(); return [b[0] - m, b[1] - m, b[2] + m, b[3] + m]; }
    function moved(s, fn, ws){
      var p = new Array(s.p.length);
      for(var i = 0; i < p.length; i += 2){ var q = fn(s.p[i], s.p[i + 1]); p[i] = q[0]; p[i + 1] = q[1]; }
      var o = { t: s.t, c: s.c, w: s.w * ws, p: p }; if(s.f){ o.f = s.f.slice(); } return o;
    }
    function replaceSel(fn, ws, copy){
      var map = new Map(), out = copy ? strokes.slice() : [];
      sel.list.forEach(function(s){ map.set(s, moved(s, fn, ws)); });
      if(copy){ sel.list.forEach(function(s){ out.push(map.get(s)); }); }
      else{ strokes.forEach(function(s){ out.push(map.has(s) ? map.get(s) : s); }); }
      sel = { list: sel.list.map(function(s){ return map.get(s); }) };
      commit(out, true);
    }
    var selBtns = {};
    [['del', 'Delete'], ['copy', 'Copy'], ['done', 'Done']].forEach(function(a){
      selBtns[a[0]] = textBtn(selbar, a[1], a[1], function(){
        if(!sel){ return; }
        if(a[0] === 'del'){ var gone = new Set(sel.list); commit(strokes.filter(function(s){ return !gone.has(s); })); }
        if(a[0] === 'copy'){ var o = 24 / z(); replaceSel(function(x, y){ return [x + o, y + o]; }, 1, true); }
        if(a[0] === 'done'){ sel = null; show(); }
      });
    });
    function placeSelbar(){
      if(!sel || drag){ selbar.hidden = true; return; }
      selbar.hidden = false;
      var b = selBox(), zz = z(), sx0 = (b[0] - view.x) * zz, sx1 = (b[2] - view.x) * zz, sy0 = (b[1] - view.y) * zz, sy1 = (b[3] - view.y) * zz;
      var bw = selbar.offsetWidth, bh = selbar.offsetHeight;
      var top = sy0 - bh - 10 >= 4 ? sy0 - bh - 10 : sy1 + 16;
      selbar.style.left = clamp((sx0 + sx1) / 2 - bw / 2, 4, Math.max(4, W - bw - 4)) + 'px';
      selbar.style.top = clamp(top, 4, Math.max(4, H - bh - 4)) + 'px';
    }

    /* ---------- the eraser ---------- */
    var eraserAt = null;
    function eraseAt(x, y){
      var r = ER_R[prefs.es] / z(), out = [], changed = false;
      strokes.forEach(function(s){
        var rr = r + s.w / 1200 * 0.6, b = bboxOf(s);
        if(x + rr < b[0] || x - rr > b[2] || y + rr < b[1] || y - rr > b[3] || !hits(s, x, y, rr)){ out.push(s); return; }
        changed = true;
        if(prefs.er === 'whole'){ return; }
        var d = densify(s.p, s.f, Math.max(rr / 3, 1e-5)), p = d.p, f = d.f, runP = [], runF = [];
        function flush(){ if(runP.length >= 4){ var o = { t: s.t, c: s.c, w: s.w, p: runP }; if(f){ o.f = runF; } out.push(o); } runP = []; runF = []; }
        for(var i = 0; i < p.length; i += 2){
          var dx = p[i] - x, dy = p[i + 1] - y;
          if(dx * dx + dy * dy <= rr * rr){ flush(); } else{ runP.push(p[i], p[i + 1]); if(f){ runF.push(f[i / 2]); } }
        }
        flush();
      });
      if(changed){ strokes = out; refresh(); }
      return changed;
    }

    /* ---------- pointers ---------- */
    var cur = null, act = null, touches = {}, ignored = {}, gest = null, pan1 = null, spaceDown = false;
    function pos(e){ var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function toWorld(q){ var zz = z(); return [q[0] / zz + view.x, q[1] / zz + view.y]; }
    function young(){ return act && now() - act.t0 < 300 && act.dist < 30; }

    /* undo what the interaction in progress has done so far, as if it never began */
    function cancelAct(){
      if(!act){ return; }
      clearTimeout(act.holdT);
      if(act.kind === 'erase' && act.before !== strokes){ strokes = act.before; refresh(); }
      if(act.kind === 'drag'){ drag = null; hidden = null; refresh(); }
      cur = null; lasso = null; eraserAt = null; act = null; show();
    }
    function startAct(e, q, type, force){
      var w = toWorld(q), t = force || prefs.tool;
      act = { id: e.pointerId, type: type, t0: now(), dist: 0, last: q, kind: t };
      /* lines picked by a held-finger lasso while another tool is on: drag them from inside, or a touch elsewhere drops
         them and makes no mark */
      if(sel && t !== 'lasso'){
        var sb = selBox(), shr = 22 / z();
        if(Math.hypot(w[0] - sb[2], w[1] - sb[3]) < shr || (w[0] >= sb[0] && w[0] <= sb[2] && w[1] >= sb[1] && w[1] <= sb[3])){ t = 'lasso'; act.kind = 'lasso'; }
        else{ sel = null; act.kind = 'none'; show(); return; }
      }
      if(t === 'pen' || t === 'hl'){
        var pen = t === 'pen', ww = pen ? PEN_W[prefs.ps] : HL_W[prefs.hs];
        var f0 = type === 'pen' ? 0.45 + 1.1 * (e.pressure || 0.5) : 1;
        cur = { s: { t: pen ? 'p' : 'h', c: pen ? prefs.pc : prefs.hc, w: ww, p: [w[0], w[1]] }, sm: w, f: f0, tlast: e.timeStamp, snap: null };
        if(pen){ cur.s.f = [f0]; }
        act.kind = 'draw'; holdWatch(q);
      }else if(t === 'erase'){
        act.before = strokes; eraserAt = w; act.lastW = w; eraseAt(w[0], w[1]);
      }else if(t === 'lasso'){
        if(sel){
          var b = selBox(), hr = 22 / z();
          if(Math.hypot(w[0] - b[2], w[1] - b[3]) < hr){
            act.kind = 'drag'; drag = { mode: 'scale', ax: b[0], ay: b[1], cx: b[2], cy: b[3], s: 1 };
          }else if(w[0] >= b[0] && w[0] <= b[2] && w[1] >= b[1] && w[1] <= b[3]){
            act.kind = 'drag'; drag = { mode: 'move', sx: w[0], sy: w[1], dx: 0, dy: 0 };
          }
          if(drag){ hidden = new Set(sel.list); refresh(); return; }
          sel = null;
        }
        lasso = { p: [w[0], w[1]] }; act.kind = 'lasso';
      }
      show();
    }
    /* hold still for half a second at the end of a stroke and it becomes a clean shape */
    function holdWatch(q){
      if(!cur || cur.snap){ return; }
      cur.anchor = q; clearTimeout(act.holdT);
      act.holdT = setTimeout(function(){
        if(!cur || cur.snap){ return; }
        var sh = recognize(cur.s.p, z());
        if(!sh){ return; }
        var fs = cur.s.f, avg = 1;
        if(fs){ avg = fs.reduce(function(a, b){ return a + b; }, 0) / fs.length; }
        cur.snap = sh;
        cur.s = { t: cur.s.t, c: cur.s.c, w: cur.s.w * avg, p: shapePoints(sh, 3 / z()) };
        if(navigator.vibrate){ try{ navigator.vibrate(8); }catch(x){} }
        say({ line: 'Line', circle: 'Circle', oval: 'Oval', triangle: 'Triangle', box: 'Box', shape: 'Shape' }[sh.kind]);
        show();
      }, 480);
    }
    function moveAct(e, q){
      act.dist += Math.hypot(q[0] - act.last[0], q[1] - act.last[1]); act.last = q;
      var list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      if(!list.length){ list = [e]; }
      var zz = z();
      if(act.kind === 'draw'){
        if(cur.snap){
          if(cur.snap.kind === 'line'){ var wq = toWorld(q); cur.snap.b = snapAngle(cur.snap.a[0], cur.snap.a[1], wq[0], wq[1]); cur.s.p = shapePoints(cur.snap, 3 / zz); show(); }
          return;
        }
        var pen = act.type === 'pen', a = pen ? 0.7 : 0.5;   /* how far each new point follows the finger: smooths the shake out */
        list.forEach(function(ev){
          var w = toWorld(pos(ev)), sm = cur.sm, nx = sm[0] + (w[0] - sm[0]) * a, ny = sm[1] + (w[1] - sm[1]) * a;
          var p = cur.s.p, n = p.length, d = Math.hypot(nx - p[n - 2], ny - p[n - 1]) * zz;
          cur.sm = [nx, ny];
          if(d < 1.5){ return; }
          var target;
          if(pen){ target = 0.45 + 1.1 * (ev.pressure || 0.5); }
          else{ var dt = Math.max(1, ev.timeStamp - cur.tlast); target = clamp(1.25 - (d / dt) * 0.22, 0.6, 1.25); }
          cur.tlast = ev.timeStamp;
          cur.f = cur.f * 0.6 + target * 0.4;
          p.push(nx, ny);
          if(cur.s.f){ cur.s.f.push(cur.f); }
        });
        if(cur.anchor && Math.hypot(q[0] - cur.anchor[0], q[1] - cur.anchor[1]) > 4){ holdWatch(q); }
        show(); return;
      }
      if(act.kind === 'erase'){
        list.forEach(function(ev){
          var w = toWorld(pos(ev)), l = act.lastW, step = ER_R[prefs.es] / zz / 2, k = Math.max(1, Math.ceil(Math.hypot(w[0] - l[0], w[1] - l[1]) / step));
          for(var j = 1; j <= k; j++){ eraseAt(l[0] + (w[0] - l[0]) * j / k, l[1] + (w[1] - l[1]) * j / k); }
          act.lastW = w; eraserAt = w;
        });
        show(); return;
      }
      if(act.kind === 'lasso'){
        var w2 = toWorld(q), lp = lasso.p;
        if(Math.hypot(w2[0] - lp[lp.length - 2], w2[1] - lp[lp.length - 1]) * zz > 3){ lp.push(w2[0], w2[1]); show(); }
        return;
      }
      if(act.kind === 'drag'){
        var w3 = toWorld(q);
        if(drag.mode === 'move'){ drag.dx = w3[0] - drag.sx; drag.dy = w3[1] - drag.sy; }
        else{
          var ow = drag.cx - drag.ax, oh = drag.cy - drag.ay;
          drag.s = clamp(Math.max((w3[0] - drag.ax) / ow, (w3[1] - drag.ay) / oh), 20 / zz / Math.max(ow, oh), 50);
        }
        show();
      }
    }
    function endAct(e){
      if(!act){ return; }
      clearTimeout(act.holdT);
      var a = act; act = null;
      if(a.kind === 'draw' && cur){
        var s = cur.s;
        if(!cur.snap && e && e.type === 'pointerup'){
          var w = toWorld(pos(e)), p = s.p, n = p.length;
          if(Math.hypot(w[0] - p[n - 2], w[1] - p[n - 1]) * z() > 1){ p.push(w[0], w[1]); if(s.f){ s.f.push(cur.f); } }
        }
        cur = null;
        commit(strokes.concat([s]));
        return;
      }
      if(a.kind === 'erase'){
        eraserAt = null;
        if(a.before !== strokes){ var after = strokes; strokes = a.before; commit(after); } else{ show(); }
        return;
      }
      if(a.kind === 'lasso'){
        var poly = lasso.p; lasso = null;
        var picked = poly.length >= 6 ? strokes.filter(function(s){
          var inside = 0, total = 0, step = Math.max(2, Math.floor(s.p.length / 80) * 2);
          for(var i = 0; i < s.p.length; i += step){ total++; if(inPoly(s.p[i], s.p[i + 1], poly)){ inside++; } }
          return total && inside / total >= 0.5;
        }) : [];
        sel = picked.length ? { list: picked } : null;
        if(!picked.length && poly.length >= 6){ say('Nothing inside'); }
        show(); return;
      }
      if(a.kind === 'drag'){
        var d = drag; drag = null; hidden = null;
        if(d.mode === 'move' && (d.dx || d.dy)){ replaceSel(function(x, y){ return [x + d.dx, y + d.dy]; }, 1); }
        else if(d.mode === 'scale' && d.s !== 1){ replaceSel(function(x, y){ return [d.ax + (x - d.ax) * d.s, d.ay + (y - d.ay) * d.s]; }, d.s); }
        else{ refresh(); }
      }
    }

    /* two or more fingers: tap to undo or redo, hold to keep going, pinch and move */
    var gestRaf = 0;
    function fingers(){ return Object.keys(touches); }
    function centroid(ids){ var x = 0, y = 0; ids.forEach(function(i){ x += touches[i].x; y += touches[i].y; }); return [x / ids.length, y / ids.length]; }
    function spread(ids, c){ if(ids.length < 2){ return 0; } var d = 0; ids.forEach(function(i){ d += Math.hypot(touches[i].x - c[0], touches[i].y - c[1]); }); return d / ids.length; }
    function regroup(){
      var ids = fingers(); if(!ids.length){ return; }
      gest.v0 = { x: view.x, y: view.y, k: view.k }; gest.c0 = centroid(ids); gest.d0 = spread(ids, gest.c0);
    }
    function beginGesture(wasMoving){
      gest = { t0: now(), maxN: fingers().length, moved: !!wasMoving, rep: false, repT: 0 };
      regroup();
      gest.holdT = setTimeout(function(){
        if(!gest || gest.moved || fingers().length < 2){ return; }
        gest.rep = true;
        var step = function(){ if(!gest || gest.moved){ return; } (gest.maxN >= 3 ? redo : undo)(); };
        step(); gest.repT = setInterval(step, 220);
      }, 520);
    }
    function moveGesture(){
      var ids = fingers(); if(!ids.length){ return; }
      if(!gest.moved){
        var far = ids.some(function(i){ return Math.hypot(touches[i].x - touches[i].x0, touches[i].y - touches[i].y0) > 10; });
        if(!far){ return; }
        gest.moved = true; clearTimeout(gest.holdT); clearInterval(gest.repT);
      }
      if(gest.rep){ return; }
      var c = centroid(ids), d = spread(ids, c);
      /* two fingers moving together only move the paper; zoom starts once they clearly spread or close,
         so a two-finger tap or drag never zooms by accident. Locked zoom never zooms. */
      if(!gest.zooming && prefs.zoom === 'on' && ids.length >= 2 && gest.d0 > 0 && Math.abs(d / gest.d0 - 1) > 0.08){
        gest.zooming = true; regroup(); c = centroid(ids); d = spread(ids, c);
      }
      var v0 = gest.v0, z0 = v0.k * W;
      var nk = clamp(gest.zooming && ids.length >= 2 && gest.d0 > 0 ? v0.k * d / gest.d0 : v0.k, 0.1, 12), nz = nk * W;
      var wx = gest.c0[0] / z0 + v0.x, wy = gest.c0[1] / z0 + v0.y;
      view.k = nk; view.x = wx - c[0] / nz; view.y = wy - c[1] / nz;
      viewChanged();
    }
    function endGesture(){
      clearTimeout(gest.holdT); clearInterval(gest.repT);
      if(!gest.moved && !gest.rep && now() - gest.t0 < 450){
        if(gest.maxN === 2){ if(undo()){ say('Undo'); } }
        else if(gest.maxN === 3){ if(redo()){ say('Redo'); } }
      }
      gest = null;
    }
    function addTouch(e, q){ touches[e.pointerId] = { x: q[0], y: q[1], x0: q[0], y0: q[1] }; }

    /* Hold one finger still for a moment and it becomes the lasso, whatever tool is on, like Concepts (Amil, Dec 14).
       Moving more than a few pixels, a second finger or lifting first cancels it. */
    var hold = null, HOLD_MS = 450, HOLD_SLOP = 8;
    function holdStop(){ if(hold){ clearTimeout(hold.t); hold = null; } }
    function holdStart(e, q){
      holdStop();
      if(prefs.tool === 'lasso'){ return; }
      var id = e.pointerId;
      hold = { id: id, x0: q[0], y0: q[1], t: setTimeout(function(){
        var h = hold; hold = null;
        var f = touches[id];
        if(!h || !f || fingers().length !== 1 || gest){ return; }
        if(act && act.id === id){ cancelAct(); }
        if(pan1 && pan1.id === id){ pan1 = null; }
        sel = null;
        startAct({ pointerId: id, pressure: 0.5, timeStamp: now() }, [f.x, f.y], 'touch', 'lasso');
        if(act){ act.held = true; }
        if(navigator.vibrate){ try{ navigator.vibrate(10); }catch(x){} }
        say('Lasso');
      }, HOLD_MS) };
    }

    cv.addEventListener('pointerdown', function(e){
      e.preventDefault();
      try{ page.focus({ preventScroll: true }); }catch(x){}
      var q = pos(e);
      if(e.pointerType === 'touch'){
        /* a palm: a contact far bigger than a fingertip, or anything while the pencil or mouse is drawing */
        if((e.width > 50 && e.height > 50) || (act && act.type !== 'touch')){ ignored[e.pointerId] = true; return; }
        if(gest){ addTouch(e, q); gest.maxN = Math.max(gest.maxN, fingers().length); regroup(); return; }
        holdStop();
        if(fingers().length >= 1){
          /* a second finger: if the first one only just started, that was the start of a gesture, not a mark */
          if(act && act.type === 'touch' && !young()){ ignored[e.pointerId] = true; return; }
          var was = pan1 ? pan1.moved : false;
          cancelAct(); pan1 = null;
          addTouch(e, q); beginGesture(was); return;
        }
        addTouch(e, q);
        if(sel && !fingersDraw()){
          /* fingers only move the paper, but a finger on the picked lines drags them */
          var ws = toWorld(q), sb = selBox(), shr = 22 / z();
          if(Math.hypot(ws[0] - sb[2], ws[1] - sb[3]) < shr || (ws[0] >= sb[0] && ws[0] <= sb[2] && ws[1] >= sb[1] && ws[1] <= sb[3])){
            startAct(e, q, 'touch', 'lasso'); return;
          }
        }
        if(fingersDraw()){ startAct(e, q, 'touch'); }
        else{ pan1 = { id: e.pointerId, x: q[0], y: q[1], moved: false }; }
        holdStart(e, q);
        return;
      }
      if(e.pointerType === 'pen'){
        if(!penSeen){ penSeen = true; if(prefs.fingers === 'auto'){ say('Pencil found: fingers now only move the paper'); } }
        if(gest){ return; }
        if(act){ cancelAct(); }
        try{ cv.setPointerCapture(e.pointerId); }catch(x){}
        startAct(e, q, 'pen'); return;
      }
      /* mouse */
      if(e.button === 1 || (e.button === 0 && spaceDown)){
        pan1 = { id: e.pointerId, x: q[0], y: q[1], moved: true }; cv.style.cursor = 'grabbing';
        try{ cv.setPointerCapture(e.pointerId); }catch(x){} return;
      }
      if(e.button !== 0 || act){ return; }
      try{ cv.setPointerCapture(e.pointerId); }catch(x){}
      startAct(e, q, 'mouse');
    });
    cv.addEventListener('pointermove', function(e){
      var q = pos(e);
      if(e.pointerType === 'touch' && touches[e.pointerId]){
        touches[e.pointerId].x = q[0]; touches[e.pointerId].y = q[1];
        if(hold && hold.id === e.pointerId && Math.hypot(q[0] - hold.x0, q[1] - hold.y0) > HOLD_SLOP){ holdStop(); }
        /* both fingers' moves arrive one by one; read them together once a frame, so the gap between two
           events never looks like a pinch */
        if(gest){ if(!gestRaf){ gestRaf = requestAnimationFrame(function(){ gestRaf = 0; if(gest){ moveGesture(); } }); } return; }
      }
      if(pan1 && pan1.id === e.pointerId){
        var zz = z(); view.x -= (q[0] - pan1.x) / zz; view.y -= (q[1] - pan1.y) / zz;
        if(q[0] !== pan1.x || q[1] !== pan1.y){ pan1.moved = true; }
        pan1.x = q[0]; pan1.y = q[1]; viewChanged(); return;
      }
      if(act && act.id === e.pointerId){ moveAct(e, q); return; }
      /* the eraser's ring follows the mouse */
      if(e.pointerType === 'mouse' && prefs.tool === 'erase' && !act){ eraserAt = toWorld(q); show(); }
    });
    function up(e){
      if(hold && hold.id === e.pointerId){ holdStop(); }
      if(ignored[e.pointerId]){ delete ignored[e.pointerId]; return; }
      var wasTouch = !!touches[e.pointerId];
      delete touches[e.pointerId];
      if(gest && wasTouch){ if(fingers().length){ regroup(); } else{ endGesture(); } return; }
      if(pan1 && pan1.id === e.pointerId){ pan1 = null; cursor(); return; }
      if(act && act.id === e.pointerId){ endAct(e); }
    }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', function(e){ if(e.pointerType === 'mouse' && !act && eraserAt){ eraserAt = null; show(); } });
    cv.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    /* Safari's own pinch would zoom the whole page */
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function(t){
      [pane, grip].forEach(function(n){ n.addEventListener(t, function(e){ e.preventDefault(); }); });
    });
    /* a pencil pressed on the bar or the sheet should never start selecting or highlighting the page */
    pane.addEventListener('selectstart', function(e){ e.preventDefault(); });
    grip.addEventListener('selectstart', function(e){ e.preventDefault(); });
    /* On the iPad and the Duo, stopping the pointer events is not enough: the pencil's touches still reach Safari,
       which reads a quick stroke as Scribble or a long press and starts selecting the page's text (the Scratch button,
       the workbook beside it) with its Copy / Look Up menu, then cancels the stroke. Stopping the touches themselves
       on the paper keeps every stroke on the paper, even one that runs off its edge. */
    function stopTouch(e){ if(e.cancelable){ e.preventDefault(); } }
    ['touchstart', 'touchmove', 'dblclick', 'dragstart'].forEach(function(n){ cv.addEventListener(n, stopTouch, { passive: false }); });
    grip.addEventListener('touchmove', stopTouch, { passive: false });
    /* while a stroke is going, nothing on the page can be selected, and any selection already there goes */
    function inking(on){
      document.documentElement.classList.toggle('p-inking', on);
      if(on){ var s = window.getSelection(); if(s && s.rangeCount){ s.removeAllRanges(); } }
    }
    cv.addEventListener('pointerdown', function(){ inking(true); }, true);
    ['pointerup', 'pointercancel'].forEach(function(n){ cv.addEventListener(n, function(){ if(!act && !pan1 && !gest){ inking(false); } }); });
    cv.addEventListener('lostpointercapture', function(){ if(!act && !pan1 && !gest){ inking(false); } });
    /* if the browser loses a finger's lift, forget it, or the next touch would count as a pinch against a finger that is gone */
    function touchesGone(e){
      if(e.touches && e.touches.length){ return; }
      setTimeout(function(){
        var left = Object.keys(touches); if(!left.length){ return; }
        left.forEach(function(id){ delete touches[id]; });
        if(gest){ clearTimeout(gest.holdT); clearInterval(gest.repT); gest = null; }
        if(pan1 && left.indexOf(String(pan1.id)) >= 0){ pan1 = null; cursor(); }
      }, 60);
    }
    cv.addEventListener('touchend', touchesGone);
    cv.addEventListener('touchcancel', touchesGone);
    page.addEventListener('wheel', function(e){
      e.preventDefault();
      var q = pos(e), m = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
      if(e.ctrlKey || e.metaKey){ zoomAt(view.k * Math.exp(-e.deltaY * m * 0.01), q[0], q[1]); return; }
      var zz = z(), sideways = e.shiftKey && !e.deltaX;
      view.x += (sideways ? e.deltaY : e.deltaX) * m / zz; view.y += (sideways ? 0 : e.deltaY) * m / zz;
      viewChanged();
    }, { passive: false });
    pane.addEventListener('keydown', function(e){
      var mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase();
      if(mod && k === 'z'){ e.preventDefault(); if(e.shiftKey){ redo(); } else{ undo(); } return; }
      if(mod && k === 'y'){ e.preventDefault(); redo(); return; }
      if(e.key === 'Escape'){ if(!menu.hidden){ showMenu(false); bMore.focus(); } else if(sel){ sel = null; show(); } return; }
      if(sel && (e.key === 'Delete' || e.key === 'Backspace')){ e.preventDefault(); selBtns.del.click(); return; }
      if(e.key === ' ' && e.target === page){ e.preventDefault(); if(!spaceDown){ spaceDown = true; cursor(); } }
    });
    pane.addEventListener('keyup', function(e){ if(e.key === ' ' && spaceDown){ spaceDown = false; cursor(); } });

    /* ---------- the split ---------- */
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
      function lift(){ grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', lift); grip.removeEventListener('pointercancel', lift);
        wrap.classList.remove('p-scr-dragging'); store(SPLIT, split); size(); }
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', lift); grip.addEventListener('pointercancel', lift);
    });
    grip.addEventListener('keydown', function(e){
      var side = wrap.clientWidth >= wrap.clientHeight, d = 0;
      if(e.key === (side ? 'ArrowLeft' : 'ArrowUp')){ d = 5; } else if(e.key === (side ? 'ArrowRight' : 'ArrowDown')){ d = -5; } else{ return; }
      e.preventDefault(); setSplit(split + d); store(SPLIT, split); size();
    });

    /* once the workbook is closed, stop watching the page */
    /* a fold resizes the page every frame for half a second: size once it settles */
    var foldT = 0;
    function sizeLater(){ clearTimeout(foldT); foldT = setTimeout(function(){ if(open){ size(); } }, 120); }
    var ro = window.ResizeObserver ? new ResizeObserver(sizeLater) : null;
    if(ro){ ro.observe(page); } else{ window.addEventListener('resize', sizeLater); }
    /* a theme switch repaints the ink in the new colors */
    var mo = new MutationObserver(function(){
      if(!document.contains(pane)){ mo.disconnect(); if(ro){ ro.disconnect(); } return; }
      if(open){ refresh(); }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    setTool(prefs.tool); buttons();
    if(solo){ open = true; wrap.classList.add('p-scr-open', 'p-scr-solo'); shell.classList.add('p-scr-live'); requestAnimationFrame(size); }
    return {
      on: function(){ return open; },
      toggle: function(){
        open = !open;
        wrap.classList.toggle('p-scr-open', open);
        shell.classList.toggle('p-scr-live', open);
        store(KEEP + 'open', open);
        if(open){ size(); } else{ showMenu(false); if(saveT){ keepNow(); } }
        return open;
      }
    };
  }
  /* Whether he had scratch paper open last time, so the next workbook opens the same way */
  /* Scratch paper on its own, filling root (the Scratch paper row in the phone's Study). Kept under its own key, like a workbook's. */
  function sheet(root, key, extra){
    var none = el('div', 'p-frame'); root.appendChild(none);
    return mount(root, none, key || 'sheet', true, extra);
  }
  window.Scratch = { mount: mount, sheet: sheet, wanted: function(){ return load(KEEP + 'open', false) === true; } };
})();
