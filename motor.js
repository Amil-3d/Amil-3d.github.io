/* The motor lab page (motor.html): sliders, results, charts and downloads. The math is motor-model.js, the shapes are
   motor-parts.js and the 3D is motor-view.js. A design lives in the address after #, so a link opens the same motor. */
import { FIRST, MAGNETS, STEELS, COOLING, COMBOS, REAL, SIX, analyse, curve, warm, compare, fits } from './motor-model.js';
import { parts, step, dxf, threeMF, bearingFor } from './motor-parts.js';
import { mount } from './motor-view.js';

const $ = id => document.getElementById(id);
function el(tag, cls, text){ const e = document.createElement(tag); if(cls){ e.className = cls; } if(text !== undefined){ e.textContent = text; } return e; }
const svg = (tag, at, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for(const k in at){ e.setAttribute(k, at[k]); } if(text !== undefined){ e.textContent = text; } return e; };
const sig = (v, n = 3) => { if(!isFinite(v)){ return 'no limit'; } if(!v){ return '0'; } const p = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)))); return (+v.toFixed(Math.min(6, p))).toLocaleString('en-US', { maximumFractionDigits: Math.min(6, p) }); };
const torque = t => Math.abs(t) < 1 ? [sig(t * 1000, t < .01 ? 2 : 3), 'mN·m'] : [sig(t), 'N·m'];
const tq = t => torque(t).join(' '), rpmText = n => (n >= 1000 ? Math.round(n / 10) * 10 : Math.round(n)).toLocaleString('en-US');
const AWG = [[.255, 30], [.321, 28], [.405, 26], [.511, 24], [.573, 23], [.644, 22], [.723, 21], [.812, 20], [1.024, 18], [1.291, 16]];

/* ---- the controls. why: one line on what the part does, shown while it is being changed ---- */
const mm = v => v + ' mm';
const GROUPS = {
  Size: [
    { k: 'stator', label: 'Stator diameter', min: 20, max: 100, step: 1, show: mm, why: 'A wider motor pushes further from the shaft and has room for more magnet, so torque grows with roughly the square of the diameter.' },
    { k: 'stack', label: 'Stack height', min: 4, max: 50, step: 1, show: mm, why: 'A taller stack is like more motors on one shaft: torque goes up in step, and so does the length of wire.' },
    { k: 'gap', label: 'Air gap', min: .2, max: 3, step: .1, show: mm, why: 'Air is the hardest part of the path for the field. Every bit of gap costs field strength, but printed parts need room to clear.' },
    { k: 'steel', label: 'Stator material', pick: Object.entries(STEELS).map(([k, s]) => [k, s.name]), why: 'Steel gathers the field into the teeth. Thin insulated sheets stop currents from swirling in the steel and heating it.' }
  ],
  Magnets: [
    { k: 'combo', label: 'Slots and poles', pick: COMBOS.map(([s, p]) => [s + ',' + p, s + ' slots, ' + p + ' poles']), why: 'More poles reverse the field more often per turn: a thinner ring and yoke will do, but the steel heats more at speed.' },
    { k: 'grade', label: 'Magnet grade', pick: Object.entries(MAGNETS).map(([k, m]) => [k, k + ', ' + m.br.toFixed(2) + ' T, up to ' + m.hot + ' °C']), why: 'A higher number is a stronger magnet. Plain grades start to lose strength for good at about 80 °C.' },
    { k: 'magnet', label: 'Magnet thickness', min: 1, max: 10, step: .5, show: mm, why: 'Thicker magnets push harder across the gap, with less to gain each time once they are a few times thicker than the gap.' },
    { k: 'cover', label: 'Magnet width', min: .5, max: 1, step: .01, show: (v, d, a) => a.g.magW.toFixed(1) + ' mm', why: 'Wider magnets fill more of the ring. The last bit adds little, because the field next to the joints mostly loops back.' },
    { k: 'flat', label: 'Magnet shape', pick: [['1', 'Flat blocks'], ['', 'Curved to fit']], why: 'Flat blocks are cheap and easy to find, but they cannot follow the ring, so they sit behind some extra air.' },
    { k: 'iron', label: 'Ring behind the magnets', pick: [['1', 'Steel'], ['', 'Printed plastic']], why: 'A steel ring closes the loop behind the magnets. Without it the field has to come back through air and gets weaker.' }
  ],
  Winding: [
    { k: 'turns', label: 'Turns on each tooth', min: 2, max: 120, step: 1, show: v => String(v), why: 'Turns trade speed for torque per amp. They only add steady torque by putting more copper in the slot, and that ends when the slot is full.' },
    { k: 'wire', label: 'Wire', pick: AWG.map(([m, g]) => [m, g + ' AWG, ' + m.toFixed(2) + ' mm']), why: 'Thicker wire has less resistance, so less heat for the same torque, as long as it still fits in the slot.' },
    { k: 'strands', label: 'Wires wound side by side', min: 1, max: 12, step: 1, show: v => String(v), why: 'Several thin wires together bend round a tooth more easily than one thick one with the same copper.' },
    { k: 'join', label: 'How the three phases join', pick: [['wye', 'Star (wye)'], ['delta', 'Delta']], why: 'Delta spins 1.73 times faster on the same battery and makes 1.73 times less torque per amp. The heat for a given torque is the same.' }
  ],
  Power: [
    { k: 'volts', label: 'Battery', min: 3.7, max: 51.8, step: 3.7, show: v => v.toFixed(1) + ' V, ' + Math.round(v / 3.7) + 'S', why: 'Voltage sets how fast it can go. It does not change the torque you get from an amp.' },
    { k: 'load', label: 'Load on the shaft', log: [.002, 10], show: v => tq(v), why: 'The load decides the current: the motor slows until it draws just enough amps to push back. Heat goes with the current squared. If you know the power instead, torque in N·m is 9.55 times watts divided by rpm.' },
    { k: 'amps', label: 'Speed controller limit', min: 5, max: 100, step: 5, show: v => v + ' A', why: 'The controller will not pass more than this, which caps the torque you can ask for in a burst.' },
    { k: 'cooling', label: 'Cooling', pick: Object.entries(COOLING).map(([k, c]) => [k, c.name]), why: 'The torque it can hold all day is set by how fast heat gets out. Cooling changes that and nothing else.' }
  ],
  Teeth: [
    { k: 'tooth', label: 'Tooth width', min: 1, max: 20, step: .1, show: mm, why: 'Teeth carry the field and slots carry the copper, and both want the same space. Too thin and the steel is full.' },
    { k: 'yoke', label: 'Steel behind the slots', min: 1, max: 15, step: .1, show: mm, why: 'This ring passes the field from one tooth to the next. It needs about half of what a tooth has.' },
    { k: 'depth', label: 'Slot depth', min: 2, max: 30, step: .5, show: (v, d, a) => a.g.hs.toFixed(1) + ' mm', why: 'Deeper slots hold more copper but leave a smaller hole for bearings.' },
    { k: 'opening', label: 'Slot opening', min: .5, max: 10, step: .1, show: mm, why: 'You need it to get the wire in. A wide one weakens the field a little and makes the motor feel notchy.' },
    { k: 'ring', label: 'Ring thickness', min: 1, max: 10, step: .5, show: mm, why: 'The ring only has to be thick enough to carry half a magnet of field. More is just weight.' }
  ]
};
const ALL = Object.values(GROUPS).flat();
const START = { ...FIRST, depth: 9, opening: 3, wire: .644, volts: 11.1 };

