/* node motor-check.mjs   Checks the motor lab's math and solids. Prints each real motor against its published numbers. */
import assert from 'node:assert/strict';
import { FIRST, REAL, COMBOS, analyse, compare, winding, curve, warm, fits } from './motor-model.js';
import { parts, step, dxf, threeMF, BED } from './motor-parts.js';

const close = (a, b, tol, what) => assert.ok(Math.abs(a / b - 1) < tol, what + ': ' + a + ' against ' + b);

/* textbook winding factors */
[[9, 6, .866], [9, 8, .945], [12, 10, .933], [12, 14, .933], [24, 22, .949]].forEach(([s, p, k]) => close(winding(s, p).kw, k, .002, s + 'N' + p + 'P'));
COMBOS.forEach(([s, p]) => assert.ok(winding(s, p).ok, s + 'N' + p + 'P is balanced'));

/* the physics that has to hold whatever the numbers are */
const a = analyse(FIRST), twice = analyse({ ...FIRST, turns: FIRST.turns * 2 }), delta = analyse({ ...FIRST, join: 'delta' });
close(a.kv / twice.kv, 2, 1e-6, 'twice the turns, half the Kv');
close(delta.kv / a.kv, Math.sqrt(3), 1e-6, 'delta is 1.73 times star');
close(delta.Km, a.Km, 1e-6, 'and makes the same torque from the same heat');
close(a.Ke * a.kv, 60 / (2 * Math.PI), 1e-9, 'Kv and Kt are one number');
close(a.run.out + a.run.copper + a.run.iron + a.run.rub, a.run.into, 1e-6, 'power in is power out plus heat');
/* a big ring with thin magnets has to match the flat-plate formula */
const big = analyse({ ...FIRST, stator: 4000, slots: 36, poles: 42, gap: 1, magnet: 3, cover: 1, flat: false, tooth: 200, yoke: 200, ring: 200, tip: 5, depth: 100, opening: .1 }, { magT: 20 });
close(Math.abs(big.waves[0].b), 4 / Math.PI * 1.31 * (3 / 1.05) / (1 + 3 / 1.05), .01, 'flat-plate field');
/* no steel must be weaker, and a plastic ring too */
assert.ok(analyse({ ...FIRST, steel: 'none' }).Ke < a.Ke * .7); assert.ok(analyse({ ...FIRST, iron: false }).Ke < a.Ke);

/* a stalled motor obeys Ohm's law, and the chart's burst line says the same as the warning */
[{ load: 10 }, { load: 3, volts: 3.7 }, { load: 10, volts: 51.8, amps: 100 }].forEach(o => {
  const d = { ...FIRST, ...o }, r = analyse(d);
  assert.ok(r.run.stalled); assert.ok(r.run.amps * r.Rhot(80) <= d.volts * 1.001, 'stall current is what the battery can push');
  close(r.run.copper, r.run.amps ** 2 * r.Rhot(80), 1e-9, 'one temperature'); close(r.run.max, curve(d, r)[0].burst, .01, 'stall torque');
});
/* printed parts stay on the bed */
{ const d = { ...FIRST, stator: 100, depth: 18, tooth: 10.4, yoke: 8 }, p = parts(d, analyse(d)), t = new TextDecoder().decode(threeMF([...p.cup, ...p.mount, ...p.jig].map(solid => ({ solid }))));
  const at = [...t.matchAll(/transform="1 0 0 0 1 0 0 0 1 (\S+) (\S+) 0"/g)].map(m => [+m[1], +m[2]]), wide = [...t.matchAll(/<object.*?<\/object>/g)].map(o => Math.max(...[...o[0].matchAll(/ x="([\d.]+)"/g)].map(m => +m[1])));
  assert.equal(at.length, 3); assert.ok(at.some(p => p[1] > 0)); at.forEach((p, i) => assert.ok(p[0] + wide[i] <= BED, 'part ' + i + ' off the bed')); }

/* real motors */
REAL.forEach(m => {
  const c = compare(m), pc = v => (v * 100).toFixed(0).padStart(4) + '%';
  console.log(m.name.padEnd(32), 'Kv', String(Math.round(m.kv)).padStart(5), String(Math.round(c.kv)).padStart(5), pc(c.kvOff), '  mOhm', (m.r * 1e3).toFixed(1).padStart(6), (c.r * 1e3).toFixed(1).padStart(6), pc(c.rOff), '  spin W', c.spin.toFixed(1).padStart(5), c.spinModel.toFixed(1).padStart(5));
  assert.ok(fits(m.d), m.name + ' has room for wire');
  assert.ok(Math.abs(c.kvOff) < .22 && Math.abs(c.rOff) < .2, m.name);
});

