/* The 3D viewer: spin, zoom, look from the front, top or side, show the edges, cut through the part, go full screen.
   Used by models.html and by a project page that lists a model. STL is read here, STEP and 3MF in cad-worker.js.
     mount(host, { src, title, up })  puts a viewer in host and loads the file; returns { load(model), close() }
   up: 'y' stands a part up that was drawn with Y pointing up (Z is up otherwise, as in Fusion and Bambu Studio).
   It draws only when something changes, so an open page does not use the battery. */
import * as T from './vendor/three/three-cad.min.js';

const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const PART = 0xb4bab5;                       /* a part with no colour of its own */
const EDGE_LIMIT = 400000, SMOOTH_LIMIT = 150000;   /* triangles: above these a phone would stall */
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
function inWorker(kind, buffer, signal){
  return new Promise((ok, no) => {
    const w = new Worker(new URL('./cad-worker.js', import.meta.url));
    const end = (f, v) => { w.terminate(); f(v); };
    w.onmessage = e => e.data.error ? end(no, new Error(e.data.error)) : end(ok, e.data.meshes);
    w.onerror = e => end(no, new Error(e.message || 'the reader did not start'));
    signal.addEventListener('abort', () => end(no, new DOMException('', 'AbortError')));
    w.postMessage({ kind, buffer }, [buffer]);
  });
}

