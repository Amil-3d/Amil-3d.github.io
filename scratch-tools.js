/* Scratch tools (scratch-tools.js): a scientific calculator and a periodic table that open over scratch paper
   (Amil, Dec 15 2026). Only the phone app loads this file (phone.html) and asks for the tools; panel-scratch.js adds
   their buttons to its tool bar when the page asks (the last argument of Scratch.mount), so the full panel's scratch
   paper is as it was.
     Calculator: on scratch paper on its own and beside a workbook. It sits at the bottom of the scratch pane, five
     keys across on a narrow phone and nine across from 430px (the Duo closed), so the paper above stays in reach.
     It works the sum out itself from the keys pressed (no eval, the page's rules forbid it anyway): + − × ÷, powers
     and roots, brackets, sin cos tan and their inverses in degrees or radians, ln, log, e^x, 10^x, n!, 1/x, π, e,
     EE and Ans. 2nd shows the second set. A number next to a bracket, π or a function multiplies (2π, 3(4)).
     Brackets left open are closed for you. The answer shows as you type; = keeps it as Ans.
     Periodic table: on scratch paper on its own only. The same table as the study kit's (ptable.js in the data repo):
     atomic number, symbol and molar mass in each cell; tap one for its name, kind, electronegativity, group, valence
     electrons and period. EN: the CHEM 1035 slide table (Ch 10 slide 33) where it lists the element, Pauling
     values otherwise. It can be switched off on the phone's More tab (kept on the phone under "scratch-table").
   Nothing here is sent anywhere. The angle unit and Ans are kept on the device (localStorage, "scratch-calc"). */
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

  /* =====================================================================
     The sums. A sum is a list of keys pressed ("tokens"): digits, '.', 'E', + - * / ^, root, brackets, the
     functions (each with its bracket: 'sin('), pi, e, ans, and the ones that follow a value: ! sq cube inv.
     ===================================================================== */
  var WHY = { syntax: 'Check what you typed', zero: 'Can’t divide by 0', nan: 'Not a real number', big: 'Too big to show',
              undef: 'Undefined', fact: 'n! needs a whole number from 0 to 170' };
  function fail(why){ var e = new Error(why); e.calc = why; throw e; }
  function tiny(v){ return Math.abs(v) < 1e-15 ? 0 : v; }
  function rad(x, env){ return env.deg ? x * Math.PI / 180 : x; }
  function ang(x, env){ return env.deg ? x * 180 / Math.PI : x; }
  var FUNCS = {
    'sin(': function(x, env){ return tiny(Math.sin(rad(x, env))); },
    'cos(': function(x, env){ return tiny(Math.cos(rad(x, env))); },
    'tan(': function(x, env){ var a = rad(x, env); if(Math.abs(Math.cos(a)) < 1e-15){ fail('undef'); } return tiny(Math.tan(a)); },
    'asin(': function(x, env){ return ang(Math.asin(x), env); },
    'acos(': function(x, env){ return ang(Math.acos(x), env); },
    'atan(': function(x, env){ return ang(Math.atan(x), env); },
    'ln(': function(x){ if(x === 0){ fail('undef'); } return Math.log(x); },
    'log(': function(x){ if(x === 0){ fail('undef'); } return Math.log10(x); },
    'sqrt(': function(x){ return Math.sqrt(x); },
    'cbrt(': function(x){ return Math.cbrt(x); }
  };
  function fact(n){
    if(n < 0 || n > 170 || Math.round(n) !== n){ fail('fact'); }
    var out = 1; for(var k = 2; k <= n; k++){ out *= k; } return out;
  }
  /* the n-th root of x: a negative number has a real odd root */
  function root(n, x){
    if(n === 0){ fail('undef'); }
    if(x < 0 && Math.round(n) === n && Math.abs(n) % 2 === 1){ return -Math.pow(-x, 1 / n); }
    return Math.pow(x, 1 / n);
  }
  function isDigit(t){ return t !== undefined && t.length === 1 && t >= '0' && t <= '9'; }
  function startsValue(t){ return isDigit(t) || t === '.' || t === '(' || t === 'pi' || t === 'e' || t === 'ans' || (t !== undefined && FUNCS.hasOwnProperty(t)); }
  /* Works a sum out, in the usual order: brackets and functions, then ! and powers (2^3^2 is 2^9, and −3² is −9),
     then × and ÷ (a value straight after another multiplies), then + and −. Throws with .calc set to a key of WHY. */
  function evaluate(tokens, env){
    var i = 0;
    function peek(){ return tokens[i]; }
    function number(){
      var s = '';
      while(isDigit(peek()) || peek() === '.'){ s += tokens[i++]; }
      if(peek() === 'E'){
        i++; s += 'e';
        if(peek() === '-'){ i++; s += '-'; } else if(peek() === '+'){ i++; }
        var d = '';
        while(isDigit(peek())){ d += tokens[i++]; }
        if(!d){ fail('syntax'); }
        s += d;
      }
      if(!/^(\d+\.?\d*|\.\d+)(e-?\d+)?$/.test(s)){ fail('syntax'); }
      return Number(s);
    }
    function primary(){
      var t = peek();
      if(isDigit(t) || t === '.'){ return number(); }
      i++;
      if(t === 'pi'){ return Math.PI; }
      if(t === 'e'){ return Math.E; }
      if(t === 'ans'){ return env.ans; }
      if(t === '(' || (t !== undefined && FUNCS.hasOwnProperty(t))){
        var v = expr();
        if(peek() === ')'){ i++; } else if(peek() !== undefined){ fail('syntax'); }   /* a bracket left open at the end closes itself */
        return t === '(' ? v : FUNCS[t](v, env);
      }
      return fail('syntax');
    }
    function postfix(){
      var v = primary(), t;
      while((t = peek()) === '!' || t === 'sq' || t === 'cube' || t === 'inv'){
        i++;
        if(t === 'inv' && v === 0){ fail('zero'); }
        v = t === '!' ? fact(v) : t === 'sq' ? v * v : t === 'cube' ? v * v * v : 1 / v;
      }
      return v;
    }
    function power(){
      var v = postfix();
      if(peek() === '^'){ i++; return Math.pow(v, unary()); }
      if(peek() === 'root'){ i++; return root(v, unary()); }
      return v;
    }
    function unary(){
      if(peek() === '-'){ i++; return -unary(); }
      if(peek() === '+'){ i++; return unary(); }
      return power();
    }
    function term(){
      var v = unary(), t;
      for(;;){
        t = peek();
        if(t === '*'){ i++; v *= unary(); }
        else if(t === '/'){ i++; var d = unary(); if(d === 0){ fail('zero'); } v /= d; }
        else if(startsValue(t)){ v *= power(); }
        else { return v; }
      }
    }
    function expr(){
      var v = term(), t;
      while((t = peek()) === '+' || t === '-'){ i++; v = t === '+' ? v + term() : v - term(); }
      return v;
    }
    if(!tokens.length){ fail('syntax'); }
    var out = expr();
    if(i < tokens.length){ fail('syntax'); }
    if(isNaN(out)){ fail('nan'); }
    if(!isFinite(out)){ fail('big'); }
    return out;
  }
  /* A number as the display shows it: ten significant figures, so 0.1 + 0.2 reads 0.3; E notation from 1E10 up and
     below 1E-6; a real minus sign. */
  function show(v){
    if(v === 0){ return '0'; }
    var a = Math.abs(v), s;
    if(a >= 1e10 || a < 1e-6){
      var p = v.toExponential(9).split('e');
      s = String(Number(p[0])) + 'E' + String(Number(p[1]));
    } else {
      s = String(Number(v.toPrecision(10)));
    }
    return s.replace(/-/g, '−');
  }
  var SHOW = { '*': '×', '/': '÷', '-': '−', pi: 'π', ans: 'Ans', sq: '²', cube: '³', inv: '⁻¹', root: 'ˣ√',
               'asin(': 'sin⁻¹(', 'acos(': 'cos⁻¹(', 'atan(': 'tan⁻¹(', 'sqrt(': '√(', 'cbrt(': '∛(' };
  function written(tokens){ return tokens.map(function(t){ return SHOW[t] || t; }).join(''); }

  /* The keys: [id, label, tokens it adds, kind, spoken name, 2nd label, 2nd tokens, 2nd spoken name] */
  var KEYS = [
    ['2nd', '2nd', null, 'fn', 'Second set of functions'],
    ['sin', 'sin', ['sin('], 'fn', 'Sine', 'sin⁻¹', ['asin('], 'Inverse sine'],
    ['cos', 'cos', ['cos('], 'fn', 'Cosine', 'cos⁻¹', ['acos('], 'Inverse cosine'],
    ['tan', 'tan', ['tan('], 'fn', 'Tangent', 'tan⁻¹', ['atan('], 'Inverse tangent'],
    ['deg', 'Deg', null, 'fn', ''],
    ['sq', 'x²', ['sq'], 'fn', 'Squared', 'x³', ['cube'], 'Cubed'],
    ['pow', 'xʸ', ['^'], 'fn', 'To the power of', 'ˣ√', ['root'], 'Root: the number before it is which root'],
    ['sqrt', '√', ['sqrt('], 'fn', 'Square root', '∛', ['cbrt('], 'Cube root'],
    ['ln', 'ln', ['ln('], 'fn', 'Natural log', 'eˣ', ['e', '^', '('], 'e to the power of'],
    ['log', 'log', ['log('], 'fn', 'Log base 10', '10ˣ', ['1', '0', '^', '('], '10 to the power of'],
    ['pi', 'π', ['pi'], 'fn', 'Pi'],
    ['e', 'e', ['e'], 'fn', 'e'],
    ['(', '(', ['('], 'fn', 'Open bracket'],
    [')', ')', [')'], 'fn', 'Close bracket'],
    ['fact', 'n!', ['!'], 'fn', 'Factorial', 'x⁻¹', ['inv'], 'One over x'],
    ['7', '7', ['7'], 'num'], ['8', '8', ['8'], 'num'], ['9', '9', ['9'], 'num'],
    ['/', '÷', ['/'], 'op', 'Divide'],
    ['del', '⌫', null, 'ctl', 'Delete the last key'],
    ['4', '4', ['4'], 'num'], ['5', '5', ['5'], 'num'], ['6', '6', ['6'], 'num'],
    ['*', '×', ['*'], 'op', 'Times'],
    ['ac', 'AC', null, 'ctl', 'Clear'],
    ['1', '1', ['1'], 'num'], ['2', '2', ['2'], 'num'], ['3', '3', ['3'], 'num'],
    ['-', '−', ['-'], 'op', 'Minus'],
    ['ans', 'Ans', ['ans'], 'ctl', 'The last answer'],
    ['0', '0', ['0'], 'num'], ['.', '.', ['.'], 'num', 'Point'],
    ['ee', 'EE', ['E'], 'ctl', 'Times ten to the power of'],
    ['+', '+', ['+'], 'op', 'Plus'],
    ['=', '=', null, 'eq', 'Equals']
  ];
  /* five across as listed; nine across puts the number pad on the right, like a calculator on its side */
  var WIDE = ['2nd', 'sin', 'cos', 'tan', 'deg', '7', '8', '9', '/',
              'sq', 'pow', 'sqrt', 'ln', 'log', '4', '5', '6', '*',
              'pi', 'e', '(', ')', 'fact', '1', '2', '3', '-',
              'ans', 'ee', 'del', 'ac', '0', '.', '=', '+'];
  var JOINS = { '+': 1, '*': 1, '/': 1, '^': 1, root: 1, '!': 1, sq: 1, cube: 1, inv: 1 };   /* these need a value in front */

  /* calc(pane, wrap, onShut): the calculator, made once and kept; { toggle(), on() }. pane is the scratch pane it
     sits at the bottom of; it may grow up past the pane's top when the pane is short, but never past wrap. */
  function calc(pane, wrap, onShut){
    var kept = load(CALC, null) || {};
    var env = { deg: kept.deg !== false, ans: typeof kept.ans === 'number' && isFinite(kept.ans) ? kept.ans : 0 };
    var tokens = [], done = false, second = false, error = '', open = false;
    var box = el('div', 'p-st-calc'), disp = el('div', 'p-st-disp'), lines = el('div', 'p-st-lines');
    var exprEl = el('div', 'p-st-expr'), outEl = el('div', 'p-st-out'), said = el('div', 'p-st-sr'), keys = el('div', 'p-st-keys');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Calculator');
    box.hidden = true;
    said.setAttribute('role', 'status');
    disp.appendChild(closeBtn('Close the calculator', function(){ toggle(); }));
    lines.appendChild(exprEl); lines.appendChild(outEl); disp.appendChild(lines);
    box.appendChild(disp); box.appendChild(keys); box.appendChild(said);
    pane.appendChild(box);

    var btns = {}, byId = {};
    KEYS.forEach(function(k){
      byId[k[0]] = k;
      var b = el('button', 'p-scr-btn p-st-key p-st-' + k[3] + ' p-st-k-' + (/^[a-z0-9]+$/.test(k[0]) ? k[0] : k[3]));
      b.type = 'button';
      b.addEventListener('click', function(){ press(k); });
      btns[k[0]] = b;
    });
    function order(wide){
      (wide ? WIDE : KEYS.map(function(k){ return k[0]; })).forEach(function(id){ keys.appendChild(btns[id]); });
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
      btns.deg.textContent = env.deg ? 'Deg' : 'Rad';
      btns.deg.setAttribute('aria-label', env.deg ? 'Angles are in degrees. Tap for radians' : 'Angles are in radians. Tap for degrees');
    }
    function keep(){ store(CALC, { deg: env.deg, ans: env.ans }); }
    function draw(){
      exprEl.textContent = written(tokens) + (done ? ' =' : '');
      exprEl.scrollLeft = exprEl.scrollWidth;
      var text = '', cls = 'p-st-out';
      if(done){ text = show(env.ans); }
      else if(error){ text = WHY[error] || WHY.syntax; cls += ' p-st-bad'; }
      else if(!tokens.length){ text = '0'; cls += ' p-st-dim'; }
      else { try{ text = show(evaluate(tokens, env)); cls += ' p-st-dim'; }catch(e){ text = ''; } }
      outEl.textContent = text; outEl.className = cls;
    }
    function press(k){
      var id = k[0], last = tokens[tokens.length - 1];
      if(id === '2nd'){ second = !second; labels(); return; }
      error = '';
      if(id === 'deg'){ env.deg = !env.deg; keep(); labels(); if(done){ done = false; } draw(); return; }
      if(id === 'ac'){ tokens = []; done = false; }
      else if(id === 'del'){ if(done){ done = false; } else { tokens.pop(); } }   /* after =, Delete goes back to the sum to change it */
      else if(id === '='){
        if(!tokens.length || done){ return; }
        try{
          var v = evaluate(tokens, env);
          env.ans = v; done = true; keep();
          said.textContent = written(tokens) + ' equals ' + show(v);
        }catch(e){ error = e.calc || 'syntax'; said.textContent = WHY[error]; }
      }
      else {
        var ins = second && k[6] ? k[6] : k[2];
        if(id === 'ee' && (done || !(isDigit(last) || last === '.'))){ ins = null; }   /* EE only follows a number */
        if(ins){
          /* after =, a new number starts a new sum; + − × ÷ and the like carry on from the answer */
          if(done){ tokens = JOINS[ins[0]] || ins[0] === '-' ? ['ans'] : []; done = false; }
          else if(!tokens.length && JOINS[ins[0]]){ tokens = ['ans']; }
          if(tokens.length + ins.length <= 200){ tokens = tokens.concat(ins); }
        }
        if(second){ second = false; labels(); }
      }
      draw();
    }
    /* nine keys across from 430px; never taller than the space under the workbook's bar */
    function fit(){
      if(!open){ return; }
      var wide = pane.clientWidth >= 430;
      if(box.classList.contains('p-st-wide') !== wide || !keys.childNodes.length){ box.classList.toggle('p-st-wide', wide); order(wide); }
      box.classList.toggle('p-st-float', pane.clientWidth > box.offsetWidth + 1);
      box.style.maxHeight = Math.max(160, wrap.clientHeight) + 'px';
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
    page.appendChild(box);
    tell(null);
    function toggle(){
      open = !open; box.hidden = !open;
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
    _test: { evaluate: evaluate, show: show, written: written, EL: EL, pos: pos }
  };
})();
