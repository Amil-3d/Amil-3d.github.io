/* The motor's parts as real solids, for the 3D view and for the downloads on motor.html. No page code in here.
     parts(design, analysis)   { stator, ring, magnets, cup, mount, jig, bearing }, each a list of Solids
     Solid                     flat and round faces with shared edges, so one shape gives an exact STEP and a watertight mesh
     step(list) dxf(design) threeMF(list)   the files
   mm, z up, the steel stack runs from z = 0 to the stack height. */
import { shape } from './motor-model.js';

const PI = Math.PI, key = n => Math.round(n * 1e5) / 1e5 + 0;

/* ---- 2D loops: points in order, solid on the left. arc on a point means the way to the next point is round */
const circle = (r, x = 0, y = 0, hole = false) => {
  const arc = { x, y, ccw: !hole };
  return [{ x: x + r, y, arc }, { x: x - r, y, arc }];
};
const polar = (r, a) => ({ x: r * Math.cos(a), y: r * Math.sin(a) });

export class Solid {
  constructor(name, color){ this.name = name; this.color = color; this.pts = []; this.at = new Map(); this.edges = []; this.ids = new Map(); this.faces = []; }
  point(x, y, z){
    const k = key(x) + ',' + key(y) + ',' + key(z);
    if(!this.at.has(k)){ this.at.set(k, this.pts.length); this.pts.push([x, y, z]); }
    return this.at.get(k);
  }
  /* an edge is stored once; what comes back says which way it is being walked */
  edge(a, b, arc){
    const c = arc ? key(arc.x) + ',' + key(arc.y) : '', f = (p, q, w) => p + '>' + q + '|' + c + (arc ? w : '');
    const back = this.ids.get(f(b, a, arc && !arc.ccw));
    if(back !== undefined){ return [back, false]; }
    const k = f(a, b, arc && arc.ccw);
    if(!this.ids.has(k)){ this.ids.set(k, this.edges.length); this.edges.push({ a, b, arc }); }
    return [this.ids.get(k), true];
  }
  loopAt(loop, z, flip){
    const ids = loop.map(p => this.point(p.x, p.y, z)), n = loop.length, out = [];
    for(let i = 0; i < n; i++){ out.push(this.edge(ids[i], ids[(i + 1) % n], loop[i].arc)); }
    return flip ? out.reverse().map(([e, f]) => [e, !f]) : out;
  }
  flat(loops, z, up){ this.faces.push({ kind: 'plane', normal: [0, 0, up ? 1 : -1], origin: [0, 0, z], loops: loops.map(l => this.loopAt(l, z, !up)) }); }
  wall(loop, z0, z1){                               /* the sides of a loop, facing away from its left */
    const n = loop.length;
    for(let i = 0; i < n; i++){
      const p = loop[i], q = loop[(i + 1) % n], a0 = this.point(p.x, p.y, z0), b0 = this.point(q.x, q.y, z0), a1 = this.point(p.x, p.y, z1), b1 = this.point(q.x, q.y, z1);
      const [e1, f1] = this.edge(a1, b1, p.arc);
      const edges = [this.edge(a0, b0, p.arc), this.edge(b0, b1), [e1, !f1], this.edge(a1, a0)];
      if(p.arc){ this.faces.push({ kind: 'round', axis: [p.arc.x, p.arc.y, z0], r: Math.hypot(p.x - p.arc.x, p.y - p.arc.y), out: p.arc.ccw, loops: [edges] }); }
      else{ const l = Math.hypot(q.x - p.x, q.y - p.y); this.faces.push({ kind: 'plane', normal: [(q.y - p.y) / l, -(q.x - p.x) / l, 0], origin: [p.x, p.y, z0], loops: [edges] }); }
    }
  }
  static prism(name, color, loops, z0, z1){
    const s = new Solid(name, color);
    s.flat(loops, z0, false); s.flat(loops, z1, true); loops.forEach(l => s.wall(l, z0, z1));
    return s;
  }
  /* turned on a lathe: rz walks the half-section with the material on its left, all steps straight up, down, in or out.
     drill: [{ r, x, y, z0, z1 }] goes through between two level faces */
  static turned(name, color, rz, drill = []){
    const s = new Solid(name, color), n = rz.length;
    const holes = drill.map(h => circle(h.r, h.x, h.y, true));
    for(let i = 0; i < n; i++){
      const [r0, z0] = rz[i], [r1, z1] = rz[(i + 1) % n];
      if(z0 === z1){
        const lo = Math.min(r0, r1), hi = Math.max(r0, r1), here = drill.map((h, k) => [h, k]).filter(([h]) => (h.z0 === z0 || h.z1 === z0) && Math.hypot(h.x, h.y) > lo && Math.hypot(h.x, h.y) < hi).map(([, k]) => holes[k]);
        s.flat([circle(hi), circle(lo, 0, 0, true), ...here], z0, r1 < r0);
      }else if(z1 > z0){ s.wall(circle(r0), z0, z1); }
      else{ s.wall(circle(r0, 0, 0, true), z1, z0); }
    }
    drill.forEach((h, k) => s.wall(holes[k], h.z0, h.z1));
    return s;
  }

