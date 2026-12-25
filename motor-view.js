/* The 3D motor on motor.html, drawn from the same solids as the downloads (motor-parts.js).
     mount(stage)   returns { set(design, analysis), spin(on), apart(on), printed(on), spinning }
   Teeth are tinted by the magnets' field through them and coils by the current in them, both worked out from where the rotor
   is, so what you see is what makes it turn. It only draws while it is on screen and something moves. */
import * as T from './vendor/three/three-cad.min.js';
import { parts } from './motor-parts.js';

const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const NORTH = new T.Color(0xe0674f), SOUTH = new T.Color(0x5a8be0), STEEL = new T.Color(0xb3bab5), PLASTIC = new T.Color(0x6d746f), COPPER = new T.Color(0xb87545);
/* never red or blue: those are the magnets. motor.css has the same three for the key under the view */
export const PHASES = ['#1fb85a', '#e8a21c', '#a865e8'];
const PH = PHASES.map(c => new T.Color(c));

function geometry(solids, tol){
  const xyz = [];
  solids.forEach(s => { const m = s.mesh(tol); m.tri.forEach(i => xyz.push(...m.pos[i])); });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(xyz), 3));
  return T.toCreasedNormals(g, .6);
}
/* one coil, wound round a tooth that points along x: a ribbed tube swept round a rounded rectangle */
function coil(d, a){
  const g = a.g, thick = a.coilW * .92, x0 = Math.sqrt(Math.max(1, g.Ry * g.Ry - d.tooth * d.tooth / 4)) + .3, x1 = g.Rs - d.tip * 1.9;
  const ribs = Math.max(3, Math.min(14, Math.round((x1 - x0) / Math.max(.7, d.wire * Math.sqrt(d.strands))))), step = (x1 - x0) / ribs, prof = [[x0, 0]];
  for(let i = 0; i < ribs; i++){ for(let k = 0; k <= 4; k++){ const q = Math.PI * k / 4; prof.push([x0 + step * (i + .5 - .5 * Math.cos(q)), thick - step * .5 + step * .5 * Math.sin(q)]); } }
  prof.push([x1, 0]);
  const hw = d.tooth / 2 + .12, hl = d.stack / 2 + .12, path = [];
  /* corner k: centre of the turn and the way out from it */
  [[hw, hl, 0], [-hw, hl, 1], [-hw, -hl, 2], [hw, -hl, 3]].forEach(([y, z, q]) => { for(let k = 0; k <= 6; k++){ const u = Math.PI / 2 * (q + k / 6); path.push([y, z, Math.cos(u), Math.sin(u)]); } });
  const xyz = [], at = (p, c) => [c[0], p[0] + p[2] * c[1], p[1] + p[3] * c[1] + d.stack / 2];
  for(let i = 0; i < path.length; i++){
    const p = path[i], q = path[(i + 1) % path.length];
    for(let j = 0; j + 1 < prof.length; j++){ const A = at(p, prof[j]), B = at(q, prof[j]), C = at(q, prof[j + 1]), D = at(p, prof[j + 1]); xyz.push(...A, ...C, ...B, ...A, ...D, ...C); }
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(xyz), 3));
  return T.toCreasedNormals(geo, 1.2);
}

