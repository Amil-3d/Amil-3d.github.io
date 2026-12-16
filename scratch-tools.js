/* Scratch tools (scratch-tools.js): a scientific calculator and a periodic table that open over scratch paper
   (Amil, Dec 15 2026). Only the phone app loads this file (phone.html) and asks for the tools; panel-scratch.js adds
   their buttons to its tool bar when the page asks (the last argument of Scratch.mount), so the full panel's scratch
   paper is as it was.
     Calculator: on scratch paper on its own and beside a workbook. It sits at the bottom right of the scratch pane,
     five keys across and taller than wide like a phone's calculator (Amil, Dec 15), or ten across where the screen
     is too short for that (a phone on its side), so the paper beside it stays in reach.
     It works like the TI-30XS he uses in class (Amil, Dec 15: "make the calculator based off the TI-30XS"), in
     the site's own look: the sums so far stay on the screen with their answers on the right, and a tap brings a
     sum or an answer back; fractions are typed with n/d and stay exact (1/3 + 1/6 is 1/2), with f↔d to switch
     the last answer between a decimal, a fraction and a mixed number; a cursor to fix the middle of a sum; mode
     for degrees, radians or grads, normal, scientific or engineering answers and 0 to 9 decimal places; seven
     variables with sto→; nPr, nCr and n!; %, ×10ⁿ, ans. It works each sum out itself from the keys pressed (no
     eval, the page's rules forbid it anyway). A number next to a bracket, π or a function multiplies (2π, 3(4)).
     Brackets left open are closed for you. The answer also shows, dimmed, as you type. Not in it: the table,
     the data and statistics lists, and the hyperbolic and angle-conversion menus.
     Periodic table: on scratch paper on its own and beside a workbook. The same table as the study kit's (ptable.js in the data repo):
     atomic number, symbol and molar mass in each cell; tap one for its name, kind, electronegativity, group, valence
     electrons and period. EN: the CHEM 1035 slide table (Ch 10 slide 33) where it lists the element, Pauling
     values otherwise. It can be switched off on the phone's More tab (kept on the phone under "scratch-table").
   Nothing here is sent anywhere. The calculator's settings, variables, last answer and last 12 sums are kept on
   the device (localStorage, "scratch-calc"). */