  /* triangles, with every curved edge cut the same way for both faces that share it */
  mesh(tol = .03){
    const pos = this.pts.map(p => p.slice()), chain = this.edges.map(e => {
      const out = [e.a];
      if(e.arc){
        const [ax, ay, z] = this.pts[e.a], [bx, by] = this.pts[e.b], r = Math.hypot(ax - e.arc.x, ay - e.arc.y), a0 = Math.atan2(ay - e.arc.y, ax - e.arc.x);
        let d = Math.atan2(by - e.arc.y, bx - e.arc.x) - a0;
        if(e.arc.ccw){ while(d <= 1e-9){ d += 2 * PI; } } else { while(d >= -1e-9){ d -= 2 * PI; } }
        const n = Math.max(1, Math.ceil(Math.abs(d) / Math.min(.6, 2 * Math.acos(Math.max(0, 1 - tol / r)))));
        for(let i = 1; i < n; i++){ const a = a0 + d * i / n; pos.push([e.arc.x + r * Math.cos(a), e.arc.y + r * Math.sin(a), z]); out.push(pos.length - 1); }
      }
      return out.concat(e.b);
    });
    const tri = [];
    this.faces.forEach(f => {
      if(f.kind === 'round'){
        const [lo, , hi] = f.loops[0], a = chain[lo[0]], b = chain[hi[0]], p = lo[1] ? a : a.slice().reverse(), q = hi[1] ? b.slice().reverse() : b;
        for(let i = 0; i + 1 < p.length; i++){ tri.push(p[i], p[i + 1], q[i + 1], p[i], q[i + 1], q[i]); }
        return;
      }
      const loops = f.loops.map(l => l.flatMap(([e, fwd]) => (fwd ? chain[e] : chain[e].slice().reverse()).slice(0, -1)));
      const [nx, ny, nz] = f.normal, to2 = nz ? i => [pos[i][0] * nz, pos[i][1]] : i => [pos[i][1] * nx - pos[i][0] * ny, pos[i][2]];
      fillLoops(loops, to2).forEach(i => tri.push(i));
    });
    return { pos, tri };
  }
}

/* cuts a flat face into triangles: joins each hole to the outside with a slit, then clips ears */
function fillLoops(loops, to2){
  const P = new Map(), at = i => { let p = P.get(i); if(!p){ P.set(i, p = to2(i)); } return p; };
  let ring = loops[0].slice();
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const holes = loops.slice(1).map(h => { let m = 0; h.forEach((v, i) => { if(at(v)[0] > at(h[m])[0]){ m = i; } }); return { h, m, x: at(h[m])[0] }; }).sort((a, b) => b.x - a.x);
  holes.forEach(({ h, m }) => {
    const p = at(h[m]);
    let best = Infinity, pick = 0;                  /* the nearest corner that can be seen from the hole's right-most point */
    ring.forEach((v, i) => {
      const q = at(v), d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if(d >= best || q[0] < p[0] - 1e-9){ return; }
      const a = at(ring[(i + ring.length - 1) % ring.length]), b = at(ring[(i + 1) % ring.length]);
      const inside = cross(a, q, b) >= 0 ? cross(a, q, p) >= -1e-9 && cross(q, b, p) >= -1e-9 : !(cross(a, q, p) < 0 && cross(q, b, p) < 0);
      if(!inside){ return; }
      for(let k = 0; k < ring.length; k++){
        const c = at(ring[k]), e = at(ring[(k + 1) % ring.length]);
        if(cross(p, q, c) * cross(p, q, e) < -1e-12 && cross(c, e, p) * cross(c, e, q) < -1e-12){ return; }
      }
      best = d; pick = i;
    });
    ring = [...ring.slice(0, pick + 1), ...h.slice(m), ...h.slice(0, m + 1), ...ring.slice(pick)];
  });
  const n = ring.length, next = new Int32Array(n), prev = new Int32Array(n), pt = ring.map(at), out = [];
  for(let i = 0; i < n; i++){ next[i] = (i + 1) % n; prev[i] = (i + n - 1) % n; }
  const bent = new Uint8Array(n), test = i => { bent[i] = cross(pt[prev[i]], pt[i], pt[next[i]]) <= 1e-12 ? 1 : 0; };
  for(let i = 0; i < n; i++){ test(i); }
  let left = n, i = 0, miss = 0;
  while(left > 3 && miss <= left){
    const a = prev[i], b = next[i];
    let ear = !bent[i];
    for(let k = next[b]; ear && k !== a; k = next[k]){
      if(!bent[k] || ring[k] === ring[a] || ring[k] === ring[i] || ring[k] === ring[b]){ continue; }
      if(cross(pt[a], pt[i], pt[k]) >= -1e-12 && cross(pt[i], pt[b], pt[k]) >= -1e-12 && cross(pt[b], pt[a], pt[k]) >= -1e-12){ ear = false; }
    }
    if(ear){ out.push(ring[a], ring[i], ring[b]); next[a] = b; prev[b] = a; test(a); test(b); left--; miss = 0; i = next[b]; }
    else { i = b; miss++; }
  }
  if(left === 3){ out.push(ring[prev[i]], ring[i], ring[next[i]]); }
  return out;
}

