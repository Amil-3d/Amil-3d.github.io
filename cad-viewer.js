/* The 3D viewer: spin, zoom, look from the front, top or side, show the edges, cut through the part, go full screen.
   Used by models.html and by a project page that lists a model. STL is read here, STEP and 3MF in cad-worker.js,
   which also finds the edges to draw: that took half a second of a phone's main thread.
     mount(host, { src, title, up })  puts a viewer in host and loads the file; returns { load(model), close() }
   In full screen it also shows the title and steps through the page's own model buttons: any .mdl-list in the same card.
   up: 'y' stands a part up that was drawn with Y pointing up (Z is up otherwise, as in Fusion and Bambu Studio).
   It draws only when something changes, so an open page does not use the battery. */
import * as T from './vendor/three/three-cad.min.js';

const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const PART = 0xb4bab5;                       /* a part with no colour of its own */
const EDGE_ANGLE = 28;                       /* degrees: a sharper bend than this gets a line */
const EDGE_LIMIT = 400000, SMOOTH_LIMIT = 150000;   /* triangles: above these a phone would stall */
const LENS = 30, FLAT = 1.5;                 /* degrees: Front, Side and Top use a lens so long that they read as a drawing */
const MOST_CAPS = 24;                        /* parts with a cut face of their own; past this they share, so a big assembly still moves */
const SHADES = [0, .55, .28, .7, .42];       /* how far each part's cut face goes from the site's green to the page colour */
const VIEWS = { iso: ['Angle', [1, -1.25, .85]], front: ['Front', [0, -1, 0]], side: ['Side', [1, 0, 0]], top: ['Top', [0, -.0001, 1]] };