export function mount(host, first){
  const root = el('div', 'cv'), stage = el('div', 'cv-stage'), msg = el('div', 'cv-msg m'), size = el('div', 'cv-size m');
  const bar = el('div', 'cv-bar'), cutBar = el('div', 'cv-cut');
  msg.setAttribute('role', 'status'); cutBar.hidden = true; size.hidden = true;
  stage.append(msg, size); root.append(stage, bar, cutBar); host.replaceChildren(root);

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

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .1, 1000);
  camera.up.set(0, 0, 1);
  const key = new T.DirectionalLight(0xffffff, 2.1), fill = new T.DirectionalLight(0xffffff, .7);
  key.position.set(-.6, .9, 1); fill.position.set(1, -.3, .6);
  camera.add(key, fill);
  scene.add(camera, new T.HemisphereLight(0xffffff, 0x8a908b, 1.1));
  const ctl = new T.OrbitControls(camera, canvas);
  ctl.enableDamping = !CALM.matches; ctl.dampingFactor = .12; ctl.zoomToCursor = true;

  let part = null, edges = null, cap = null, box = new T.Box3(), radius = 1, job = null, closed = false, tween = null, raf = 0;
  let edgesOn = true, view = 'iso', tris = 0;
  const cut = { on: false, axis: 'x', at: .5, plane: new T.Plane(new T.Vector3(-1, 0, 0), 0) };

  /* ---- drawing: one frame per change ---- */
  function draw(){ if(!raf && !closed){ raf = requestAnimationFrame(frame); } }
  function frame(now){
    raf = 0;
    if(tween){
      const k = Math.min(1, (now - tween.t0) / 320), e = 1 - Math.pow(1 - k, 3);
      const d = tween.d0 + (tween.d1 - tween.d0) * e;
      ctl.target.lerpVectors(tween.c0, tween.c1, e);
      camera.position.copy(tween.v0).applyQuaternion(new T.Quaternion().slerp(tween.q, e)).multiplyScalar(d).add(ctl.target);
      if(k === 1){ camera.position.copy(tween.v1).multiplyScalar(d).add(ctl.target); tween = null; }
      draw();
    }
    ctl.update();                            /* says 'change' while it is still gliding, which asks for the next frame */
    renderer.render(scene, camera);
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
    if(part && view){ look(view, true); }
    draw();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  /* the wheel scrolls the page until the viewer has been clicked, so it never traps someone passing by;
     a trackpad pinch (ctrl + wheel) always zooms */
  stage.addEventListener('wheel', e => {
    if(!e.ctrlKey && document.activeElement !== canvas && !root.classList.contains('full')){ e.stopPropagation(); }
  }, { capture: true });
  canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }));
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
  function mark(v){ view = v; for(const k in vb){ vb[k].setAttribute('aria-pressed', String(k === v)); } }
  /* how far back the whole part still fits, from this side: checked on a few thousand of its points */
  function reach(dir){
    const f = dir.clone().negate(), r = new T.Vector3().crossVectors(f, camera.up).normalize(), u = new T.Vector3().crossVectors(r, f);
    const c = box.getCenter(new T.Vector3()), tv = Math.tan(camera.fov * Math.PI / 360), th = tv * camera.aspect;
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
    const dir = new T.Vector3(...VIEWS[v][1]).normalize(), c = box.getCenter(new T.Vector3()), d = reach(dir);
    if(now || CALM.matches){
      tween = null; ctl.target.copy(c); camera.position.copy(dir).multiplyScalar(d).add(c); draw(); return;
    }
    const from = camera.position.clone().sub(ctl.target), v0 = from.clone().normalize();
    tween = { t0: performance.now(), v0, v1: dir, q: new T.Quaternion().setFromUnitVectors(v0, dir), d0: from.length(), d1: d,
      c0: ctl.target.clone(), c1: c };
    draw();
  }

  /* ---- buttons ---- */
  const vb = {}, views = el('div', 'cv-group'), tools = el('div', 'cv-group');
  views.setAttribute('role', 'group'); views.setAttribute('aria-label', 'Look from');
  tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', 'Tools');
  for(const k in VIEWS){ views.append(vb[k] = button(VIEWS[k][0], () => look(k))); }
  const eb = button('Edges', () => { edgesOn = !edgesOn; showEdges(); });
  const cb = button('Cut', () => { cut.on = !cut.on; showCut(); });
  const fb = button('Full screen', () => full(!root.classList.contains('full')));
  [eb, cb, fb].forEach(b => b.setAttribute('aria-pressed', 'false'));
  tools.append(eb, cb, fb); bar.append(views, tools);

  const slide = el('input'), ab = {};
  slide.type = 'range'; slide.min = 0; slide.max = 1000; slide.value = 500; slide.setAttribute('aria-label', 'Where to cut');
  slide.addEventListener('input', () => { cut.at = slide.value / 1000; moveCut(); });
  const axes = el('div', 'cv-group'); axes.setAttribute('role', 'group'); axes.setAttribute('aria-label', 'Cut across');
  ['x', 'y', 'z'].forEach(a => axes.append(ab[a] = button(a.toUpperCase(), () => { cut.axis = a; moveCut(); })));
  cutBar.append(axes, slide);

  function full(on){
    root.classList.toggle('full', on); document.documentElement.classList.toggle('cv-lock', on);
    fb.textContent = on ? 'Close' : 'Full screen'; fb.setAttribute('aria-pressed', String(on));
    if(on){ canvas.focus({ preventScroll: true }); }
  }
  function onKey(e){ if(e.key === 'Escape' && root.classList.contains('full')){ full(false); fb.focus(); } }
  document.addEventListener('keydown', onKey);

  /* ---- edges ---- */
  function showEdges(){
    if(edgesOn && part && !edges && tris <= EDGE_LIMIT){
      edges = new T.Group();
      part.children.forEach(m => edges.add(new T.LineSegments(new T.EdgesGeometry(m.geometry, 28), line)));
      scene.add(edges); clip();
    }
    if(edges){ edges.visible = edgesOn; }
    eb.disabled = tris > EDGE_LIMIT;
    eb.setAttribute('aria-pressed', String(edgesOn && !eb.disabled)); draw();
  }
  const line = new T.LineBasicMaterial({ color: 0x0d120f });

  /* ---- the cut: one clipping plane, and a flat green face where it goes through solid material.
     The back faces count up and the front faces count down in the stencil, so what is left over is inside the part. ---- */
  const capMat = new T.MeshBasicMaterial({ stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc,
    stencilFail: T.ZeroStencilOp, stencilZFail: T.ZeroStencilOp, stencilZPass: T.ZeroStencilOp, side: T.DoubleSide });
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
      cap = new T.Group();
      part.children.forEach(m => [backs, fronts].forEach(mat => {
        const s = new T.Mesh(m.geometry, mat); s.renderOrder = 1; cap.add(s);
      }));
      const face = new T.Mesh(new T.PlaneGeometry(1, 1), capMat); face.renderOrder = 2; cap.add(face); cap.face = face;
      part.children.forEach(m => { m.renderOrder = 3; });
      scene.add(cap);
    }
    if(cap){ cap.visible = cut.on; }
    clip(); moveCut();
  }
  function moveCut(){
    for(const a in ab){ ab[a].setAttribute('aria-pressed', String(a === cut.axis)); }
    if(!cap || !cut.on){ return; }
    const a = cut.axis, n = new T.Vector3(); n[a] = a === 'y' ? 1 : -1;     /* the near half goes, seen from the usual angle */
    const lo = box.min[a], hi = box.max[a], at = lo + (hi - lo) * Math.min(.9995, Math.max(.0005, cut.at));
    const c = box.getCenter(new T.Vector3()); c[a] = at;
    cut.plane.setFromNormalAndCoplanarPoint(n, c);
    cap.face.position.copy(c); cap.face.scale.setScalar(radius * 4);
    cap.face.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n);
    capMat.color.set(getComputedStyle(root).getPropertyValue('--accent').trim() || '#2fd968');
    draw();
  }
  const themed = new MutationObserver(moveCut);
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look'] });

  /* ---- loading ---- */
  function clear(){
    if(part){ part.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); scene.remove(part); }
    if(edges){ edges.children.forEach(l => l.geometry.dispose()); scene.remove(edges); }
    if(cap){ cap.face.geometry.dispose(); scene.remove(cap); }
    part = edges = cap = null; tris = 0; size.hidden = true;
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
    const { signal } = job, kind = kindOf(model.src), name = model.title || 'this part';
    clear(); draw(); stage.classList.add('busy');
    msg.hidden = false; msg.textContent = 'Loading ' + name;
    try{
      if(!kind){ throw new Error('not a STEP, STL or 3MF file'); }
      let shown = 0;
      const buffer = await download(model.src, signal, n => {
        if(n - shown > 2e5){ shown = n; msg.textContent = 'Loading ' + name + ', ' + (n / 1e6).toFixed(1) + ' MB'; }
      });
      msg.textContent = kind === 'step' ? 'Reading the STEP file' : 'Reading the part';
      await new Promise(r => setTimeout(r, 30));                            /* let that line show first */
      const meshes = kind === 'stl' ? [{ position: new T.STLLoader().parse(buffer).getAttribute('position').array }]
        : await inWorker(kind, buffer, signal);
      if(signal.aborted){ return; }
      part = build(meshes, model.up);
      if(!tris){ throw new Error('nothing in the file'); }
      scene.add(part);
      box = new T.Box3().setFromObject(part);
      const s = box.getSize(new T.Vector3()); radius = s.length() / 2 || 1;
      camera.near = radius / 100; camera.far = radius * 60; camera.updateProjectionMatrix();
      ctl.minDistance = radius / 8; ctl.maxDistance = radius * 14;
      const mm = v => v.toFixed(v < 100 ? 1 : 0).replace(/\.0$/, '');
      size.textContent = mm(s.x) + ' × ' + mm(s.y) + ' × ' + mm(s.z) + ' mm'; size.hidden = false;
      canvas.setAttribute('aria-label', '3D model of ' + name + ', ' + size.textContent + '. Drag or use the arrow keys to turn it.');
      msg.hidden = true;
      look('iso', true); showEdges(); showCut();
    }catch(e){
      if(signal.aborted || closed){ return; }
      console.warn('3D viewer:', e); clear(); draw();
      msg.textContent = e.missing ? 'That file is not on the site yet. A new upload takes about a minute to appear.'
        : 'Could not open this file (' + e.message + ').';
    }finally{ if(!signal.aborted){ stage.classList.remove('busy'); } }
  }
  function close(){
    closed = true; if(job){ job.abort(); }
    full(false); clear(); ro.disconnect(); themed.disconnect(); document.removeEventListener('keydown', onKey);
    ctl.dispose(); renderer.dispose(); renderer.forceContextLoss(); host.replaceChildren();
  }
  mark('iso'); showEdges();
  load(first);
  return { load, close };
}