/* ---- the shapes ---- */
export function lamination(d){                      /* one steel sheet: teeth outside, bore inside */
  const g = shape(d), S = d.slots, out = [], half = PI / S, t = d.tooth / 2, rt = g.Rs - d.tip;
  const lip = Math.max(half - d.opening / 2 / g.Rs, Math.asin(Math.min(.99, t / g.Rs)) + 1e-4);
  const root = Math.asin(Math.min(.99, t / g.Ry)), neck = Math.max(g.Ry + .5, rt - d.tip * .8), rim = { x: 0, y: 0, ccw: true };
  for(let i = 0; i < S; i++){
    const a = i * 2 * half, turn = (x, y) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
    const side = r => Math.sqrt(r * r - t * t);
    out.push(turn(side(g.Ry), -t), turn(side(neck), -t), polar(rt, a - lip), { ...polar(g.Rs, a - lip), arc: rim }, polar(g.Rs, a + lip), polar(rt, a + lip), turn(side(neck), t));
    const end = turn(side(g.Ry), t);
    if(half - root > 1e-3){ end.arc = rim; }
    out.push(end);
  }
  return [out, circle(g.Ri, 0, 0, true)];
}
export const BEARINGS = [{ name: '608', id: 8, od: 22, w: 7 }, { name: '688', id: 8, od: 16, w: 5 }, { name: '695', id: 5, od: 13, w: 4 }, { name: '623', id: 3, od: 10, w: 4 }, { name: 'MR83', id: 3, od: 8, w: 3 }, { name: 'MR63', id: 3, od: 6, w: 2.5 }];
export const bearingFor = g => BEARINGS.find(b => b.od / 2 + 1.6 <= g.Ri) || null;