/* ---- the design, and the address that holds it ---- */
const KEYS = ['slots', 'poles', 'stator', 'stack', 'gap', 'magnet', 'cover', 'flat', 'grade', 'ring', 'iron', 'tooth', 'yoke', 'tip', 'depth', 'opening', 'turns', 'wire', 'strands', 'join', 'parallel', 'steel', 'volts', 'load', 'amps', 'cooling'];
const RANGE = { ...Object.fromEntries(ALL.filter(c => c.min).map(c => [c.k, [c.min, c.max]])), load: [0, 10], turns: [1, 200], ring: [.5, 12], tip: [.2, 8], parallel: [1, 4], wire: [.05, 3], tooth: [.5, 25], yoke: [.5, 20], opening: [.2, 15], magnet: [.5, 12] };
function read(){
  const d = { ...START }, q = new URLSearchParams(location.hash.slice(1));
  for(const k of KEYS){
    const v = q.get(k);
    if(v === null){ continue; }
    if(typeof START[k] === 'boolean'){ d[k] = v === '1'; }
    else if(typeof START[k] === 'number'){ const n = Number(v), [lo, hi] = RANGE[k] || [-Infinity, Infinity]; if(isFinite(n)){ d[k] = Math.min(hi, Math.max(lo, n)); } }
    else if((k === 'grade' && Object.hasOwn(MAGNETS, v)) || (k === 'steel' && Object.hasOwn(STEELS, v)) || (k === 'cooling' && Object.hasOwn(COOLING, v)) || (k === 'join' && (v === 'wye' || v === 'delta'))){ d[k] = v; }
  }
  if(!COMBOS.some(([s, p]) => s === d.slots && p === d.poles)){ d.slots = START.slots; d.poles = START.poles; }
  return d;
}
function link(){
  const q = new URLSearchParams();
  KEYS.forEach(k => { if(d[k] !== undefined && d[k] !== START[k]){ q.set(k, typeof d[k] === 'boolean' ? (d[k] ? '1' : '0') : typeof d[k] === 'number' ? +d[k].toPrecision(5) : d[k]); } });
  return q.toString();
}
let d = read(), a = analyse(d), past = [], view = null, group = 'Size', saveT = 0;
let before = null;                                  /* the motor the last change started from, for the dashed lines on the charts */

/* bigger motor, bigger teeth: the shape follows so one slider never leaves a design that makes no sense */
function change(k, v){
  const n = { ...d }, r1 = x => Math.max(.5, Math.round(x * 10) / 10);
  if(k === 'combo'){
    const [s, p] = v.split(',').map(Number), t = d.slots / s, y = d.poles / p;
    Object.assign(n, { slots: s, poles: p, tooth: r1(d.tooth * t), opening: r1(d.opening * t), yoke: r1(d.yoke * y), ring: Math.max(1, Math.round(d.ring * y * 2) / 2) });
  }else if(k === 'stator'){
    const t = v / d.stator;
    Object.assign(n, { stator: v, tooth: d.tooth * t, opening: d.opening * t, yoke: d.yoke * t, tip: d.tip * t, depth: (d.depth || a.g.hs) * t });
  }else if(typeof START[k] === 'boolean'){ n[k] = v === '1'; }
  else if(k === 'wire'){ n[k] = Number(v); }
  else{ n[k] = v; }
  return n;
}

/* ---- results ---- */
const TILES = [
  ['Speed', () => a.run.stalled ? ['0', 'rpm'] : [rpmText(a.run.rpm), 'rpm'], () => a.run.stalled],
  ['Steady torque', () => torque(a.holdRun.torque), () => a.holdRun.torque < d.load],
  ['Efficiency', () => [String(Math.round(a.run.eff * 100)), '%'], () => false],
  ['Winding temp', () => a.run.runaway || a.run.T > 400 ? ['400+', '°C'] : [String(Math.round(a.run.T)), '°C'], () => a.run.T > d.limit]
];
const tiles = TILES.map(([name]) => { const t = el('div', 'mo-tile'), b = el('b'), u = el('small'), w = el('span', 'mo-val'); w.append(b, u); t.append(el('span', 'mo-name', name), w); $('tiles').append(t); return { t, b, u }; });
/* under them, what those numbers depend on */
const more = el('div', 'mo-more'), loadBtn = el('button', 'mo-load'), kvNow = el('span'), ampNow = el('span'); loadBtn.type = 'button';
more.append(loadBtn, kvNow, ampNow); $('tiles').append(more);
const phone = () => innerWidth < 1000;
loadBtn.addEventListener('click', () => { openGroup('Power'); const r = rows.load; r.wrap.scrollIntoView({ block: phone() ? 'start' : 'nearest' }); r.input.focus({ preventScroll: true }); });
const pair = (host, name, v, u) => host.replaceChildren(document.createTextNode(name + ' '), el('b', '', v), document.createTextNode(u ? ' ' + u : ''));
const hangs = t => { const g = t / 9.81 / .1 * 1000; return g >= 1000 ? sig(g / 1000, 2) + ' kg' : +g.toPrecision(2) + ' g'; };
function showTiles(){
  const list = problems(), worst = list.find(p => p[0] === 'bad'), w = $('wont');
  TILES.forEach(([, get, bad], i) => { const [v, u] = a.room ? get() : ['–', '']; tiles[i].b.textContent = v; tiles[i].u.textContent = u; tiles[i].t.classList.toggle('long', v.length > 5); tiles[i].t.classList.toggle('bad', a.room && bad()); });
  $('tiles').classList.toggle('dead', list.some(p => p[3]));
  pair(loadBtn, 'Load', ...torque(d.load)); loadBtn.setAttribute('aria-label', 'Load ' + tq(d.load) + '. Change it');
  pair(kvNow, 'Kv', a.room ? sig(a.kv, 2) : '–'); pair(ampNow, a.run.stalled ? 'Stalls at' : 'Draws', a.room ? sig(a.run.amps, 2) : '–', 'A');
  const last = a.room && !a.run.stalled ? (a.c = a.c || curve(d, a)).filter(p => p.burst >= a.holdRun.torque).at(-1) : null, knee = last && last.rpm > 0 && last.rpm < a.run.rpm ? Number(last.rpm.toPrecision(2)) : 0;   /* past this the voltage runs out before the heat does */
  w.hidden = !worst; if(worst && w.firstChild.textContent !== worst[2]){ w.firstChild.textContent = worst[2]; }
  $('plain').textContent = !a.room ? '' : 'Kv is speed for each volt with nothing on the shaft: ' + sig(a.kv, 2) + ' rpm per volt, so about ' + rpmText(a.free.rpm) + ' rpm on ' + d.volts.toFixed(1) + ' V. Steady torque is what it can hold all day without overheating, like ' + hangs(a.holdRun.torque) + ' hanging from a 10 cm arm.' + (knee ? ' The battery can only push that much below about ' + rpmText(knee) + ' rpm.' : '');
}
$('wont').addEventListener('click', () => { document.querySelector('.mo-checks').scrollIntoView({ block: phone() ? 'start' : 'nearest' }); $('checkhead').focus({ preventScroll: true }); });

const pct = r => { const p = (r - 1) * 100; return Math.abs(p) < .5 ? null : (p > 0 ? '+' : '−') + (Math.abs(p) >= 1000 ? 'over 1,000' : Math.abs(p) < 10 ? Math.abs(p).toFixed(1).replace(/\.0$/, '') : Math.round(Math.abs(p))) + '%'; };
const deg = x => (x.run.runaway || x.run.T > 400 ? 'over 400' : Math.round(x.run.T)) + ' °C';
function tell(from, label, why){                     /* what the last change did, against where it started */
  const out = $('said'), rows = !from ? [] : [['top speed', from.free.rpm, a.free.rpm], ['torque per amp', from.Ke, a.Ke], ['resistance', from.Rll, a.Rll], ['steady torque', from.hold.torque, a.hold.torque]];
  const diff = !from ? [] : rows.map(([n, x, y]) => [n, x ? pct(y / x) : null]).filter(r => r[1]);
  if(from && deg(from) !== deg(a)){ diff.push(['winding', deg(from) + ' to ' + deg(a)]); }
  const text = a.room && (!from || from.room) ? diff.map(([n, p]) => n + ' ' + p).join(', ') : '', no = problems().find(p => p[3]);
  out.replaceChildren(el('b', '', label + '.'), ' ', ...(no ? [el('b', 'mo-no', no[2] + '.'), ' '] : []), text ? text[0].toUpperCase() + text.slice(1) + '. ' : '', el('span', '', why));
  $('did').textContent = text ? diff.filter(([n]) => n !== 'resistance').map(([n, p]) => n + ' ' + p).join(', ').replace(/^./, c => c.toUpperCase()) : '';      /* the short of it over the motor, for a phone where the line above has scrolled away */
}

