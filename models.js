/* The 3D models page. Every STEP, STL and 3MF file in models/ is on it: the folder is read from GitHub, so uploading a
   file is all it takes. models/models.json is optional and gives a file a nicer title, a line about it and its place in
   the order; it is also the list used if GitHub does not answer. ?m=<file name> opens one model. */
import { mount, kindOf } from './cad-viewer.js';

const FOLDER = 'https://api.github.com/repos/Amil-3d/Amil-3d.github.io/contents/models', KEEP = 'models-list', FRESH = 10 * 60e3;
const list = document.getElementById('list'), title = document.getElementById('mtitle'), about = document.getElementById('mabout'),
      view = document.getElementById('view');

function nameOf(file){
  const s = file.replace(/\.[^.]+$/, '').replace(/[_\s-]+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
async function json(url, opts){
  const r = await fetch(url, opts);
  if(!r.ok){ throw new Error(url + ' ' + r.status); }
  return r.json();
}
/* GitHub answers 60 times an hour per visitor, so the answer is kept for ten minutes */
async function folder(){
  try{
    const k = JSON.parse(sessionStorage.getItem(KEEP));
    if(k && Date.now() - k.at < FRESH){ return k.files; }
  }catch(e){}
  const files = (await json(FOLDER, { signal: AbortSignal.timeout(5000) })).filter(f => f.type === 'file' && kindOf(f.name)).map(f => f.name);
  try{ sessionStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), files })); }catch(e){}
  return files;
}
async function models(){
  const [named, there] = await Promise.all([json('models/models.json', { cache: 'no-cache' }).catch(() => []), folder().catch(() => null)]);
  const out = named.filter(m => m && kindOf(m.file || '') && (!there || there.includes(m.file)));
  (there || []).forEach(f => { if(!out.some(m => m.file === f)){ out.push({ file: f }); } });
  /* the made-up samples step aside once there is a real part */
  const real = out.filter(m => !m.sample), shown = real.length ? real : out;
  return shown.map(m => ({ file: m.file, title: m.title || nameOf(m.file), about: m.about || '', up: m.up, src: 'models/' + encodeURIComponent(m.file) }));
}

models().then(all => {
  if(!all.length){ view.textContent = ''; title.textContent = 'No models yet'; return; }
  let viewer = null;
  function show(m){
    title.textContent = m.title; about.textContent = m.about; about.hidden = !m.about;
    [...list.children].forEach((b, i) => b.setAttribute('aria-pressed', String(all[i] === m)));
    if(viewer){ viewer.load(m); } else { viewer = mount(view, m); }
  }
  if(all.length > 1){
    list.append(...all.map(m => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = m.title;
      b.addEventListener('click', () => { history.replaceState(null, '', '?m=' + encodeURIComponent(m.file)); show(m); });
      return b;
    }));
  }
  const want = new URLSearchParams(location.search).get('m');
  show(all.find(m => m.file === want) || all[0]);
});