const STEEL = 0x9aa19c, DARK = 0x6d746f, PRINT = 0x2f3331, GREEN = 0x2a9d53, NORTH = 0xd9604c, SOUTH = 0x4f7fd0;
export function parts(d, a, what){
  const g = shape(d), L = d.stack, P = d.poles, want = k => !what || what.includes(k), out = {}, b = bearingFor(g);
  const over = Math.max(2, Math.min(12, a.coilW + 1.2));                      /* how far the coils stick out past the steel */
  out.bearing = b; out.over = over;
  if(want('stator')){ out.stator = [Solid.prism('Stator', d.steel === 'none' ? GREEN : STEEL, lamination(d), 0, L)]; }
  if(want('ring')){ out.ring = d.iron ? [Solid.prism('Rotor ring', DARK, [circle(g.Ro), circle(g.Rr, 0, 0, true)], 0, L)] : []; }
  if(want('magnets')){
    out.magnets = [];
    for(let i = 0; i < P; i++){
      const c = i * 2 * PI / P, w = g.magW / 2, h = d.magnet;
      let loop;
      if(d.flat){ loop = [[g.Rm, -w], [g.Rm + h, -w], [g.Rm + h, w], [g.Rm, w]].map(([x, y]) => ({ x: x * Math.cos(c) - y * Math.sin(c), y: x * Math.sin(c) + y * Math.cos(c) })); }
      else{ const s = PI / P * d.cover; loop = [polar(g.Rm, c - s), { ...polar(g.Rm + h, c - s), arc: { x: 0, y: 0, ccw: true } }, polar(g.Rm + h, c + s), { ...polar(g.Rm, c + s), arc: { x: 0, y: 0, ccw: false } }]; }
      out.magnets.push(Solid.prism('Magnet ' + (i + 1) + (i % 2 ? ' south in' : ' north in'), i % 2 ? SOUTH : NORTH, [loop], 0, L));
    }
  }
  if(b && want('cup')){                             /* holds the ring (or the magnets themselves) and the shaft */
    const inner = (d.iron ? g.Ro : g.Rr) + .1, wall = d.iron ? 2.4 : 4, lip = Math.max(b.id / 2 + 6, inner - 2), z = -over - 1.5, floor = z - 4, boss = b.id / 2 + 4, sh = b.id / 2 + .05;
    const holes = [], ro = (boss + lip) / 2, rh = Math.min((lip - boss) / 2 - 1.5, ro * .36);
    if(rh > 1.5){ for(let i = 0; i < 6; i++){ const q = polar(ro, i * PI / 3); holes.push({ r: rh, x: q.x, y: q.y, z0: floor, z1: z }); } }
    out.cup = [Solid.turned('Rotor cup (print)', PRINT, [[inner + wall, floor], [inner + wall, L], [inner, L], [inner, 0], [lip, 0], [lip, z], [boss, z], [boss, z + over], [sh, z + over], [sh, floor]], holes)];
  }
  if(b && want('mount')){                           /* goes through the stator's bore, carries both bearings, bolts down */
    const tube = g.Ri - .05, sh = Math.min(g.Ry - .4, g.Ri + 2.5), top = L + over + 2, fl = Math.max(sh + 9, g.Rs * .8), seat = b.od / 2 + .05, thru = b.od / 2 - 1.2, zt = Math.max(top + 5, 2 * b.w + 1);   /* a very flat motor still needs room for two bearings */
    const holes = [], rb = (sh + fl) / 2;
    for(let i = 0; i < 4; i++){ const q = polar(rb, PI / 4 + i * PI / 2); holes.push({ r: 1.7, x: q.x, y: q.y, z0: top, z1: zt }); }
    out.mount = [Solid.turned('Stator mount (print)', PRINT, [[tube, 0], [tube, L], [sh, L], [sh, top], [fl, top], [fl, zt], [seat, zt], [seat, zt - b.w], [thru, zt - b.w], [thru, b.w], [seat, b.w], [seat, 0]], holes)];
  }
  if(want('jig')){                                  /* fits inside the ring; its fingers space the magnets while the glue sets */
    const gapA = PI / P - Math.asin(Math.min(.99, (g.magW / 2 + .1) / g.Rm)), r0 = g.Rm - .15, r1 = g.Rr - .25;
    if(gapA * g.Rm > .4 && r1 - r0 > .5){
      const loop = [], w = g.magW / 2 + .1;
      for(let i = 0; i < P; i++){                   /* flat floor behind each magnet, then a finger */
        const c = i * 2 * PI / P, turn = (x, y) => ({ x: x * Math.cos(c) - y * Math.sin(c), y: x * Math.sin(c) + y * Math.cos(c) }), xo = Math.sqrt(r1 * r1 - w * w);
        loop.push({ ...turn(xo, -w) }, turn(r0, -w), turn(r0, w), { ...turn(xo, w), arc: { x: 0, y: 0, ccw: true } });
      }
      out.jig = [Solid.prism('Magnet jig (print)', GREEN, [loop, circle(Math.max(3, g.Rm * .55), 0, 0, true)], 0, Math.min(8, L * .5))];
    }
  }
  return out;
}