/* [how bad, the sentence, the short of it for the strip by the tiles, true when nobody could build it] */
function problems(){
  const out = [], bad = (t, short, never) => out.push(['bad', t, short, never]), warn = t => out.push(['warn', t]), r = a.run;
  if(!a.room){ bad('The teeth and the steel behind them leave no room for wire. Make the teeth or the steel behind the slots thinner, or the stator wider.', 'Cannot be built: no room for wire', true); return out; }
  if(a.fill > .5){ bad('The wire will not fit: it needs ' + Math.round(a.fill * 100) + '% of the slot as solid copper, and winding by hand gets to about 40%.', 'Cannot be built: the wire does not fit', true); }
  else if(a.fill > .4){ warn('The wire is a tight fit. ' + Math.round(a.fill * 100) + '% of the slot would be solid copper, and winding by hand gets to about 40%.'); }
  if(r.stalled){ bad(r.max > d.load ? 'It can start this load, but the hot winding lets less current through and it stops.' : 'It cannot turn this load. The most it can push from a stop is ' + tq(r.max) + ', with the winding at 80 °C.', 'It cannot turn this load'); }
  if(r.runaway || r.T > d.limit){ bad(r.runaway ? 'The winding burns up if this load stays on.' : r.T > 250 ? 'The winding burns up if this load stays on. It goes far past the ' + d.limit + ' °C this page allows.' : 'The winding settles at ' + Math.round(r.T) + ' °C, over the ' + d.limit + ' °C this page allows. It is fine for a short burst.', 'The winding gets too hot'); }
  if(r.body > a.magHot){ bad(r.runaway || r.body > 200 ? 'The magnets would be ruined. ' + d.grade + ' is only good to ' + a.magHot + ' °C.' : 'The magnets would reach about ' + Math.round(r.body) + ' °C, and ' + d.grade + ' is only good to ' + a.magHot + ' °C.', 'The magnets get too hot'); }
  else if(r.body > 60){ warn('The outside settles near ' + Math.round(r.body) + ' °C. PLA is soft by then, and PETG gives up near 80 °C.'); }
  if(d.steel !== 'none'){
    if(a.bT > 1.7){ bad('The teeth are full of field (' + a.bT.toFixed(2) + ' T). Widen them or use a thinner magnet.', 'The teeth are full of field'); }
    else if(a.bT > 1.55){ warn('The teeth are nearly full of field (' + a.bT.toFixed(2) + ' T), so extra magnet or current is partly wasted.'); }
    if(a.bY > 1.6){ warn('The steel behind the slots is too thin for the field it carries (' + a.bY.toFixed(2) + ' T).'); }
  }
  if(d.iron && a.bR > 1.7){ warn('The ring is too thin (' + a.bR.toFixed(2) + ' T), so field leaks out the back.'); }
  if(a.w.pull){ warn('With ' + d.slots + ' slots and ' + d.poles + ' poles the magnets always pull to one side, which shakes the shaft and wears bearings.'); }
  if(a.w.cogs < 40){ warn('It will feel notchy: only ' + a.w.cogs + ' steps a turn. 12 slots with 14 poles gives 84.'); }
  if(d.gap < .5){ warn('A ' + d.gap + ' mm gap needs machined parts. With printed ones, plan on 0.8 mm or more.'); }
  const rim = a.free.rpm * Math.PI / 30 * a.g.Rr / 1000;
  if(rim > 40){ warn('The magnets move at ' + Math.round(rim) + ' m/s with no load. Glue alone should not be trusted: wrap or sleeve the rotor.'); }
  if(!bearingFor(a.g)){ warn('The hole in the middle is too small for a bearing, so there is no printed mount for this one.'); }
  return out;
}
function showProblems(){
  const list = problems(), ul = $('checks');
  $('checkhead').textContent = list.some(p => p[3]) ? 'This one cannot be built yet' : list.some(p => p[0] === 'bad') ? 'This one will not work yet' : list.length ? 'Buildable, with a catch' : 'Looks buildable';
  ul.replaceChildren(...(list.length ? list : [['ok', 'The wire fits, the steel has room to spare and it stays cool at this load.']]).map(([s, t]) => { const li = el('li', s); li.append(el('span', 'mo-mark', { bad: 'Fix', warn: 'Watch', ok: 'Good' }[s]), el('span', '', t)); return li; }));
  if(a.room && a.fill > .4){ const b = el('button', 'btn', 'Fit the winding'); b.type = 'button'; b.addEventListener('click', fitWire); ul.firstChild.lastChild.append(b); }
}
/* the turns set the speed, so they stay and the wire gets thinner. Fewer turns only when the thinnest wire is still too much */
function fitWire(){
  const space = d.strands * d.wire ** 2 * .4 / a.fill;
  let best = null;
  for(let n = d.strands; n >= 1; n--){ AWG.forEach(([m]) => { const c = n * m * m; if(c <= space && (!best || c > best.c)){ best = { c, wire: m, strands: n }; } }); }
  const next = best ? { ...d, wire: best.wire, strands: best.strands } : { ...d, wire: AWG[0][0], strands: 1, turns: Math.max(2, Math.floor(d.turns * space / AWG[0][0] ** 2)) }, same = next.turns === d.turns;
  load(next, 'A winding that fits', (same ? 'The same ' : 'Down to ') + next.turns + ' turns in ' + AWG.find(([m]) => m === next.wire)[1] + ' AWG' + (next.strands > 1 ? ', ' + next.strands + ' side by side' : '') + '. ' + (same ? 'Thinner wire keeps the speed and the torque per amp, but it has more resistance and runs hotter.' : 'Fewer turns make it faster, with less torque per amp.'));
  $('checkhead').focus({ preventScroll: true });
}

