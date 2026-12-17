/* Notes: the page you write on (the panel's Notes tab, Amil's GoodNotes replacement, Dec 13 2026).
   He asked for it to feel less clunky than the scratch pad in a web page: no random zooming, and the pencil
   must never select or highlight parts of the page. So the writing area is one canvas this file draws itself:
   - the browser does no scrolling, zooming, selecting, magnifying or Scribble on it (touch-action:none, no text
     selection, no long-press menu, its touch events are taken, Safari's pinch gestures are stopped while it is
     open); this file does its own scrolling and zoom;
   - zoom only starts once two fingers have spread or closed by more than 8%, so a two-finger scroll never zooms;
   - once a pencil is used on this device, fingers only move the page (palm rejection), unless he sets fingers to draw.
   Pages sit side by side like GoodNotes with sideways scrolling: a page opens filling the screen's width, a swipe
   right to left turns to the next one, and pulling past the last page adds a page. Coordinates are PDF points
   (a letter page is 612 by 792).
   Tools: pen (pencil pressure), highlighter (under the ink), eraser (part of a line or whole lines), lasso (move,
   resize, recolor, copy, duplicate, delete), text boxes (searchable), and shapes: hold still at the end of a line
   and it snaps to a clean line, circle, triangle or box.
   Fingers: two-finger tap undoes, three-finger tap redoes, pinch zooms, two fingers scroll and turn pages (one
   finger too, once fingers only move the page).
   Mouse and keyboard: wheel scrolls, Ctrl or a trackpad pinch zooms, Ctrl+Z / Ctrl+Shift+Z, Delete, Escape.
   NotesInk.create(host, toolbar, options) answers the editor. NotesInk.paint() draws one page anywhere
   (thumbnails, pictures). Shape recognition is the scratch pad's (panel-scratch.js), in page points. */