/* ---- files ---- */
const num = v => { const s = (Math.abs(v) < 1e-9 ? 0 : v).toFixed(6).replace(/0+$/, ''); return s; };
export function step(solids, name){
  const L = [], add = s => { L.push('#' + (L.length + 1) + '=' + s + ';'); return '#' + L.length; };
  const pt = p => add("CARTESIAN_POINT('',(" + p.map(num).join(',') + '))'), dir = p => add("DIRECTION('',(" + p.map(num).join(',') + '))');
  const axis = (o, z, x) => add("AXIS2_PLACEMENT_3D(''," + pt(o) + ',' + dir(z) + ',' + dir(x) + ')');
  const text = s => "'" + s.replace(/'/g, "''").replace(/[^ -~]/g, '') + "'";
  const app = add("APPLICATION_CONTEXT('automotive design')");
  add("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000," + app + ')');
  const prod = add('PRODUCT(' + text(name) + ',' + text(name) + ",''," + '(' + add("PRODUCT_CONTEXT(''," + app + ",'mechanical')") + '))');
  add("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(" + prod + '))');
  const def = add("PRODUCT_DEFINITION('design',''," + add("PRODUCT_DEFINITION_FORMATION('',''," + prod + ')') + ',' + add("PRODUCT_DEFINITION_CONTEXT('part definition'," + app + ",'design')") + ')');
  const shp = add("PRODUCT_DEFINITION_SHAPE('',''," + def + ')');
  const mm = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), rad = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), sr = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const unc = add("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-05)," + mm + ",'distance_accuracy_value','')");
  const ctx = add('(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((' + unc + '))GLOBAL_UNIT_ASSIGNED_CONTEXT((' + [mm, rad, sr].join(',') + "))REPRESENTATION_CONTEXT('',''))");
  const bodies = [], styles = [];
  solids.forEach(s => {
    const pts = s.pts.map(p => { const c = pt(p); return [c, add("VERTEX_POINT(''," + c + ')')]; });
    const edges = s.edges.map(e => {
      let curve;
      const A = s.pts[e.a], B = s.pts[e.b];
      if(e.arc){ curve = add("CIRCLE(''," + axis([e.arc.x, e.arc.y, A[2]], [0, 0, e.arc.ccw ? 1 : -1], [1, 0, 0]) + ',' + num(Math.hypot(A[0] - e.arc.x, A[1] - e.arc.y)) + ')'); }
      else{ const v = [0, 1, 2].map(i => B[i] - A[i]), l = Math.hypot(...v); curve = add("LINE(''," + pts[e.a][0] + ',' + add("VECTOR(''," + dir(v.map(x => x / l)) + ',1.)') + ')'); }
      return add("EDGE_CURVE(''," + pts[e.a][1] + ',' + pts[e.b][1] + ',' + curve + ',.T.)');
    });
    const faces = s.faces.map(f => {
      const bounds = f.loops.map((l, i) => add((i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND') + "(''," + add("EDGE_LOOP('',(" + l.map(([e, fwd]) => add("ORIENTED_EDGE('',*,*," + edges[e] + ',' + (fwd ? '.T.' : '.F.') + ')')).join(',') + '))') + ',.T.)'));
      const surf = f.kind === 'round' ? add("CYLINDRICAL_SURFACE(''," + axis(f.axis, [0, 0, 1], [1, 0, 0]) + ',' + num(f.r) + ')')
        : add("PLANE(''," + axis(f.origin, f.normal, f.normal[2] ? [1, 0, 0] : [0, 0, 1]) + ')');
      return add("ADVANCED_FACE('',(" + bounds.join(',') + '),' + surf + ',' + (f.kind === 'round' && !f.out ? '.F.' : '.T.') + ')');
    });
    const body = add('MANIFOLD_SOLID_BREP(' + text(s.name) + ',' + add("CLOSED_SHELL('',(" + faces.join(',') + '))') + ')');
    const c = [16, 8, 0].map(k => num(((s.color >> k) & 255) / 255)).join(',');
    const look = add("FILL_AREA_STYLE('',(" + add("FILL_AREA_STYLE_COLOUR(''," + add("COLOUR_RGB(''," + c + ')') + ')') + '))');
    styles.push(add("STYLED_ITEM('color',(" + add('PRESENTATION_STYLE_ASSIGNMENT((' + add('SURFACE_STYLE_USAGE(.BOTH.,' + add("SURFACE_SIDE_STYLE('',(" + add('SURFACE_STYLE_FILL_AREA(' + look + ')') + '))') + ')') + '))') + '),' + body + ')'));
    bodies.push(body);
  });
  const rep = add("ADVANCED_BREP_SHAPE_REPRESENTATION(''," + '(' + [axis([0, 0, 0], [0, 0, 1], [1, 0, 0]), ...bodies].join(',') + '),' + ctx + ')');
  add('SHAPE_DEFINITION_REPRESENTATION(' + shp + ',' + rep + ')');
  add("MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(" + styles.join(',') + '),' + ctx + ')');
  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Brushless motor from the motor lab'),'2;1');\nFILE_NAME(" + text(name + '.step') + ",'" + new Date().toISOString().slice(0, 19) + "',(''),(''),'motor lab','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n" + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
}
export function dxf(d){                             /* one lamination, for laser cutting. R12, which every shop reads */
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'], n = v => v.toFixed(5), deg = a => ((a * 180 / PI) % 360 + 360) % 360;
  const [teeth] = lamination(d), g = shape(d);
  teeth.forEach((p, i) => {
    const q = teeth[(i + 1) % teeth.length];
    if(p.arc){ o.push('0', 'ARC', '8', 'CUT', '10', '0.0', '20', '0.0', '40', n(Math.hypot(p.x, p.y)), '50', n(deg(Math.atan2(p.y, p.x))), '51', n(deg(Math.atan2(q.y, q.x)))); }
    else{ o.push('0', 'LINE', '8', 'CUT', '10', n(p.x), '20', n(p.y), '11', n(q.x), '21', n(q.y)); }
  });
  o.push('0', 'CIRCLE', '8', 'CUT', '10', '0.0', '20', '0.0', '40', n(g.Ri), '0', 'ENDSEC', '0', 'EOF');
  return o.join('\r\n') + '\r\n';
}