/* ---- charts: a crosshair with every line's number at that point ---- */
function chart(host, o){
  const W = Math.max(280, host.clientWidth), H = 230, L = 46, R = 24, Tp = 16, B = 34, x = v => L + (W - L - R) * v / o.xMax, y = v => H - B - (H - B - Tp) * Math.min(1.02, v / o.yMax);
  const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': o.label });
  o.yTicks.forEach(v => { s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v ? 'grid' : 'axis' }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, o.yText(v))); });
  o.xTicks.forEach(v => s.append(svg('text', { x: x(v), y: H - B + 18, 'text-anchor': v === 0 ? 'start' : 'middle' }, o.xText(v))));
  const path = (pts, k) => { const out = pts.findIndex(p => p[k] > o.yMax * 1.001); return (out < 0 ? pts : pts.slice(0, out + 1)).map((p, i) => (i ? 'L' : 'M') + x(p[o.x]).toFixed(1) + ' ' + y(p[k]).toFixed(1)).join(''); }, line = k => path(o.data, k);   /* a line that leaves the top stops there */
  (o.was || []).forEach(([pts, k, cls]) => s.append(svg('path', { d: path(pts, k), class: 'line was ' + cls })));
  o.lines.forEach(l => {
    if(l.fill){ s.append(svg('path', { d: line(l.k) + 'L' + x(o.data.at(-1)[o.x]).toFixed(1) + ' ' + y(0) + 'L' + x(o.data[0][o.x]).toFixed(1) + ' ' + y(0) + 'Z', class: 'area' })); }
    s.append(svg('path', { d: line(l.k), class: 'line ' + l.cls }));
  });
  if(o.limit){ s.append(svg('line', { x1: L, x2: W - R, y1: y(o.limit[0]), y2: y(o.limit[0]), class: 'limit' }), svg('text', { x: W - R, y: y(o.limit[0]) - 6, 'text-anchor': 'end' }, o.limit[1])); }
  if(o.limit2 && o.limit2[0] < o.yMax){ s.append(svg('line', { x1: L, x2: W - R, y1: y(o.limit2[0]), y2: y(o.limit2[0]), class: 'limit' }), svg('text', { x: W - R, y: y(o.limit2[0]) + 15, 'text-anchor': 'end' }, o.limit2[1])); }
  if(o.level){ s.append(svg('line', { x1: L, x2: W - R, y1: y(o.level[0]), y2: y(o.level[0]), class: 'limit' }), svg('text', { x: W - R, y: y(o.level[0]) + (y(o.level[0]) < Tp + 14 ? 16 : -6), 'text-anchor': 'end', class: 'strong' }, o.level[1])); }
  if(o.dot){ s.append(svg('circle', { cx: x(o.dot[0]), cy: y(o.dot[1]), r: 5, class: 'dot' })); const X = x(o.dot[0]), Y = y(o.dot[1]), wide = o.dot[2].length * 7, under = X + 10 + wide > W - R && X - 8 - wide > L && Y + 8 < H - B; s.append(svg('text', { x: under ? X - 8 : X + 10 + wide > W - R ? W - R : X + 10, y: under ? Math.min(Y + 17, H - B - 4) : Y - (X + 10 + wide > W - R ? 24 : 12), 'text-anchor': under || X + 10 + wide > W - R ? 'end' : 'start', class: 'strong' }, o.dot[2])); }   /* up and to the right, where the curves have already come down; no room there: under the curves, beside its dot */
  const hair = svg('line', { y1: Tp, y2: H - B, class: 'hair', visibility: 'hidden' }), tip = el('div', 'mo-tip'); tip.hidden = true; s.append(hair);
  const at = px => { const v = Math.max(0, Math.min(o.xMax, (px - L) / (W - L - R) * o.xMax)); return o.data.reduce((b, p) => Math.abs(p[o.x] - v) < Math.abs(b[o.x] - v) ? p : b); };
  const show = p => {
    hair.setAttribute('x1', x(p[o.x])); hair.setAttribute('x2', x(p[o.x])); hair.setAttribute('visibility', 'visible');
    tip.replaceChildren(...o.tip(p).map(([v, n, c]) => { const r = el('div'); if(c){ r.append(el('i', c)); } r.append(el('b', '', v), el('span', '', n)); return r; }));
    tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(p[o.x]) + (x(p[o.x]) > W / 2 ? -tip.offsetWidth - 10 : 10))) + 'px';
  };
  const hide = () => { hair.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  s.addEventListener('pointermove', e => show(at(e.clientX - s.getBoundingClientRect().left)));
  s.addEventListener('pointerdown', e => show(at(e.clientX - s.getBoundingClientRect().left)));
  s.addEventListener('pointerleave', hide);
  host.replaceChildren(s, tip);
}
function nice(max, n = 4){ const raw = max / n, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].find(m => m * p >= raw) * p, out = []; for(let v = 0; v <= max * 1.0001; v += st){ out.push(v); } return out; }
function showCharts(){
  const was = before && before.a.room && before.a !== a ? before : null;
  $('k1').hidden = $('k2').hidden = !was || !a.room; $('csv').disabled = !a.room;
  if(!a.room){ ['c1', 'c2'].forEach(k => $(k).replaceChildren(el('p', 'mo-none', 'Nothing to draw until there is room for wire.'))); $('ctable').replaceChildren(); return; }
  if(was && !was.c){ was.c = curve(was.d, was.a); was.w = warm(was.d, was.a); }
  /* the axes hold the motor before this change too, so half the speed looks like half. A load far past what it can do must not squash the curves */
  const c = a.c = a.c || curve(d, a), end = a.free.stalled ? 1 : a.free.rpm, top = Math.max(end, was ? was.c.at(-1).rpm : 0), peak = Math.max(...[...c, ...(was ? was.c : [])].map(p => p.burst), 1e-4);
  const most = Math.max(peak, Math.min(d.load, peak * 1.6)) * 1.12, small = most < 1, u = small ? 1000 : 1, unit = small ? 'mN·m' : 'N·m', inUnit = t => sig(t * u);
  chart($('c1'), { data: c, x: 'rpm', xMax: top, yMax: most, xTicks: nice(top).slice(0, 6), yTicks: nice(most), xText: v => v.toLocaleString('en-US'), yText: v => sig(v * u, 2),
    lines: [{ k: 'burst', cls: 'quiet' }, { k: 'hold', cls: 'main', fill: true }], dot: a.run.stalled ? null : [a.run.rpm, d.load, tq(d.load) + ' load'],
    level: a.run.stalled ? [d.load, tq(d.load) + ' load, ' + (d.load > most ? 'far above this' : 'too much')] : null, was: was ? [[was.c, 'burst', 'quiet'], [was.c, 'hold', 'main']] : null,
    label: 'Torque against speed. All day it holds ' + tq(a.hold.torque) + ' from a stop, and runs free at ' + rpmText(end) + ' rpm.',
    tip: p => [[rpmText(p.rpm) + ' rpm', ''], [inUnit(p.burst) + ' ' + unit, 'in a burst', 'k-quiet'], [inUnit(p.hold) + ' ' + unit, 'steady', 'k-main'], [Math.round(p.eff * 100) + '%', 'efficient at that']] });
  $('c1unit').textContent = unit;
  const w = warm(d, a), hot = Math.max(d.limit * 1.15, Math.min(260, Math.max(...[...w, ...(was ? was.w : [])].map(p => p.T)) * 1.08)), late = w.over === null ? '' : w.over < 2 ? sig(w.over * 60, 2) + ' s' : sig(w.over, 2) + ' min';
  chart($('c2'), { data: w, x: 't', xMax: 20, yMax: hot, xTicks: [0, 5, 10, 15, 20], yTicks: nice(hot), xText: v => String(v), yText: v => String(Math.round(v)),
    lines: [{ k: 'body', cls: 'quiet' }, { k: 'T', cls: 'main' }], limit: [d.limit, 'winding limit ' + d.limit + ' °C'], limit2: a.magHot < d.limit ? [a.magHot, d.grade + ' magnet limit ' + a.magHot + ' °C'] : null, was: was ? [[was.w, 'T', 'main']] : null, dot: late ? [w.over, d.limit, 'too hot after ' + late] : null,
    label: 'Winding temperature over 20 minutes at your load, ' + (late ? 'passing ' + d.limit + ' degrees Celsius after ' + late + '.' : 'reaching ' + Math.round(w.at(-1).T) + ' degrees Celsius.'),
    tip: p => [[p.t.toFixed(1) + ' min', ''], [Math.round(p.T) + ' °C', 'winding', 'k-main'], [Math.round(p.body) + ' °C', 'steel and magnets', 'k-quiet']] });
  $('ctable').replaceChildren(...table(['Speed, rpm', 'Burst, ' + unit, 'Steady, ' + unit, 'Efficiency at steady'], c.filter((_, i) => i % 5 === 0).map(p => [rpmText(p.rpm), inUnit(p.burst), inUnit(p.hold), Math.round(p.eff * 100) + '%'])));
}
function table(head, rows){
  const h = el('thead'), b = el('tbody'), tr = el('tr'); head.forEach(t => { const c = el('th', '', t); c.scope = 'col'; tr.append(c); }); h.append(tr);
  rows.forEach(r => { const t = el('tr'); r.forEach((v, i) => { const c = el(i ? 'td' : 'th', '', v); if(!i){ c.scope = 'row'; } t.append(c); }); b.append(t); });
  return [h, b];
}