function el(tag, cls, text){
  const e = document.createElement(tag);
  if(cls){ e.className = cls; }
  if(text){ e.textContent = text; }
  return e;
}
function button(label, onClick){
  const b = el('button', '', label);
  b.type = 'button'; b.addEventListener('click', onClick);
  return b;
}
const CHEVRON = { prev: 'M12.5 4 6.5 10l6 6', next: 'M7.5 4l6 6-6 6' };
function chevron(way, label, onClick){
  const b = button('', onClick);
  b.setAttribute('aria-label', label); b.className = 'cv-step';
  b.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="' + CHEVRON[way] + '" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  return b;
}
const half = deg => Math.tan(deg * Math.PI / 360);
export function kindOf(src){
  const x = (String(src).split(/[?#]/)[0].match(/\.(stl|step|stp|3mf)$/i) || [])[1];
  return x ? { stl: 'stl', step: 'step', stp: 'step', '3mf': '3mf' }[x.toLowerCase()] : null;
}

async function download(src, signal, onProgress){
  const r = await fetch(src, { signal });
  if(!r.ok){ throw Object.assign(new Error('HTTP ' + r.status), { missing: r.status === 404 }); }
  if(!r.body){ return r.arrayBuffer(); }
  const rd = r.body.getReader(), parts = [];
  let n = 0;
  for(;;){
    const { done, value } = await rd.read();
    if(done){ break; }
    parts.push(value); n += value.length; onProgress(n);
  }
  return new Blob(parts).arrayBuffer();
}
function inWorker(ask, move, signal){
  return new Promise((ok, no) => {
    const w = new Worker(new URL('./cad-worker.js', import.meta.url));
    const end = (f, v) => { w.terminate(); f(v); };
    w.onmessage = e => e.data.error ? end(no, new Error(e.data.error)) : end(ok, e.data);
    w.onerror = e => end(no, new Error(e.message || 'the reader did not start'));
    signal.addEventListener('abort', () => end(no, new DOMException('', 'AbortError')));
    w.postMessage(ask, move);
  });
}

export function mount(host, first){
  const root = el('div', 'cv'), stage = el('div', 'cv-stage'), msg = el('div', 'cv-msg m'), size = el('div', 'cv-size m');
  const bar = el('div', 'cv-bar'), cutBar = el('div', 'cv-cut'), top = el('div', 'cv-top');
  const hint = el('div', 'cv-hint m'), back = button('Reset view', () => { look('iso'); canvas.focus({ preventScroll: true }); });
  back.className = 'cv-back'; back.hidden = true; hint.hidden = true;
  msg.setAttribute('role', 'status'); cutBar.hidden = true; size.hidden = true;
  stage.append(msg, hint, size, back); root.append(top, stage, bar); host.replaceChildren(root);

  let renderer;
  try{ renderer = new T.WebGLRenderer({ antialias: true, alpha: true, stencil: true }); }
  catch(e){
    msg.textContent = 'This browser cannot draw 3D (WebGL is off).'; bar.remove();
    return { load(){}, close(){ host.replaceChildren(); } };
  }
  renderer.localClippingEnabled = true;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0; canvas.setAttribute('role', 'img');
  stage.prepend(canvas);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(LENS, 1, .1, 1000);
  camera.up.set(0, 0, 1);
  const key = new T.DirectionalLight(0xffffff, 2.1), fill = new T.DirectionalLight(0xffffff, .7);
  key.position.set(-.6, .9, 1); fill.position.set(1, -.3, .6);
  camera.add(key, fill, key.target, fill.target);      /* aimed from the eye, so a part drawn far from zero is lit the same */
  scene.add(camera, new T.HemisphereLight(0xffffff, 0x8a908b, 1.1));
  const ctl = new T.OrbitControls(camera, canvas);
  ctl.enableDamping = !CALM.matches; ctl.dampingFactor = .12; ctl.zoomToCursor = true;

  let part = null, edges = null, cap = null, ask = null, box = new T.Box3(), radius = 1, far = 1, job = null, closed = false, tween = null, raf = 0;
  let edgesOn = true, edgesFor = null, view = 'iso', tris = 0;
  const cut = { on: false, axis: 'x', at: .5, flip: false, plane: new T.Plane(new T.Vector3(-1, 0, 0), 0) };

  /* ---- drawing: one frame per change ---- */
  function draw(){ if(!raf && !closed){ raf = requestAnimationFrame(frame); } }
  function frame(now){
    raf = 0;
    if(tween){
      const k = Math.min(1, (now - tween.t0) / 320), e = 1 - Math.pow(1 - k, 3);
      /* the lens changes along with the side: what is kept steady is how big the part looks, h */
      const h = tween.h0 + (tween.h1 - tween.h0) * e, lens = Math.exp(Math.log(tween.l0) + Math.log(tween.l1 / tween.l0) * e), d = h / lens;
      camera.fov = Math.atan(lens) * 360 / Math.PI;
      ctl.target.lerpVectors(tween.c0, tween.c1, e);
      camera.position.copy(tween.v0).applyQuaternion(new T.Quaternion().slerp(tween.q, e)).multiplyScalar(d).add(ctl.target);
      if(k === 1){ camera.position.copy(tween.v1).multiplyScalar(d).add(ctl.target); tween = null; }
      draw();
    }
    fit(); ctl.update(); keep();
    aim();                              /* says 'change' while it is still gliding, which asks for the next frame */
    renderer.render(scene, camera);
  }
  /* zoom limits for this lens */
  function fit(){
    const k = radius / half(camera.fov);
    ctl.minDistance = k / 30; ctl.maxDistance = Math.max(k * 2.7, part ? far * 1.2 / half(camera.fov) : 0);
  }
  /* the middle of the view stays inside the part's box, so moving it sideways can never lose the part */
  function keep(){
    if(!part){ return; }
    const was = ctl.target.clone();
    ctl.target.clamp(box.min, box.max);
    camera.position.add(ctl.target).sub(was);
    const d = camera.position.distanceTo(box.getCenter(was));
    camera.near = Math.max(radius / 100, d - radius * 3); camera.far = d + radius * 3; camera.updateProjectionMatrix();
  }
  ctl.addEventListener('change', draw);
  ctl.addEventListener('start', () => { tween = null; mark(null); });
  canvas.addEventListener('webglcontextrestored', draw);

  function resize(){
    const w = stage.clientWidth, h = stage.clientHeight;
    if(!w || !h){ return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if(part && view && !tween){ look(view, true); }
    draw();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  /* The page scrolls past the viewer until it is picked up: by a click with a mouse, by a tap with a finger. Then the wheel
     zooms and one finger turns the part, until the mouse leaves or something else is tapped. Two fingers, and a trackpad
     pinch (ctrl + wheel), always zoom. */
  let held = false, finger = matchMedia('(hover: none)').matches, learned = false;
  const isFull = () => root.classList.contains('full');
  function hold(on){
    held = on || isFull();
    canvas.style.touchAction = held ? 'none' : 'pan-y';
    ctl.touches.ONE = held ? ONE : null;
    stage.classList.toggle('held', held && !isFull());
    hint.textContent = !finger ? 'Drag to turn. Click, then scroll to zoom' : held ? 'Tap outside to scroll the page' : 'Tap, then drag to turn';
    hint.hidden = !part || isFull() || (!finger && learned);
  }
  const ONE = ctl.touches.ONE;
  stage.addEventListener('wheel', e => { if(!e.ctrlKey && !held){ e.stopPropagation(); } }, { capture: true });
  stage.addEventListener('pointerleave', e => { if(e.pointerType === 'mouse' && !e.buttons && held){ hold(false); } });
  canvas.addEventListener('pointerdown', e => {
    finger = e.pointerType === 'touch';
    if(!finger){ learned = true; canvas.focus({ preventScroll: true }); hold(true); }
  }, { capture: true });
  canvas.addEventListener('click', () => { if(finger){ canvas.focus({ preventScroll: true }); hold(true); } });
  const twoFingers = e => { if(e.touches.length > 1 && e.cancelable){ e.preventDefault(); } };
  canvas.addEventListener('touchstart', twoFingers, { passive: false });
  canvas.addEventListener('touchmove', twoFingers, { passive: false });
  function outside(e){ if(held && !root.contains(e.target)){ hold(false); } }
  document.addEventListener('pointerdown', outside);

  canvas.addEventListener('keydown', e => {
    const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    const zoom = { '+': .85, '=': .85, '-': 1 / .85 }[e.key];
    if(!part || (!turn && !zoom)){ return; }
    e.preventDefault(); e.stopPropagation(); tween = null; mark(null);
    const v = camera.position.clone().sub(ctl.target);
    if(zoom){ v.multiplyScalar(zoom); }
    else {
      const r = v.length(), a = Math.atan2(v.y, v.x) + turn[0] * .15;
      const p = Math.min(1.56, Math.max(-1.56, Math.asin(v.z / r) + turn[1] * .15));
      v.set(Math.cos(a) * Math.cos(p), Math.sin(a) * Math.cos(p), Math.sin(p)).multiplyScalar(r);
    }
    camera.position.copy(ctl.target).add(v); draw();
  });

  /* ---- views ---- */
  function mark(v){ view = v; for(const k in vb){ vb[k].setAttribute('aria-pressed', String(k === v)); } back.hidden = !!v || !part; }
  /* how far back the whole part still fits, from this side: checked on a few thousand of its points */
  function reach(dir, fov){
    const f = dir.clone().negate(), r = new T.Vector3().crossVectors(f, camera.up).normalize(), u = new T.Vector3().crossVectors(r, f);
    const c = box.getCenter(new T.Vector3()), tv = half(fov), th = tv * camera.aspect;
    const p = new T.Vector3();
    let d = 0;
    part.children.forEach(m => {
      const at = m.geometry.getAttribute('position'), step = Math.max(1, Math.floor(at.count * part.children.length / 6000));
      for(let i = 0; i < at.count; i += step){
        p.fromBufferAttribute(at, i).sub(c);
        d = Math.max(d, Math.max(Math.abs(p.dot(r)) / th, Math.abs(p.dot(u)) / tv) - p.dot(f));
      }
    });
    return d * 1.2;
  }
  function look(v, now){
    if(!part){ return; }
    mark(v);
    const glide = ctl.enableDamping; ctl.enableDamping = false; ctl.update(); ctl.enableDamping = glide;     /* a flick still gliding would spin the new view */
    const dir = new T.Vector3(...VIEWS[v][1]).normalize(), c = box.getCenter(new T.Vector3());
    const fov = v === 'iso' ? LENS : FLAT, d = reach(dir, fov);
    far = d * half(fov);
    if(now || CALM.matches){
      tween = null; camera.fov = fov; ctl.target.copy(c); camera.position.copy(dir).multiplyScalar(d).add(c); draw(); return;
    }
    const from = camera.position.clone().sub(ctl.target), v0 = from.clone().normalize();
    tween = { t0: performance.now(), v0, v1: dir, q: new T.Quaternion().setFromUnitVectors(v0, dir), l0: half(camera.fov), l1: half(fov),
      h0: from.length() * half(camera.fov), h1: d * half(fov),
      c0: ctl.target.clone(), c1: c };
    draw();
  }

  /* ---- buttons ---- */
  const vb = {}, views = el('div', 'cv-group'), tools = el('div', 'cv-group');
  views.setAttribute('role', 'group'); views.setAttribute('aria-label', 'Look from');
  tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', 'Tools');
  for(const k in VIEWS){ views.append(vb[k] = button(VIEWS[k][0], () => look(k))); }
  const eb = button('Edges', () => { edgesOn = !edgesOn; showEdges(); });
  const cb = button('Cut', () => { cut.on = !cut.on; showCut();
    if(cut.on){ cutBar.scrollIntoView({ block: 'nearest', behavior: CALM.matches ? 'auto' : 'smooth' }); }
  });
  const fb = button('Full screen', () => full(true)); fb.className = 'cv-full';
  [eb, cb].forEach(b => b.setAttribute('aria-pressed', 'false'));
  tools.append(eb, cb, fb); bar.append(views, tools, cutBar);

  const slide = el('input'), ab = {};
  slide.type = 'range'; slide.min = 0; slide.max = 1000; slide.value = 500; slide.setAttribute('aria-label', 'Where to cut');
  slide.addEventListener('input', () => { cut.at = slide.value / 1000; moveCut(); });
  const axes = el('div', 'cv-group'); axes.setAttribute('role', 'group'); axes.setAttribute('aria-label', 'Cut across');
  ['x', 'y', 'z'].forEach(a => axes.append(ab[a] = button(a.toUpperCase(), () => { cut.axis = a; moveCut(); })));
  const where = el('output', 'cv-at m'), run = el('div', 'cv-run'); run.append(slide, where);
  cutBar.append(axes, button('Flip', () => { cut.flip = !cut.flip; moveCut(); }), run);

  /* ---- which way is X, Y and Z: a small marker that turns with the part; the axis being cut is green ---- */
  const NS = 'http://www.w3.org/2000/svg', mark3 = document.createElementNS(NS, 'svg'), arm = {};
  mark3.setAttribute('viewBox', '-32 -32 64 64'); mark3.setAttribute('class', 'cv-axes'); mark3.setAttribute('aria-hidden', 'true');
  ['x', 'y', 'z'].forEach(a => {
    const g = document.createElementNS(NS, 'g'), l = document.createElementNS(NS, 'line'), t = document.createElementNS(NS, 'text');
    t.textContent = a.toUpperCase(); g.append(l, t); mark3.append(g); arm[a] = { g, l, t };
  });
  stage.append(mark3);
  function aim(){
    const q = camera.quaternion.clone().invert(), v = new T.Vector3();
    for(const a in arm){
      v.set(0, 0, 0); v[a] = 1; v.applyQuaternion(q);
      const { g, l, t } = arm[a];
      l.setAttribute('x2', (v.x * 18).toFixed(1)); l.setAttribute('y2', (-v.y * 18).toFixed(1));
      t.setAttribute('x', (v.x * 25).toFixed(1)); t.setAttribute('y', (-v.y * 25).toFixed(1));
      g.style.opacity = Math.hypot(v.x, v.y) < .25 ? 0 : 1;          /* pointing at you: there is no arm to see */
      g.setAttribute('class', cut.on && cut.axis === a ? 'on' : '');
    }
  }

  /* ---- full screen: the name, the other models on the page, and a Close that the phone's Back also does ---- */
  const name = el('b'), nth = el('span', 'm');
  const prev = chevron('prev', 'Previous model', () => step(-1)), next = chevron('next', 'Next model', () => step(1));
  const label = el('div', 'cv-name'); label.append(name, nth); label.setAttribute('aria-live', 'polite');
  top.append(label, prev, next, button('Close', () => full(false)));
  function picks(){
    const card = host.closest('.cv-card'), l = card && card.querySelector('.mdl-list');
    return l ? [...l.querySelectorAll('button')] : [];
  }
  const nowAt = all => all.findIndex(b => b.getAttribute('aria-pressed') === 'true');
  function showTop(){
    const all = picks(), on = all[nowAt(all)];
    if(on){ const l = on.parentElement; l.scrollLeft += on.getBoundingClientRect().left - l.getBoundingClientRect().left - (l.clientWidth - on.offsetWidth) / 2; }    /* on a phone the names slide sideways */
    prev.hidden = next.hidden = all.length < 2;
    nth.textContent = all.length > 1 ? (nowAt(all) + 1) + ' of ' + all.length : '';
  }
  function step(n){
    const all = picks();
    if(all.length > 1){ all[(nowAt(all) + n + all.length) % all.length].click(); }
  }
  let behind = [], entry = false;
  function full(on){
    if(on === isFull()){ return; }
    if(!on && entry){ history.back(); return; }        /* onBack finishes it, so Close and Back end the same way */
    root.classList.toggle('full', on); document.documentElement.classList.toggle('cv-lock', on);
    behind.forEach(e => { e.inert = false; }); behind = [];
    if(on){
      history.pushState({ cv: 1 }, ''); entry = true;
      root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', '3D model, full screen');
      /* nothing behind it takes the Tab key */
      for(let e = root; e !== document.body && e.parentElement; e = e.parentElement){
        [...e.parentElement.children].forEach(x => { if(x !== e && !x.inert){ x.inert = true; behind.push(x); } });
      }
      showTop(); canvas.focus({ preventScroll: true });
    } else {
      ['role', 'aria-modal', 'aria-label'].forEach(a => root.removeAttribute(a));
      fb.focus({ preventScroll: true });
    }
    hold(false);
  }
  let url = '';
  function onBack(){
    if(!isFull()){ return; }
    entry = false; full(false);
    if(url && url !== location.href){ history.replaceState(history.state, '', url); }     /* the model picked in full screen stays in the address */
  }
  addEventListener('popstate', onBack);
  function onKey(e){
    if(!isFull()){ return; }
    if(e.key === 'Escape'){ full(false); }
    if(e.key === 'PageUp' || e.key === 'PageDown'){ e.preventDefault(); step(e.key === 'PageUp' ? -1 : 1); }    /* what a slide clicker sends */
  }
  document.addEventListener('keydown', onKey);

  /* ---- edges ---- */
  function showEdges(){
    if(edgesOn && part && edgesFor !== part && tris <= EDGE_LIMIT){ findEdges(part, job.signal); }
    if(edges){ edges.visible = edgesOn; }
    eb.disabled = tris > EDGE_LIMIT;
    eb.setAttribute('aria-pressed', String(edgesOn && !eb.disabled)); draw();
  }
  /* The part shows at once and its lines a moment later. A new part, or closing the viewer, drops the search. */
  async function findEdges(of, signal){
    edgesFor = of;
    let found;
    try{
      const parts = of.children.map(m => ({ position: m.geometry.getAttribute('position').array.slice(), index: m.geometry.index && m.geometry.index.array.slice() }));
      const move = parts.flatMap(p => p.index ? [p.position.buffer, p.index.buffer] : [p.position.buffer]);
      found = (await inWorker({ kind: 'edges', parts, angle: EDGE_ANGLE }, move, signal)).edges.map(points =>
        new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(points, 3)));
    }catch(e){
      if(signal.aborted || closed){ return; }
      console.warn('3D viewer: the edges are found on the page instead:', e);
      found = of.children.map(m => new T.EdgesGeometry(m.geometry, EDGE_ANGLE));
    }
    if(signal.aborted || closed || part !== of){ return; }
    edges = new T.Group();
    found.forEach(geo => edges.add(new T.LineSegments(geo, line)));
    edges.visible = edgesOn;
    scene.add(edges); clip(); draw();
  }
  const line = new T.LineBasicMaterial({ color: 0x0d120f });

  /* ---- the cut: one clipping plane, and a flat green face where it goes through solid material.
     The back faces count up and the front faces count down in the stencil, so what is left over is inside the part. ---- */
  /* Every part gets its own count and its own face, in its own shade and hatched its own way, as on a section drawing. */
  function faceMat(i){
    const m = new T.MeshBasicMaterial({ stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc,
      stencilFail: T.ZeroStencilOp, stencilZFail: T.ZeroStencilOp, stencilZPass: T.ZeroStencilOp, side: T.DoubleSide });
    m.defines = { HATCH: i % 2 ? '-1.0' : '1.0', GAP: (9 * Math.min(2, devicePixelRatio || 1)).toFixed(1) };
    m.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' +
        'float h = abs(fract((gl_FragCoord.x + HATCH * gl_FragCoord.y) / GAP / 1.4142) - .5) * GAP;\n' +
        'gl_FragColor.rgb *= mix(.68, 1., smoothstep(.4, 1.2, h));');
    };
    return m;
  }
  const count = side => {
    const op = side === T.BackSide ? T.IncrementWrapStencilOp : T.DecrementWrapStencilOp;
    return new T.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: [cut.plane],
      stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
  };
  const backs = count(T.BackSide), fronts = count(T.FrontSide);
  function clip(){
    const p = cut.on ? [cut.plane] : null;
    if(part){ part.children.forEach(m => { m.material.clippingPlanes = p; }); }
    line.clippingPlanes = p;
  }
  function showCut(){
    cb.setAttribute('aria-pressed', String(cut.on)); cutBar.hidden = !cut.on;
    if(!part){ return; }
    if(cut.on && !cap){
      const n = Math.min(MOST_CAPS, part.children.length);
      cap = new T.Group();
      part.children.forEach((m, i) => [backs, fronts].forEach(mat => {
        const s = new T.Mesh(m.geometry, mat); s.renderOrder = 1 + (i % n) / n; cap.add(s);
      }));
      const flat = new T.PlaneGeometry(1, 1);
      cap.faces = Array.from({ length: n }, (x, i) => {
        const face = new T.Mesh(flat, faceMat(i)); face.renderOrder = 1 + (i + .5) / n; cap.add(face); return face;
      });
      part.children.forEach(m => { m.renderOrder = 3; });
      scene.add(cap);
    }
    if(cap){ cap.visible = cut.on; }
    clip(); moveCut(); draw();
  }
  function moveCut(){
    for(const a in ab){ ab[a].setAttribute('aria-pressed', String(a === cut.axis)); }
    if(!cap || !cut.on){ return; }
    const a = cut.axis, n = new T.Vector3(); n[a] = (a === 'y') === cut.flip ? -1 : 1;     /* the near half goes, seen from the usual angle */
    const lo = box.min[a], hi = box.max[a], at = lo + (hi - lo) * Math.min(.9995, Math.max(.0005, cut.at));
    const c = box.getCenter(new T.Vector3()); c[a] = at;
    cut.plane.setFromNormalAndCoplanarPoint(n, c);
    const css = getComputedStyle(root), green = new T.Color(css.getPropertyValue('--accent').trim() || '#2fd968');
    const page = new T.Color(css.getPropertyValue('--bg').trim() || '#000');
    const deep = page.r + page.g + page.b > 1.5 ? .4 : 1;             /* toward white the shades wash out much sooner than toward black */
    cap.faces.forEach((f, i) => {
      f.position.copy(c); f.scale.setScalar(radius * 2.2); f.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n);
      f.material.color.copy(green).lerp(page, SHADES[i % SHADES.length] * deep);
    });
    where.textContent = a.toUpperCase() + ' ' + (at - lo).toFixed(1) + ' mm';
    slide.setAttribute('aria-valuetext', where.textContent + ' of ' + (hi - lo).toFixed(1));
    draw();
  }
  const themed = new MutationObserver(moveCut);
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look'] });

  /* ---- loading ---- */
  function clear(){
    if(part){ part.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); scene.remove(part); }
    if(edges){ edges.children.forEach(l => l.geometry.dispose()); scene.remove(edges); }
    if(cap){ cap.faces[0].geometry.dispose(); cap.faces.forEach(f => f.material.dispose()); scene.remove(cap); }
    part = edges = edgesFor = cap = null; tris = 0; size.hidden = hint.hidden = back.hidden = true;
    if(ask){ ask.remove(); ask = null; }
    cut.on = cut.flip = false; cut.axis = 'x'; cut.at = .5; slide.value = 500; showCut();     /* a new part arrives whole */
    root.classList.add('cv-none'); bar.inert = true;
  }
  function build(meshes, up){
    const g = new T.Group();
    meshes.forEach(m => {
      let geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(m.position, 3));
      if(m.index){ geo.setIndex(new T.BufferAttribute(m.index, 1)); }
      if(m.colors){ geo.setAttribute('color', new T.BufferAttribute(m.colors, 3)); }
      const n = (m.index ? m.index.length : m.position.length / 3) / 3;
      if(m.normal){ geo.setAttribute('normal', new T.BufferAttribute(m.normal, 3)); }
      else if(n <= SMOOTH_LIMIT){ const raw = geo; geo = T.toCreasedNormals(raw, .6); if(geo !== raw){ raw.dispose(); } }
      else { if(geo.index){ geo = geo.toNonIndexed(); } geo.computeVertexNormals(); }
      if(up === 'y'){ geo.rotateX(Math.PI / 2); }
      const mat = new T.MeshStandardMaterial({ roughness: .62, metalness: .05, side: T.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, vertexColors: !!m.colors });
      if(m.colors){ mat.color.set(0xffffff); }
      else if(Array.isArray(m.color)){ /* STEP colours arrive linear */ mat.color.setRGB(m.color[0], m.color[1], m.color[2]); }
      else { mat.color.set(m.color ? m.color.slice(0, 7) : PART); }
      tris += n; g.add(new T.Mesh(geo, mat));
    });
    return g;
  }
  async function load(model){
    if(job){ job.abort(); }
    job = new AbortController();
    const { signal } = job, kind = kindOf(model.src), called = model.title || 'this part';
    name.textContent = model.title || '3D model'; showTop();
    if(isFull()){ url = location.href; }
    clear(); draw(); stage.classList.add('busy');
    /* the STEP reader is a 3 MB download: a page that opens on a STEP file asks first, a press on its name does not */
    if(kind === 'step' && navigator.userActivation && !navigator.userActivation.hasBeenActive){
      msg.hidden = true; stage.classList.remove('busy');
      ask = el('div', 'cv-ask');
      ask.append(button('Open this part', () => { canvas.focus({ preventScroll: true }); load(model); }), el('span', 'm', 'It is a STEP file, so a 3 MB reader loads first'));
      stage.append(ask);
      return;
    }
    msg.hidden = false; msg.textContent = 'Loading ' + called;
    try{
      if(!kind){ throw new Error('not a STEP, STL or 3MF file'); }
      let shown = 0;
      const buffer = await download(model.src, signal, n => {
        if(n - shown > 2e5){ shown = n; msg.textContent = 'Loading ' + called + ', ' + (n / 1e6).toFixed(1) + ' MB'; }
      });
      msg.textContent = kind === 'step' ? 'Reading the STEP file' : 'Reading the part';
      await new Promise(r => setTimeout(r, 30));                            /* let that line show first */
      const meshes = kind === 'stl' ? [{ position: new T.STLLoader().parse(buffer).getAttribute('position').array }]
        : (await inWorker({ kind, buffer }, [buffer], signal)).meshes;
      if(signal.aborted){ return; }
      part = build(meshes, model.up);
      if(!tris){ throw new Error('nothing in the file'); }
      scene.add(part);
      box = new T.Box3().setFromObject(part);
      const s = box.getSize(new T.Vector3()); radius = s.length() / 2 || 1;
      const mm = v => v.toFixed(v < 100 ? 1 : 0).replace(/\.0$/, '');
      size.textContent = 'X ' + mm(s.x) + ' · Y ' + mm(s.y) + ' · Z ' + mm(s.z) + ' mm'; size.hidden = false;
      canvas.setAttribute('aria-label', '3D model of ' + called + ', ' + size.textContent + '. Drag or use the arrow keys to turn it.');
      msg.hidden = true;
      look('iso', true); showEdges(); showCut(); hold(held);
      root.classList.remove('cv-none'); bar.inert = false;
    }catch(e){
      if(signal.aborted || closed){ return; }
      console.warn('3D viewer:', e); clear(); draw();
      msg.textContent = e.missing ? 'That file is not on the site yet. A new upload takes about a minute to appear.'
        : 'Could not open this file (' + e.message + ').';
    }finally{ if(!signal.aborted){
      stage.classList.remove('busy');
      if(isFull() && document.activeElement === document.body){ canvas.focus({ preventScroll: true }); }   /* hiding it while loading dropped the focus */
    } }
  }
  function close(){
    closed = true; if(job){ job.abort(); }
    full(false); clear(); removeEventListener('popstate', onBack); document.removeEventListener('pointerdown', outside); ro.disconnect(); themed.disconnect(); document.removeEventListener('keydown', onKey);
    ctl.dispose(); renderer.dispose(); renderer.forceContextLoss(); host.replaceChildren();
  }
  mark('iso'); showEdges();
  load(first);
  return { load, close };
}