export function mount(stage){
  let renderer;
  try{ renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); }
  catch(e){ return null; }
  const canvas = renderer.domElement;
  canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); stage.prepend(canvas);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, 1, 5000);
  camera.up.set(0, 0, 1);
  const key = new T.DirectionalLight(0xffffff, 2.3), fill = new T.DirectionalLight(0xffffff, .8);
  key.position.set(-.6, .9, 1); fill.position.set(1, -.3, .6); camera.add(key, fill);
  scene.add(camera, new T.HemisphereLight(0xffffff, 0x8a908b, 1.2));
  const ctl = new T.OrbitControls(camera, canvas);
  ctl.enableDamping = !CALM.matches; ctl.dampingFactor = .12; ctl.enablePan = false;

  const fixed = new T.Group(), rotor = new T.Group(), cup = new T.Group(), base = new T.Group();
  scene.add(fixed, rotor, base); rotor.add(cup);
  const mat = (c, more) => new T.MeshStandardMaterial({ color: c, roughness: .55, metalness: .1, side: T.DoubleSide, ...more });
  const mats = { stator: mat(0xffffff, { vertexColors: true }), ring: mat(0x59605c), north: mat(NORTH), south: mat(SOUTH), print: mat(0x9aa39e, { transparent: true, opacity: .38, depthWrite: false }), coil: PH.map(c => mat(c, { emissive: c, emissiveIntensity: .22, metalness: 0 })) };   /* a little of its own color, or the light washes the green to olive */
  let d = null, a = null, teeth = null, size = 0, angle = 0, last = 0, raf = 0, seen = true, spinning = !CALM.matches, open = 0, openTo = 0, showPrint = false, moved = false, slow = 1, geoKey = '';

  const wipe = g => { [...g.children].forEach(c => { if(c === cup){ return; } g.remove(c); c.geometry?.dispose(); }); };
  function build(){
    [fixed, cup, rotor, base].forEach(wipe);
    const p = parts(d, a, ['stator', 'ring', 'magnets', ...(showPrint ? ['cup', 'mount'] : [])]), tol = a.g.Ro / 1200;
    const st = new T.Mesh(geometry(p.stator, tol), mats.stator), pos = st.geometry.getAttribute('position');
    /* which tooth each corner of the steel is nearest, and how much of that tooth's field it shows */
    const near = new Int16Array(pos.count), share = new Float32Array(pos.count), pitch = 2 * Math.PI / d.slots;
    for(let i = 0; i < pos.count; i++){
      const x = pos.array[i * 3], y = pos.array[i * 3 + 1], r = Math.hypot(x, y), q = Math.atan2(y, x) / pitch;
      near[i] = ((Math.round(q) % d.slots) + d.slots) % d.slots; share[i] = Math.max(0, Math.min(1, (r - a.g.Ri) / (a.g.Rs - a.g.Ri) * 1.5 - .3));
    }
    st.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(pos.count * 3), 3));
    teeth = { attr: st.geometry.getAttribute('color'), near, share }; fixed.add(st);
    const cg = coil(d, a);
    a.w.coils.forEach(([ph], i) => { const m = new T.Mesh(cg, mats.coil[ph]); m.rotation.z = i * pitch; fixed.add(m); });
    if(p.ring.length){ rotor.add(new T.Mesh(geometry(p.ring, tol), mats.ring)); }
    [0, 1].forEach(k => rotor.add(new T.Mesh(geometry(p.magnets.filter((_, i) => i % 2 === k), tol), k ? mats.south : mats.north)));
    if(p.cup){ cup.add(new T.Mesh(geometry(p.cup, tol), mats.print)); }
    if(p.mount){ base.add(new T.Mesh(geometry(p.mount, tol), mats.print)); }
  }
  const gapOpen = () => a.g.Ro * .95 + d.stack;     /* how far apart the parts go */
  const ends = () => { const k = openTo * gapOpen(), extra = showPrint ? 14 : 0; return [-k * (showPrint ? 1.55 : 1) - extra, d.stack + (showPrint ? k * .8 : 0) + extra]; };
  const reach = () => Math.hypot(a.g.Ro, (ends()[1] - ends()[0]) / 2 * (openTo && showPrint ? .9 : 1)) / Math.sin(camera.fov * Math.PI / 360) * Math.max(1, 1 / camera.aspect) * .98;
  function frameUp(){                               /* fit the motor; the angle someone turned it to is kept */
    const dir = moved ? camera.position.clone().sub(ctl.target).normalize() : new T.Vector3(.55, -.95, 1.35).normalize();
    ctl.target.set(0, 0, (ends()[0] + ends()[1]) / 2); camera.position.copy(dir).multiplyScalar(reach()).add(ctl.target);
    ctl.minDistance = a.g.Ro * 1.2; ctl.maxDistance = a.g.Ro * 20; camera.near = a.g.Ro / 20; camera.far = a.g.Ro * 60; camera.updateProjectionMatrix();
  }
  const c = new T.Color(), plain = new T.Color();
  function paint(){
    const p = d.poles / 2, pitch = 2 * Math.PI / d.slots, sums = [0, 0, 0], tints = [];
    plain.copy(d.steel === 'none' ? PLASTIC : STEEL);
    for(let i = 0; i < d.slots; i++){
      const e = p * (i * pitch - angle), f = Math.cos(e); tints.push(f);
      const [ph, s] = a.w.coils[i]; sums[ph] += s * Math.sin(e);
    }
    const { attr, near, share } = teeth;
    for(let i = 0; i < near.length; i++){ const f = tints[near[i]]; c.copy(plain).lerp(f > 0 ? NORTH : SOUTH, Math.abs(f) * share[i] * .85); attr.array[i * 3] = c.r; attr.array[i * 3 + 1] = c.g; attr.array[i * 3 + 2] = c.b; }
    attr.needsUpdate = true;
    const top = d.slots / 3 * a.w.kd;
    sums.forEach((v, k) => mats.coil[k].color.copy(COPPER).lerp(PH[k], .72 + .28 * Math.min(1, Math.abs(v) / top)));
  }
  const live = () => spinning && a && a.run && !a.run.stalled;
  function draw(){ if(!raf && seen && d){ raf = requestAnimationFrame(frame); } }
  function frame(now){
    raf = 0;
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if(live()){ angle += dt * a.run.rpm * Math.PI / 30 / slow; }
    if(open !== openTo){ open = CALM.matches || Math.abs(open - openTo) < .004 ? openTo : open + (openTo - open) * Math.min(1, dt * 9); }
    const lift = gapOpen() * open;
    rotor.position.z = -lift; cup.position.z = -lift * .55; base.position.z = lift * .8; rotor.rotation.z = angle;
    paint(); ctl.update(); renderer.render(scene, camera);
    if(live() || open !== openTo){ draw(); }
  }
  ctl.addEventListener('change', draw); ctl.addEventListener('start', () => { moved = true; });
  canvas.addEventListener('webglcontextrestored', draw);
  function resize(){
    const w = stage.clientWidth, h = stage.clientHeight;
    if(!w || !h){ return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); if(d){ frameUp(); draw(); }
  }
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; last = performance.now(); draw(); }).observe(stage);
  /* the wheel scrolls the page until the motor has been clicked */
  stage.addEventListener('wheel', e => { if(!e.ctrlKey && document.activeElement !== canvas){ e.stopPropagation(); } }, { capture: true });
  canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }));
  canvas.addEventListener('keydown', e => {
    const t = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key];
    if(!t){ return; }
    e.preventDefault(); moved = true;
    const v = camera.position.clone().sub(ctl.target), r = v.length(), az = Math.atan2(v.y, v.x) + t[0], po = Math.max(.05, Math.min(3.09, Math.acos(v.z / r) + t[1]));
    camera.position.set(r * Math.sin(po) * Math.cos(az), r * Math.sin(po) * Math.sin(az), r * Math.cos(po)).add(ctl.target); draw();
  });

  const GEO = ['slots', 'poles', 'stator', 'stack', 'gap', 'magnet', 'cover', 'flat', 'ring', 'iron', 'tooth', 'yoke', 'tip', 'opening', 'depth', 'wire', 'strands', 'turns', 'steel'];
  return {
    /* teeth that have run into each other have no shape to draw, so the last motor that had one stays up */
    set(design, analysis){
      if(!analysis.room){ return 0; }
      const k = GEO.map(n => design[n]).join() + showPrint, grew = analysis.g.Ro + design.stack;
      d = design; a = analysis;
      const n = a.run.stalled ? 0 : a.run.rpm / 60 / .22;                       /* about a turn every five seconds */
      slow = n > 1.5 ? [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].reduce((b, v) => Math.abs(Math.log(v / n)) < Math.abs(Math.log(b / n)) ? v : b, 2) : 1;
      if(k !== geoKey){ geoKey = k; build(); }
      if(Math.abs(grew / size - 1) > .02 || !size){ size = grew; frameUp(); }
      draw(); return slow;
    },
    spin(on){ spinning = on; last = performance.now(); draw(); },
    apart(on){ openTo = on ? 1 : 0; last = performance.now(); if(d){ frameUp(); draw(); } },
    printed(on){ showPrint = on; geoKey = ''; if(d){ this.set(d, a); frameUp(); } },
    label(text){ canvas.setAttribute('aria-label', text); },
    get spinning(){ return spinning; }
  };
}