/* ---- the build sheet and winding map ---- */
function showSheet(){
  const g = a.g, b = bearingFor(g), gauge = AWG.find(([m]) => Math.abs(m - d.wire) < .002), row = (k, v) => { const r = el('div'); r.append(el('dt', '', k), el('dd', '', a.room || /^(Stator|Magnets|Ring)$/.test(k) ? v : '–')); return r; };
  $('sheet').replaceChildren(
    row('Speed per volt (Kv)', sig(a.kv, 2) + ' rpm/V, or ' + sig(a.kv * SIX, 2) + ' with a hobby controller'), row('Torque per amp (Kt)', tq(a.Ke) + '/A'), row(a.run.stalled ? 'Current when stalled, winding at 80 °C' : 'Current at your load', sig(a.run.amps) + ' A'), row('Resistance, lead to lead, at 20 °C', a.Rll < 1 ? sig(a.Rll * 1000) + ' mΩ' : sig(a.Rll) + ' Ω'),
    row('Inductance, lead to lead', sig(a.Lll * 1e6) + ' µH'), row('Heat at your load', sig(a.run.copper) + ' W copper, ' + sig(a.run.iron, 2) + ' W steel'),
    row('Stator', d.slots + ' teeth, ' + STEELS[d.steel].name.replace(/^./, c => c.toLowerCase()).replace(', no steel', '')), row('Magnets', d.poles + ' of ' + g.magW.toFixed(1) + ' × ' + d.stack + ' × ' + d.magnet + ' mm, ' + d.grade), row('Wire', sig(a.wireL * 1.1) + ' m of ' + (gauge ? gauge[1] + ' AWG' : d.wire + ' mm') + ', ' + Math.round(a.fill * 100) + '% slot fill'),
    row('Ring', (d.iron ? 'steel' : 'printed') + ', ' + (2 * g.Rr).toFixed(1) + ' mm inside, ' + (2 * g.Ro).toFixed(1) + ' mm outside'), row('Bearings', b ? '2 of ' + b.name + ', ' + b.id + ' mm shaft' : 'none fits'),
    row('Weight of steel, copper and magnets', Math.round((a.mass) * 1000) + ' g'), row('Field in the gap, teeth', a.bGap.toFixed(2) + ' T, ' + a.bT.toFixed(2) + ' T'));
  const names = 'ABC', s = svg('svg', { viewBox: '-110 -110 220 220', role: 'img', 'aria-label': 'Winding map' }), n = d.slots, r = 82, big = Math.min(15, 2 * Math.PI * r / n * .44);
  s.append(svg('circle', { r: 58, class: 'wm-ring' }));
  a.w.coils.forEach(([ph, dir], i) => {
    const q = i * 2 * Math.PI / n - Math.PI / 2, X = Math.cos(q), Y = Math.sin(q);
    s.append(svg('line', { x1: X * 58, y1: Y * 58, x2: X * (r - big), y2: Y * (r - big), class: 'wm-ring' }), svg('circle', { cx: X * r, cy: Y * r, r: big, class: 'wm-' + ph + (dir > 0 ? ' in' : '') }), svg('text', { x: X * r, y: Y * r + big * .38, 'text-anchor': 'middle', 'font-size': big * 1.05, class: dir > 0 ? 'in' : '' }, dir > 0 ? names[ph] : names[ph].toLowerCase()));
  });
  s.append(svg('text', { y: -3, 'text-anchor': 'middle', 'font-size': 13 }, d.turns + ' turns'), svg('text', { y: 14, 'text-anchor': 'middle', 'font-size': 11, class: 'quiet' }, 'on each tooth'));
  $('wmap').replaceChildren(s);
  $('wtext').textContent = 'Going round: ' + a.w.coils.map(([p, q]) => q > 0 ? names[p] : names[p].toLowerCase()).join(' ') + '. A capital is wound clockwise and a small letter the other way. Join the coils of each letter in a row, then join the three phases in ' + (d.join === 'wye' ? 'a star: one end of each phase together, the other three ends to the controller.' : 'delta: the end of each phase to the start of the next, and those three joints to the controller.');
}