/* anything the sliders can make: finite numbers, closed solids */
let seed = 7; const rnd = (lo, hi) => { seed = seed * 16807 % 2147483647; return lo + (hi - lo) * seed / 2147483647; };
const shut = s => { const { tri, pos } = s.mesh(.05), n = new Set(); for(let i = 0; i < tri.length; i += 3){ for(let j = 0; j < 3; j++){ const k = tri[i + j] + '>' + tri[i + (j + 1) % 3]; assert.ok(!n.has(k), s.name + ' edge twice'); n.add(k); } } n.forEach(k => assert.ok(n.has(k.split('>').reverse().join('>')), s.name + ' has a hole')); pos.forEach(p => assert.ok(p.every(isFinite), s.name)); };
for(let i = 0; i < 150; i++){
  const [slots, poles] = COMBOS[i % COMBOS.length], stator = Math.round(rnd(20, 100)), t = stator / 50 * 12 / slots;
  const d = { ...FIRST, slots, poles, stator, stack: rnd(4, 50), gap: rnd(.2, 3), magnet: rnd(1, 10), cover: rnd(.5, 1), flat: rnd(0, 1) > .5, iron: rnd(0, 1) > .3, tooth: Math.max(.5, rnd(3, 7) * t), yoke: rnd(1, 5) * stator / 50, tip: 1.2 * stator / 50, opening: Math.max(.5, rnd(1, 4) * t), depth: rnd(2, 12) * stator / 50,
    turns: Math.round(rnd(2, 120)), wire: rnd(.25, 1.3), strands: Math.round(rnd(1, 12)), join: rnd(0, 1) > .5 ? 'wye' : 'delta', steel: ['s20', 's35', 's50', 'mild', 'none'][i % 5], volts: rnd(3.7, 51.8), load: rnd(.002, 2), amps: rnd(5, 100), cooling: ['still', 'mount', 'prop'][i % 3] };
  const r = analyse(d), what = 'design ' + i + ' ' + JSON.stringify(d);
  try{
    [r.kv, r.Ke, r.Rll, r.Lll, r.bT, r.run.rpm, r.run.T, r.hold.torque, r.mass, r.fill].forEach(v => assert.ok(isFinite(v) && v >= 0, 'not a number: ' + v));
    curve(d, r, 5).concat().forEach(p => assert.ok(Object.values(p).every(isFinite))); warm(d, r, 2, 4).forEach(p => assert.ok(isFinite(p.T)));
    const p = parts(d, r); ['stator', 'ring', 'magnets', 'cup', 'mount', 'jig'].forEach(k => (p[k] || []).forEach(shut));
    if(i % 15 === 0){ assert.ok(!/NaN|Infinity/.test(step(p.stator, 'x') + dxf(d))); }
  }catch(e){ console.error(what); throw e; }
}
/* the ends of the sliders: whatever counts as having room for wire has to make clean files */
assert.ok(!fits({ ...FIRST, stator: 20, tooth: 20 }));
let made = 0;
for(let i = 0; i < 400; i++){
  const [slots, poles] = COMBOS[i % COMBOS.length], ends = (lo, hi) => rnd(0, 1) > .5 ? rnd(lo, hi) : rnd(0, 1) > .5 ? lo : hi;
  const d = { ...FIRST, slots, poles, stator: ends(20, 100), stack: ends(4, 50), gap: ends(.2, 3), magnet: ends(1, 10), cover: ends(.5, 1), flat: rnd(0, 1) > .5, tooth: ends(1, 20), yoke: ends(1, 15), depth: ends(2, 30), opening: ends(.5, 10), ring: ends(1, 10), turns: Math.round(ends(2, 120)), wire: ends(.255, 1.291) };
  if(!fits(d)){ continue; }
  made++;
  const p = parts(d, analyse(d)), all = ['stator', 'ring', 'magnets', 'cup', 'mount', 'jig'].flatMap(k => p[k] || []);
  try{ all.forEach(shut); assert.ok(!/NaN|Infinity/.test(step(all, 'x') + dxf(d))); }catch(e){ console.error(JSON.stringify(d)); throw e; }
}
assert.ok(made > 60);
console.log('All good.');