/* a zip with nothing squeezed, which is all a 3MF needs */
function zip(files){
  const enc = new TextEncoder(), table = Array.from({ length: 256 }, (_, n) => { for(let k = 0; k < 8; k++){ n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; } return n >>> 0; });
  const crc = b => { let c = ~0; for(let i = 0; i < b.length; i++){ c = table[(c ^ b[i]) & 255] ^ (c >>> 8); } return ~c >>> 0; };
  const chunks = [], dir = [];
  let at = 0;
  files.forEach(([name, body]) => {
    const n = enc.encode(name), b = enc.encode(body), h = new DataView(new ArrayBuffer(26));
    h.setUint16(0, 20, true); h.setUint32(6, 0x5c210000, true); h.setUint32(10, crc(b), true); h.setUint32(14, b.length, true); h.setUint32(18, b.length, true); h.setUint16(22, n.length, true);
    const meta = new Uint8Array(h.buffer), tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, at, true);
    dir.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), meta, new Uint8Array(tail.buffer), n);
    chunks.push(new Uint8Array([0x50, 0x4b, 3, 4]), meta, n, b); at += 30 + n.length + b.length;
  });
  const size = dir.reduce((s, c) => s + c.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  const all = [...chunks, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
  let p = 0; all.forEach(c => { out.set(c, p); p += c.length; });
  return out;
}
export const BED = 250;                             /* mm, what fits a common 256 mm printer */
export function threeMF(solids){                    /* each part flat on the plate, in rows. flip: print it upside down */
  let id = 0, x = 0, y = 0, deep = 0;
  const objs = [], items = [], esc = s => s.replace(/[&<>"]/g, '');
  solids.forEach(({ solid, flip }) => {
    const m = solid.mesh(.01), s = flip ? -1 : 1, p = m.pos.map(([a, b, c]) => [a, b * s, c * s]);
    const lo = [0, 1, 2].map(k => p.reduce((v, q) => Math.min(v, q[k]), Infinity)), hi = [0, 1].map(k => p.reduce((v, q) => Math.max(v, q[k]), -Infinity)), w = hi[0] - lo[0];
    if(x && x + w > BED){ x = 0; y += deep + 6; deep = 0; }
    let v = '', t = '';
    p.forEach(q => { v += '<vertex x="' + (q[0] - lo[0]).toFixed(4) + '" y="' + (q[1] - lo[1]).toFixed(4) + '" z="' + (q[2] - lo[2]).toFixed(4) + '"/>'; });
    for(let i = 0; i < m.tri.length; i += 3){ t += '<triangle v1="' + m.tri[i] + '" v2="' + m.tri[i + 1] + '" v3="' + m.tri[i + 2] + '"/>'; }
    id++;
    objs.push('<object id="' + id + '" type="model" name="' + esc(solid.name) + '"><mesh><vertices>' + v + '</vertices><triangles>' + t + '</triangles></mesh></object>');
    items.push('<item objectid="' + id + '" transform="1 0 0 0 1 0 0 0 1 ' + x.toFixed(3) + ' ' + y.toFixed(3) + ' 0"/>');
    x += w + 6; deep = Math.max(deep, hi[1] - lo[1]);
  });
  const head = '<?xml version="1.0" encoding="UTF-8"?>\n';
  return zip([
    ['[Content_Types].xml', head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
    ['_rels/.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
    ['3D/3dmodel.model', head + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources>' + objs.join('') + '</resources><build>' + items.join('') + '</build></model>']
  ]);
}