/* ---- the controls on the page ---- */
const rows = {};
function control(c){
  const wrap = el('div', 'mo-row'), id = 'c-' + c.k, lab = el('label', '', c.label), out = el('button', 'mo-num'); lab.htmlFor = id; out.type = 'button';
  let input;
  if(c.pick){
    input = el('select'); input.id = id; c.pick.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; input.append(o); });
    input.addEventListener('change', () => act(c, input.value));
    wrap.append(lab, input);
  }else{
    input = el('input'); input.type = 'range'; input.id = id;
    if(c.log){ input.min = 0; input.max = 200; input.step = 1; } else { input.min = c.min; input.max = c.max; input.step = c.step; }
    const less = el('button', 'mo-step', '−'), more = el('button', 'mo-step', '+');
    [[less, -1, 'Less: '], [more, 1, 'More: ']].forEach(([b, s, t]) => { b.type = 'button'; b.setAttribute('aria-label', t + c.label); hold(b, () => { input.value = Number(input.value) + s * Number(input.step); drag(); }, () => drop()); });
    const val = () => c.log ? Number((c.log[0] * (c.log[1] / c.log[0]) ** (input.value / 200)).toPrecision(2)) : +Number(input.value).toFixed(3);
    const drag = () => act(c, val(), true), drop = () => { held = null; };
    input.addEventListener('input', drag); input.addEventListener('change', drop); out.addEventListener('click', () => typeIn(c, input, out));
    const line = el('div', 'mo-line'); line.append(less, input, more); wrap.append(lab, out, line);
  }
  rows[c.k] = { c, input, out }; return wrap;
}
/* a tap is one step; held down it keeps going, and the whole hold is one Undo */
function hold(b, step, done){
  let wait = 0, ran = false;
  const stop = () => { clearTimeout(wait); wait = 0; if(ran){ done(); } }, again = () => { ran = true; step(); wait = setTimeout(again, 60); };
  b.addEventListener('pointerdown', e => { if(e.button){ return; } stop(); ran = false; wait = setTimeout(again, 400); });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(n => b.addEventListener(n, () => { if(wait){ stop(); } }));
  b.addEventListener('contextmenu', e => { if(ran || wait){ e.preventDefault(); } });
  b.addEventListener('click', e => { if(ran && e.detail){ ran = false; return; } step(); done(); });   /* the click that ends a hold is not one more step */
}
/* the number beside a slider can be typed over. Plain numbers are in the unit shown; 200 mN·m, 0.2 N·m and 4S work too */
function typeIn(c, input, out){
  const box = el('input', 'mo-type'), was = c.k === 'depth' ? a.g.hs : c.k === 'cover' ? a.g.magW : d[c.k], small = c.k === 'load' && was < 1;
  const unit = c.k === 'load' ? (small ? 'mN·m' : 'N·m') : c.k === 'volts' ? 'V' : c.k === 'amps' ? 'A' : c.k === 'turns' || c.k === 'strands' ? '' : 'mm', wrap = el('span', 'mo-typing');
  box.type = 'text'; box.inputMode = 'decimal'; box.autocomplete = 'off'; box.value = String(+(small ? was * 1000 : was).toFixed(2)); box.setAttribute('aria-label', c.label + (unit ? ', ' + unit : ''));
  const first = box.value;
  wrap.append(box, el('span', '', unit)); out.replaceWith(wrap); box.focus(); box.select();
  let open = true;
  const close = (keep, refocus) => {
    if(!open){ return; }
    open = false; wrap.replaceWith(out); if(refocus){ out.focus({ preventScroll: true }); }
    const t = box.value.trim().replace(',', '.'), m = t.match(/^-?(\d+\.?\d*|\.\d+)/);
    if(!keep || !m || t === first){ return; }
    let v = Number(m[0]), lo = c.log ? c.log[0] : Number(input.min), hi = c.log ? c.log[1] : Number(input.max), ask;
    if(c.k === 'load' && (/mn/i.test(t) || (small && !/n/i.test(t)))){ v /= 1000; }
    if(c.k === 'volts' && /s$/i.test(t)){ v *= 3.7; }
    if(c.k === 'cover'){ v *= d.cover / a.g.magW; }
    if(c.k === 'strands'){ v = Math.round(v); }
    ask = v; v = Math.min(hi, Math.max(lo, v));
    act({ ...c, why: (ask !== v ? 'This one goes from ' + c.show(lo, { ...d, [c.k]: lo }, c.k === 'cover' ? { g: { magW: a.g.magW / d.cover * lo } } : { g: { hs: lo } }) + ' to ' + c.show(hi, { ...d, [c.k]: hi }, c.k === 'cover' ? { g: { magW: a.g.magW / d.cover * hi } } : { g: { hs: hi } }) + '. ' : '') + c.why }, v);
  };
  box.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); close(true, true); } else if(e.key === 'Escape'){ e.stopPropagation(); close(false, true); } });
  box.addEventListener('blur', () => close(true));
}
/* the widest teeth and yoke this stator can have and still leave room for wire */
function widest(c){
  let v = c.max;
  if(c.k === 'tooth' || c.k === 'yoke'){ while(v > c.min && !fits({ ...d, [c.k]: v })){ v = +(v - .1).toFixed(1); } }
  return v;
}
const said = (c, was, now) => { const t = x => c.pick ? (c.pick.find(([v]) => String(v) === String(x)) || [0, ''])[1] : c.log || !c.show ? c.show(x, d, a) : null; const n = t(now); return c.label + (c.pick || c.log ? ': ' + n : ' ' + was + ' to ' + c.show(+now.toFixed(2), d, a)); };
function syncControls(){
  for(const k in rows){
    const { c, input, out } = rows[k], v = k === 'combo' ? d.slots + ',' + d.poles : typeof d[k] === 'boolean' ? (d[k] ? '1' : '') : k === 'depth' ? a.g.hs : d[k];
    if(c.pick){
      if(![...input.options].some(o => o.value === String(v))){ const o = el('option', '', k === 'wire' ? v + ' mm' : String(v)); o.value = v; input.append(o); }
      input.value = v;
    }else{
      if(document.activeElement !== input || !held){ if(!c.log){ input.max = Math.max(widest(c), v); input.min = Math.min(c.min, v); } input.step = c.log ? 1 : (Math.abs(v / c.step - Math.round(v / c.step)) > 1e-6 ? 'any' : c.step); input.value = c.log ? Math.round(200 * Math.log(Math.max(c.log[0], v) / c.log[0]) / Math.log(c.log[1] / c.log[0])) : v; if(input.step === 'any'){ input.step = c.step / 10; input.value = v; } }
      const text = c.show(typeof v === 'number' ? +v.toFixed(2) : v, d, a); out.textContent = text; out.setAttribute('aria-label', text + '. Type a number for ' + c.label.toLowerCase()); input.setAttribute('aria-valuetext', text);
      input.style.setProperty('--at', (input.value - input.min) / (input.max - input.min) * 100 + '%');
    }
  }
}
let held = null;                                    /* the design before the finger went down, so the whole drag is one step back */
function act(c, v, dragging){
  const from = held && held.k === c.k ? held : { k: c.k, d, a };
  if(from !== held){ past.push(d); if(past.length > 50){ past.shift(); } }
  if(dragging){ held = from; }
  before = from;
  const was = c.pick || c.log ? '' : c.show(+Number(c.k === 'depth' ? from.a.g.hs : from.d[c.k]).toFixed(2), from.d, from.a);
  /* from the start of the drag, so scaling the teeth does not pile up rounding */
  const now = d, nowA = a; if(dragging){ d = from.d; a = from.a; }
  const next = change(c.k, v); d = now; a = nowA;
  go(next, () => tell(from.a, said(c, was, v), c.why));
}
let due = 0, after = null, slowT = 0;
function go(next, then){
  d = next; after = then || null;
  if(!due){ due = requestAnimationFrame(() => { due = 0; a = analyse(d); render(true); if(after){ after(); after = null; } }); }
}
function render(quick){
  showTiles(); syncControls(); $('undo').disabled = !past.length;
  if(shown && shown.d !== d){ shown.box.replaceChildren(); shown = null; }
  const rest = () => {
    showProblems(); showCharts(); showSheet(); showExports(); lessons.forEach(f => f());
    if(view){ const s = view.set(d, a); $('slow').textContent = !a.room ? 'no room for wire' : a.run.stalled ? 'stopped' : s > 1 ? 'shown ' + s.toLocaleString('en-US') + '× slower' : 'real speed'; view.label('3D model of the motor: ' + d.slots + ' teeth, ' + d.poles + ' magnets, ' + (2 * a.g.Ro).toFixed(0) + ' mm across. Drag or use the arrow keys to turn it.'); }
  };
  clearTimeout(slowT);
  if(quick){ slowT = setTimeout(rest, 40); } else { rest(); }
  clearTimeout(saveT); saveT = setTimeout(() => { const q = link(); history.replaceState(null, '', location.pathname + location.search + (q ? '#' + q : '')); }, 400);
}
function openGroup(name){
  group = name;
  [...$('groups').children].forEach(b => b.setAttribute('aria-pressed', String(b.textContent === name)));
  $('controls').replaceChildren(...GROUPS[name].map(c => rows[c.k].wrap));
}
Object.keys(GROUPS).forEach(n => { const b = el('button', '', n); b.type = 'button'; b.addEventListener('click', () => openGroup(n)); $('groups').append(b); GROUPS[n].forEach(c => { const w = control(c); rows[c.k].wrap = w; }); });
const load = (next, label, why, fresh, then) => { const from = fresh ? null : a; before = fresh ? null : { d, a }; past.push(d); held = null; go(next, () => { tell(from, label, why); if(then){ then(); } }); };
const back = then => { if(past.length){ held = null; const from = a; before = { d, a }; go(past.pop(), () => { tell(from, 'Stepped back', ''); if(then){ then(); } }); } };
$('undo').addEventListener('click', () => back());
const toMotor = () => document.querySelector('.mo-lab').scrollIntoView();
$('reset').addEventListener('click', () => load({ ...START }, 'Back to the starting motor', 'A first build: 50 mm stator, flat magnets, a gap that printed parts can hold.', true));

/* ---- the lessons: each does one thing to the motor you have ----
   name, text, button, then either what it runs, or: the next design, what to call it, why, the numbers to show, and why not when it cannot */
const hertz = () => Math.round(a.run.rpm / 60 * d.poles / 2);
const double = (k, most, what, show) => d[k] < most && d[k] * 2 > most ? 'Go up to ' + show(most) : 'Double ' + what;
const PROOF = { kv: ['Kv', x => sig(x.kv, 2)], kt: ['Torque per amp', x => tq(x.Ke)], res: ['Resistance', x => x.Rll < 1 ? sig(x.Rll * 1000) + ' mΩ' : sig(x.Rll) + ' Ω'], speed: ['Speed', x => rpmText(x.run.rpm) + ' rpm'], free: ['Top speed', x => rpmText(x.free.rpm) + ' rpm'],
  hold: ['Steady torque', x => tq(x.holdRun.torque)], stop: ['Steady, from a stop', x => tq(x.hold.torque)], temp: ['Winding', deg], amps: ['Current', x => sig(x.run.amps, 2) + ' A'], heat: ['Copper heat', x => sig(x.run.copper, 2) + ' W'], field: ['Field in the gap', x => x.bGap.toFixed(2) + ' T'] };