(function(){
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', CALC = 'scratch-calc', TABLE = 'scratch-table';
  function el(tag, cls, text){ var e = document.createElement(tag); if(cls){ e.className = cls; } if(text != null && text !== ''){ e.textContent = String(text); } return e; }
  function load(k, fallback){ try{ var v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); }catch(e){ return fallback; } }
  function store(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
  function cross(){
    var s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    p.setAttribute('d', 'M6 6l12 12 M18 6L6 18'); s.appendChild(p); return s;
  }
  function closeBtn(label, fn){
    var b = el('button', 'p-scr-btn p-scr-ico p-st-x'); b.type = 'button';
    b.setAttribute('aria-label', label); b.title = label;
    b.appendChild(cross()); b.addEventListener('click', fn); return b;
  }
  /* Both tools can be moved (Amil, Dec 15: "Make the periodic table and calculator moveable too"): drag the bar
     along the top of either one. Both can be made bigger or smaller too (Amil, Dec 15: "Can u make them resizeable
     too?"): drag the corner at the bottom right. Resizing scales the whole tool, keys, cells and writing alike, so
     a smaller periodic table still shows every element and a smaller calculator keeps all its keys; its top left
     stays put. Each keeps its spot and size on this device, as a shift and a scale from where it opens; a double
     tap on the top bar puts both back. The calculator stays on the paper and only grows while it fits on it. The
     periodic table is as big as the paper at most, and may be pushed partly past the paper's edges to show the
     paper under it; GRAB px of it, bar included, always stay on the paper so it can be dragged back. mover() adds
     the bar and the corner and returns fit(), to call after the tool opens or the paper changes size. */
  var GRAB = 64;
  /* the scratch wrap when it holds a workbook beside the paper, else null */
  function besideWorkbook(wrap){
    if(!wrap || !wrap.children || wrap.classList.contains('p-scr-solo')){ return null; }   /* on its own, the frame is an empty stand-in */
    for(var i = 0; i < wrap.children.length; i++){ if(wrap.children[i].tagName === 'IFRAME'){ return wrap; } }
    return null;
  }
  function mover(box, area, key, spill){
    var bar = el('div', 'p-st-move'), corner = el('div', 'p-st-size');
    bar.title = 'Drag to move. Double tap to put it back.';
    corner.title = 'Drag to make it bigger or smaller';
    var pill = el('span', 'p-st-pill');
    bar.appendChild(pill);
    box.insertBefore(bar, box.firstChild);
    box.appendChild(corner);
    var MIN = spill ? 0.4 : 0.55, MAX = spill ? 1 : 1.6;
    var kept = load(key, null), at = { x: 0, y: 0, s: 1 }, drag = null, lastTap = 0;
    if(kept && isFinite(kept.x) && isFinite(kept.y)){ at = { x: +kept.x, y: +kept.y, s: isFinite(kept.s) && kept.s > 0 ? +kept.s : 1 }; }
    function changed(){ return !!(at.x || at.y || at.s !== 1); }
    function fit(){
      if(box.hidden){ return; }
      box.style.transform = '';                                   /* measure from where it opens, at full size */
      /* the top bar and the corner stay as easy to grab when the tool is small */
      var k = 1 / Math.max(MIN, at.s), sizing = drag && drag.what === 'size', top0 = 0;
      /* a taller bar moves where the calculator opens (it sits at the bottom), so while the corner is dragged keep
         its top left where it was when the drag began */
      if(sizing){ bar.style.height = drag.bar; top0 = box.getBoundingClientRect().top; }
      bar.style.height = at.s < 1 ? Math.round((spill ? 24 : 22) * k) + 'px' : '';
      if(sizing){ at.y -= box.getBoundingClientRect().top - top0; }
      pill.style.transform = corner.style.transform = at.s < 1 ? 'scale(' + k.toFixed(3) + ')' : '';
      box.classList.toggle('p-st-moved', changed());              /* moved, it no longer needs room for the Duo's side strip */
      var b = box.getBoundingClientRect(), a = area.getBoundingClientRect(), h = bar.offsetHeight || 20;
      if(!a.width || !a.height || !b.width || !b.height){ return; }
      var most = Math.max(1, Math.min(MAX, a.width / b.width, a.height / b.height));   /* bigger only while it fits */
      at.s = Math.round(Math.min(Math.max(at.s, MIN), Math.max(MIN, most)) * 100) / 100;
      var w = b.width * at.s, hh = b.height * at.s;
      var minX = spill ? a.left + GRAB - (b.left + w) : a.left - b.left, maxX = spill ? a.right - GRAB - b.left : a.right - w - b.left;
      var minY = Math.min(0, a.top - b.top), maxY = spill ? a.bottom - Math.max(h * at.s, GRAB) - b.top : a.bottom - hh - b.top;
      at.x = Math.round(Math.min(Math.max(at.x, minX), Math.max(minX, maxX)));
      at.y = Math.round(Math.min(Math.max(at.y, minY), Math.max(minY, maxY)));
      box.classList.toggle('p-st-moved', changed());
      box.style.transform = changed() ? 'translate(' + at.x + 'px,' + at.y + 'px) scale(' + at.s + ')' : '';
    }
    function grab(node, e, what){
      e.preventDefault(); e.stopPropagation();
      var r = box.getBoundingClientRect();
      drag = { id: e.pointerId, what: what, node: node, bar: bar.style.height, sx: e.clientX, sy: e.clientY, x: at.x, y: at.y, s: at.s, w: r.width, h: r.height };
      try{ node.setPointerCapture(e.pointerId); }catch(x){}
      box.classList.add('p-st-moving');
    }
    bar.addEventListener('pointerdown', function(e){
      var t = Date.now();
      if(t - lastTap < 350){ e.preventDefault(); e.stopPropagation(); lastTap = 0; drag = null; at = { x: 0, y: 0, s: 1 }; fit(); store(key, at); return; }
      lastTap = t; grab(bar, e, 'move');
    });
    corner.addEventListener('pointerdown', function(e){ lastTap = 0; grab(corner, e, 'size'); });
    function follow(e){
      if(!drag || e.pointerId !== drag.id){ return; }
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if(drag.what === 'move'){ at = { x: drag.x + dx, y: drag.y + dy, s: at.s }; }
      else{ at = { x: drag.x, y: drag.y, s: drag.s * ((drag.w + dx) / drag.w + (drag.h + dy) / drag.h) / 2 }; }
      fit();
    }
    function lift(e){
      if(!drag || e.pointerId !== drag.id){ return; }
      drag = null; box.classList.remove('p-st-moving'); store(key, at);
    }
    [bar, corner].forEach(function(n){
      n.addEventListener('pointermove', follow); n.addEventListener('pointerup', lift); n.addEventListener('pointercancel', lift);
    });
    return fit;
  }

  /* =====================================================================
     The sums. A sum is a list of keys pressed ("tokens"): digits, '.', 'E' (times ten to the), + - * / ^, root,
     brackets, the functions (each with its bracket: 'sin('), pi, e, ans, the variables (vx vy vz vt va vb vc),
     frac (the bar of a fraction), U (between the whole part and the fraction of a mixed number), nPr, nCr,
     sto (store in a variable), and the ones that follow a value: ! sq cube inv %.
     ===================================================================== */
  var WHY = { syntax: 'Check what you typed', zero: 'Can’t divide by 0', nan: 'Not a real number', big: 'Too big to show',
              undef: 'Undefined', fact: 'n! needs a whole number from 0 to 170', count: 'nPr and nCr need whole numbers, n at least r' };
  function fail(why){ var e = new Error(why); e.calc = why; throw e; }
  var VARS = ['vx', 'vy', 'vz', 'vt', 'va', 'vb', 'vc'], PRB = ['nPr', 'nCr', '!'];
  function isVar(t){ return VARS.indexOf(t) >= 0; }
  function isDigit(t){ return t !== undefined && t.length === 1 && t >= '0' && t <= '9'; }
  function isNumTok(t){ return isDigit(t) || t === '.'; }

  /* ---------- exact fractions ----------
     A value is a plain number, or { n, d }: a whole number over a whole number above 0, in lowest terms. Whole
     numbers and fractions stay exact through + − × ÷ and whole powers, so 1/3 + 1/6 is 1/2; anything else (a
     decimal point, a root, a log) is a plain number from then on. Too big to be exact becomes a plain number too. */
  function safe(x){ return Number.isSafeInteger(x); }
  function gcd(a, b){ a = Math.abs(a); b = Math.abs(b); while(b){ var t = a % b; a = b; b = t; } return a; }
  function Q(n, d){
    if(d === 0){ fail('zero'); }
    if(!safe(n) || !safe(d)){ return n / d; }
    if(d < 0){ n = -n; d = -d; }
    var g = gcd(n, d) || 1;
    return { n: n / g || 0, d: d / g };
  }
  function isQ(v){ return typeof v === 'object' && v !== null; }
  function num(v){ return isQ(v) ? v.n / v.d : v; }
  function add2(a, b){
    if(isQ(a) && isQ(b)){ var x = a.n * b.d, y = b.n * a.d, d = a.d * b.d; if(safe(x) && safe(y) && safe(d)){ return Q(x + y, d); } }
    return num(a) + num(b);
  }
  function neg(a){ return isQ(a) ? { n: -a.n || 0, d: a.d } : -a; }
  function mul2(a, b){
    if(isQ(a) && isQ(b)){ var n = a.n * b.n, d = a.d * b.d; if(safe(n) && safe(d)){ return Q(n, d); } }
    return num(a) * num(b);
  }
  function div2(a, b){
    if(num(b) === 0){ fail('zero'); }
    if(isQ(a) && isQ(b)){ var n = a.n * b.d, d = a.d * b.n; if(safe(n) && safe(d)){ return Q(n, d); } }
    return num(a) / num(b);
  }
  function pow2(a, b){
    if(num(a) === 0 && num(b) < 0){ fail('zero'); }
    if(isQ(a) && isQ(b) && b.d === 1 && Math.abs(b.n) <= 64){
      var k = Math.abs(b.n), n = Math.pow(a.n, k), d = Math.pow(a.d, k);
      if(safe(n) && safe(d)){ return b.n < 0 ? Q(d, n) : Q(n, d); }
    }
    return Math.pow(num(a), num(b));
  }
  function whole(v){ return isQ(v) ? v : (safe(v) ? { n: v, d: 1 } : v); }

  function tiny(v){ return Math.abs(v) < 1e-15 ? 0 : v; }
  function rad(x, env){ return env.angle === 'deg' ? x * Math.PI / 180 : env.angle === 'grad' ? x * Math.PI / 200 : x; }
  function ang(x, env){ return env.angle === 'deg' ? x * 180 / Math.PI : env.angle === 'grad' ? x * 200 / Math.PI : x; }
  var FUNCS = {
    'sin(': function(x, env){ return tiny(Math.sin(rad(x, env))); },
    'cos(': function(x, env){ return tiny(Math.cos(rad(x, env))); },
    'tan(': function(x, env){ var a = rad(x, env); if(Math.abs(Math.cos(a)) < 1e-15){ fail('undef'); } return tiny(Math.tan(a)); },
    'asin(': function(x, env){ return ang(Math.asin(x), env); },
    'acos(': function(x, env){ return ang(Math.acos(x), env); },
    'atan(': function(x, env){ return ang(Math.atan(x), env); },
    'ln(': function(x){ if(x === 0){ fail('undef'); } return Math.log(x); },
    'log(': function(x){ if(x === 0){ fail('undef'); } return Math.log10(x); },
    'sqrt(': function(x){ var r = Math.sqrt(x); return Math.round(r) * Math.round(r) === x ? whole(Math.round(r)) : r; },
    'cbrt(': function(x){ var r = Math.cbrt(x), w = Math.round(r); return w * w * w === x ? whole(w) : r; }
  };
  function isFunc(t){ return t !== undefined && FUNCS.hasOwnProperty(t); }
  function fact(v){
    var n = num(v);
    if(n < 0 || n > 170 || Math.round(n) !== n){ fail('fact'); }
    var out = 1; for(var k = 2; k <= n; k++){ out *= k; } return whole(out);
  }
  /* nPr: ways to line up r of n. nCr: ways to pick r of n. */
  function count(n, r, pick){
    n = num(n); r = num(r);
    if(Math.round(n) !== n || Math.round(r) !== r || r < 0 || n < r || n > 1e6){ fail('count'); }
    var out = 1, k;
    if(pick){ r = Math.min(r, n - r); for(k = 1; k <= r; k++){ out = out * (n - r + k) / k; } out = Math.round(out); }
    else { for(k = 0; k < r; k++){ out *= n - k; } }
    return whole(out);
  }
  /* the n-th root of x: a negative number has a real odd root */
  function root(n, x){
    if(n === 0){ fail('undef'); }
    var r = x < 0 && Math.round(n) === n && Math.abs(n) % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n);
    return Math.abs(r - Math.round(r)) < 1e-12 && Math.pow(Math.round(r), n) === x ? whole(Math.round(r)) : r;
  }
  function startsValue(t){ return isNumTok(t) || t === '(' || t === 'pi' || t === 'e' || t === 'ans' || isVar(t) || isFunc(t); }
  /* Works a sum out, in the usual order: brackets and functions; then what follows a value (! x² x⁻¹ % and the bar
     of a fraction); then powers and roots (2^3^2 is 2^9, and −3² is −9), nPr and nCr; then × and ÷ (a value straight
     after another multiplies); then + and −. "sum sto x" at the very end also keeps the answer in x, only when
     keeping is true (not for the answer shown while typing). Throws with .calc set to a key of WHY. */
  function evaluate(all, env, keeping){
    var tokens = all, into = null, n0 = all.length, i = 0;
    if(n0 >= 2 && all[n0 - 2] === 'sto' && isVar(all[n0 - 1])){ into = all[n0 - 1]; tokens = all.slice(0, n0 - 2); }
    function peek(){ return tokens[i]; }
    function number(){
      var s = '';
      while(isNumTok(peek())){ s += tokens[i++]; }
      if(peek() === 'E'){
        i++; s += 'e';
        if(peek() === '-'){ i++; s += '-'; } else if(peek() === '+'){ i++; }
        var d = '';
        while(isDigit(peek())){ d += tokens[i++]; }
        if(!d){ fail('syntax'); }
        s += d;
      }
      if(!/^(\d+\.?\d*|\.\d+)(e-?\d+)?$/.test(s)){ fail('syntax'); }
      return /^\d{1,15}$/.test(s) ? { n: Number(s), d: 1 } : Number(s);
    }
    function primary(){
      var t = peek(), v;
      if(isNumTok(t)){
        v = number();
        if(peek() === 'U'){                      /* a mixed number: 2 U 3 frac 4 is 2 and 3/4 */
          i++;
          var a = primary();
          if(peek() !== 'frac'){ fail('syntax'); }
          i++;
          v = add2(v, div2(a, primary()));
        }
        return v;
      }
      i++;
      if(t === 'pi'){ return Math.PI; }
      if(t === 'e'){ return Math.E; }
      if(t === 'ans'){ return env.ans; }
      if(isVar(t)){ return env.vars[t] === undefined ? { n: 0, d: 1 } : env.vars[t]; }
      if(t === '(' || isFunc(t)){
        v = expr();
        if(peek() === ')'){ i++; } else if(peek() !== undefined){ fail('syntax'); }   /* a bracket left open at the end closes itself */
        return t === '(' ? v : FUNCS[t](num(v), env);
      }
      return fail('syntax');
    }
    function postfix(){
      var v = primary(), t;
      for(;;){
        t = peek();
        if(t === '!'){ i++; v = fact(v); }
        else if(t === 'sq'){ i++; v = mul2(v, v); }
        else if(t === 'cube'){ i++; v = mul2(mul2(v, v), v); }
        else if(t === 'inv'){ i++; v = div2({ n: 1, d: 1 }, v); }
        else if(t === '%'){ i++; v = div2(v, { n: 100, d: 1 }); }
        else if(t === 'frac'){ i++; v = div2(v, primary()); }
        else { return v; }
      }
    }
    function power0(){
      var v = postfix();
      if(peek() === '^'){ i++; return pow2(v, unary()); }
      if(peek() === 'root'){ i++; return root(num(v), num(unary())); }
      return v;
    }
    function power(){
      var v = power0(), t;
      while((t = peek()) === 'nPr' || t === 'nCr'){ i++; v = count(v, power0(), t === 'nCr'); }
      return v;
    }
    function unary(){
      if(peek() === '-'){ i++; return neg(unary()); }
      if(peek() === '+'){ i++; return unary(); }
      return power();
    }
    function term(){
      var v = unary(), t;
      for(;;){
        t = peek();
        if(t === '*'){ i++; v = mul2(v, unary()); }
        else if(t === '/'){ i++; v = div2(v, unary()); }
        else if(startsValue(t)){ v = mul2(v, power()); }
        else { return v; }
      }
    }
    function expr(){
      var v = term(), t;
      while((t = peek()) === '+' || t === '-'){ i++; v = t === '+' ? add2(v, term()) : add2(v, neg(term())); }
      return v;
    }
    if(!tokens.length){ fail('syntax'); }
    var out = expr();
    if(i < tokens.length){ fail('syntax'); }
    if(isNaN(num(out))){ fail('nan'); }
    if(!isFinite(num(out))){ fail('big'); }
    if(isQ(out) && out.d === 1 && !safe(out.n)){ out = out.n; }
    if(into && keeping){ env.vars[into] = out; }
    return out;
  }

  /* ---------- how an answer is shown ----------
     fmt: { num: 'norm' | 'sci' | 'eng', fix: -1 (as many places as it needs) or 0 to 9 places }.
     A decimal comes back as { mant, exp }: the digits, and the power of ten when there is one. Ten figures at most,
     so 0.1 + 0.2 reads 0.3. Without Sci or Eng, a power of ten only shows from 1E10 up and below 1E-6. */
  function minus(s){ return String(s).replace(/-/g, '−'); }
  function trimmed(x, digits){ return String(Number(x.toPrecision(digits))); }
  function decParts(x, fmt){
    var fix = fmt.fix, a = Math.abs(x);
    if(x === 0){ return { mant: fix >= 0 ? (0).toFixed(fix) : '0', exp: null }; }
    var kind = fmt.num;
    if(kind === 'norm'){
      if(fix >= 0 && a < 1e10){ return { mant: minus(x.toFixed(fix)), exp: null }; }
      if(a < 1e10 && a >= 1e-6){ return { mant: minus(trimmed(x, 10)), exp: null }; }
      kind = 'sci';
    }
    var p = x.toExponential(fix >= 0 ? fix : 9).split('e'), e = Number(p[1]), m = fix >= 0 ? p[0] : String(Number(p[0]));
    if(kind === 'eng'){
      var e3 = 3 * Math.floor(e / 3), v = x / Math.pow(10, e3);
      m = fix >= 0 ? v.toFixed(fix) : trimmed(v, 10);
      if(Math.abs(Number(m)) >= 1000){ e3 += 3; v = x / Math.pow(10, e3); m = fix >= 0 ? v.toFixed(fix) : trimmed(v, 10); }
      e = e3;
    }
    return { mant: minus(m), exp: minus(e) };
  }
  /* A decimal as a fraction when it is one with a small bottom (0.25 is 1/4, 0.333333333333 is not) */
  function nearQ(x){
    if(!isFinite(x) || Math.abs(x) > 1e9 || x === Math.round(x)){ return null; }
    var s = x < 0 ? -1 : 1, a = Math.abs(x), h0 = 0, h1 = 1, k0 = 1, k1 = 0, f = a;
    for(var j = 0; j < 24; j++){
      var w = Math.floor(f), h = w * h1 + h0, k = w * k1 + k0;
      if(k > 10000){ break; }
      h0 = h1; h1 = h; k0 = k1; k1 = k;
      if(Math.abs(a - h1 / k1) <= 1e-13 * Math.max(1, a)){ return k1 > 1 ? { n: s * h1, d: k1 } : null; }
      if(f - w < 1e-13){ break; }
      f = 1 / (f - w);
    }
    return null;
  }
  function asQ(v){ return isQ(v) ? (v.d === 1 ? null : v) : nearQ(v); }
  /* the ways an answer can be shown, in the order the fraction key steps through them */
  function forms(v){
    var q = asQ(v), out = ['dec'];
    if(q){ out.push('frac'); if(Math.abs(q.n) > q.d){ out.push('mixed'); } }
    return out;
  }
  /* A fraction answer shows as a fraction only when the sum had a fraction in it, as a mixed number when it had one */
  function firstForm(v, tokens){
    if(!isQ(v) || v.d === 1 || tokens.indexOf('frac') < 0){ return 'dec'; }
    return tokens.indexOf('U') >= 0 && Math.abs(v.n) > v.d ? 'mixed' : 'frac';
  }
  function parts(v, fmt, form){
    var q = form === 'dec' ? null : asQ(v);
    if(!q){ var d = decParts(num(v), fmt); return { kind: 'dec', mant: d.mant, exp: d.exp }; }
    var a = Math.abs(q.n);
    if(form === 'mixed' && a > q.d){ return { kind: 'mixed', neg: q.n < 0, w: Math.floor(a / q.d), n: a % q.d, d: q.d }; }
    return { kind: 'frac', neg: q.n < 0, n: a, d: q.d };
  }
  function plain(v, fmt, form){
    var p = parts(v, fmt, form);
    if(p.kind === 'dec'){ return p.mant + (p.exp !== null ? '×10^' + p.exp : ''); }
    return (p.neg ? '−' : '') + (p.kind === 'mixed' ? p.w + ' ' : '') + p.n + '/' + p.d;
  }
  /* an old answer as keys, to put it back into a sum */
  function valueTokens(v){
    if(isQ(v) && v.d !== 1){ return (v.n < 0 ? ['-'] : []).concat(String(Math.abs(v.n)).split(''), ['frac'], String(v.d).split('')); }
    var s = String(num(v)).replace('e+', 'E').replace('e', 'E');
    return s.split('').filter(function(c){ return c !== '+'; });
  }
  var SHOW = { '*': '×', '/': '÷', '-': '−', pi: 'π', ans: 'ans', root: 'ˣ√', sto: '→', frac: '⁄', U: ' ',
               nPr: ' nPr ', nCr: ' nCr ', E: '×10^', sq: '²', cube: '³', inv: '⁻¹',
               'asin(': 'sin⁻¹(', 'acos(': 'cos⁻¹(', 'atan(': 'tan⁻¹(', 'sqrt(': '√(', 'cbrt(': '∛(' };
  function shown(t){ return isVar(t) ? t.charAt(1) : (SHOW[t] || t); }
  function written(tokens){ return tokens.map(shown).join(''); }

  /* ---------- a sum drawn the way it is written by hand ----------
     Fractions are stacked (the digits before the bar over the digits after it), a power of plain digits sits raised,
     and so does the power in "times ten to the". caret is where the next key goes (-1: no caret). A power followed by
     ! or another ^ stays on the line as 2^3!, because that is 2^(3!), and raised it would read as (2^3)!. */
  var NO_SUP = { '!': 1, sq: 1, cube: 1, inv: 1, '%': 1, '^': 1, root: 1, frac: 1, E: 1, U: 1 };
  function typeset(parent, tokens, caret){
    var groups = {}, k, a, b, i = 0, put = false;
    for(k = 0; k < tokens.length; k++){
      if(tokens[k] !== 'frac'){ continue; }
      a = k; while(a > 0 && isNumTok(tokens[a - 1])){ a--; }
      b = k + 1; while(b < tokens.length && isNumTok(tokens[b])){ b++; }
      if(a < k && tokens[a - 1] !== 'E' && !(tokens[a - 1] === '-' && tokens[a - 2] === 'E')){ groups[a] = { bar: k, end: b }; }
    }
    function caretAt(into, idx){ if(idx === caret && !put){ put = true; into.appendChild(el('span', 'p-st-caret')); } }
    function node(t){
      if(isVar(t)){ return el('i', '', t.charAt(1)); }
      if(t === 'sq' || t === 'cube' || t === 'inv'){ return el('sup', 'p-st-sup', t === 'sq' ? '2' : t === 'cube' ? '3' : '−1'); }
      return document.createTextNode(shown(t));
    }
    function run(into, from, to){ for(var j = from; j < to; j++){ caretAt(into, j); into.appendChild(node(tokens[j])); } }
    while(i < tokens.length){
      var g = groups[i], t = tokens[i];
      if(g){
        var f = el('span', 'p-st-frac'), top = el('span', 'p-st-top'), bot = el('span', 'p-st-bot');
        run(top, i, g.bar); caretAt(top, g.bar);
        run(bot, g.bar + 1, g.end); caretAt(bot, g.end);     /* the caret after the bottom's last digit stays under the bar */
        if(!bot.childNodes.length){ bot.appendChild(el('span', 'p-st-box')); }
        f.appendChild(top); f.appendChild(bot); parent.appendChild(f);
        i = g.end; continue;
      }
      if(t === '^' || t === 'E'){
        var s = i + 1, e = s;
        if(tokens[e] === '-'){ e++; }
        var d0 = e;
        while(e < tokens.length && (isDigit(tokens[e]) || (t === '^' && tokens[e] === '.')) && !groups[e]){ e++; }
        var raised = t === 'E' || ((e > d0 || e === tokens.length) && !NO_SUP[tokens[e]] && !groups[e]);
        if(raised){
          caretAt(parent, i);
          if(t === 'E'){ parent.appendChild(document.createTextNode('×10')); }
          var sup = el('sup', 'p-st-sup');
          run(sup, s, e); caretAt(sup, e);
          if(!sup.childNodes.length){ sup.appendChild(el('span', 'p-st-box')); }
          parent.appendChild(sup);
          i = e; continue;
        }
      }
      caretAt(parent, i); parent.appendChild(node(t)); i++;
    }
    caretAt(parent, tokens.length);
    return parent;
  }
  function valueNode(v, fmt, form){
    var p = parts(v, fmt, form), box = el('span', 'p-st-val');
    if(p.kind === 'dec'){
      box.appendChild(document.createTextNode(p.mant));
      if(p.exp !== null){ box.appendChild(document.createTextNode('×10')); box.appendChild(el('sup', 'p-st-sup', p.exp)); }
      return box;
    }
    if(p.neg){ box.appendChild(document.createTextNode('−')); }
    if(p.kind === 'mixed'){ box.appendChild(document.createTextNode(String(p.w))); }
    var f = el('span', 'p-st-frac');
    f.appendChild(el('span', 'p-st-top', p.n)); f.appendChild(el('span', 'p-st-bot', p.d));
    box.appendChild(f);
    return box;
  }

  /* The keys: [id, label, tokens it adds, kind, spoken name, 2nd label, 2nd tokens, 2nd spoken name].
     Listed five across, top row first: 20 function keys, then the number pad. */
  var KEYS = [
    ['2nd', '2nd', null, 'fn', 'Second set of functions'],
    ['mode', 'mode', null, 'fn', 'Mode: angle unit, number format, decimal places, clear memory'],
    ['left', '◀', null, 'fn', 'Move the cursor left'],
    ['right', '▶', null, 'fn', 'Move the cursor right'],
    ['del', 'delete', null, 'ctl', 'Delete the key before the cursor'],
    ['sin', 'sin', ['sin('], 'fn', 'Sine', 'sin⁻¹', ['asin('], 'Inverse sine'],
    ['cos', 'cos', ['cos('], 'fn', 'Cosine', 'cos⁻¹', ['acos('], 'Inverse cosine'],
    ['tan', 'tan', ['tan('], 'fn', 'Tangent', 'tan⁻¹', ['atan('], 'Inverse tangent'],
    ['ln', 'ln', ['ln('], 'fn', 'Natural log', 'eˣ', ['e', '^', '('], 'e to the power of'],
    ['log', 'log', ['log('], 'fn', 'Log base 10', '10ˣ', ['1', '0', '^', '('], '10 to the power of'],
    ['sq', 'x²', ['sq'], 'fn', 'Squared', '√', ['sqrt('], 'Square root'],
    ['pow', '^', ['^'], 'fn', 'To the power of', 'ˣ√', ['root'], 'Root: the number before it is which root'],
    ['inv', 'x⁻¹', ['inv'], 'fn', 'One over x', '∛', ['cbrt('], 'Cube root'],
    ['frac', 'n/d', ['frac'], 'fn', 'Fraction: the number before it goes on top', 'U n/d', ['U'], 'Mixed number: the whole number goes before it'],
    ['pi', 'π', ['pi'], 'fn', 'Pi', 'e', ['e'], 'e'],
    ['(', '(', ['('], 'fn', 'Open bracket', '%', ['%'], 'Percent'],
    [')', ')', [')'], 'fn', 'Close bracket'],
    ['xyz', 'x y z', null, 'fn', 'Variable. Tap again for y, z, t, a, b, c'],
    ['sto', 'sto→', ['sto'], 'fn', 'Store the answer in a variable: then pick the variable and press enter'],
    ['prb', 'prb', null, 'fn', 'Probability: nPr. Tap again for nCr, then factorial'],
    ['7', '7', ['7'], 'num'], ['8', '8', ['8'], 'num'], ['9', '9', ['9'], 'num'],
    ['/', '÷', ['/'], 'op', 'Divide'],
    ['clear', 'clear', null, 'ctl', 'Clear what you are typing'],
    ['4', '4', ['4'], 'num'], ['5', '5', ['5'], 'num'], ['6', '6', ['6'], 'num'],
    ['*', '×', ['*'], 'op', 'Times'],
    ['fd', 'f↔d', null, 'ctl', 'Switch the last answer between a decimal, a fraction and a mixed number'],
    ['1', '1', ['1'], 'num'], ['2', '2', ['2'], 'num'], ['3', '3', ['3'], 'num'],
    ['-', '−', ['-'], 'op', 'Minus'],
    ['ee', '×10ⁿ', ['E'], 'ctl', 'Times ten to the power of'],
    ['0', '0', ['0'], 'num'], ['.', '.', ['.'], 'num', 'Point'],
    ['neg', '(−)', ['-'], 'num', 'Negative', 'ans', ['ans'], 'The last answer'],
    ['+', '+', ['+'], 'op', 'Plus'],
    ['enter', 'enter', null, 'eq', 'Enter: work it out']
  ];
  /* these need a value in front: pressed first, they start from the last answer */
  var JOINS = { '+': 1, '*': 1, '/': 1, '^': 1, root: 1, '!': 1, sq: 1, cube: 1, inv: 1, '%': 1, frac: 1, nPr: 1, nCr: 1, sto: 1 };
  var KEPT_LINES = 12;
  function goodValue(v){
    if(typeof v === 'number'){ return isFinite(v); }
    return isQ(v) && safe(v.n) && safe(v.d) && v.d > 0;
  }

  /* calc(pane, wrap, onShut): the calculator, made once and kept; { toggle(), on() }. pane is the scratch pane it
     sits at the bottom of; it may grow up past the pane's top when the pane is short, but never past wrap. */
  function calc(pane, wrap, onShut){
    var kept = load(CALC, null) || {};
    var env = { angle: ['deg', 'rad', 'grad'].indexOf(kept.angle) >= 0 ? kept.angle : (kept.deg === false ? 'rad' : 'deg'),
                ans: goodValue(kept.ans) ? kept.ans : { n: 0, d: 1 }, vars: {} };
    var fmt = { num: ['norm', 'sci', 'eng'].indexOf(kept.num) >= 0 ? kept.num : 'norm',
                fix: Number.isInteger(kept.fix) && kept.fix >= 0 && kept.fix <= 9 ? kept.fix : -1 };
    VARS.forEach(function(v){ if(kept.vars && goodValue(kept.vars[v])){ env.vars[v] = kept.vars[v]; } });
    var lines = [];
    (Array.isArray(kept.lines) ? kept.lines : []).slice(-KEPT_LINES).forEach(function(l){
      if(l && Array.isArray(l.t) && l.t.length <= 200 && l.t.every(function(t){ return typeof t === 'string' && t.length < 8; }) && goodValue(l.v)){
        lines.push({ t: l.t, v: l.v, f: forms(l.v).indexOf(l.f) >= 0 ? l.f : 'dec' });
      }
    });
    var tokens = [], caret = 0, second = false, error = '', open = false, lastKey = '';
    var box = el('div', 'p-st-calc'), disp = el('div', 'p-st-disp'), screen = el('div', 'p-st-screen');
    var status = el('div', 'p-st-status'), list = el('div', 'p-st-list');
    screen.appendChild(status); screen.appendChild(list);
    var said = el('div', 'p-st-sr'), keys = el('div', 'p-st-keys'), modes = el('div', 'p-st-modes');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Calculator');
    box.hidden = true; modes.hidden = true;
    said.setAttribute('role', 'status');
    disp.appendChild(closeBtn('Close the calculator', function(){ toggle(); }));
    disp.appendChild(screen);
    box.appendChild(disp); box.appendChild(keys); box.appendChild(modes); box.appendChild(said);
    pane.appendChild(box);
    /* beside a workbook it may float up over the questions (Amil, Dec 15: "able to move out side of the scratch box
       like on top of the questions"), so it moves within the whole workbook area there, and keeps its own spot */
    var over = besideWorkbook(wrap);
    var moveFit = mover(box, over || pane.querySelector('.p-scr-page') || pane, over ? 'wb-calc-at' : 'scratch-calc-at', false);

    var btns = {};
    KEYS.forEach(function(k){
      var b = el('button', 'p-scr-btn p-st-key p-st-' + k[3] + ' p-st-k-' + (/^[a-z0-9]+$/.test(k[0]) ? k[0] : k[3]));
      b.type = 'button';
      b.addEventListener('click', function(){ press(k); });
      btns[k[0]] = b;
    });
    /* five across as listed; ten across puts each row of the number pad beside a row of functions */
    function order(wide){
      var ids = KEYS.map(function(k){ return k[0]; }), out = [];
      if(wide){ for(var r = 0; r < 4; r++){ out = out.concat(ids.slice(r * 5, r * 5 + 5), ids.slice(20 + r * 5, 25 + r * 5)); } }
      (wide ? out : ids).forEach(function(id){ keys.appendChild(btns[id]); });
    }
    function labels(){
      KEYS.forEach(function(k){
        var b = btns[k[0]], alt = second && k[5];
        b.textContent = alt ? k[5] : k[1];
        var name = alt ? k[7] : k[4];
        if(name){ b.setAttribute('aria-label', name); } else { b.removeAttribute('aria-label'); }
        b.classList.toggle('p-st-alt', !!alt);
      });
      btns['2nd'].setAttribute('aria-pressed', second ? 'true' : 'false');
    }
    function keep(){ store(CALC, { angle: env.angle, num: fmt.num, fix: fmt.fix, ans: env.ans, vars: env.vars, lines: lines.slice(-KEPT_LINES) }); }

    /* the screen: a line of settings, the sums so far with their answers on the right, and the one being typed */
    var NAMES = { deg: 'Deg', rad: 'Rad', grad: 'Grad', norm: 'Norm', sci: 'Sci', eng: 'Eng' };
    function rowBtn(cls, label, fn){
      var b = el('button', cls); b.type = 'button'; b.setAttribute('aria-label', label);
      b.addEventListener('click', fn); return b;
    }
    function draw(){
      status.textContent = NAMES[env.angle] + ' · ' + NAMES[fmt.num] + ' · ' + (fmt.fix < 0 ? 'Float' : 'Fix ' + fmt.fix) + (second ? ' · 2nd' : '');
      list.textContent = '';
      lines.forEach(function(l){
        var row = el('div', 'p-st-row');
        var a = rowBtn('p-st-in', 'Bring back ' + written(l.t), function(){ tokens = l.t.slice(); caret = tokens.length; error = ''; lastKey = ''; draw(); });
        typeset(a, l.t, -1);
        var b = rowBtn('p-st-ans', 'Use the answer ' + plain(l.v, fmt, l.f), function(){ error = ''; lastKey = ''; insert(valueTokens(l.v), true); draw(); });
        b.appendChild(valueNode(l.v, fmt, l.f));
        row.appendChild(a); row.appendChild(b); list.appendChild(row);
      });
      var now = el('div', 'p-st-row p-st-now'), typing = typeset(el('div', 'p-st-in'), tokens, caret), side = el('div', 'p-st-ans p-st-dim');
      if(error){ side.textContent = WHY[error] || WHY.syntax; side.className = 'p-st-ans p-st-bad'; }
      else if(tokens.length){ try{ var v = evaluate(tokens, env, false); side.appendChild(valueNode(v, fmt, firstForm(v, tokens))); }catch(e){} }
      now.appendChild(typing); now.appendChild(side); list.appendChild(now);
      list.scrollTop = list.scrollHeight;
    }
    function insert(ins, asValue){
      if(!ins){ return; }
      /* pressed first, + × ÷ and the like carry on from the last answer */
      if(!tokens.length && !asValue && JOINS[ins[0]]){ tokens = ['ans']; caret = 1; }
      if(tokens.length + ins.length > 200){ return; }
      tokens = tokens.slice(0, caret).concat(ins, tokens.slice(caret));
      caret += ins.length;
    }
    /* one key, several meanings: tapping it again swaps what it just put in for the next one */
    function cycle(id, list){
      var at = list.indexOf(tokens[caret - 1]);
      if(lastKey === id && at >= 0){ tokens[caret - 1] = list[(at + 1) % list.length]; } else { insert([list[0]]); }
    }
    function press(k){
      var id = k[0], last = tokens[caret - 1];
      if(id === '2nd'){ second = !second; labels(); draw(); return; }
      var ins = second && k[6] ? k[6] : k[2];
      if(second){ second = false; labels(); }
      error = '';
      if(id === 'mode'){ showModes(modes.hidden); lastKey = id; return; }
      if(id === 'left'){ caret = Math.max(0, caret - 1); }
      else if(id === 'right'){ caret = Math.min(tokens.length, caret + 1); }
      else if(id === 'del'){ if(caret > 0){ tokens.splice(caret - 1, 1); caret--; } }
      else if(id === 'clear'){ tokens = []; caret = 0; }
      else if(id === 'fd'){
        var l = lines[lines.length - 1];
        if(l){ var fs = forms(l.v); l.f = fs[(fs.indexOf(l.f) + 1) % fs.length]; keep(); said.textContent = plain(l.v, fmt, l.f); }
      }
      else if(id === 'enter'){
        if(!tokens.length){ return; }
        try{
          var v = evaluate(tokens, env, true);
          env.ans = v;
          lines.push({ t: tokens, v: v, f: firstForm(v, tokens) });
          if(lines.length > KEPT_LINES){ lines.shift(); }
          said.textContent = written(tokens) + ' equals ' + plain(v, fmt, lines[lines.length - 1].f);
          tokens = []; caret = 0; keep();
        }catch(e){ error = e.calc || 'syntax'; said.textContent = WHY[error]; }
      }
      else if(id === 'xyz'){ cycle(id, VARS); }
      else if(id === 'prb'){ cycle(id, PRB); }
      else if(id === 'ee' && !isNumTok(last)){ ins = null; }   /* "times ten to the" only follows a number */
      else { insert(ins); }
      lastKey = id;
      draw();
    }

    /* mode: the settings, in place of the keys until Done */
    function chips(title, list, current, onPick){
      modes.appendChild(el('h3', '', title));
      var row = el('div', 'p-scr-row'); modes.appendChild(row);
      list.forEach(function(o){
        var b = el('button', 'p-scr-btn', o[1]); b.type = 'button';
        b.setAttribute('aria-pressed', o[0] === current ? 'true' : 'false');
        b.addEventListener('click', function(){ onPick(o[0]); keep(); showModes(true); draw(); });
        row.appendChild(b);
      });
      return row;
    }
    function showModes(on){
      modes.hidden = !on; keys.hidden = on;
      btns.mode.setAttribute('aria-expanded', on ? 'true' : 'false');
      if(!on){ return; }
      modes.textContent = '';
      chips('Angles', [['deg', 'Degrees'], ['rad', 'Radians'], ['grad', 'Grads']], env.angle, function(v){ env.angle = v; });
      chips('Answers', [['norm', 'Normal'], ['sci', 'Scientific'], ['eng', 'Engineering']], fmt.num, function(v){ fmt.num = v; });
      chips('Decimal places', [[-1, 'Float']].concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function(n){ return [n, String(n)]; })), fmt.fix, function(v){ fmt.fix = v; });
      var have = VARS.filter(function(v){ return env.vars[v] !== undefined; });
      modes.appendChild(el('h3', '', 'Memory'));
      modes.appendChild(el('p', 'p-st-mem', have.length ? have.map(function(v){ return v.charAt(1) + ' = ' + plain(env.vars[v], { num: 'norm', fix: -1 }, 'frac'); }).join('   ') : 'No variables stored. Type a number, then sto→, x y z, enter.'));
      var row = el('div', 'p-scr-row'); modes.appendChild(row);
      function act(text, fn){ var b = el('button', 'p-scr-btn', text); b.type = 'button'; b.addEventListener('click', fn); row.appendChild(b); return b; }
      act('Clear variables', function(){ env.vars = {}; keep(); showModes(true); });
      act('Clear the screen', function(){ lines = []; tokens = []; caret = 0; error = ''; keep(); draw(); showModes(false); });
      act('Done', function(){ showModes(false); }).classList.add('p-st-eq');
    }

    /* Five keys across, taller than wide like a phone's calculator (Amil, Dec 15: "make the calc more vertical than
       horizontal"; it used to go ten across from 430px). Ten across only when the five-across calculator would not fit
       the height (a phone on its side, or a short pane under a workbook) and there is room for ten. Never taller than
       the space under the workbook's bar. */
    var TALL = 600;
    function fit(){
      if(!open){ return; }
      var wide = pane.clientWidth >= 430 && wrap.clientHeight < TALL;
      if(box.classList.contains('p-st-wide') !== wide || !keys.childNodes.length){ box.classList.toggle('p-st-wide', wide); order(wide); }
      box.classList.toggle('p-st-float', pane.clientWidth > box.offsetWidth + 1);
      box.style.maxHeight = Math.max(160, wrap.clientHeight) + 'px';
      moveFit();
    }
    var ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
    if(ro){ ro.observe(pane); ro.observe(wrap); } else { window.addEventListener('resize', fit); }
    function toggle(){
      open = !open; box.hidden = !open;
      if(open){ fit(); draw(); }
      if(onShut){ onShut(open); }
      return open;
    }
    labels();
    return { toggle: toggle, on: function(){ return open; } };
  }

  /* =====================================================================
     The periodic table
     ===================================================================== */
  var RAW = '1 H Hydrogen 1.008 2.1 n|2 He Helium 4.003 - g|3 Li Lithium 6.941 1.0 m|4 Be Beryllium 9.012 1.5 m|5 B Boron 10.81 2.0 d|6 C Carbon 12.01 2.5 n|7 N Nitrogen 14.01 3.0 n|8 O Oxygen 16.00 3.5 n|9 F Fluorine 19.00 4.0 n|10 Ne Neon 20.18 - g|' +
    '11 Na Sodium 22.99 0.93 m|12 Mg Magnesium 24.31 1.2 m|13 Al Aluminum 26.98 1.5 m|14 Si Silicon 28.09 1.8 d|15 P Phosphorus 30.97 2.1 n|16 S Sulfur 32.07 2.5 n|17 Cl Chlorine 35.45 3.0 n|18 Ar Argon 39.95 - g|' +
    '19 K Potassium 39.10 0.82 m|20 Ca Calcium 40.08 1.0 m|21 Sc Scandium 44.96 1.36 m|22 Ti Titanium 47.87 1.54 m|23 V Vanadium 50.94 1.63 m|24 Cr Chromium 52.00 1.66 m|25 Mn Manganese 54.94 1.55 m|26 Fe Iron 55.85 1.83 m|27 Co Cobalt 58.93 1.88 m|28 Ni Nickel 58.69 1.91 m|29 Cu Copper 63.55 1.90 m|30 Zn Zinc 65.38 1.65 m|31 Ga Gallium 69.72 1.6 m|32 Ge Germanium 72.63 1.8 d|33 As Arsenic 74.92 2.0 d|34 Se Selenium 78.97 2.4 n|35 Br Bromine 79.90 2.8 n|36 Kr Krypton 83.80 3.0 g|' +
    '37 Rb Rubidium 85.47 0.82 m|38 Sr Strontium 87.62 0.95 m|39 Y Yttrium 88.91 1.22 m|40 Zr Zirconium 91.22 1.33 m|41 Nb Niobium 92.91 1.6 m|42 Mo Molybdenum 95.95 2.16 m|43 Tc Technetium (98) 1.9 m|44 Ru Ruthenium 101.1 2.2 m|45 Rh Rhodium 102.9 2.28 m|46 Pd Palladium 106.4 2.20 m|47 Ag Silver 107.9 1.93 m|48 Cd Cadmium 112.4 1.69 m|49 In Indium 114.8 1.7 m|50 Sn Tin 118.7 1.8 m|51 Sb Antimony 121.8 1.9 d|52 Te Tellurium 127.6 2.1 d|53 I Iodine 126.9 2.5 n|54 Xe Xenon 131.3 2.6 g|' +
    '55 Cs Cesium 132.9 0.79 m|56 Ba Barium 137.3 0.89 m|57 La Lanthanum 138.9 1.10 m|58 Ce Cerium 140.1 1.12 m|59 Pr Praseodymium 140.9 1.13 m|60 Nd Neodymium 144.2 1.14 m|61 Pm Promethium (145) 1.13 m|62 Sm Samarium 150.4 1.17 m|63 Eu Europium 152.0 1.2 m|64 Gd Gadolinium 157.3 1.2 m|65 Tb Terbium 158.9 1.2 m|66 Dy Dysprosium 162.5 1.22 m|67 Ho Holmium 164.9 1.23 m|68 Er Erbium 167.3 1.24 m|69 Tm Thulium 168.9 1.25 m|70 Yb Ytterbium 173.0 1.1 m|71 Lu Lutetium 175.0 1.27 m|' +
    '72 Hf Hafnium 178.5 1.3 m|73 Ta Tantalum 180.9 1.5 m|74 W Tungsten 183.8 2.36 m|75 Re Rhenium 186.2 1.9 m|76 Os Osmium 190.2 2.2 m|77 Ir Iridium 192.2 2.20 m|78 Pt Platinum 195.1 2.28 m|79 Au Gold 197.0 2.54 m|80 Hg Mercury 200.6 2.00 m|81 Tl Thallium 204.4 1.8 m|82 Pb Lead 207.2 1.9 m|83 Bi Bismuth 209.0 1.9 m|84 Po Polonium (209) 2.0 d|85 At Astatine (210) 2.2 d|86 Rn Radon (222) - g|' +
    '87 Fr Francium (223) 0.7 m|88 Ra Radium (226) 0.9 m|89 Ac Actinium (227) 1.1 m|90 Th Thorium 232.0 1.3 m|91 Pa Protactinium 231.0 1.5 m|92 U Uranium 238.0 1.38 m|93 Np Neptunium (237) 1.36 m|94 Pu Plutonium (244) 1.28 m|95 Am Americium (243) 1.13 m|96 Cm Curium (247) 1.28 m|97 Bk Berkelium (247) 1.3 m|98 Cf Californium (251) 1.3 m|99 Es Einsteinium (252) 1.3 m|100 Fm Fermium (257) 1.3 m|101 Md Mendelevium (258) 1.3 m|102 No Nobelium (259) 1.3 m|103 Lr Lawrencium (262) - m|' +
    '104 Rf Rutherfordium (267) - m|105 Db Dubnium (268) - m|106 Sg Seaborgium (269) - m|107 Bh Bohrium (270) - m|108 Hs Hassium (277) - m|109 Mt Meitnerium (278) - m|110 Ds Darmstadtium (281) - m|111 Rg Roentgenium (282) - m|112 Cn Copernicium (285) - m|113 Nh Nihonium (286) - m|114 Fl Flerovium (289) - m|115 Mc Moscovium (290) - m|116 Lv Livermorium (293) - m|117 Ts Tennessine (294) - m|118 Og Oganesson (294) - g';
  var KIND = { m: 'metal', n: 'nonmetal', d: 'metalloid', g: 'noble gas' };
  var EL = RAW.split('|').map(function(r){ var p = r.split(' '); return { z: +p[0], s: p[1], n: p[2], m: p[3], en: p[4], k: p[5] }; });
  /* [row, column] on an 18-wide grid; rows 9 and 10 are the two f-block rows under the table */
  function pos(z){
    var starts = [[1, 1], [3, 2], [11, 3], [19, 4], [37, 5], [55, 6], [87, 7]], per = 1;
    starts.forEach(function(s){ if(z >= s[0]){ per = s[1]; } });
    if(z === 1){ return [1, 1]; }
    if(z === 2){ return [1, 18]; }
    var o = z - starts[per - 1][0];
    if(per <= 3){ return [per, o < 2 ? o + 1 : o + 11]; }
    if((z >= 57 && z <= 71) || (z >= 89 && z <= 103)){ return [per === 6 ? 9 : 10, z - (per === 6 ? 57 : 89) + 3]; }
    if(per >= 6 && o >= 2){ o -= 14; }
    return [per, o + 1];
  }
  function groupName(c){ return c <= 2 ? c + 'A' : c >= 13 ? (c - 10) + 'A' : 'B'; }
  function place(node, row, col){ node.style.gridRow = String(row); node.style.gridColumn = String(col); return node; }

  /* table(page, onShut): the periodic table over the paper, made once and kept; { toggle(), on() } */
  function table(page, onShut){
    var open = false, picked = null;
    var box = el('div', 'p-st-table'), info = el('div', 'p-st-info'), big = el('b', 'p-st-big'), what = el('div', 'p-st-what');
    var scroll = el('div', 'p-st-scroll'), grid = el('div', 'p-st-grid');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Periodic table');
    box.hidden = true;
    what.setAttribute('role', 'status');
    info.appendChild(big); info.appendChild(what);
    info.appendChild(closeBtn('Close the periodic table', function(){ toggle(); }));
    function tell(e){
      what.textContent = '';
      if(!e){
        big.textContent = '';
        what.appendChild(el('div', 'p-st-line', 'Tap an element for its name, kind, electronegativity, group, valence electrons and period.'));
        return;
      }
      var p = pos(e.z), f = p[0] >= 9, c = f ? 3 : p[1], a = (c <= 2 || c >= 13) ? (c <= 2 ? c : c - 10) : null;
      big.textContent = e.s;
      var head = el('div', 'p-st-line'); head.appendChild(el('strong', '', e.n)); head.appendChild(document.createTextNode(' · Z = ' + e.z));
      what.appendChild(head);
      what.appendChild(el('div', 'p-st-line', 'Molar mass ' + e.m + ' g/mol · ' + KIND[e.k] + (e.en !== '-' ? ' · EN ' + e.en : '')));
      what.appendChild(el('div', 'p-st-line', 'Group ' + (f ? '3 (f-block)' : c + (a ? ' (' + a + 'A): ' + (e.z === 2 ? 2 : a) + ' valence e⁻' : '')) +
        ' · period ' + (f ? p[0] - 3 : p[0])));
    }
    for(var c = 1; c <= 18; c++){
      var g = place(el('div', 'p-st-gh'), 1, c);
      g.appendChild(document.createTextNode(String(c)));
      if(c <= 2 || c >= 13){ g.appendChild(el('span', '', groupName(c))); }
      grid.appendChild(g);
    }
    EL.forEach(function(e){
      var p = pos(e.z), b = el('button', 'p-st-el p-st-kind-' + e.k + (p[0] >= 9 ? ' p-st-fb' : ''));
      b.type = 'button';
      b.setAttribute('aria-label', e.n + ', ' + e.z);
      b.setAttribute('aria-pressed', 'false');
      b.appendChild(el('span', 'p-st-z', e.z)); b.appendChild(el('b', '', e.s)); b.appendChild(el('span', 'p-st-m', e.m));
      b.addEventListener('click', function(){
        if(picked){ picked.setAttribute('aria-pressed', 'false'); }
        picked = b; b.setAttribute('aria-pressed', 'true'); tell(e);
      });
      grid.appendChild(place(b, p[0] + (p[0] >= 9 ? 1 : 0) + 1, p[1]));
    });
    grid.appendChild(place(el('div', 'p-st-f', '57–71'), 7, 3));
    grid.appendChild(place(el('div', 'p-st-f', '89–103'), 8, 3));
    scroll.appendChild(grid);
    box.appendChild(info); box.appendChild(scroll);
    box.appendChild(el('p', 'p-st-note', 'Top: atomic number. Bottom: molar mass in g/mol (in brackets: the longest-lived isotope). ' +
      'Bright outline: nonmetals. Dashed: metalloids. Shaded: noble gases. EN uses your Ch 10 slide 33 values where it lists the element.'));
    /* beside a workbook it sits in the pane, not the paper, so the paper's edges don't cut it off when it floats up
       over the questions. It opens over the paper, and where the paper is short (the closed Duo held upright) it
       is as tall as scratch paper on its own would be, reaching up over the tool bar, so it shows more than a row. */
    var pane = page.parentNode, over = besideWorkbook(page.closest && page.closest('.p-scr-wrap'));
    (over ? pane : page).appendChild(box);
    var moved = mover(box, over || page, over ? 'wb-table-at' : 'scratch-table-at', true);
    function fit(){
      if(over && !box.hidden){
        var tall = Math.max(page.offsetHeight, Math.min(over.clientHeight, 440));
        box.style.left = page.offsetLeft + 'px'; box.style.width = page.offsetWidth + 'px';
        box.style.top = (page.offsetTop + page.offsetHeight - tall) + 'px'; box.style.height = tall + 'px';
      }
      moved();
    }
    var ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
    if(ro){ ro.observe(page); } else { window.addEventListener('resize', fit); }
    tell(null);
    function toggle(){
      open = !open; box.hidden = !open;
      if(open){ fit(); }
      if(onShut){ onShut(open); }
      return open;
    }
    return { toggle: toggle, on: function(){ return open; } };
  }

  window.ScratchTools = {
    calc: calc, table: table,
    /* the periodic table tool can be switched off on the phone's More tab */
    tableOn: function(){ return load(TABLE, 'on') !== 'off'; },
    setTableOn: function(on){ return store(TABLE, on ? 'on' : 'off'); },
    _test: { evaluate: evaluate, plain: plain, forms: forms, firstForm: firstForm, written: written, valueTokens: valueTokens, EL: EL, pos: pos }
  };
})();