(function(){
  'use strict';
  var INK = [['#1b1d21', 'Black'], ['#1d5fd1', 'Blue'], ['#d1342b', 'Red'], ['#11823b', 'Green'], ['#7b3fc4', 'Purple']];
  var HLC = [['#ffe14d', 'Yellow'], ['#7ef0a0', 'Green'], ['#8ec5ff', 'Blue'], ['#ff9ccf', 'Pink']];
  var PAPER = { white: '#ffffff', cream: '#fbf6e9', gray: '#e8eaed', dark: '#1e2124', black: '#000000' };
  /* dark and black paper: black ink shows as light ink, and the ruling is light */
  function darkPaper(color){ return color === 'dark' || color === 'black'; }
  var PEN_W = [0.9, 1.5, 2.6], HL_W = [8, 13, 20], ER_R = [8, 16, 30], TXT = [12, 16, 22];
  var SIZE_NAMES = ['Fine', 'Medium', 'Bold'];
  var GAP = 20, MAXPX = 4.5e6, HIST = 200, NS = 'http://www.w3.org/2000/svg';
  var ICON = {
    pen: 'M4 20l1.2-4.6L15.6 5a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z M13.8 6.8l3.4 3.4',
    hl: 'M4 20h6 M8.5 15.5l-2 2 2.5 1 1.5-1.5 M8.5 15.5l3.5 3.5 M8.5 15.5l8-8 3.5 3.5-8 8',
    erase: 'M9 20h11 M3.8 14.6l9.4-9.4a1.5 1.5 0 0 1 2.1 0l4.2 4.2a1.5 1.5 0 0 1 0 2.1L11.6 19.4a2 2 0 0 1-2.8 0z M8.4 10l6.3 6.3',
    lasso: 'M12 4c4.6 0 8 2.3 8 5.2s-3.4 5.2-8 5.2-8-2.3-8-5.2S7.4 4 12 4z M7.4 13.4c-1.3 1.6-.9 3.6 1 3.9s1.9 2.3.4 3.7',
    text: 'M5 6V4h14v2 M12 4v16 M9 20h6',
    undo: 'M8.5 5L4 9.5 8.5 14 M4 9.5h10.5a5.5 5.5 0 0 1 0 11H12',
    redo: 'M15.5 5L20 9.5 15.5 14 M20 9.5H9.5a5.5 5.5 0 0 0 0 11H12',
    hand: 'M8 13V6.5a1.5 1.5 0 0 1 3 0V12 M11 11V4.5a1.5 1.5 0 0 1 3 0V12 M14 11.5V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 7-6.5 7S5 18 4.5 15.5L3.6 12a1.4 1.4 0 0 1 2.6-1L8 13',
    shape: 'M4 20L12 5l8 15z'
  };

  /* ---------- small helpers ---------- */
  function el(tag, cls, text){ var e = document.createElement(tag); if(cls){ e.className = cls; } if(text){ e.textContent = text; } return e; }
  function icon(name){
    var s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    p.setAttribute('d', ICON[name]); s.appendChild(p); return s;
  }
  function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
  function now(){ return Date.now(); }
  function hexOk(c){ return /^#[0-9a-f]{6}$/i.test(c) ? c : '#1b1d21'; }

  /* ---------- geometry (page points) ---------- */
  var boxes = new WeakMap(), paths = new WeakMap();
  function bboxOf(s){
    var b = boxes.get(s); if(b){ return b; }
    var p = s.p, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, hw = s.w;
    for(var i = 0; i < p.length; i += 2){ if(p[i] < x0){ x0 = p[i]; } if(p[i] > x1){ x1 = p[i]; } if(p[i + 1] < y0){ y0 = p[i + 1]; } if(p[i + 1] > y1){ y1 = p[i + 1]; } }
    b = [x0 - hw, y0 - hw, x1 + hw, y1 + hw]; boxes.set(s, b); return b;
  }
  function textBox(t){ return [t.x, t.y, t.x + t.w, t.y + (t.hgt || t.s * 1.35)]; }
  function segDist2(px, py, ax, ay, bx, by){
    var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var ex = ax + t * dx - px, ey = ay + t * dy - py; return ex * ex + ey * ey;
  }
  function hits(s, x, y, r){
    var b = bboxOf(s);
    if(x < b[0] - r || x > b[2] + r || y < b[1] - r || y > b[3] + r){ return false; }
    var p = s.p, rr = (r + s.w / 2) * (r + s.w / 2);
    if(p.length === 2){ var dx = p[0] - x, dy = p[1] - y; return dx * dx + dy * dy <= rr; }
    for(var i = 2; i < p.length; i += 2){ if(segDist2(x, y, p[i - 2], p[i - 1], p[i], p[i + 1]) <= rr){ return true; } }
    return false;
  }
  function densify(p, f, step){
    var op = [p[0], p[1]], of = f ? [f[0]] : null;
    for(var i = 2; i < p.length; i += 2){
      var ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], k = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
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
  function snapAngle(ax, ay, bx, by){
    var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), q = Math.PI / 2;
    var near = Math.round(ang / q) * q;
    if(Math.abs(ang - near) < 7 * Math.PI / 180){ return [ax + Math.cos(near) * len, ay + Math.sin(near) * len]; }
    return [bx, by];
  }
  /* a held stroke: a line, a circle or oval, a triangle, a box or four-sided shape, or nothing (panel-scratch.js) */
  function recognize(p, z){
    var pts = [], i;
    if(p.length / 2 < 5){ return null; }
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
    if(sh.kind === 'line'){ return [sh.a[0], sh.a[1], sh.b[0], sh.b[1]]; }
    if(sh.kind === 'circle' || sh.kind === 'oval'){
      var per = Math.PI * (sh.rx + sh.ry), m = Math.max(48, Math.min(360, Math.ceil(per / step)));
      for(i = 0; i <= m; i++){ var t = i / m * Math.PI * 2 - Math.PI / 2; out.push(sh.cx + Math.cos(t) * sh.rx, sh.cy + Math.sin(t) * sh.ry); }
      return out;
    }
    sh.v.forEach(function(c){ out.push(c[0], c[1]); });
    out.push(sh.v[0][0], sh.v[0][1]);
    return out;
  }

  /* ---------- drawing a line ---------- */
  function widthAt(s, i){ return s.w * (s.f ? 0.45 + 1.1 * clamp(s.f[i], 0, 1) : 1); }
  /* A pen line is filled as its outline, so a pencil's pressure shows. The outline is built once into
     anything with moveTo, lineTo, quadraticCurveTo, arc and closePath: a Path2D for the screen, an SVG path for a PDF. */
  function trace(s, b){
    var p = s.p, n = p.length / 2, i;
    if(s.t === 'h'){
      b.moveTo(p[0], p[1]);
      for(i = 2; i < p.length - 2; i += 2){ b.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); }
      b.lineTo(p[p.length - 2], p[p.length - 1]);
      if(n === 1){ b.lineTo(p[0] + 0.01, p[1]); }
      return;
    }
    if(n === 1 || (n === 2 && p[0] === p[2] && p[1] === p[3])){ var r0 = widthAt(s, 0) / 2; b.moveTo(p[0] + r0, p[1]); b.arc(p[0], p[1], r0, 0, Math.PI * 2, false); b.closePath(); return; }
    var L = [], R = [], A = [], rr = [];
    for(i = 0; i < n; i++){
      var a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), tx = p[c * 2] - p[a * 2], ty = p[c * 2 + 1] - p[a * 2 + 1], d = Math.hypot(tx, ty) || 1;
      var nx = -ty / d, ny = tx / d, r = widthAt(s, i) / 2;
      L.push(p[i * 2] + nx * r, p[i * 2 + 1] + ny * r); R.push(p[i * 2] - nx * r, p[i * 2 + 1] - ny * r); A.push(Math.atan2(ny, nx)); rr.push(r);
    }
    b.moveTo(L[0], L[1]);
    for(i = 1; i < n - 1; i++){ b.quadraticCurveTo(L[i * 2], L[i * 2 + 1], (L[i * 2] + L[i * 2 + 2]) / 2, (L[i * 2 + 1] + L[i * 2 + 3]) / 2); }
    b.lineTo(L[n * 2 - 2], L[n * 2 - 1]);
    b.arc(p[n * 2 - 2], p[n * 2 - 1], rr[n - 1], A[n - 1], A[n - 1] - Math.PI, true);
    for(i = n - 2; i > 0; i--){ b.quadraticCurveTo(R[i * 2], R[i * 2 + 1], (R[i * 2] + R[i * 2 - 2]) / 2, (R[i * 2 + 1] + R[i * 2 - 1]) / 2); }
    b.lineTo(R[0], R[1]);
    b.arc(p[0], p[1], rr[0], A[0] + Math.PI, A[0], true);
    b.closePath();
  }
  function outline(s){
    var have = paths.get(s); if(have){ return have; }
    var path = new Path2D(); trace(s, path); paths.set(s, path); return path;
  }
  /* The same outline as SVG path text (y down, page points), for the PDF export */
  function svgPath(s){
    var out = [], x = 0, y = 0, f = function(v){ return Math.round(v * 100) / 100; };
    var b = {
      moveTo: function(a, c){ out.push('M' + f(a) + ' ' + f(c)); x = a; y = c; },
      lineTo: function(a, c){ out.push('L' + f(a) + ' ' + f(c)); x = a; y = c; },
      quadraticCurveTo: function(a, c, d, e){ out.push('Q' + f(a) + ' ' + f(c) + ' ' + f(d) + ' ' + f(e)); x = d; y = e; },
      closePath: function(){ out.push('Z'); },
      arc: function(cx, cy, r, a0, a1, ccw){
        var sweep = a1 - a0;
        if(!ccw && sweep < 0){ sweep += Math.PI * 2; } if(ccw && sweep > 0){ sweep -= Math.PI * 2; }
        if(Math.abs(sweep) >= Math.PI * 2 - 1e-9){ sweep = ccw ? -Math.PI * 2 : Math.PI * 2; }
        var sx = cx + Math.cos(a0) * r, sy = cy + Math.sin(a0) * r;
        out.push((out.length ? 'L' : 'M') + f(sx) + ' ' + f(sy));
        var parts = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
        for(var k = 1; k <= parts; k++){
          var t = a0 + sweep * k / parts, ex = cx + Math.cos(t) * r, ey = cy + Math.sin(t) * r;
          out.push('A' + f(r) + ' ' + f(r) + ' 0 0 ' + (sweep > 0 ? 1 : 0) + ' ' + f(ex) + ' ' + f(ey));
          x = ex; y = ey;
        }
      }
    };
    trace(s, b);
    return out.join('');
  }
  function inkColor(c, paper){ return darkPaper(paper) && c === '#1b1d21' ? '#eceef0' : hexOk(c); }
  function drawStroke(ctx, s, paper){
    if(s.t === 'h'){
      ctx.save(); ctx.globalAlpha = 0.42; ctx.strokeStyle = hexOk(s.c); ctx.lineWidth = s.w; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
      ctx.stroke(outline(s)); ctx.restore();
    } else { ctx.fillStyle = inkColor(s.c, paper); ctx.fill(outline(s)); }
  }
  function font(t){ return t.s + 'px -apple-system, system-ui, "Segoe UI", Helvetica, Arial, sans-serif'; }
  function wrapText(ctx, t){
    ctx.font = font(t);
    var lines = [];
    String(t.v).split('\n').forEach(function(par){
      var words = par.split(/(\s+)/), line = '';
      words.forEach(function(w){
        var test = line + w;
        if(line && ctx.measureText(test).width > t.w){ lines.push(line.replace(/\s+$/, '')); line = w.replace(/^\s+/, ''); } else { line = test; }
      });
      lines.push(line);
    });
    return lines;
  }
  function drawText(ctx, t, paper){
    var lines = wrapText(ctx, t), lh = t.s * 1.3;
    ctx.fillStyle = inkColor(t.c, paper); ctx.textBaseline = 'top';
    lines.forEach(function(l, i){ ctx.fillText(l, t.x, t.y + i * lh + t.s * 0.08); });
    t.hgt = Math.max(lh, lines.length * lh);
  }
  /* the paper: ruling in page points, so it prints at its real size */
  function drawPaper(ctx, m){
    var w = m.w, h = m.h, kind = m.paper || 'blank', dark = darkPaper(m.color);
    ctx.fillStyle = PAPER[m.color] || PAPER.white; ctx.fillRect(0, 0, w, h);
    if(kind === 'blank'){ return; }
    var line = dark ? (m.color === 'black' ? 'rgba(236,238,240,.3)' : 'rgba(236,238,240,.22)') : 'rgba(80,120,170,.32)', red = dark ? 'rgba(255,140,120,.35)' : 'rgba(210,70,60,.38)', y, x;
    ctx.lineWidth = 0.6; ctx.strokeStyle = line; ctx.fillStyle = line;
    var top = 72;
    if(kind === 'lined' || kind === 'narrow' || kind === 'cornell'){
      var step = kind === 'narrow' ? 18 : 24.5, bottom = kind === 'cornell' ? h - 144 : h - 36;
      ctx.beginPath();
      for(y = top; y <= bottom; y += step){ ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      ctx.strokeStyle = red; ctx.beginPath();
      var margin = kind === 'cornell' ? 180 : 72;
      ctx.moveTo(margin, 0); ctx.lineTo(margin, kind === 'cornell' ? h - 144 : h);
      if(kind === 'cornell'){ ctx.moveTo(0, h - 144); ctx.lineTo(w, h - 144); }
      ctx.stroke();
    } else if(kind === 'grid'){
      ctx.beginPath();
      for(x = 14.17; x < w; x += 14.17){ ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for(y = 14.17; y < h; y += 14.17){ ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
    } else if(kind === 'dots'){
      for(y = 14.17; y < h; y += 14.17){ for(x = 14.17; x < w; x += 14.17){ ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4); } }
    } else if(kind === 'music'){
      ctx.beginPath();
      for(y = 72; y + 28 < h - 36; y += 64){ for(var k = 0; k < 5; k++){ ctx.moveTo(36, y + k * 7); ctx.lineTo(w - 36, y + k * 7); } }
      ctx.stroke();
    }
  }
  /* One page, anywhere: ctx is already scaled so one page point is one unit. */
  function paint(ctx, m, d, opts){
    opts = opts || {};
    drawPaper(ctx, m);
    if(opts.bg){ ctx.drawImage(opts.bg, 0, 0, m.w, m.h); }
    if(opts.ink === false || !d){ return; }
    var paper = m.color;
    d.s.forEach(function(s){ if(s.t === 'h'){ drawStroke(ctx, s, paper); } });
    d.s.forEach(function(s){ if(s.t !== 'h'){ drawStroke(ctx, s, paper); } });
    d.t.forEach(function(t){ drawText(ctx, t, paper); });
  }
  function canvas(w, h){ var c = el('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  /* =====================================================================
     The editor
     ===================================================================== */
  function create(host, bar, o){
    var prefs = Object.assign({ tool: 'pen', pen: 0, hl: 0, ps: 1, hs: 1, es: 1, ts: 1, er: 'part', fingers: 'auto', snap: true, penSeen: false }, o.prefs || {});
    if(prefs.tool === 'lasso'){ prefs.tool = 'pen'; }
    function keepPrefs(){ if(o.keepPrefs){ o.keepPrefs(prefs); } }

    host.classList.add('nb-stage');
    host.tabIndex = 0;
    host.setAttribute('role', 'application');
    host.setAttribute('aria-label', 'Notebook pages. Write with a pencil, a finger or the mouse. Two-finger tap undoes, three-finger tap redoes, pinch zooms, swipe sideways to turn pages.');
    var base = el('canvas', 'nb-base'), live = el('canvas', 'nb-live'), over = el('div', 'nb-over'), selbar = el('div', 'nb-selbar');
    selbar.hidden = true;
    host.appendChild(base); host.appendChild(live); host.appendChild(over); host.appendChild(selbar);
    var bctx = base.getContext('2d'), lctx = live.getContext('2d');

    /* ---------- layout and view ---------- */
    /* Pages sit side by side, like GoodNotes with sideways scrolling (Amil, Dec 14): a page opens filling the width
       of the screen, he scrolls down it and swipes right to left for the next page, and pulling past the last page
       adds one. Zoomed in past the fit, the page moves freely instead. He sees one page at a time: the next one
       shows only while the pages move sideways, and he can't zoom out past the page filling the width. --left and --right (the island strip on the
       unfolded Duo) are kept clear, so the page fills the width he can see. */
    var pages = [], lay = [], vw = 1, vh = 1, dpr = 1, view = { k: 1, x: 0, y: 0 }, maxW = 612, fit = 1, fitted = true;
    var padL = 0, padR = 0, over = 0, OVER_ADD = 0.18;
    /* across: the pages are moving sideways (a drag, a flick, a page sliding in). Only then does a neighbouring
       page show; the rest of the time he sees the one page he is on, and only that page takes the pencil. */
    var across = false;
    function layout(){
      var x = 0; maxW = 0;
      lay = pages.map(function(m){ var L = { m: m, x: x, y: 0 }; x += m.w + GAP; maxW = Math.max(maxW, m.w); return L; });
      lay.total = Math.max(0, x - GAP);
    }
    function setPages(list){ pages = list.slice(); layout(); clampView(); want(); }
    function insets(){
      var cs = getComputedStyle(host), rs = getComputedStyle(document.documentElement);
      function px(n){ var v = cs.getPropertyValue(n); return parseFloat(v && v.trim() ? v : rs.getPropertyValue(n)) || 0; }
      padL = px('--left'); padR = px('--right');
      if(padL + padR > vw * 0.4){ padL = padR = 0; }
    }
    function useW(){ return Math.max(1, vw - padL - padR); }
    function midX(){ return padL + useW() / 2; }
    function fitFor(m){ return clamp((useW() - 12) / (m ? m.w : maxW), 0.05, 8); }
    /* The canvas's sharpness, kept under INK_PX pixels a canvas. Unfolded, at 3x, two full-screen canvases were over
       20 million pixels; iOS stalls (and can blank a canvas) when that much is made again and again. */
    var INK_PX = 7e6;
    function inkScale(w, h){ return Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(INK_PX / Math.max(1, w * h))); }
    function size(){
      var keep = lay.length ? currentIndex() : 0, wy = -view.y / view.k;
      var r = host.getBoundingClientRect();
      vw = Math.max(1, r.width); vh = Math.max(1, r.height);
      dpr = inkScale(vw, vh);
      var pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
      /* a new size for a canvas throws its picture away and asks iOS for new memory, so only when it really changed */
      [base, live].forEach(function(c){
        if(c.width !== pw || c.height !== ph){ c.width = pw; c.height = ph; }
        c.style.width = vw + 'px'; c.style.height = vh + 'px';
      });
      insets();
      fit = fitFor(lay[keep] && lay[keep].m);
      /* the stage can be measured before it has its final size: while he hasn't zoomed, the page keeps filling it */
      /* turning the phone can make the fitted size bigger than his zoom: the page never gets smaller than the width */
      if(lay.length && (fitted || view.k < fit)){ fitted = true; view.k = fit; view.x = pageX(lay[keep]); view.y = -wy * view.k; }
      clampView(); want();
    }
    /* "this is able to zoom too far out": the smallest a page gets is filling the screen's width */
    function kMin(){ var L = lay[currentIndex()]; return fitFor(L && L.m); }
    function kMax(){ return Math.max(fit * 6, 3); }
    function paging(){ return view.k <= fit * 1.12; }
    function pageX(L, k){ return midX() - (L.x + L.m.w / 2) * (k || view.k); }
    function topY(L, k){ var ch = L.m.h * (k || view.k); return ch + 24 <= vh ? (vh - ch) / 2 : 12; }
    function xRange(){
      if(!lay.length){ return [midX(), midX()]; }
      var k = view.k, a = lay[0], z = lay[lay.length - 1];
      return [pageX(z) - Math.max(0, (z.m.w * k - useW()) / 2 + 8), pageX(a) + Math.max(0, (a.m.w * k - useW()) / 2 + 8)];
    }
    /* how far sideways the view may rest, zoomed in, while staying on one page */
    function pageRange(L){ var c = pageX(L), h = Math.max(0, (L.m.w * view.k - useW()) / 2 + 6); return [c - h, c + h]; }
    function clampY(){
      var L = lay[currentIndex()]; if(!L){ return; }
      var ch = L.m.h * view.k;
      view.y = ch + 24 <= vh ? (vh - ch) / 2 : clamp(view.y, vh - ch - 12, 12);
    }
    function clampView(){
      var r = xRange();
      view.x = clamp(view.x, r[0], r[1]); over = 0;
      clampY();
    }
    /* while a finger drags past either end the page follows at half speed; past the last page that is the pull that adds one */
    function rubberX(raw){
      var r = xRange(), cap = vw * 0.45;
      over = 0;
      if(raw < r[0]){ var d = Math.min((r[0] - raw) * 0.5, cap); over = d; return r[0] - d; }
      if(raw > r[1]){ return r[1] + Math.min((raw - r[1]) * 0.5, cap); }
      return raw;
    }
    function toWorld(sx, sy){ return [(sx - view.x) / view.k, (sy - view.y) / view.k]; }
    function anyPageAt(wx, wy, nearest){
      for(var i = 0; i < lay.length; i++){
        var L = lay[i];
        if(wx >= L.x - GAP / 2 && wx < L.x + L.m.w + GAP / 2 && (nearest || (wx >= L.x && wx <= L.x + L.m.w && wy >= L.y && wy <= L.y + L.m.h))){ return L; }
      }
      if(nearest && lay.length){ return wx < 0 ? lay[0] : lay[lay.length - 1]; }
      return null;
    }
    /* at rest only the page he is on is showing, so only that page takes the pencil */
    function pageAt(wx, wy, nearest){
      if(across){ return anyPageAt(wx, wy, nearest); }
      var L = lay[currentIndex()]; if(!L){ return null; }
      if(nearest){ return L; }
      return wx >= L.x && wx <= L.x + L.m.w && wy >= L.y && wy <= L.y + L.m.h ? L : null;
    }
    function layOf(pid){ for(var i = 0; i < lay.length; i++){ if(lay[i].m.id === pid){ return lay[i]; } } return null; }
    function local(L, wx, wy){ return [wx - L.x, wy - L.y]; }
    function visible(){
      var w0 = toWorld(0, 0), w1 = toWorld(vw, vh);
      return lay.filter(function(L){ return L.x + L.m.w >= w0[0] && L.x <= w1[0] && L.y + L.m.h >= w0[1] && L.y <= w1[1]; });
    }
    function currentIndex(){
      var wx = (midX() - view.x) / view.k, best = 0, bd = Infinity;
      for(var i = 0; i < lay.length; i++){ var d = Math.abs(lay[i].x + lay[i].m.w / 2 - wx); if(d < bd){ bd = d; best = i; } }
      return best;
    }
    var lastIndex = -1, lastCount = -1;
    function tellPage(){
      var i = currentIndex();
      if(i !== lastIndex || lay.length !== lastCount){ lastIndex = i; lastCount = lay.length; if(o.onPage){ o.onPage(i, pages.length); } }
    }
    /* straight to a page: fitted unless asked to keep the zoom, at its top */
    function goTo(i, keepZoom){
      if(!lay.length){ return; }
      i = clamp(i, 0, lay.length - 1);
      var L = lay[i];
      fit = fitFor(L.m);
      if(!keepZoom || fitted || view.k < fit){ view.k = fit; fitted = true; }
      view.x = pageX(L); view.y = topY(L);
      clampView(); want();
    }
    /* the same, sliding there; a page he only half swiped to slides back */
    function slideTo(i, toTop){
      if(!lay.length){ return; }
      stopInertia();
      i = clamp(i, 0, lay.length - 1);
      var L = lay[i], k0 = view.k, x0 = view.x, y0 = view.y, t0 = now(), ms = 260;
      fit = fitFor(L.m);
      var k1 = fitted ? fit : Math.max(k0, fit), x1 = pageX(L, k1), y1 = toTop ? topY(L, k1) : y0;
      moving = true; if(Math.abs(x1 - x0) > 1){ across = true; }
      function step(){
        var f = Math.min(1, (now() - t0) / ms), e = 1 - Math.pow(1 - f, 3);
        view.k = k0 + (k1 - k0) * e; view.x = x0 + (x1 - x0) * e; view.y = y0 + (y1 - y0) * e;
        over = 0; clampY(); placeText(); want();
        if(f < 1){ inertia = requestAnimationFrame(step); } else { inertia = 0; clampView(); settle(); }
      }
      inertia = requestAnimationFrame(step);
    }
    /* where a swipe ends up: a quick flick or a drag past a third of the screen turns the page */
    function finishSwipe(start, dx, vx){
      var last = lay.length - 1;
      if(start === last && over >= vw * OVER_ADD && o.addPage){ over = 0; want(); o.addPage(); return; }
      var dir = 0;
      if(Math.abs(vx) > 0.3){ dir = vx < 0 ? 1 : -1; }
      else if(Math.abs(dx) > useW() * 0.3){ dir = dx < 0 ? 1 : -1; }
      var to = clamp(start + dir, 0, last);
      slideTo(to, to !== start);
    }

    /* ---------- page data and pictures of pages ---------- */
    var caches = {}, bgs = {}, asked = {}, building = 0, moving = false, settleT = 0;
    function data(pid){ return o.peek(pid); }
    function need(pid){
      if(data(pid) || asked['d' + pid]){ return; }
      asked['d' + pid] = true;
      o.load(pid).then(function(){ delete asked['d' + pid]; drop(pid); want(); }, function(){ delete asked['d' + pid]; });
    }
    function bgFor(L){
      if(L.m.pdf == null || !o.background){ return null; }
      var have = bgs[L.m.id], px = Math.min(L.m.w * view.k * dpr, Math.sqrt(MAXPX * L.m.w / L.m.h));
      if((!have || have.px < px * 0.8) && !asked['b' + L.m.id] && !moving){
        asked['b' + L.m.id] = true;
        Promise.resolve(o.background(L.m, Math.ceil(px * 1.1))).then(function(img){
          delete asked['b' + L.m.id];
          if(img){ if(have && have.img.close){ try{ have.img.close(); }catch(e){} } bgs[L.m.id] = { img: img, px: img.width }; drop(L.m.id); want(); }
        }, function(){ delete asked['b' + L.m.id]; });
      }
      return have ? have.img : null;
    }
    function scaleFor(m){ return Math.min(view.k * dpr, Math.sqrt(MAXPX / (m.w * m.h))); }
    function sharp(m){ return view.k * dpr > scaleFor(m) * 1.15; }
    function drop(pid){ var c = caches[pid]; if(c){ c.cv.width = 0; delete caches[pid]; } }
    function build(L){
      var m = L.m, s = scaleFor(m), d = data(m.id), cv = canvas(m.w * s, m.h * s), ctx = cv.getContext('2d'), ink = !sharp(m);
      ctx.scale(cv.width / m.w, cv.height / m.h);
      paint(ctx, m, d, { bg: bgFor(L), ink: ink && !!d });
      caches[m.id] = { cv: cv, s: s, ink: ink && !!d, hasData: !!d, bg: !!bgs[m.id] };
      return caches[m.id];
    }
    function trim(keep){
      var ids = {}; keep.forEach(function(L){ ids[L.m.id] = true; });
      Object.keys(caches).forEach(function(pid){ if(!ids[pid]){ drop(pid); } });
      var bgIds = Object.keys(bgs);
      if(bgIds.length > 10){ bgIds.forEach(function(pid){ if(!ids[pid]){ var b = bgs[pid]; if(b.img.close){ try{ b.img.close(); }catch(e){} } else { b.img.width = 0; } delete bgs[pid]; } }); }
    }

    /* ---------- drawing the screen ---------- */
    var frame = 0, desk = '#2a2d2f', edge = 'rgba(0,0,0,.25)';
    function colors(){
      var cs = getComputedStyle(host);
      desk = cs.getPropertyValue('--nb-desk').trim() || desk;
      edge = cs.getPropertyValue('--nb-edge').trim() || edge;
    }
    function want(){ if(!frame){ frame = requestAnimationFrame(draw); } }
    function draw(){
      frame = 0;
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.fillStyle = desk; bctx.fillRect(0, 0, vw, vh);
      var vis = visible(), built = 0, near = [];
      /* one page at a time: a neighbour shows only while the pages are moving sideways */
      if(!across){ var on = lay[currentIndex()]; vis = vis.filter(function(L){ return L === on; }); }
      lay.forEach(function(L, i){ if(vis.indexOf(L) >= 0 || (vis.length && Math.abs(i - lay.indexOf(vis[0])) <= 1) || (vis.length && Math.abs(i - lay.indexOf(vis[vis.length - 1])) <= 1)){ near.push(L); } });
      vis.forEach(function(L){
        var m = L.m, d = data(m.id), sx = view.x + L.x * view.k, sy = view.y + L.y * view.k, w = m.w * view.k, h = m.h * view.k;
        need(m.id);
        var c = caches[m.id], s = scaleFor(m);
        var stale = !c || (!moving && (Math.abs(c.s - s) / s > 0.08 || c.ink !== (!sharp(m) && !!d) || c.hasData !== !!d || (!c.bg && bgs[m.id])));
        if(stale && built < 2 && !(moving && c)){ c = build(L); built++; }
        else if(stale){ want(); }
        bctx.fillStyle = edge; bctx.fillRect(sx + 1, sy + 2, w, h);
        if(c){ bctx.drawImage(c.cv, sx, sy, w, h); }
        else { bctx.fillStyle = PAPER[m.color] || '#fff'; bctx.fillRect(sx, sy, w, h); }
        if(c && !c.ink && d && !moving){
          /* close up, the lines are drawn straight from the points so they stay sharp */
          bctx.save(); bctx.beginPath(); bctx.rect(sx, sy, w, h); bctx.clip();
          bctx.translate(sx, sy); bctx.scale(view.k, view.k);
          var w0 = toWorld(0, 0), w1 = toWorld(vw, vh), x0 = w0[0] - L.x, y0 = w0[1] - L.y, x1 = w1[0] - L.x, y1 = w1[1] - L.y;
          var near2 = function(b){ return b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1; };
          d.s.forEach(function(st){ if(st.t === 'h' && near2(bboxOf(st))){ drawStroke(bctx, st, m.color); } });
          d.s.forEach(function(st){ if(st.t !== 'h' && near2(bboxOf(st))){ drawStroke(bctx, st, m.color); } });
          d.t.forEach(function(t){ drawText(bctx, t, m.color); });
          bctx.restore();
        } else if(c && !c.ink && d && moving){ want(); }
      });
      if(!moving){ trim(near); near.forEach(function(L){ need(L.m.id); }); }
      drawLive();
      tellPage();
    }
    function settle(){
      clearTimeout(settleT);
      settleT = setTimeout(function(){ moving = false; if(mode !== 'pan' && mode !== 'gesture'){ across = false; } want(); }, 140);
    }
    /* zoomed in, a drag can stop between two pages: the view eases back onto the page in the middle of the screen */
    function keepOnPage(){
      var L = lay[currentIndex()]; if(!L){ settle(); return; }
      var r = pageRange(L), x0 = view.x, x1 = clamp(x0, r[0], r[1]), t0 = now(), ms = 220;
      if(Math.abs(x1 - x0) < 0.5){ settle(); return; }
      stopInertia(); moving = true; across = true;
      function step(){
        var f = Math.min(1, (now() - t0) / ms), e = 1 - Math.pow(1 - f, 3);
        view.x = x0 + (x1 - x0) * e; clampY(); placeText(); want();
        if(f < 1){ inertia = requestAnimationFrame(step); } else { inertia = 0; settle(); }
      }
      inertia = requestAnimationFrame(step);
    }

    /* ---------- the overlay: the line being drawn, the lasso, the selection ---------- */
    var cur = null, lassoPts = null, sel = null, eraserAt = null;
    function toScreen(L, x, y){ return [view.x + (L.x + x) * view.k, view.y + (L.y + y) * view.k]; }
    function drawLive(){
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lctx.clearRect(0, 0, vw, vh);
      if(cur && cur.s.p.length){
        var L = layOf(cur.pid);
        if(L){
          lctx.save(); lctx.translate(view.x + L.x * view.k, view.y + L.y * view.k); lctx.scale(view.k, view.k);
          paths.delete(cur.s); drawStroke(lctx, cur.s, L.m.color); lctx.restore();
        }
      }
      if(lassoPts && lassoPts.p.length > 2){
        var LL = layOf(lassoPts.pid);
        lctx.save(); lctx.setLineDash([5, 5]); lctx.lineWidth = 1.5; lctx.strokeStyle = '#2f7de1';
        lctx.beginPath();
        for(var i = 0; i < lassoPts.p.length; i += 2){ var q = toScreen(LL, lassoPts.p[i], lassoPts.p[i + 1]); if(i){ lctx.lineTo(q[0], q[1]); } else { lctx.moveTo(q[0], q[1]); } }
        lctx.closePath(); lctx.stroke(); lctx.restore();
      }
      if(sel){
        var SL = layOf(sel.pid);
        if(SL){
          lctx.save(); lctx.translate(view.x + SL.x * view.k, view.y + SL.y * view.k); lctx.scale(view.k, view.k);
          lctx.translate(sel.dx, sel.dy);
          if(sel.sc !== 1){ lctx.translate(sel.box[0], sel.box[1]); lctx.scale(sel.sc, sel.sc); lctx.translate(-sel.box[0], -sel.box[1]); }
          if(sel.lifted){
            sel.items.forEach(function(it){ if(it.p && it.t === 'h'){ drawStroke(lctx, it, SL.m.color); } });
            sel.items.forEach(function(it){ if(it.p && it.t !== 'h'){ drawStroke(lctx, it, SL.m.color); } else if(!it.p){ drawText(lctx, it, SL.m.color); } });
          }
          lctx.restore();
          var b = selScreen();
          lctx.save(); lctx.setLineDash([6, 4]); lctx.strokeStyle = '#2f7de1'; lctx.lineWidth = 1.5;
          lctx.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
          lctx.setLineDash([]); lctx.fillStyle = '#2f7de1';
          lctx.beginPath(); lctx.arc(b[2], b[3], 8, 0, Math.PI * 2); lctx.fill();
          lctx.restore();
          placeSelbar(b);
        }
      }
      if(over > 4 && lay.length && o.addPage){
        /* pulling past the last page: the new page waits there, and letting go once it shows green adds it */
        var Z = lay[lay.length - 1], gx = view.x + (Z.x + Z.m.w + GAP) * view.k, gw = Z.m.w * view.k, gh = Z.m.h * view.k;
        var ready = over >= vw * OVER_ADD, light = document.documentElement.getAttribute('data-theme') === 'light';
        var ink2 = ready ? '#2fd968' : light ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.5)';
        lctx.save(); lctx.setLineDash([8, 6]); lctx.lineWidth = 2; lctx.strokeStyle = ink2;
        lctx.strokeRect(gx, view.y, gw, gh);
        var tx = (Math.max(gx, 0) + Math.min(gx + gw, vw - padR)) / 2;
        lctx.setLineDash([]); lctx.fillStyle = ink2; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
        lctx.font = '600 28px -apple-system, system-ui, sans-serif'; lctx.fillText('+', tx, vh / 2 - 20);
        lctx.font = '600 14px -apple-system, system-ui, sans-serif'; lctx.fillText(ready ? 'Let go to add a page' : 'Pull to add a page', tx, vh / 2 + 10);
        lctx.restore();
      }
      if(eraserAt){
        lctx.save(); lctx.strokeStyle = 'rgba(120,120,120,.9)'; lctx.lineWidth = 1;
        lctx.beginPath(); lctx.arc(eraserAt[0], eraserAt[1], ER_R[prefs.es], 0, Math.PI * 2); lctx.stroke(); lctx.restore();
      }
    }

    /* ---------- changes, undo and redo ---------- */
    var undos = [], redos = [];
    function snap(pid){
      var d = data(pid); if(!d){ return; }
      undos.push({ pid: pid, s: d.s.slice(), t: d.t.slice() });
      if(undos.length > HIST){ undos.shift(); }
      redos = [];
      buttons();
    }
    function touched(pid, rebuild){
      if(rebuild !== false){ drop(pid); }
      o.changed(pid);
      want();
    }
    function swap(from, to){
      var u = from.pop(); if(!u){ return; }
      var d = data(u.pid); if(!d){ return; }
      to.push({ pid: u.pid, s: d.s.slice(), t: d.t.slice() });
      d.s = u.s; d.t = u.t;
      dropSel();
      touched(u.pid);
      var L = layOf(u.pid);
      if(L){ var sx = view.x + L.x * view.k, sy = view.y + L.y * view.k, w = L.m.w * view.k, h = L.m.h * view.k; if(sx > vw || sx + w < 0 || sy > vh || sy + h < 0){ goTo(lay.indexOf(L), true); } }
      buttons();
    }
    function undo(){ commitText(); swap(undos, redos); }
    function redo(){ commitText(); swap(redos, undos); }

    /* ---------- the toolbar ---------- */
    var tbtn = {}, colorRow = el('div', 'nb-colors'), sizeRow = el('div', 'nb-sizes'), ub, rb, fb, sb, wb;
    function tool(name, label){
      var b = el('button', 'nb-tool'); b.type = 'button'; b.appendChild(icon(name)); b.setAttribute('aria-label', label); b.title = label;
      b.addEventListener('click', function(){ commitText(); setTool(name); });
      bar.appendChild(b); tbtn[name] = b; return b;
    }
    function plain(name, label, fn){
      var b = el('button', 'nb-tool'); b.type = 'button'; b.appendChild(icon(name)); b.setAttribute('aria-label', label); b.title = label;
      b.addEventListener('click', fn); bar.appendChild(b); return b;
    }
    tool('pen', 'Pen'); tool('hl', 'Highlighter'); tool('erase', 'Eraser'); tool('lasso', 'Lasso: circle lines to move them'); tool('text', 'Text box');
    bar.appendChild(el('span', 'nb-sep'));
    bar.appendChild(colorRow); bar.appendChild(sizeRow);
    bar.appendChild(el('span', 'nb-sep'));
    sb = plain('shape', 'Snap shapes when you hold still', function(){ prefs.snap = !prefs.snap; keepPrefs(); buttons(); say(prefs.snap ? 'Hold still at the end of a line to snap it to a shape' : 'Shapes stay as drawn'); });
    fb = plain('hand', 'Fingers draw or only move the page', function(){
      prefs.fingers = prefs.fingers === 'draw' ? 'move' : prefs.fingers === 'move' ? 'auto' : 'draw';
      keepPrefs(); buttons();
      say(prefs.fingers === 'draw' ? 'Fingers draw. Two fingers still scroll.' : prefs.fingers === 'move' ? 'Fingers only move the page' : 'Fingers draw until a pencil is used, then only move the page');
    });
    ub = plain('undo', 'Undo', undo); rb = plain('redo', 'Redo', redo);
    function setTool(name){
      if(name !== 'lasso'){ dropSel(); }
      prefs.tool = name; if(name !== 'lasso'){ keepPrefs(); }
      buttons(); want();
    }
    function swatch(color, label, on, fn){
      var b = el('button', 'nb-swatch'); b.type = 'button'; b.style.setProperty('--sw', color); b.setAttribute('aria-label', label); b.title = label;
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.addEventListener('click', fn); colorRow.appendChild(b);
    }
    function dot(i, on, fn, label){
      var b = el('button', 'nb-size'); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label;
      b.style.setProperty('--dot', (5 + i * 4) + 'px'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.addEventListener('click', fn); sizeRow.appendChild(b);
    }
    function buttons(){
      Object.keys(tbtn).forEach(function(k){ tbtn[k].setAttribute('aria-pressed', prefs.tool === k ? 'true' : 'false'); });
      colorRow.textContent = ''; sizeRow.textContent = '';
      var t = prefs.tool;
      if(t === 'pen' || t === 'text' || t === 'lasso'){
        INK.forEach(function(c, i){ swatch(c[0], c[1], prefs.pen === i && t !== 'lasso', function(){
          prefs.pen = i; keepPrefs();
          if(sel){ recolor(c[0]); }
          if(textEd){ textEd.t.c = c[0]; textEd.box.style.color = c[0]; }
          buttons();
        }); });
      } else if(t === 'hl'){
        HLC.forEach(function(c, i){ swatch(c[0], c[1], prefs.hl === i, function(){ prefs.hl = i; keepPrefs(); buttons(); }); });
      }
      var key = t === 'pen' ? 'ps' : t === 'hl' ? 'hs' : t === 'erase' ? 'es' : t === 'text' ? 'ts' : null;
      if(key){ [0, 1, 2].forEach(function(i){ dot(i, prefs[key] === i, function(){ prefs[key] = i; keepPrefs(); buttons(); }, SIZE_NAMES[i]); }); }
      if(t === 'erase'){
        var w = el('button', 'nb-chip', prefs.er === 'whole' ? 'Whole lines' : 'Part of a line'); w.type = 'button';
        w.addEventListener('click', function(){ prefs.er = prefs.er === 'whole' ? 'part' : 'whole'; keepPrefs(); buttons(); });
        sizeRow.appendChild(w);
      }
      if(t === 'lasso' && clip){
        var pb = el('button', 'nb-chip', 'Paste'); pb.type = 'button'; pb.addEventListener('click', paste); sizeRow.appendChild(pb);
      }
      sb.setAttribute('aria-pressed', prefs.snap ? 'true' : 'false');
      fb.setAttribute('aria-pressed', prefs.fingers === 'draw' || (prefs.fingers === 'auto' && !prefs.penSeen) ? 'true' : 'false');
      fb.dataset.mode = prefs.fingers;
      ub.disabled = !undos.length; rb.disabled = !redos.length;
      host.dataset.tool = t;
    }
    var sayT = 0, toastEl = el('div', 'nb-toast');
    toastEl.setAttribute('role', 'status'); host.appendChild(toastEl);
    function say(text){ toastEl.textContent = text; toastEl.classList.add('show'); clearTimeout(sayT); sayT = setTimeout(function(){ toastEl.classList.remove('show'); }, 2200); }

    /* ---------- pens ---------- */
    function fingersDraw(){ return prefs.fingers === 'draw' || (prefs.fingers === 'auto' && !prefs.penSeen); }
    var holdT = 0, holdAt = null;
    function startStroke(e, L, x, y){
      var hl = prefs.tool === 'hl';
      cur = { pid: L.m.id, id: e.pointerId, type: e.pointerType, at: now(), last: [e.clientX, e.clientY, now()], snapped: null,
              s: { t: hl ? 'h' : 'p', c: hl ? HLC[prefs.hl][0] : INK[prefs.pen][0], w: hl ? HL_W[prefs.hs] : PEN_W[prefs.ps], p: [x, y], f: hl ? null : [pressure(e, 0)] } };
      if(!cur.s.f){ delete cur.s.f; }
      armHold(e);
      want();
    }
    function pressure(e, speed){
      if(e.pointerType === 'pen'){ return e.pressure > 0 ? e.pressure : 0.5; }
      return clamp(0.62 - speed * 0.12, 0.3, 0.62);   /* a finger or mouse: a little thinner when fast */
    }
    function armHold(e){
      clearTimeout(holdT);
      if(!prefs.snap){ return; }
      holdAt = [e.clientX, e.clientY];
      holdT = setTimeout(function(){
        if(!cur || cur.snapped){ return; }
        var sh = recognize(cur.s.p, view.k);
        if(!sh){ return; }
        cur.snapped = sh;
        cur.s.p = shapePoints(sh, 3);
        if(cur.s.f){ cur.s.f = cur.s.p.map(function(){ return 0.55; }).slice(0, cur.s.p.length / 2); }
        if(navigator.vibrate){ try{ navigator.vibrate(8); }catch(x){} }
        want();
      }, 520);
    }
    function addPoint(e, L){
      var w = toWorld(screenX(e), screenY(e)), q = local(L, w[0], w[1]), p = cur.s.p;
      if(cur.snapped){
        if(cur.snapped.kind === 'line'){ var b = snapAngle(p[0], p[1], q[0], q[1]); p[2] = b[0]; p[3] = b[1]; want(); }
        return;
      }
      var lx = p[p.length - 2], ly = p[p.length - 1], d = Math.hypot(q[0] - lx, q[1] - ly);
      if(d * view.k < 0.6){ return; }
      var t = now(), dt = Math.max(1, t - cur.last[2]), speed = Math.hypot(e.clientX - cur.last[0], e.clientY - cur.last[1]) / dt;
      cur.last = [e.clientX, e.clientY, t];
      p.push(q[0], q[1]);
      if(cur.s.f){ cur.s.f.push(pressure(e, speed)); }
      if(holdAt && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) > 4){ armHold(e); }
      want();
    }
    function endStroke(){
      clearTimeout(holdT);
      if(!cur){ return; }
      var c = cur; cur = null;
      var d = data(c.pid);
      if(!d){ want(); return; }
      var s = c.s;
      if(s.p.length < 2){ want(); return; }
      if(s.f && s.f.length * 2 !== s.p.length){ s.f = s.f.slice(0, s.p.length / 2); while(s.f.length * 2 < s.p.length){ s.f.push(0.5); } }
      paths.delete(s); boxes.delete(s);
      snap(c.pid);
      d.s.push(s);
      /* a pen line goes straight onto the page's picture; a highlighter redraws it, so it stays under the ink */
      var cache = caches[c.pid], L = layOf(c.pid);
      if(cache && cache.ink && s.t !== 'h' && L){
        var ctx = cache.cv.getContext('2d'); ctx.save(); ctx.setTransform(cache.cv.width / L.m.w, 0, 0, cache.cv.height / L.m.h, 0, 0);
        drawStroke(ctx, s, L.m.color); ctx.restore();
        touched(c.pid, false);
      } else { touched(c.pid); }
    }
    function cancelStroke(){ clearTimeout(holdT); cur = null; want(); }

    /* ---------- the eraser ---------- */
    var erasing = null;
    function eraseAt(e){
      var sx = screenX(e), sy = screenY(e), w = toWorld(sx, sy), L = pageAt(w[0], w[1]);
      eraserAt = [sx, sy];
      if(!L){ want(); return; }
      var d = data(L.m.id); if(!d){ want(); return; }
      var q = local(L, w[0], w[1]), r = ER_R[prefs.es] / view.k, changed = false, out = [];
      d.s.forEach(function(s){
        if(!hits(s, q[0], q[1], r)){ out.push(s); return; }
        if(!erasing.snapped[L.m.id]){ snap(L.m.id); erasing.snapped[L.m.id] = true; }
        changed = true;
        if(prefs.er === 'whole' || s.p.length <= 4){ return; }
        var dd = densify(s.p, s.f || null, Math.max(0.5, r / 3)), piece = [], pf = [];
        var flush = function(){ if(piece.length >= 4){ var n = { t: s.t, c: s.c, w: s.w, p: piece }; if(s.f){ n.f = pf; } out.push(n); } piece = []; pf = []; };
        for(var i = 0; i < dd.p.length; i += 2){
          var dx = dd.p[i] - q[0], dy = dd.p[i + 1] - q[1];
          if(dx * dx + dy * dy <= (r + s.w / 2) * (r + s.w / 2)){ flush(); }
          else { piece.push(dd.p[i], dd.p[i + 1]); if(s.f){ pf.push(dd.f[i / 2]); } }
        }
        flush();
      });
      var tl = d.t.filter(function(t){ var b = textBox(t); return !(q[0] >= b[0] - r && q[0] <= b[2] + r && q[1] >= b[1] - r && q[1] <= b[3] + r); });
      if(tl.length !== d.t.length){ if(!erasing.snapped[L.m.id]){ snap(L.m.id); erasing.snapped[L.m.id] = true; } changed = true; d.t = tl; }
      if(changed){ d.s = out; erasing.pids[L.m.id] = true; drop(L.m.id); }
      want();
    }
    function endErase(){
      if(!erasing){ return; }
      Object.keys(erasing.pids).forEach(function(pid){ touched(pid); });
      erasing = null; eraserAt = null; want();
    }

    /* ---------- the lasso ---------- */
    var clip = null;
    function bounds(items){
      var b = [Infinity, Infinity, -Infinity, -Infinity];
      items.forEach(function(it){ var x = it.p ? bboxOf(it) : textBox(it); b[0] = Math.min(b[0], x[0]); b[1] = Math.min(b[1], x[1]); b[2] = Math.max(b[2], x[2]); b[3] = Math.max(b[3], x[3]); });
      return b;
    }
    function selScreen(){
      var L = layOf(sel.pid), b = sel.box;
      var x0 = b[0] + sel.dx, y0 = b[1] + sel.dy, x1 = b[0] + (b[2] - b[0]) * sel.sc + sel.dx, y1 = b[1] + (b[3] - b[1]) * sel.sc + sel.dy;
      var a = toScreen(L, x0, y0), c = toScreen(L, x1, y1);
      return [a[0] - 6, a[1] - 6, c[0] + 6, c[1] + 6];
    }
    function finishLasso(){
      var lp = lassoPts; lassoPts = null;
      if(!lp || lp.p.length < 8){ want(); return; }
      var d = data(lp.pid); if(!d){ want(); return; }
      var items = d.s.filter(function(s){
        var inside = 0, n = s.p.length / 2;
        for(var i = 0; i < s.p.length; i += 2){ if(inPoly(s.p[i], s.p[i + 1], lp.p)){ inside++; } }
        return inside >= Math.max(1, n * 0.5);
      }).concat(d.t.filter(function(t){ var b = textBox(t); return inPoly((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, lp.p); }));
      if(!items.length){ want(); return; }
      sel = { pid: lp.pid, items: items, box: bounds(items), dx: 0, dy: 0, sc: 1, lifted: false };
      showSelbar();
      want();
    }
    function lift(){
      if(sel.lifted){ return; }
      var d = data(sel.pid); snap(sel.pid);
      d.s = d.s.filter(function(s){ return sel.items.indexOf(s) < 0; });
      d.t = d.t.filter(function(t){ return sel.items.indexOf(t) < 0; });
      sel.lifted = true; drop(sel.pid);
    }
    function moved(it, dx, dy, sc, ox, oy){
      var f = function(v, o2, dd){ return o2 + (v - o2) * sc + dd; };
      if(it.p){
        var p = []; for(var i = 0; i < it.p.length; i += 2){ p.push(f(it.p[i], ox, dx), f(it.p[i + 1], oy, dy)); }
        var n = { t: it.t, c: it.c, w: it.w * (it.t === 'h' ? 1 : Math.sqrt(sc)), p: p }; if(it.f){ n.f = it.f.slice(); } return n;
      }
      return { x: f(it.x, ox, dx), y: f(it.y, oy, dy), w: it.w * sc, s: Math.max(6, Math.round(it.s * sc * 10) / 10), c: it.c, v: it.v };
    }
    function place(){
      if(!sel || !sel.lifted){ return; }
      var d = data(sel.pid), b = sel.box;
      var items = sel.items.map(function(it){ return moved(it, sel.dx, sel.dy, sel.sc, b[0], b[1]); });
      items.forEach(function(it){ if(it.p){ d.s.push(it); } else { d.t.push(it); } });
      sel = { pid: sel.pid, items: items, box: bounds(items), dx: 0, dy: 0, sc: 1, lifted: false };
      touched(sel.pid);
    }
    function dropSel(){ if(sel){ place(); sel = null; selbar.hidden = true; want(); } }
    function recolor(c){
      if(!sel){ return; }
      var d = data(sel.pid); if(!sel.lifted){ snap(sel.pid); }
      var swapIt = function(it){ var n = it.p ? { t: it.t, c: it.t === 'h' ? it.c : c, w: it.w, p: it.p } : { x: it.x, y: it.y, w: it.w, s: it.s, c: c, v: it.v }; if(it.f){ n.f = it.f; } return n; };
      if(sel.lifted){ sel.items = sel.items.map(swapIt); want(); return; }
      var map = new Map(); sel.items.forEach(function(it){ map.set(it, swapIt(it)); });
      d.s = d.s.map(function(s){ return map.get(s) || s; }); d.t = d.t.map(function(t){ return map.get(t) || t; });
      sel.items = sel.items.map(function(it){ return map.get(it); });
      touched(sel.pid);
    }
    function showSelbar(){
      selbar.textContent = '';
      [['Delete', function(){ lift(); var pid = sel.pid; sel = null; selbar.hidden = true; touched(pid); }],
       ['Copy', function(){ clip = { items: sel.items.map(function(it){ return moved(it, 0, 0, 1, 0, 0); }), box: sel.box.slice() }; say('Copied. Paste is under the lasso.'); buttons(); }],
       ['Duplicate', function(){
         var d = data(sel.pid); place(); snap(sel.pid);
         var copies = sel.items.map(function(it){ return moved(it, 18, 18, 1, 0, 0); });
         copies.forEach(function(it){ if(it.p){ d.s.push(it); } else { d.t.push(it); } });
         sel = { pid: sel.pid, items: copies, box: bounds(copies), dx: 0, dy: 0, sc: 1, lifted: false };
         touched(sel.pid);
       }],
       ['Done', function(){ dropSel(); }]].forEach(function(a){
        var b = el('button', 'nb-chip', a[0]); b.type = 'button'; b.addEventListener('click', function(e){ e.stopPropagation(); a[1](); }); selbar.appendChild(b);
      });
      selbar.hidden = false;
    }
    function placeSelbar(b){
      var w = selbar.offsetWidth || 260, x = clamp((b[0] + b[2]) / 2 - w / 2, 8, vw - w - 8), y = b[1] - 52;
      if(y < 8){ y = Math.min(vh - 52, b[3] + 14); }
      selbar.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    }
    function paste(){
      if(!clip){ return; }
      var L = lay[currentIndex()], d = data(L.m.id); if(!d){ return; }
      dropSel(); snap(L.m.id);
      var c = toWorld(vw / 2, vh / 2), q = local(L, c[0], c[1]), bw = clip.box[2] - clip.box[0], bh = clip.box[3] - clip.box[1];
      var dx = clamp(q[0] - bw / 2, 0, Math.max(0, L.m.w - bw)) - clip.box[0], dy = clamp(q[1] - bh / 2, 0, Math.max(0, L.m.h - bh)) - clip.box[1];
      var items = clip.items.map(function(it){ return moved(it, dx, dy, 1, 0, 0); });
      items.forEach(function(it){ if(it.p){ d.s.push(it); } else { d.t.push(it); } });
      sel = { pid: L.m.id, items: items, box: bounds(items), dx: 0, dy: 0, sc: 1, lifted: false };
      setTool('lasso'); showSelbar(); touched(L.m.id);
    }

    /* ---------- text boxes ---------- */
    var textEd = null;
    function openText(L, q, existing){
      commitText();
      var d = data(L.m.id); if(!d){ return; }
      var t = existing || { x: q[0], y: q[1] - TXT[prefs.ts] * 0.6, w: Math.min(260, L.m.w - q[0] - 18), s: TXT[prefs.ts], c: INK[prefs.pen][0], v: '' };
      t.w = Math.max(60, t.w);
      var box = el('textarea', 'nb-textbox');
      box.value = t.v; box.setAttribute('aria-label', 'Text on the page'); box.spellcheck = true;
      over.appendChild(box);
      textEd = { pid: L.m.id, t: t, box: box, old: existing || null };
      if(existing){ snap(L.m.id); d.t = d.t.filter(function(x){ return x !== existing; }); drop(L.m.id); }
      else { snap(L.m.id); }
      placeText(); box.focus();
      box.addEventListener('input', placeText);
      box.addEventListener('blur', function(){ setTimeout(commitText, 0); });
      box.addEventListener('keydown', function(e){ if(e.key === 'Escape'){ e.preventDefault(); commitText(); host.focus(); } e.stopPropagation(); });
      want();
    }
    function placeText(){
      if(!textEd){ return; }
      var L = layOf(textEd.pid), t = textEd.t, b = textEd.box; if(!L){ return; }
      var px = t.s * view.k, scale = px < 16 ? px / 16 : 1, fontPx = px < 16 ? 16 : px;   /* 16px or more, or Safari zooms in on it */
      var at = toScreen(L, t.x, t.y);
      b.style.fontSize = fontPx + 'px'; b.style.width = (t.w * view.k / scale) + 'px';
      b.style.color = t.c; b.style.transform = 'translate(' + at[0] + 'px,' + at[1] + 'px) scale(' + scale + ')';
      b.style.height = 'auto'; b.style.height = (b.scrollHeight + 2) + 'px';
    }
    function commitText(){
      if(!textEd){ return; }
      var e = textEd; textEd = null;
      var v = e.box.value.replace(/\s+$/, ''), d = data(e.pid);
      e.box.remove();
      if(d && v){ var t = { x: e.t.x, y: e.t.y, w: e.t.w, s: e.t.s, c: e.t.c, v: v.slice(0, 5000) }; d.t.push(t); }
      if(d && (v || e.old)){ touched(e.pid); } else if(undos.length){ undos.pop(); buttons(); }
      want();
    }
    function textAt(L, q){
      var d = data(L.m.id); if(!d){ return null; }
      for(var i = d.t.length - 1; i >= 0; i--){ var b = textBox(d.t[i]); if(q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3]){ return d.t[i]; } }
      return null;
    }

    /* ---------- pointers ---------- */
    var ptrs = new Map(), mode = null, gest = null, pan = null, tapper = null, inertia = 0, sel0 = null;
    var hostRect = { left: 0, top: 0 };
    function screenX(e){ return e.clientX - hostRect.left; }
    function screenY(e){ return e.clientY - hostRect.top; }
    function touches(){ var n = 0; ptrs.forEach(function(p){ if(p.type === 'touch'){ n++; } }); return n; }
    function stopInertia(){ cancelAnimationFrame(inertia); inertia = 0; }
    function down(e){
      if(e.target !== live && e.target !== host && e.target !== base){ return; }
      e.preventDefault();
      host.focus({ preventScroll: true });
      stopInertia();
      var r = host.getBoundingClientRect(); hostRect = { left: r.left, top: r.top };
      try{ host.setPointerCapture(e.pointerId); }catch(x){}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, t: now() });
      if(e.pointerType === 'touch'){
        if(!tapper || mode !== 'gesture'){ tapper = tapper && ptrs.size > 1 ? tapper : { n: 0, t: now(), moved: false }; }
        tapper.n = Math.max(tapper.n, touches());
        var n = touches();
        if(n >= 2){
          /* a second finger just after the first: that was not a line, it is a gesture */
          if(mode === 'draw' && cur && cur.type === 'touch' && (now() - cur.at < 220 || cur.s.p.length < 12)){ cancelStroke(); }
          else if(mode === 'draw' && cur && cur.type === 'touch'){ endStroke(); }
          if(mode === 'erase' && erasing && erasing.type === 'touch'){ endErase(); }
          if(mode === 'lasso'){ lassoPts = null; }
          startGesture();
          return;
        }
        if(mode && mode !== 'gesture'){ return; }
        if(fingersDraw() && prefs.tool !== 'text'){ startTool(e); } else if(fingersDraw() && prefs.tool === 'text'){ mode = 'texttap'; sel0 = [e.clientX, e.clientY]; } else { startPan(e); }
        return;
      }
      if(e.pointerType === 'pen'){
        if(!prefs.penSeen){ prefs.penSeen = true; keepPrefs(); buttons(); }
        if(mode === 'pan' || mode === 'gesture'){ endPan(false); gest = null; }
        if(mode === 'draw' && cur && cur.type === 'touch'){ cancelStroke(); }
        if(prefs.tool === 'text'){ mode = 'texttap'; sel0 = [e.clientX, e.clientY]; return; }
        startTool(e); return;
      }
      /* the mouse */
      if(e.button === 1 || spaceDown){ startPan(e); return; }
      if(e.button !== 0){ return; }
      if(prefs.tool === 'text'){ mode = 'texttap'; sel0 = [e.clientX, e.clientY]; return; }
      startTool(e);
    }
    function startTool(e){
      commitText();
      var sx = screenX(e), sy = screenY(e), w = toWorld(sx, sy), t = prefs.tool;
      if(t === 'erase'){ mode = 'erase'; erasing = { pids: {}, snapped: {}, type: e.pointerType, id: e.pointerId }; eraseAt(e); return; }
      if(t === 'lasso'){
        if(sel){
          var b = selScreen();
          if(Math.hypot(sx - b[2], sy - b[3]) < 26){ lift(); mode = 'scale'; sel0 = { sx: sx, sy: sy, sc: sel.sc }; return; }
          if(sx >= b[0] && sx <= b[2] && sy >= b[1] && sy <= b[3]){ lift(); mode = 'move'; sel0 = { sx: sx, sy: sy, dx: sel.dx, dy: sel.dy }; return; }
          dropSel();
        }
        var LL = pageAt(w[0], w[1], true); if(!LL){ return; }
        var q0 = local(LL, w[0], w[1]); mode = 'lasso'; lassoPts = { pid: LL.m.id, p: [q0[0], q0[1]] }; return;
      }
      var L = pageAt(w[0], w[1], true);
      if(!L){ return; }
      /* the page's ink is still on its way: say so, rather than drop the stroke without a word */
      if(!data(L.m.id)){ need(L.m.id); say('This page is still loading, try again in a moment'); return; }
      var q = local(L, w[0], w[1]);
      mode = 'draw'; startStroke(e, L, q[0], q[1]);
    }
    function move(e){
      var p = ptrs.get(e.pointerId); if(!p){ return; }
      e.preventDefault();
      p.x = e.clientX; p.y = e.clientY;
      if(tapper && Math.hypot(e.clientX - p.ox0(), e.clientY - p.oy0()) > 10){ tapper.moved = true; }
      if(mode === 'gesture'){ want2(); return; }
      if(mode === 'pan' && pan && pan.id === e.pointerId){ panMove(e); return; }
      var list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if(!list || !list.length){ list = [e]; }
      if(mode === 'draw' && cur && cur.id === e.pointerId){ var L = layOf(cur.pid); list.forEach(function(ev){ addPoint(ev, L); }); return; }
      if(mode === 'erase' && erasing && erasing.id === e.pointerId){ list.forEach(eraseAt); return; }
      if(mode === 'lasso' && lassoPts){ var LL = layOf(lassoPts.pid), w = toWorld(screenX(e), screenY(e)), q = local(LL, w[0], w[1]); lassoPts.p.push(q[0], q[1]); want(); return; }
      if(mode === 'move' && sel){ sel.dx = sel0.dx + (screenX(e) - sel0.sx) / view.k; sel.dy = sel0.dy + (screenY(e) - sel0.sy) / view.k; want(); return; }
      if(mode === 'scale' && sel){
        var b = sel.box, wdt = Math.max(4, b[2] - b[0]), hgt = Math.max(4, b[3] - b[1]);
        var grow = Math.max((wdt * sel0.sc * view.k + (screenX(e) - sel0.sx)) / (wdt * view.k), (hgt * sel0.sc * view.k + (screenY(e) - sel0.sy)) / (hgt * view.k));
        sel.sc = clamp(grow, 0.15, 8); want(); return;
      }
      if(prefs.tool === 'erase' && e.pointerType !== 'touch'){ eraserAt = [screenX(e), screenY(e)]; want(); }
    }
    function up(e){
      var p = ptrs.get(e.pointerId); if(!p){ return; }
      ptrs.delete(e.pointerId);
      try{ host.releasePointerCapture(e.pointerId); }catch(x){}
      if(mode === 'gesture'){
        if(touches() >= 2){ startGesture(); return; }
        if(touches() === 1){
          var rest = null; ptrs.forEach(function(q, id){ if(q.type === 'touch'){ rest = { pointerId: id, clientX: q.x, clientY: q.y }; } });
          /* with fingers only moving the page, the finger left down carries on the drag. The tap test stays on:
             before, it ended here, so a two-finger tap never undid once a pencil had been used (Amil, Dec 14) */
          if(!fingersDraw() && rest){
            var zoomed = gest && gest.zoom, carry = zoomed ? null : gdrag;
            if(zoomed){ fit = fitFor(lay[currentIndex()] && lay[currentIndex()].m); fitted = Math.abs(view.k / fit - 1) < 0.03; }
            mode = null; gest = null; gdrag = null; startPan(rest, carry); return;
          }
        }
        if(!ptrs.size){
          var n = tapped(tapper);
          if(n === 2){ undo(); say('Undo'); } else if(n === 3){ redo(); say('Redo'); }
          var g = gest, s0 = gdrag;
          tapper = null; mode = null; gest = null; gdrag = null;
          if(g && g.zoom){ zoomEnd(); } else if(s0){ endDrag(s0, !n); } else { settle(); }
        }
        return;
      }
      var tp = tapper;
      if(!ptrs.size){ tapper = null; }
      if(mode === 'pan' && pan && pan.id === e.pointerId && !ptrs.size){
        var tn = tapped(tp);
        if(tn === 2){ undo(); say('Undo'); } else if(tn === 3){ redo(); say('Redo'); }
        if(tn){ endPan(false); return; }
      }
      if(mode === 'draw' && cur && cur.id === e.pointerId){ if(e.type === 'pointercancel' && cur.type === 'touch'){ cancelStroke(); } else { endStroke(); } mode = null; return; }
      if(mode === 'erase' && erasing && erasing.id === e.pointerId){ endErase(); mode = null; return; }
      if(mode === 'lasso'){ finishLasso(); mode = null; return; }
      if(mode === 'move' || mode === 'scale'){ place(); showSelbar(); mode = null; want(); return; }
      if(mode === 'pan' && pan && pan.id === e.pointerId){ endPan(true); return; }
      if(mode === 'texttap'){
        mode = null;
        if(Math.hypot(e.clientX - sel0[0], e.clientY - sel0[1]) < 8){
          var w = toWorld(screenX(e), screenY(e)), L = pageAt(w[0], w[1]);
          if(L){ var q = local(L, w[0], w[1]), t = textAt(L, q); openText(L, q, t); }
        }
      }
    }
    /* two or three fingers down and up again quickly without sliding: undo or redo */
    function tapped(t){ return t && !t.moved && t.n >= 2 && t.n <= 3 && now() - t.t < 400 ? t.n : 0; }
    /* Map entries remember where each pointer started, for the tap test */
    var _set = ptrs.set.bind(ptrs);
    ptrs.set = function(id, v){ v.x0 = v.x; v.y0 = v.y; v.ox0 = function(){ return v.x0; }; v.oy0 = function(){ return v.y0; }; return _set(id, v); };

    /* ---------- scrolling and zoom ---------- */
    /* One drag, by one finger or two: it follows the finger; at the fitted size it sticks to the first direction it
       goes in (down the page, or across to the next), and across ends in a turned page. */
    function newDrag(){ return { page: paging(), start: currentIndex(), rx: view.x, rx0: view.x, axis: null, sdx: 0, sdy: 0, vx: 0, vy: 0, t: now() }; }
    function dragBy(s, dx, dy){
      var t = now(), dt = Math.max(1, t - s.t);
      s.sdx += dx; s.sdy += dy;
      if(s.page && !s.axis && Math.hypot(s.sdx, s.sdy) > 10){ s.axis = Math.abs(s.sdx) > Math.abs(s.sdy) ? 'x' : 'y'; }
      if(s.axis === 'y'){ dx = 0; } else if(s.axis === 'x'){ dy = 0; }
      if(dx){ across = true; }
      s.vx = s.vx * 0.6 + dx / dt * 0.4; s.vy = s.vy * 0.6 + dy / dt * 0.4; s.t = t;
      if(s.page){ s.rx += dx; view.x = rubberX(s.rx); view.y += dy; clampY(); }
      else { view.x += dx; view.y += dy; clampView(); s.rx = view.x; }
      want();
    }
    function endDrag(s, glide){
      var fresh = glide && now() - s.t <= 80, vx = fresh ? s.vx : 0, vy = fresh ? s.vy : 0;
      if(s.page && s.axis !== 'y'){ finishSwipe(s.start, s.rx - s.rx0, vx); return; }
      if(s.page){ view.x = pageX(lay[currentIndex()]); vx = 0; }
      if(Math.hypot(vx, vy) < 0.15){ clampView(); keepOnPage(); want(); return; }
      var last = now();
      function step(){
        var t = now(), dt = t - last; last = t;
        view.x += vx * dt; view.y += vy * dt; clampView();
        var f = Math.pow(0.996, dt); vx *= f; vy *= f;
        want();
        if(Math.hypot(vx, vy) > 0.03){ inertia = requestAnimationFrame(step); } else { inertia = 0; keepOnPage(); }
      }
      moving = true; inertia = requestAnimationFrame(step);
    }
    function startPan(e, carry){
      mode = 'pan'; moving = true;
      pan = { id: e.pointerId, x: e.clientX, y: e.clientY, s: carry || newDrag() };
    }
    function panMove(e){
      var dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      pan.x = e.clientX; pan.y = e.clientY;
      dragBy(pan.s, dx, dy);
    }
    function endPan(glide){
      mode = null;
      var p = pan; pan = null;
      if(!p){ settle(); return; }
      endDrag(p.s, glide);
    }
    /* after a pinch: close to the fitted size it settles on it, and the page fills the screen again */
    function zoomEnd(){
      fit = fitFor(lay[currentIndex()] && lay[currentIndex()].m);
      if(view.k < fit || Math.abs(view.k / fit - 1) < 0.12){ fitted = true; slideTo(currentIndex(), false); }
      else { fitted = false; clampView(); keepOnPage(); want(); }
    }
    function pts2(){ var a = []; ptrs.forEach(function(p){ if(p.type === 'touch'){ a.push(p); } }); return a; }
    var gdrag = null;
    function startGesture(){
      var a = pts2(); if(a.length < 2){ return; }
      if(!gdrag){ gdrag = pan ? pan.s : newDrag(); }
      pan = null;
      mode = 'gesture'; moving = true;
      var cx = (a[0].x + a[1].x) / 2 - hostRect.left, cy = (a[0].y + a[1].y) / 2 - hostRect.top;
      gest = { cx: cx, cy: cy, lcx: cx, lcy: cy, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, k: view.k, x: view.x, y: view.y, zoom: gest ? gest.zoom : false };
    }
    var gFrame = 0;
    function want2(){ if(!gFrame){ gFrame = requestAnimationFrame(gestureFrame); } }
    function gestureFrame(){
      gFrame = 0;
      var a = pts2(); if(!gest || a.length < 2){ return; }
      /* both fingers are read together, once a frame */
      var cx = (a[0].x + a[1].x) / 2 - hostRect.left, cy = (a[0].y + a[1].y) / 2 - hostRect.top, d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
      var ratio = d / gest.d;
      if(!gest.zoom && Math.abs(ratio - 1) > 0.08){
        gest.zoom = true; fitted = false; if(gdrag){ gdrag.page = false; }
        clampView(); gest.d = d; gest.k = view.k; gest.x = view.x; gest.y = view.y; gest.cx = cx; gest.cy = cy; ratio = 1;
      }
      if(!gest.zoom){
        /* two fingers together scroll and turn pages, the same as one finger */
        dragBy(gdrag || (gdrag = newDrag()), cx - gest.lcx, cy - gest.lcy);
        gest.lcx = cx; gest.lcy = cy; placeText(); return;
      }
      var k = clamp(gest.k * ratio, kMin(), kMax());
      var wx = (gest.cx - gest.x) / gest.k, wy = (gest.cy - gest.y) / gest.k;
      view.k = k; view.x = cx - wx * k; view.y = cy - wy * k;
      clampView(); placeText(); want();
    }
    function wheel(e){
      e.preventDefault();
      stopInertia();
      var r = host.getBoundingClientRect(), unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1;
      if(e.ctrlKey || e.metaKey){
        var sx = e.clientX - r.left, sy = e.clientY - r.top, k = clamp(view.k * Math.exp(-e.deltaY * unit * 0.01), kMin(), kMax());
        var wx = (sx - view.x) / view.k, wy = (sy - view.y) / view.k;
        view.k = k; view.x = sx - wx * k; view.y = sy - wy * k;
        fitted = k <= kMin() * 1.02;
      } else {
        var wdx = (e.shiftKey ? e.deltaY : e.deltaX) * unit;
        if(wdx){ across = true; }
        view.x -= wdx; view.y -= (e.shiftKey ? 0 : e.deltaY) * unit;
      }
      clampView(); placeText(); moving = true; settle(); want();
      /* a trackpad swipe sideways lands on a whole page, the same as a finger */
      clearTimeout(wheelT);
      wheelT = setTimeout(function(){ if(mode){ return; } if(paging()){ slideTo(currentIndex(), false); } else { keepOnPage(); } }, 180);
    }
    var wheelT = 0;
    var spaceDown = false;
    function key(e){
      if(textEd){ return; }
      var mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase();
      if(mod && k === 'z'){ e.preventDefault(); if(e.shiftKey){ redo(); } else { undo(); } return; }
      if(mod && k === 'y'){ e.preventDefault(); redo(); return; }
      if(mod && k === 'c' && sel){ e.preventDefault(); selbar.children[1].click(); return; }
      if(mod && k === 'v' && clip){ e.preventDefault(); paste(); return; }
      if(e.key === 'Escape'){ dropSel(); return; }
      if(sel && (e.key === 'Delete' || e.key === 'Backspace')){ e.preventDefault(); selbar.children[0].click(); return; }
      if(e.key === 'PageDown' || (e.key === 'ArrowRight' && !sel) || (e.key === 'ArrowDown' && mod)){ e.preventDefault(); slideTo(currentIndex() + 1, true); return; }
      if(e.key === 'PageUp' || (e.key === 'ArrowLeft' && !sel) || (e.key === 'ArrowUp' && mod)){ e.preventDefault(); slideTo(currentIndex() - 1, true); return; }
      if(e.key === ' '){ e.preventDefault(); spaceDown = true; }
      var tools = { p: 'pen', h: 'hl', e: 'erase', l: 'lasso', t: 'text' };
      if(!mod && tools[k]){ setTool(tools[k]); }
    }

    /* the browser's own gestures, selection and menus stay off while the notebook is open */
    function stop(e){ if(e.cancelable){ e.preventDefault(); } }
    var opts = { passive: false };
    /* The pens listen on the whole stage, not on one canvas, so a touch that lands on either canvas (or on the stage
       around them) still draws even if a style ever stops one layer from taking touches. down() ignores the text
       boxes and the selection bar, which sit in the same stage and need their own taps. */
    host.addEventListener('pointerdown', down, opts);
    host.addEventListener('pointermove', move, opts);
    host.addEventListener('pointerup', up, opts);
    host.addEventListener('pointercancel', up, opts);
    host.addEventListener('pointerleave', function(e){ if(e.pointerType !== 'touch' && !ptrs.has(e.pointerId)){ eraserAt = null; want(); } });
    [live, base].forEach(function(c){
      ['touchstart', 'touchmove', 'touchend', 'dblclick', 'contextmenu', 'selectstart', 'dragstart'].forEach(function(n){ c.addEventListener(n, stop, opts); });
    });
    host.addEventListener('selectstart', function(e){ if(e.target === host){ stop(e); } }, opts);
    host.addEventListener('wheel', wheel, opts);
    host.addEventListener('keydown', key);
    host.addEventListener('keyup', function(e){ if(e.key === ' '){ spaceDown = false; } });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function(n){ document.addEventListener(n, stop, opts); });
    /* Unfolding resizes the stage every frame for about half a second: fit the page once it has settled
       (Amil, Dec 17: "it freezes when I unfold sometimes") */
    var foldT = 0;
    function settled(){ foldT = 0; size(); placeText(); }
    function sizeLater(){ clearTimeout(foldT); foldT = setTimeout(settled, 120); }
    var ro = window.ResizeObserver ? new ResizeObserver(sizeLater) : null;
    if(ro){ ro.observe(host); } else { window.addEventListener('resize', sizeLater); }
    /* the theme, and the island strip: the app sets --left/--right on the page after it turns, which does not resize
       the stage, so the page is fitted again here */
    var mo = new MutationObserver(function(){
      colors();
      var l = padL, r = padR; insets();
      if(l !== padL || r !== padR){ size(); } else { want(); }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });

    /* ---------- start ---------- */
    colors();
    setPages(o.pages || []);
    size();
    goTo(o.start || 0);
    buttons(); want();

    return {
      setPages: function(list){ setPages(list); },
      goTo: function(i){ slideTo(i, true); },
      current: currentIndex,
      fit: function(){ fitted = true; goTo(currentIndex()); },
      redraw: function(pid){ if(pid){ drop(pid); delete bgs[pid]; } else { Object.keys(caches).forEach(drop); } want(); },
      background: function(pid){ var b = bgs[pid]; return b ? b.img : null; },
      busy: function(){ return !!(cur || erasing || lassoPts || mode); },
      commit: function(){ commitText(); dropSel(); },
      undo: undo, redo: redo,
      destroy: function(){
        commitText(); dropSel();
        ['gesturestart', 'gesturechange', 'gestureend'].forEach(function(n){ document.removeEventListener(n, stop, opts); });
        if(ro){ ro.disconnect(); } else { window.removeEventListener('resize', sizeLater); } mo.disconnect(); clearTimeout(foldT);
        Object.keys(caches).forEach(drop);
        Object.keys(bgs).forEach(function(pid){ var b = bgs[pid]; if(b.img.close){ try{ b.img.close(); }catch(e){} } });
        cancelAnimationFrame(frame); stopInertia();
      }
    };
  }

  /* A small picture of a page, for the library and the page list */
  function thumbnail(m, d, bg, width){
    var s = width / m.w, cv = canvas(width, m.h * s), ctx = cv.getContext('2d');
    ctx.scale(s, s); paint(ctx, m, d, { bg: bg });
    return cv;
  }

  window.NotesInk = { create: create, paint: paint, thumbnail: thumbnail, outline: outline, bboxOf: bboxOf, wrapText: wrapText,
                      svgPath: svgPath, widthAt: widthAt, inkColor: inkColor, darkPaper: darkPaper, drawPaper: drawPaper,
                      INK: INK, HL: HLC, PAPER: PAPER, recognize: recognize, densify: densify, hits: hits };
})();