let shown = null;                                   /* the lesson whose before and after is open, and the design it is about */
const LESSONS = [
  ['Magnets chase coils', () => 'Each coil becomes a magnet when current runs through it. The controller keeps switching the three phases so the pull is always a quarter wave ahead of the rotor. In the 3D view, teeth turn red or blue with the field from the magnets, and coils light up with current. With ' + d.poles + ' poles the current goes through ' + d.poles / 2 + ' full cycles each turn' + (a.run.stalled ? '.' : ', which is ' + hertz() + ' cycles a second at this speed.'), 'Take it apart', () => { $('apart').click(); toMotor(); }],
  ['A motor is also a generator', () => 'Spinning magnets push a voltage into the coils, and it fights the battery. This one makes 1 V for every ' + sig(a.kv, 2) + ' rpm. That number is Kv. On ' + d.volts.toFixed(1) + ' V it runs out of push near ' + rpmText(a.free.rpm) + ' rpm.', () => double('turns', 120, 'the turns', v => v + ' turns'), () => ({ ...d, turns: Math.min(120, d.turns * 2) }), () => d.turns * 2 > 120 ? 'Up to 120 turns' : 'Twice the turns', 'Each turn adds its own voltage, so it reaches the battery at a lower speed. It also adds torque per amp and resistance. More copper means more steady torque, as long as the wire still fits.', ['kv', 'speed', 'hold', 'temp'], () => d.turns >= 120 && 'This is as many turns as the lab goes to.'],
  ['Torque per amp is the same number', () => 'Kv and torque per amp come from the same turns, magnets and steel, so one fixes the other: 9.55 divided by Kv. Here that is ' + tq(a.Ke) + ' per amp. A high Kv motor is not stronger. It is geared for speed.', 'Swap star and delta', () => ({ ...d, join: d.join === 'wye' ? 'delta' : 'wye' }), () => d.join === 'wye' ? 'Now in delta' : 'Now in star', 'Speed and torque per amp trade by 1.73, and the resistance changes by 3. The torque it can hold from a stop stays put.', ['kv', 'kt', 'res', 'stop']],
  ['Heat sets the limit', () => 'Copper heat goes with current squared, so twice the load is about four times the heat. At your load that is ' + sig(a.run.copper) + ' W. It holds ' + tq(a.hold.torque) + ' from a stop all day, and more only until it gets hot.', () => double('load', 10, 'the load', tq), () => ({ ...d, load: Math.min(10, d.load * 2) }), () => d.load * 2 > 10 ? 'Up to 10 N·m' : 'Twice the load', 'Heat goes with the current squared, so it climbs much faster than the load does.', ['amps', 'heat', 'temp', 'speed'], () => d.load >= 10 && 'This is as much load as the lab goes to.'],
  ['The gap is expensive', () => 'The field has to cross ' + (d.gap + a.g.sag).toFixed(1) + ' mm of air' + (d.flat ? ', ' + a.g.sag.toFixed(1) + ' mm of it because flat magnets cannot follow the ring' : '') + '. That leaves ' + a.bGap.toFixed(2) + ' T in the gap out of the ' + MAGNETS[d.grade].br.toFixed(2) + ' T the magnets could give.', () => d.gap > 2.5 && d.gap < 3 ? 'Open it to 3 mm' : 'Add half a millimeter', () => ({ ...d, gap: Math.min(3, +(d.gap + .5).toFixed(2)) }), () => d.gap > 2.5 ? 'A 3 mm gap' : 'Half a millimeter more gap', 'A weaker field means less torque per amp, and a faster top speed because there is less voltage pushing back.', ['field', 'kt', 'free', 'hold'], () => d.gap >= 3 && 'This is as wide as the lab goes.'],
  ['Why bother with steel', () => 'Steel teeth pull the field through the coils. ' + (d.steel === 'none' ? 'This stator is plastic, so it wastes nothing in steel, and it makes far less torque from the same amps.' : 'They also cost you' + (a.run.stalled ? ' once it turns, because the field keeps changing direction in them.' : ': the field in them goes through ' + hertz() + ' cycles a second, which wastes ' + sig(a.run.iron, 2) + ' W here.') + ' A printed plastic stator wastes nothing, but look what happens to the torque.'), () => d.steel === 'none' ? 'Put the steel back' : 'Print the stator instead', () => ({ ...d, steel: d.steel === 'none' ? 's35' : 'none' }), () => d.steel === 'none' ? 'Back to steel' : 'A plastic stator', 'Without steel the field spreads out before it reaches most of the turns.', ['field', 'kt', 'hold', 'speed']]
];
const lessons = LESSONS.map(([name, text, button, run, called, why, keys, full]) => {
  const li = el('li'), p = el('p'), b = el('button', 'btn'), box = el('div', 'mo-res'); b.type = 'button'; box.setAttribute('role', 'status');
  b.addEventListener('click', () => {
    if(!called){ run(); return; }
    const from = a, name = called();
    load(run(), name, why, false, () => {
      const undo = el('button', 'btn', 'Undo'), see = el('button', 'btn', 'See the motor'), no = problems().find(q => q[0] === 'bad'), dl = el('dl'), foot = el('div');
      undo.type = see.type = 'button';
      keys.forEach(k => { const [n, get] = PROOF[k], r = el('div'), v = el('dd'); v.append(from.room ? get(from) : '–', el('span', '', ' to '), el('b', '', a.room ? get(a) : '–')); r.append(el('dt', '', n), v); dl.append(r); });
      undo.addEventListener('click', () => back(() => { box.replaceChildren(el('p', '', 'Back to how it was.')); shown = { box, d }; b.focus({ preventScroll: true }); }));
      see.addEventListener('click', toMotor); foot.append(undo, see);
      box.replaceChildren(el('b', '', name), dl, ...(no ? [el('p', 'mo-no', no[2] + '.')] : []), el('p', '', why), foot); shown = { box, d };
    });
  });
  /* on a phone the words fold away, so the six things to try are a list and not a chapter (motor.css) */
  const more = el('button', 'mo-more', 'Why'); more.type = 'button'; more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-label', 'Why: ' + name);
  more.addEventListener('click', () => { const on = li.classList.toggle('open'); more.setAttribute('aria-expanded', String(on)); more.textContent = on ? 'Hide' : 'Why'; });
  li.append(el('h3', '', name), more, p, b, box); $('lessons').append(li);
  return () => { const stop = full && full(); p.textContent = text() + (stop ? ' ' + stop : ''); b.textContent = typeof button === 'function' ? button() : button; b.disabled = !!stop; };
});

/* ---- against real motors ---- */
function showReal(){
  const off = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 100)) + '%', body = [];
  REAL.forEach(m => {
    const c = compare(m), tr = el('tr'), th = el('th'), l = el('a', '', m.name), b = el('button', 'mo-open', 'Load it above'); b.setAttribute('aria-label', 'Load it above: ' + m.name); th.scope = 'row'; l.href = m.url; l.rel = 'noopener';
    b.type = 'button'; b.setAttribute('aria-label', 'Open ' + m.name + ' in the lab');
    b.addEventListener('click', () => { load({ ...START, parallel: 1, depth: +c.a.g.hs.toFixed(2), ...m.d, load: +(c.a.hold.torque * .2).toPrecision(2) || .05 }, m.name, m.guess ? 'Not published, so guessed: ' + m.guess + '.' : 'Dimensions the maker does not publish are filled in by the same rule for every Scorpion motor.', true); toMotor(); });
    th.append(l, el('small', '', m.kind + (m.guess ? '. Guessed: ' + m.guess : '. Guessed: gap, magnets and teeth')), el('small', 'mo-r', 'Resistance ' + sig(m.r * 1000) + ' published, ' + sig(c.r * 1000) + ' mΩ here, off by ' + off(c.rOff)), b);
    tr.append(th, el('td', '', Math.round(m.kv).toLocaleString('en-US')), el('td', '', Math.round(c.kv).toLocaleString('en-US')), el('td', 'off', off(c.kvOff)), el('td', '', sig(m.r * 1000)), el('td', '', sig(c.r * 1000)), el('td', 'off', off(c.rOff)));
    body.push(tr);
  });
  const all = REAL.map(m => compare(m)), kv = all.map(c => Math.abs(c.kvOff) * 100), mid = v => { const s = [...v].sort((x, y) => x - y); return s[s.length >> 1]; }, res = all.map(c => Math.abs(c.rOff) * 100);
  $('howoff').textContent = 'Speed per volt is usually within ' + Math.ceil(mid(kv)) + '% and at worst ' + Math.round(Math.max(...kv)) + '% off. Resistance is usually within ' + Math.ceil(mid(res)) + '% and at worst ' + Math.round(Math.max(...res)) + '%. Plan on 15% either way for a motor you build, and wind one tooth first to check the wire fits.';
  const drag = all.map(c => c.spinModel / c.spin), hand = all[0];
  $('dragoff').textContent = 'The power it takes just to spin came out between ' + Math.min(...drag).toFixed(1) + ' and ' + Math.max(...drag).toFixed(1) + ' times the real number. The MIT motor was the worst: it needed ' + Math.round(hand.spin) + ' W and the math says ' + Math.round(hand.spinModel) + ' W. So trust the efficiency number least at light loads.';
  const t = $('real'), [h] = table(['Motor', 'Kv, published', 'Kv, here', 'Off by', 'mΩ, published', 'mΩ, here', 'Off by'], []), tb = el('tbody'); tb.append(...body); t.replaceChildren(h, tb);
}

/* ---- downloads ---- */
function save(name, data, type){ const u = URL.createObjectURL(new Blob([data], { type })), l = el('a'); l.href = u; l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
const tag = () => 'motor-' + d.slots + 'n' + d.poles + 'p-' + Math.round(d.stator) + 'x' + Math.round(d.stack) + '-g' + +d.gap.toFixed(2) + '-m' + +d.magnet.toFixed(2);
const and = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0];
/* what the buttons under the build sheet would make of this design */
const PRINTS = [['stator', 'stator'], ['cup', 'rotor cup'], ['mount', 'stator mount'], ['jig', 'magnet jig']];
const printable = () => { const p = parts(d, a, ['cup', 'mount', 'jig', ...(d.steel === 'none' ? ['stator'] : [])]), want = PRINTS.filter(([k]) => k !== 'stator' || d.steel === 'none'); return { p, got: want.filter(([k]) => p[k] && p[k].length), lost: want.filter(([k]) => !p[k] || !p[k].length) }; };
const missing = lost => [...(lost.some(([k]) => k === 'cup') ? ['No rotor cup or mount: the hole is too small for a bearing.'] : []), ...(lost.some(([k]) => k === 'jig') ? ['No magnet jig: there is no space between the magnets for its fingers.'] : [])].join(' ');
function showExports(){
  const plastic = d.steel === 'none', { got, lost } = a.room ? printable() : { got: [], lost: [] };
  $('dl-step').disabled = !a.room; $('dl-3mf').disabled = !got.length; $('dl-dxf').disabled = !a.room || plastic;
  $('cap-3mf').textContent = !a.room ? 'Nothing to print yet.' : (got.length ? and(got.map(([, n]) => n)).replace(/^./, c => c.toUpperCase()) + ', laid flat for a 256 mm bed.' : '') + (lost.length ? ' ' + missing(lost) : '');
  $('cap-dxf').textContent = plastic ? 'No sheet to cut: this stator is printed, so it is in the 3MF.' : 'One steel sheet for laser cutting, in millimeters.';
  if(!a.room){ $('dlnote').textContent = 'No files yet: the teeth leave no room for wire, so there is no real shape to export.'; } else { $('dlnote').textContent = ''; }
}
/* the last guard: a file with a broken number in it never leaves the page */
function hand(name, data, type, more){
  if(typeof data === 'string' && /NaN|Infinity/.test(data)){ $('dlnote').textContent = 'That one was not saved: this shape did not come out right. Change a slider and try again.'; return; }
  save(name, data, type);
  const no = problems().find(p => p[3]);
  $('dlnote').textContent = 'Saved ' + name + '. ' + more + (no ? ' Fix this before you build it: the wire does not fit.' : '');
}
$('dl-step').addEventListener('click', () => { const p = parts(d, a); hand(tag() + '.step', step(['stator', 'ring', 'magnets', 'cup', 'mount'].flatMap(k => p[k] || []), tag()), 'model/step', 'Open it in Fusion.'); });
$('dl-3mf').addEventListener('click', () => {
  const { p, got } = printable(), list = got.flatMap(([k]) => p[k].map(solid => ({ solid, flip: k === 'mount' })));
  if(list.some(({ solid }) => solid.pts.flat().some(v => !isFinite(v)))){ hand('', 'NaN'); return; }
  hand(tag() + '-print.3mf', threeMF(list), 'model/3mf', 'It has the ' + and(got.map(([, n]) => n)) + ', laid flat.');
});
$('dl-dxf').addEventListener('click', () => hand(tag() + '-lamination.dxf', dxf(d), 'image/vnd.dxf', 'It is in millimeters.'));
$('csv').addEventListener('click', () => { save(tag() + '-curves.csv', 'rpm,burst N·m,steady N·m,current in a burst A,efficiency at steady\r\n'.replace(/·/g, ' ') + curve(d, a).map(p => [p.rpm.toFixed(1), p.burst.toFixed(5), p.hold.toFixed(5), p.amps.toFixed(3), p.eff.toFixed(4)].join(',')).join('\r\n') + '\r\n', 'text/csv'); $('csvnote').textContent = 'Saved ' + tag() + '-curves.csv.'; });
$('share').addEventListener('click', async () => {
  const q = link(), url = location.origin + location.pathname + (q ? '#' + q : '');
  try{ await navigator.clipboard.writeText(url); $('dlnote').textContent = 'Link copied. It opens this exact motor.'; }
  catch(e){ history.replaceState(null, '', url); $('dlnote').textContent = 'The address bar has the link to this exact motor.'; }
});

/* ---- start ---- */
view = mount($('stage'));
if(!view){ $('nogl').hidden = false; document.querySelector('.mo-tools').hidden = $('keyline').hidden = true; }
const flip = (id, on, off, run, start) => { const b = $(id); let v = start; const put = () => { b.setAttribute('aria-pressed', String(v)); b.textContent = v ? on : off; }; put(); b.addEventListener('click', () => { v = !v; put(); run(v); }); };
if(view){
  flip('spin', 'Pause', 'Spin', v => view.spin(v), view.spinning);
  flip('apart', 'Put together', 'Take apart', v => view.apart(v), false);
  flip('printed', 'Hide printed parts', 'Show printed parts', v => view.printed(v), false);
}
openGroup('Size'); showReal(); render();
let wide = innerWidth; addEventListener('resize', () => { if(innerWidth !== wide){ wide = innerWidth; showCharts(); } });
addEventListener('hashchange', () => { d = read(); past = []; before = null; a = analyse(d); render(); });
