/* Portfolio pages: theme button, footer year, the home page (featured figure, board trace, project index)
   and the project page (gallery and photo viewer). Content comes from projects.json, which editor.html writes. */
(function(){
  var root = document.documentElement;
  var CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---- theme: dark is the default, light is a choice; the same localStorage key as the panel and phone page ---- */
  var saved = null;
  try{ saved = localStorage.getItem('theme'); }catch(e){}
  if(saved){ root.setAttribute('data-theme', saved); }
  var tbtn = document.getElementById('theme');
  if(tbtn){
    /* the name starts with the word on the button, and says which one is on */
    var themeName = function(){
      var light = root.getAttribute('data-theme') === 'light';
      tbtn.setAttribute('aria-label', 'Theme: ' + (light ? 'light, switch to dark' : 'dark, switch to light'));
    };
    themeName();
    tbtn.addEventListener('click', function(){
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try{ localStorage.setItem('theme', next); }catch(e){}
      themeName();
    });
  }
  /* ---- look: Board or Clean (Dec 16), kept by look.js; a quiet switch at the end of the footer ---- */
  var fnav = document.querySelector('.foot nav');
  if(fnav && window.Look){
    var lookBtn = document.createElement('button');      /* not "lb": that is the photo viewer's name below */
    lookBtn.type = 'button'; lookBtn.className = 'look-btn';
    var label = function(){
      var other = window.Look.get() === 'clean' ? 'Board' : 'Clean';
      lookBtn.textContent = other === 'Board' ? 'Circuit board style' : 'Clean style';
      lookBtn.title = 'Change how the whole site looks';
    };
    label();
    lookBtn.addEventListener('click', function(){ window.Look.flip(); label(); });
    fnav.appendChild(lookBtn);
  }
  /* the sticky top bar gets its edge once something is under it */
  function edge(){ root.classList.toggle('scrolled', window.scrollY > 4); }
  window.addEventListener('scroll', edge, { passive: true });
  edge();
  var yr = document.getElementById('yr');
  if(yr){ yr.textContent = new Date().getFullYear(); }

  /* ---- helpers ---- */
  function esc(s){
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function slug(t){
    return String(t || '').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  }
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  /* the site's icon set: 24px grid, 1.8 stroke, square ends, the same as the side bar's (Dec 16) */
  function icon(d){ return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  /* the loading shimmer stops on a photo's box once its first photo has arrived (Dec 16) */
  function settle(){
    document.querySelectorAll('.fig .ph:not(.ok),.row .th:not(.ok),.stage:not(.ok)').forEach(function(b){
      var im = b.querySelector('img');
      if(!im || (im.complete && im.naturalWidth)){ b.classList.add('ok'); }
    });
  }
  /* a photo added without its small copies (img/README.md) shows the full-size file instead */
  document.addEventListener('error', function(e){
    var im = e.target, full = im.getAttribute && im.getAttribute('data-full');
    if(full && im.tagName === 'IMG'){ im.removeAttribute('data-full'); im.removeAttribute('srcset'); im.src = full; }
  }, true);
  document.addEventListener('load', function(e){ if(e.target.tagName === 'IMG'){ settle(); } }, true);
  window.addEventListener('load', settle);
  setTimeout(settle, 0);
  var ICON = { prev: icon('M15 5l-7 7 7 7'), next: icon('M9 5l7 7-7 7'), pause: icon('M8 5v14M16 5v14'),
               play: icon('M7 4.5l12 7.5-12 7.5z'), close: icon('M6 6l12 12M18 6L6 18') };
  function roleParts(p){
    var parts = String(p.role || '').split('·').map(function(s){ return s.trim(); }).filter(Boolean);
    var period = parts.length > 1 && /\d{4}/.test(parts[parts.length - 1]) ? parts.pop() : '';
    return { org: parts[0] || '', detail: parts.slice(1).join(' · '), period: period };
  }
  function short(s, n){
    s = String(s || '');
    return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
  }
  /* photos (and a video, if there is one) as slides */
  function mediaOf(p){
    var out = [];
    (p.images || []).forEach(function(it){
      var src = typeof it === 'string' ? it : it.src;
      if(src){ out.push({ type:'image', src:src, alt:(typeof it === 'string' ? p.title : (it.alt || p.title)) }); }
    });
    if(p.video && p.video.src){
      /* the video goes second, right after the lead photo */
      out.splice(Math.min(1, out.length), 0, { type:'video', src:p.video.src, poster:p.video.poster || '',
        alt:(p.video.label || 'Video') + ': ' + p.title });
    }
    return out;
  }
  /* small WebP copies: img/small/<file name>-480.webp and -1200.webp */
  function small(src, w){ return 'img/small/' + String(src).replace(/^.*\//, '').replace(/\.[^.]+$/, '') + '-' + w + '.webp'; }
  /* "later" keeps the address in data- attributes until the ring brings the slide near */
  function pic(src, alt, sizes, more, later){
    var d = later ? 'data-' : '';
    return '<img ' + d + 'src="' + esc(small(src, 1200)) + '" ' + d + 'srcset="' + esc(small(src, 480)) + ' 480w, ' + esc(small(src, 1200)) +
      ' 1200w" sizes="' + sizes + '" data-full="' + esc(src) + '" alt="' + esc(alt) + '"' + (more || '') + '>';
  }
  function focus(p){ return p.focus && /^[\d.% ]+$/.test(p.focus) ? ' style="object-position:' + p.focus + '"' : ''; }
  function firstImage(p){ return mediaOf(p).filter(function(x){ return x.type === 'image'; })[0] || null; }
  function pageURL(p){ return 'project.html?p=' + encodeURIComponent(slug(p.page || p.title)); }
  /* The filter picked on the home page, kept for this tab: "All projects" and Previous/Next on a project page stay in it. */
  var KEPT = 'work-filter';
  function keepFilter(cat, tag){
    try{ sessionStorage.setItem(KEPT, JSON.stringify({ cat: cat, tag: tag })); }catch(e){}
  }
  function keptFilter(){
    try{ return JSON.parse(sessionStorage.getItem(KEPT)) || {}; }catch(e){ return {}; }
  }
  function inFilter(p, cat, tag){
    if(cat && p.category !== cat){ return false; }
    if(tag && !(p.tags || []).some(function(x){ return x.toLowerCase() === tag.toLowerCase(); })){ return false; }
    return true;
  }
  function loadProjects(){
    return fetch('projects.json').then(function(r){
      if(!r.ok){ throw new Error('projects.json ' + r.status); }
      return r.json();
    });
  }
  /* Drag (mouse) or swipe (touch) sideways on el to step through photos.
     A drag swallows the click that would follow it, so a link or zoom button underneath does not fire. */
  function swipe(el, onPrev, onNext, off){
    if(!el || !window.PointerEvent){ return; }
    var x0 = 0, y0 = 0, down = false, moved = false;
    el.classList.add('drag');
    el.addEventListener('dragstart', function(e){ e.preventDefault(); });
    el.addEventListener('pointerdown', function(e){
      if(!e.isPrimary){ down = false; return; }      /* a second finger means a pinch, not a swipe */
      if(e.button || e.target.closest('video') || (off && off())){ return; }
      down = true; moved = false; x0 = e.clientX; y0 = e.clientY;
    });
    el.addEventListener('pointermove', function(e){
      if(down && !moved){
        var dx = e.clientX - x0;
        if(Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - y0)){ moved = true; }
      }
    });
    function end(e){
      if(!down){ return; }
      down = false;
      var dx = e.clientX - x0;
      if(moved && e.type === 'pointerup' && Math.abs(dx) > 40){ (dx < 0 ? onNext : onPrev)(); }
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', function(e){
      if(moved){ e.preventDefault(); e.stopPropagation(); moved = false; }
    }, true);
  }
  /* The looping ring came back on Dec 16 at Amil's ask: the Dec 14 cleanup had swapped it for a cross-fade. */
  /* A looping ring of slides. Every slide sits edge to edge with its neighbours and the last one joins
     back onto the first, so dragging pulls the next photo in beside the current one, in either
     direction, for ever. Releasing snaps to the nearest slide; a quick flick moves one on.
     Returns { step(d), jump(k), cur() }. onChange(k) fires as soon as a new slide is chosen. */
  function ring(host, htmlList, onChange){
    var n = htmlList.length, N = n === 2 ? 4 : n, GAP = 14, TILT = 16;
    var calm = CALM;
    host.innerHTML = '';
    host.classList.add('ringhost');
    var els = [];
    for(var j = 0; j < N; j++){
      var d = document.createElement('div');
      d.className = 'sl'; d.innerHTML = htmlList[j % n];
      host.appendChild(d); els.push(d);
    }
    var pos = 0, tgt = 0, raf = 0;
    function mod(a, m){ return ((a % m) + m) % m; }
    /* a photo is only fetched once its slide is the one in front or next to it */
    function wake(el){
      if(el.awake){ return; }
      el.awake = true;
      el.querySelectorAll('img[data-src]').forEach(function(im){
        im.srcset = im.getAttribute('data-srcset'); im.src = im.getAttribute('data-src');
        im.removeAttribute('data-src'); im.removeAttribute('data-srcset');
      });
    }
    function layout(){
      for(var j = 0; j < N; j++){
        var off = N > 1 ? mod(j - pos + N / 2, N) - N / 2 : 0;
        var near = Math.abs(off) < 1.55;
        els[j].style.visibility = near ? 'visible' : 'hidden';
        /* only the slide in front can be tabbed to or read out */
        var back = Math.abs(off) > .5;
        if(els[j].inert !== back){ els[j].inert = back; els[j].setAttribute('aria-hidden', String(back)); }
        if(near){
          wake(els[j]);
          els[j].style.transform = 'translateX(' + (off * 100).toFixed(3) + '%) translateX(' + (off * GAP).toFixed(1) + 'px)' +
            (calm ? '' : ' rotateY(' + (-off * TILT).toFixed(2) + 'deg)');
          els[j].style.transformOrigin = off > 0 ? '0% 50%' : '100% 50%';
          els[j].style.opacity = String(1 - Math.min(1, Math.abs(off)) * .35);
        }
      }
    }
    function settle(){
      host.querySelectorAll('video').forEach(function(v){ if(!v.paused){ v.pause(); } });
      if(onChange){ onChange(mod(tgt, N) % n); }
    }
    function to(t, quiet){
      cancelAnimationFrame(raf);
      var changed = t !== tgt || !quiet;
      var had = host.contains(document.activeElement) && document.activeElement !== host;
      tgt = t;
      if(changed){ settle(); }
      /* the button he was on goes out of reach with its slide, so the focus moves to the new one */
      function done(){
        pos = tgt; layout();
        var f = had && els[mod(tgt, N)].querySelector('.open,video');
        if(f){ f.focus({ preventScroll: true }); }
      }
      if(calm){ done(); return; }
      var p0 = pos, t0 = null, D = Math.min(700, 380 + Math.abs(tgt - p0) * 160);
      (function frame(now){
        if(t0 === null){ t0 = now; }
        var k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
        pos = p0 + (tgt - p0) * e; layout();
        if(k < 1){ raf = requestAnimationFrame(frame); } else { done(); }
      })(performance.now());
    }
    layout();
    if(N > 1 && window.PointerEvent){
      var x0 = 0, y0 = 0, pd = 0, w = 1, t0 = 0, down = false, moved = false;
      host.classList.add('drag');
      host.addEventListener('dragstart', function(e){ e.preventDefault(); });
      host.addEventListener('pointerdown', function(e){
        if(!e.isPrimary){      /* a second finger: he is pinching, so put the photo back */
          if(down && moved){ to(Math.round(pd), true); }
          down = false; host.classList.remove('dragging'); return;
        }
        if(e.button || e.target.closest('video')){ return; }
        down = true; moved = false; x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp;
        w = host.clientWidth + GAP;
      });
      host.addEventListener('pointermove', function(e){
        if(!down){ return; }
        var dx = e.clientX - x0;
        if(!moved){
          if(Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - y0)){ return; }
          moved = true; cancelAnimationFrame(raf); pd = pos; x0 = e.clientX; dx = 0;
          host.classList.add('dragging');
          try{ host.setPointerCapture(e.pointerId); }catch(err){}
        }
        pos = pd - dx / w; layout();
      });
      var end = function(e){
        if(!down){ return; }
        down = false; host.classList.remove('dragging');
        if(!moved){ return; }
        var dx = e.clientX - x0, v = dx / Math.max(1, e.timeStamp - t0), t = Math.round(pos);
        if(t === Math.round(pd) && (Math.abs(dx) > w * .16 || (Math.abs(v) > .35 && Math.abs(dx) > 24))){
          t = Math.round(pd) + (dx < 0 ? 1 : -1);
        }
        if(e.type === 'pointercancel'){ t = Math.round(pd); }
        to(t, true);
      };
      host.addEventListener('pointerup', end);
      host.addEventListener('pointercancel', end);
      host.addEventListener('click', function(e){
        if(moved){ e.preventDefault(); e.stopPropagation(); moved = false; }
      }, true);
    }
    return {
      step: function(d){ if(N > 1){ to(tgt + d); } },
      jump: function(k){
        var c = mod(tgt, N) % n, d = mod(k - c, n);
        if(d > n / 2){ d -= n; }
        to(tgt + d);
      },
      cur: function(){ return mod(tgt, N) % n; },
      el: function(){ return els[mod(tgt, N)]; }
    };
  }
  /* Hero figure: crosshair lines and a coordinate readout follow the cursor, and the photo leans a little.
     Back on Dec 16 at Amil's ask (it went in the Dec 14 cleanup). Mouse only; touch just drags the ring. */
  function crosshair(fig){
    var ph = fig && fig.querySelector('.ph');
    if(!ph || CALM || !FINE){ return; }
    var ch = document.createElement('div'); ch.className = 'xh'; ch.setAttribute('aria-hidden', 'true');
    ch.innerHTML = '<i class="xv"></i><i class="xhz"></i><b class="m"></b>';
    ph.appendChild(ch);
    var lab = ch.querySelector('b');
    ph.addEventListener('pointermove', function(e){
      var r = ph.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      ch.style.setProperty('--x', x + 'px'); ch.style.setProperty('--y', y + 'px');
      ph.style.setProperty('--px', ((x / r.width - .5) * -10).toFixed(2) + 'px');
      ph.style.setProperty('--py', ((y / r.height - .5) * -10).toFixed(2) + 'px');
      lab.textContent = 'X ' + pad(Math.round(x / r.width * 99)) + '  Y ' + pad(Math.round(y / r.height * 99));
      lab.classList.toggle('flip', x > r.width - 120);
      lab.classList.toggle('up', y > r.height - 40);
    });
    ph.addEventListener('pointerenter', function(){ ch.classList.add('on'); });
    ph.addEventListener('pointerleave', function(){
      ch.classList.remove('on'); ph.style.removeProperty('--px'); ph.style.removeProperty('--py');
    });
  }
  var LOAD_FAIL = '<div class="empty"><p>The projects didn\'t load. Check your connection and try again.</p>' +
    '<button type="button" class="btn p" data-retry>Retry</button></div>';
  document.addEventListener('click', function(e){ if(e.target.closest('[data-retry]')){ location.reload(); } });
  var page = document.body.getAttribute('data-page');

  /* =================== home =================== */
  /* The board trace down the left of the hero: from a pad at the first line, past the headline, to a pad by the
     buttons, with 45° bends like a PCB track. Drawn from the real positions, so it fits any width. */
  function trace(drawn){
    var l = document.querySelector('.hero .l');
    if(!l){ return; }
    var old = l.querySelector('.trace'); if(old){ old.remove(); }
    if(window.innerWidth <= 620){ return; }
    var box = l.getBoundingClientRect();
    function at(sel){ var e = l.querySelector(sel); if(!e){ return null; } var r = e.getBoundingClientRect(); return { top: r.top - box.top, mid: r.top - box.top + r.height / 2, bot: r.bottom - box.top }; }
    var a = at('.m'), h = at('h1'), c = at('.cta');
    if(!a || !h || !c){ return; }
    var x1 = 5, x2 = 17, y1 = h.bot - 10;
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'trace' + (drawn ? ' done' : '')); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('height', box.height);
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M' + x1 + ' ' + a.mid + ' V' + (h.top + 20) + ' L' + x2 + ' ' + (h.top + 32) + ' V' + y1 + ' L' + x1 + ' ' + (y1 + 12) + ' V' + c.mid);
    svg.appendChild(path);
    function dot(x, y, cls, t){ var d = document.createElementNS(ns, 'circle'); d.setAttribute('cx', x); d.setAttribute('cy', y); d.setAttribute('r', 4); if(cls){ d.setAttribute('class', cls); } d.style.setProperty('--at', t + 's'); svg.appendChild(d); }
    dot(x1, a.mid, 'pad', .2); dot(x2, (h.top + 32 + y1) / 2, '', 1); dot(x1, c.mid, 'pad', 1.7);
    l.insertBefore(svg, l.firstChild);
    svg.style.setProperty('--len', path.getTotalLength ? Math.ceil(path.getTotalLength()) : 1200);
  }

  if(page === 'home'){
    trace(false);
    var traceT = null;
    window.addEventListener('resize', function(){ clearTimeout(traceT); traceT = setTimeout(function(){ trace(true); }, 150); });
    modelsLink();
    loadProjects().then(function(list){
      renderIndex(list);
      heroRotate(list);
    }).catch(function(){
      document.getElementById('projects').innerHTML = LOAD_FAIL;
    });
  }

  /* Project index with filters. The filter lives in the URL (?cat=Drones or ?tag=Onshape),
     so a filtered view can be linked to: the project pages do that. */
  function renderIndex(list){
    var host = document.getElementById('projects'), bar = document.getElementById('filters'),
        count = document.getElementById('count');
    var q = new URLSearchParams(location.search);
    var cat = q.get('cat') || '', tag = q.get('tag') || '';
    var cats = [];
    list.forEach(function(p){ if(p.category && cats.indexOf(p.category) < 0){ cats.push(p.category); } });
    if(cat && cats.indexOf(cat) < 0){ cat = ''; }
    /* The buttons are made once and only their pressed state changes, so the one he pressed keeps the focus. */
    if(bar){
      var btn = function(text, value, n){
        return '<button type="button" data-cat="' + esc(value) + '">' + esc(text) + ' <i>' + n + '</i></button>';
      };
      bar.innerHTML = btn('All', '', list.length) + cats.map(function(c){
        return btn(c, c, list.filter(function(p){ return p.category === c; }).length);
      }).join('') + (tag ? '<button type="button" class="tagf" data-cat="" aria-label="Remove the ' + esc(tag) +
        ' filter">Skill: ' + esc(tag) + ' ×</button>' : '');
    }
    function card(p, i, cls){
      var r = roleParts(p), im = p.thumb ? { src: p.thumb } : firstImage(p), f = p.stat && (p.facts || [])[0], url = pageURL(p);
      var wide = cls ? '(min-width:1800px) 840px, (min-width:746px) 52vw, 96px' : '(min-width:1800px) 320px, (min-width:1000px) 240px, (min-width:621px) 45vw, 96px';
      /* the title is the link and covers the card, so the video badge can be a link of its own */
      return '<div class="row' + cls + '">' +
        (im ? '<div class="th">' + pic(im.src, '', wide, ' loading="lazy"' + focus(p)) +
          (p.video && p.video.src ? '<a class="vb" href="' + url + '&amp;play=1" aria-label="Play the video: ' + esc(p.title) + '">' +
            ICON.play + esc(p.video.label || 'Video') + '</a>' : '') + '</div>' : '<span></span>') +
        '<div class="ti"><h3><a class="go" href="' + url + '" aria-describedby="pm' + i + '">' + esc(p.title) + '</a></h3><div class="meta m muted" id="pm' + i + '">' +
          esc([r.org, r.detail, r.period].filter(Boolean).join(' · ')) + '</div></div>' +
        '<p>' + esc(p.brief || short(p.summary, 130)) + '</p>' +
        '<div class="fact">' + (f ? '<b>' + esc(f.value) + '</b><span>' + esc(f.label) + '</span>' : '') + '</div></div>';
    }
    function draw(){
      var some = !!(cat || tag), hits = list.filter(function(p){ return inFilter(p, cat, tag); }), n = hits.length;
      host.innerHTML = hits.map(function(p, i){
        /* with every project showing the first one leads, across both columns; in a filter an odd last one fills its row */
        var lead = !some && i === 0, last = i === n - 1 && (some ? n : n - 1) % 2 === 1;
        return card(p, i, lead ? ' lead' : last ? ' last' : '');
      }).join('') || '<p class="empty">Nothing matches that filter. <a href="index.html#work">Show everything</a>.</p>';
      /* the cards rise in, a few at a time, each time the list draws (motion.js, Dec 16) */
      if(window.Motion){ host.classList.remove('m-arrive'); void host.offsetWidth; window.Motion.arrive(host); }
      settle();
      if(count){ count.textContent = some ? n + ' of ' + list.length + ' projects' : list.length + ' projects'; }
      if(bar){ bar.querySelectorAll('button:not(.tagf)').forEach(function(b){
        b.setAttribute('aria-pressed', String(!tag && b.getAttribute('data-cat') === cat));
      }); }
      keepFilter(cat, tag);
    }
    /* A shorter list would pull the page up and move the buttons from under the pointer. Hold just enough height to stop that. */
    function hold(change){
      var y = window.scrollY, h = host.offsetHeight;
      host.style.minHeight = h + 'px';
      change();
      var end = host.lastElementChild, own = end ? end.offsetTop + end.offsetHeight - host.offsetTop : 0;
      var need = y + window.innerHeight - (root.scrollHeight - host.offsetHeight);
      host.style.minHeight = need > own ? Math.min(need, Math.max(h, own)) + 'px' : '';
    }
    if(bar){
      bar.addEventListener('click', function(e){
        var b = e.target.closest('button');
        if(!b){ return; }
        cat = b.getAttribute('data-cat'); tag = '';
        if(b.classList.contains('tagf')){ b.remove(); }
        else { var t = bar.querySelector('.tagf'); if(t){ t.remove(); } }
        try{ history.replaceState(null, '', (cat ? '?cat=' + encodeURIComponent(cat) : location.pathname) + '#work'); }catch(err){}
        hold(draw);
        if(document.activeElement === document.body){ bar.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); }
      });
    }
    draw();
    if(count){ count.setAttribute('role', 'status'); }      /* read out from the next change on, not on arrival */
    if((cat || tag) && location.hash !== '#work'){
      var w = document.getElementById('work');
      if(w){ w.scrollIntoView(); }
    }
  }

  /* The link to the 3D models page shows once a model of his own is there: models.json marks the samples, and a file
     uploaded without a line in it is only in the folder, which models.js reads the same way and keeps under the same name. */
  function modelsLink(){
    var a = document.getElementById('to3d');
    if(!a){ return; }
    var KEEP = 'models-list', mine = function(f){ return /\.(step|stp|stl|3mf)$/i.test(f); };
    fetch('models/models.json').then(function(r){ return r.ok ? r.json() : []; }).then(function(named){
      if(named.some(function(m){ return m && m.file && !m.sample; })){ a.hidden = false; return; }
      var known = named.map(function(m){ return m.file; }), kept = null;
      function look(files){ a.hidden = !files.some(function(f){ return known.indexOf(f) < 0; }); }
      try{ kept = JSON.parse(sessionStorage.getItem(KEEP)); }catch(e){}
      if(kept && Date.now() - kept.at < 10 * 60e3){ look(kept.files); return; }
      return fetch('https://api.github.com/repos/Amil-3d/Amil-3d.github.io/contents/models').then(function(r){ return r.ok ? r.json() : null; }).then(function(list){
        if(!list){ return; }
        var files = list.filter(function(f){ return f.type === 'file' && mine(f.name); }).map(function(f){ return f.name; });
        try{ sessionStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), files: files })); }catch(e){}
        look(files);
      });
    }).catch(function(){});
  }

  /* Featured figure: the lead photo of each featured project on a looping ring you can drag, moving on every 6 seconds.
     Pauses on hover, on keyboard focus, when the tab is hidden, or with the pause button.
     Starts paused for reduced motion. */
  function heroRotate(list){
    var fig = document.getElementById('fig');
    if(!fig){ return; }
    var picks = list.filter(function(p){ return p.featured && firstImage(p); });
    if(picks.length < 2){ picks = list.filter(firstImage); }
    if(!picks.length){ return; }
    var DUR = 6000;
    fig.style.setProperty('--dur', DUR + 'ms');
    var ph = fig.querySelector('.ph'), cap = document.getElementById('figcap'),
        meta = document.getElementById('figmeta'), ticks = fig.querySelector('.ticks'),
        pbtn = document.getElementById('figpause');
    /* the sizes are the same as on the photo in index.html, so the first slide is not fetched twice */
    var rg = ring(ph, picks.map(function(p){
      var im = firstImage(p);
      return pic(im.src, im.alt, '(min-width:1800px) 860px, (min-width:861px) 50vw, 94vw', ' draggable="false"' + focus(p), true);
    }), function(k){ render(k); });
    ticks.innerHTML = picks.map(function(p, k){ return '<button type="button" data-k="' + k + '" aria-label="Show ' + esc(p.title) + '"><i></i></button>'; }).join('');
    var bars = ticks.querySelectorAll('i');
    var idx = 0, timer = null, userPaused = CALM, hover = false;

    function show(i){
      var k = (i + picks.length) % picks.length;
      if(k === idx){ render(k); }
      else if(i === idx + 1 || i === idx - 1){ rg.step(i - idx); }
      else { rg.jump(k); }
    }
    function render(k){
      idx = k;
      var p = picks[idx], r = roleParts(p);
      bars.forEach(function(b, j){ b.classList.remove('on'); b.classList.toggle('done', j < idx); });
      void ticks.offsetWidth;            // restart the progress animation
      bars[idx].classList.add('on');
      bars.forEach(function(b, j){ b.parentNode.setAttribute('aria-current', String(j === idx)); });
      ph.href = pageURL(p);
      ph.setAttribute('aria-label', 'Open ' + p.title);
      cap.innerHTML = '<a href="' + pageURL(p) + '">' + esc(p.title) + '</a>';
      meta.textContent = [r.org, r.detail, r.period].filter(Boolean).join(' · ');
      schedule();
    }
    function paused(){ return userPaused || hover || document.hidden; }
    function schedule(){
      clearTimeout(timer);
      fig.classList.toggle('paused', paused());
      if(!paused()){ timer = setTimeout(function(){ cap.parentNode.setAttribute('aria-live', 'off'); show(idx + 1); }, DUR); }
    }
    function setHover(v){ if(v === hover){ return; } hover = v; if(v){ schedule(); } else { show(idx); } }
    /* only a real mouse holds it by hovering, and only the keyboard by focus: a finger leaves neither behind */
    fig.addEventListener('pointerenter', function(e){ if(e.pointerType === 'mouse'){ setHover(true); } });
    fig.addEventListener('pointerleave', function(e){ if(e.pointerType === 'mouse'){ setHover(false); } });
    fig.addEventListener('focusin', function(e){ if(e.target.matches(':focus-visible')){ setHover(true); } });
    fig.addEventListener('focusout', function(e){ if(!fig.contains(e.relatedTarget)){ setHover(false); } });
    document.addEventListener('visibilitychange', function(){ if(document.hidden){ schedule(); } else { show(idx); } });
    /* the caption is read out when he moves the photos, and never while they move by themselves */
    var said = cap.parentNode;
    function byHand(i){ said.setAttribute('aria-live', 'polite'); show(i); }
    document.getElementById('figprev').addEventListener('click', function(){ byHand(idx - 1); });
    document.getElementById('fignext').addEventListener('click', function(){ byHand(idx + 1); });
    ticks.addEventListener('click', function(e){ var b = e.target.closest('button'); if(b){ byHand(+b.getAttribute('data-k')); } });
    fig.addEventListener('keydown', function(e){
      if(e.key === 'ArrowLeft' || e.key === 'ArrowRight'){ e.preventDefault(); byHand(idx + (e.key === 'ArrowLeft' ? -1 : 1)); }
    });
    crosshair(fig);
    function syncPause(){
      pbtn.innerHTML = userPaused ? ICON.play : ICON.pause;
      pbtn.setAttribute('aria-label', userPaused ? 'Play slideshow' : 'Pause slideshow');
    }
    pbtn.addEventListener('click', function(){ userPaused = !userPaused; if(!userPaused){ hover = false; } syncPause(); schedule(); });      /* Play means play, even with the pointer on it */
    syncPause();
    render(0);
  }

  /* =================== project page =================== */
  if(page === 'project'){
    var want = slug(new URLSearchParams(location.search).get('p'));      /* any capitals, and a pasted title, work too */
    loadProjects().then(function(list){
      var i = -1;
      list.forEach(function(p, k){ if(slug(p.page || p.title) === want || slug(p.title) === want){ i = k; } });
      if(i < 0){
        document.getElementById('ptitle').textContent = 'Project not found';
        document.title = 'Project not found · Amil Dhookie';
        var no = document.createElement('meta'); no.name = 'robots'; no.content = 'noindex'; document.head.appendChild(no);
        document.getElementById('pmain').innerHTML = '<div class="nof"><p>There is no project at this address. These are the ones here:</p><ul>' +
          list.map(function(p){ return '<li><a href="' + pageURL(p) + '">' + esc(p.title) + '</a></li>'; }).join('') + '</ul></div>';
        return;
      }
      renderProject(list, i);
    }).catch(function(){
      document.getElementById('ptitle').textContent = 'This project didn\'t load';
      document.getElementById('pmain').innerHTML = LOAD_FAIL;
    });
  }

  function renderProject(list, i){
    var p = list[i], r = roleParts(p), slides = mediaOf(p);
    document.title = p.title + ' · Amil Dhookie';
    document.getElementById('ptitle').textContent = p.title;
    document.getElementById('prole').textContent = p.role || '';
    var desc = document.querySelector('meta[name="description"]');
    if(desc && (p.brief || p.summary)){ desc.setAttribute('content', p.brief || short(p.summary, 150)); }
    var brief = document.getElementById('pbrief');
    brief.textContent = p.brief || ''; brief.hidden = !p.brief;
    var kf = document.getElementById('pfacts'), facts = (p.facts || []).filter(function(f){ return f && f.value; });
    kf.hidden = !facts.length;
    kf.classList.toggle('one', facts.length === 1);
    var canon = document.createElement('link'); canon.rel = 'canonical'; canon.href = 'https://amil-3d.github.io/' + pageURL(p); document.head.appendChild(canon);
    /* what he can do from here, high on the page: watch it, or open the thing itself */
    var hasVideo = !!(p.video && p.video.src);
    var acts = (p.link ? '<a class="btn p" href="' + esc(p.link) + '">' + esc(p.linkLabel || 'Open the project link') + '</a>' : '') +
      (hasVideo ? '<button type="button" class="btn" id="watch">' + ICON.play + 'Watch the video</button>' : '');
    if(acts){
      var ac = document.createElement('div');
      ac.className = 'cta'; ac.innerHTML = acts;
      brief.parentNode.appendChild(ac);
    }
    kf.innerHTML = facts.map(function(f){
      return '<div><dt>' + esc(f.label || '') + '</dt><dd>' + esc(f.value) + '</dd></div>';
    }).join('');

    var gal;
    if(!slides.length){
      gal = '<div class="stage"><p class="empty">No photos yet</p></div>';
    } else {
      gal = '<div class="stagewrap"><div class="stage" id="stage"></div>' +
        (slides.length > 1 ? '<button type="button" class="gnav prev" id="gprev" aria-label="Previous photo">' + ICON.prev + '</button>' +
          '<button type="button" class="gnav next" id="gnext" aria-label="Next photo">' + ICON.next + '</button>' : '') + '</div>' +
        '<div class="gcap m"><span id="gcap"></span><span id="gnum"></span></div>' +
        (slides.length > 1 ? '<div class="strip" id="strip">' + slides.map(function(m, k){
          var t = m.type === 'video' ? m.poster : m.src;
          return '<button type="button" data-i="' + k + '" aria-current="' + (k === 0) + '" aria-label="' + esc(m.alt) + '">' +
            (t ? '<img src="' + esc(small(t, 480)) + '" data-full="' + esc(t) + '" alt="" loading="lazy">' : '') +
            (m.type === 'video' ? '<span class="play">' + ICON.play + '</span>' : '') + '</button>';
        }).join('') + '</div>' : '');
    }

    var rows = [];
    if(r.org){ rows.push(['Team', esc(r.org)]); }
    if(r.detail){ rows.push(['Role', esc(r.detail)]); }
    if(r.period){ rows.push(['Period', esc(r.period)]); }
    if(p.category){ rows.push(['Area', '<a href="index.html?cat=' + encodeURIComponent(p.category) + '#work">' + esc(p.category) + '</a>']); }
    var tags = (p.tags || []).map(function(t){
      return '<a class="chip" href="index.html?tag=' + encodeURIComponent(t) + '#work" title="Other projects with ' + esc(t) + '">' + esc(t) + '</a>';
    }).join('');
    if(tags){ rows.push(['Skills', '<div class="chips">' + tags + '</div>']); }
    var did = (p.did || []).length
      ? '<h2 class="lab2">What I did</h2><ul class="did">' + p.did.map(function(d){ return '<li>' + esc(d) + '</li>'; }).join('') + '</ul>'
      : '';

    var models = (p.models || []).filter(function(m){ return m && m.src; });
    document.getElementById('pmain').innerHTML =
      '<div class="proj"><div class="gal">' + gal + '</div>' +
      '<div class="txt">' + did + (p.summary ? '<h2 class="lab2">' + (did ? 'The story' : 'Notes') + '</h2><p>' + esc(p.summary) + '</p>' : '') +
      '<table class="spec">' + rows.map(function(x){ return '<tr><th class="m">' + x[0] + '</th><td>' + x[1] + '</td></tr>'; }).join('') +
      '</table></div></div>' +
      (models.length ? '<section class="cv-card" aria-label="3D model"><div class="mdl-list" id="mlist" role="group" aria-label="Pick a model"></div>' +
        '<div id="view3d"><button type="button" class="btn p" id="open3d">See it in 3D</button></div>' +
        (models.length === 1 && models[0].label ? '<div class="mdl-about"><h2>' + esc(models[0].label) + '</h2></div>' : '') + '</section>' : '') +
      '<div class="ask"><span>' + (p.cad || models.length ? 'Want the details on this build, or the CAD?' : 'Want the details on this build?') + '</span>' +
      '<a class="btn p" href="mailto:amild@vt.edu?subject=' + encodeURIComponent('Your ' + p.title + ' project') + '">Email me about it</a></div>' +
      '<p class="onpaper">Amil Dhookie · amild@vt.edu · amil-3d.github.io/' + pageURL(p) + '</p>';

    if(models.length){ view3d(models, p.title); }

    /* he came from a filtered list: stay in it, unless this project is not part of it */
    var kept = keptFilter(), set = list.filter(function(x){ return inFilter(x, kept.cat, kept.tag); }), at = set.indexOf(p);
    if((kept.cat || kept.tag) && at >= 0){
      var crumb = document.querySelector('.crumb');
      crumb.href = 'index.html?' + (kept.cat ? 'cat=' + encodeURIComponent(kept.cat) : 'tag=' + encodeURIComponent(kept.tag)) + '#work';
      crumb.textContent = '\u2190 Back to ' + (kept.cat || kept.tag);
    }
    if(at < 0 || set.length < 2){ set = list; at = i; }
    var prev = set[(at - 1 + set.length) % set.length], next = set[(at + 1) % set.length];
    document.getElementById('pn').innerHTML =
      '<a href="' + pageURL(prev) + '"><span class="m muted">&larr; Previous</span><b>' + esc(prev.title) + '</b></a>' +
      '<a href="' + pageURL(next) + '"><span class="m muted">Next &rarr;</span><b>' + esc(next.title) + '</b></a>';

    if(!slides.length){ return; }
    var stage = document.getElementById('stage'), strip = document.getElementById('strip'), cur = 0;
    var rg = ring(stage, slides.map(function(m){
      return m.type === 'video'
        ? '<video controls playsinline preload="none" aria-label="' + esc(m.alt) + '"' + (m.poster ? ' poster="' + esc(m.poster) + '"' : '') +
          '><source src="' + esc(m.src) + '" type="video/mp4">Your browser cannot play this video.</video>'
        : pic(m.src, m.alt, '(min-width:1800px) 880px, (min-width:861px) 56vw, 92vw', ' draggable="false"', true) + '<button type="button" class="open" aria-label="View larger: ' + esc(m.alt) + '"></button>';
    }), function(k){ render(k); });
    function render(k){
      cur = k;
      document.getElementById('gcap').textContent = slides[cur].alt;
      document.getElementById('gnum').textContent = (cur + 1) + ' / ' + slides.length;
      if(strip){ strip.querySelectorAll('button').forEach(function(b){
        var on = +b.getAttribute('data-i') === cur;
        b.setAttribute('aria-current', String(on));
        if(on && strip.scrollWidth > strip.clientWidth){ strip.scrollLeft = b.offsetLeft - strip.clientWidth / 2 + b.clientWidth / 2; }
      }); }
    }
    function show(k){ k = (k + slides.length) % slides.length; if(k === cur){ render(k); } else { rg.jump(k); } }
    render(0);
    /* the video on its own slide, playing: from the button above, or a card's badge (&play=1). Browsers that refuse
       sound on arrival get it muted, with the sound one press away in the player. */
    function playVideo(){
      var k = slides.map(function(m){ return m.type; }).indexOf('video');
      if(k < 0){ return; }
      if(k !== cur){ rg.jump(k); }
      var v = rg.el().querySelector('video');
      document.querySelector('.proj .gal').scrollIntoView({ block: 'start', behavior: CALM ? 'auto' : 'smooth' });
      v.muted = false;
      var go = v.play();
      if(go){ go.catch(function(e){ if(e.name === 'NotAllowedError'){ v.muted = true; v.play().catch(function(){}); } }); }
    }
    var wb = document.getElementById('watch');
    if(wb){ wb.addEventListener('click', playVideo); }
    if(hasVideo && new URLSearchParams(location.search).get('play') === '1'){ playVideo(); }
    if(strip){ strip.addEventListener('click', function(e){ var b = e.target.closest('button'); if(b){ show(+b.getAttribute('data-i')); } }); }
    var gp = document.getElementById('gprev'), gn = document.getElementById('gnext');
    if(gp){ gp.addEventListener('click', function(){ rg.step(-1); }); }
    if(gn){ gn.addEventListener('click', function(){ rg.step(1); }); }
    document.addEventListener('keydown', function(e){
      if(slides.length < 2 || lb.classList.contains('on')){ return; }
      if(/^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(e.target.tagName || '')){ return; }
      if(e.key === 'ArrowLeft'){ rg.step(-1); }
      if(e.key === 'ArrowRight'){ rg.step(1); }
    });
    stage.addEventListener('click', function(e){
      if(e.target.closest('.open')){ lbOpen(slides.filter(function(m){ return m.type === 'image'; }), slides[cur].src); }
    });
  }

  /* A project's 3D models (cad-viewer.js). Nothing is fetched until the button is pressed. */
  function view3d(models, title){
    var host = document.getElementById('view3d'), pick = document.getElementById('mlist'), open = document.getElementById('open3d');
    function named(m){ return { src: m.src, title: m.label || title, up: m.up }; }
    open.addEventListener('click', function(){
      open.disabled = true; open.textContent = 'Opening';
      import('./cad-viewer.js').then(function(v){
        var viewer = v.mount(host, named(models[0]));
        if(models.length < 2){ return; }
        models.forEach(function(m, k){
          var b = document.createElement('button');
          b.type = 'button'; b.textContent = m.label || 'Model ' + (k + 1);
          b.setAttribute('aria-pressed', String(k === 0));
          b.addEventListener('click', function(){
            Array.prototype.forEach.call(pick.children, function(x){ x.setAttribute('aria-pressed', String(x === b)); });
            viewer.load(named(m));
          });
          pick.appendChild(b);
        });
      }).catch(function(){ open.disabled = false; open.textContent = 'Could not open it. Try again'; });
    });
  }

  /* ---- photo viewer ----
     Tap or click a photo to zoom in on that spot, then drag or scroll around; again to zoom out. Two fingers pinch as
     on any page. The page behind can't be reached until it closes, and the focus goes back to where it was. */
  var lb = document.getElementById('lb'), lbList = [], lbI = 0, lbBack = null, lbZoomed = false, ZOOM = 2.5;
  var lbImg = document.getElementById('lbimg'), lbView = document.getElementById('lbview');
  function lbZoom(on, x, y){
    if(on === lbZoomed){ return; }
    var b = lbImg.getBoundingClientRect(), fx = b.width ? (x - b.left) / b.width : .5, fy = b.height ? (y - b.top) / b.height : .5;
    lbZoomed = on;
    lb.classList.toggle('zoomed', on);
    lbImg.style.width = on ? b.width * ZOOM + 'px' : '';
    lbImg.style.height = on ? b.height * ZOOM + 'px' : '';
    if(on){
      var v = lbView.getBoundingClientRect();
      lbView.scrollLeft = fx * lbImg.offsetWidth - (x - v.left);
      lbView.scrollTop = fy * lbImg.offsetHeight - (y - v.top);
    }
  }
  function lbShow(){
    if(!lbList.length){ return; }
    lbZoom(false);
    lbI = (lbI + lbList.length) % lbList.length;
    var m = lbList[lbI];
    lbImg.src = m.src;
    lbImg.alt = m.alt;
    document.getElementById('lbcap').textContent = m.alt;
    document.getElementById('lbnum').textContent = (lbI + 1) + ' / ' + lbList.length;
  }
  function lbStep(d){ lbI += d; lbShow(); }
  function lbOpen(list, src){
    lbList = list; lbI = 0; lbBack = document.activeElement;
    list.forEach(function(m, k){ if(m.src === src){ lbI = k; } });
    lb.classList.add('on'); document.body.style.overflow = 'hidden';
    lb.classList.toggle('solo', list.length < 2);
    Array.prototype.forEach.call(document.body.children, function(el){ if(el !== lb){ el.inert = true; } });
    lbShow();
    document.getElementById('lbclose').focus();
  }
  function lbClose(){
    lbZoom(false);
    lb.classList.remove('on'); lbImg.removeAttribute('src'); document.body.style.overflow = '';
    Array.prototype.forEach.call(document.body.children, function(el){ el.inert = false; });
    if(lbBack && lbBack.focus){ lbBack.focus({ preventScroll: true }); }
  }
  if(lb){
    document.getElementById('lbclose').addEventListener('click', lbClose);
    document.getElementById('lbprev').addEventListener('click', function(){ lbStep(-1); });
    document.getElementById('lbnext').addEventListener('click', function(){ lbStep(1); });
    /* the mouse drags a zoomed photo around; a finger already scrolls it */
    var grab = null, dragged = false;
    lbView.addEventListener('pointerdown', function(e){
      dragged = false;
      if(lbZoomed && e.pointerType === 'mouse' && !e.button){ e.preventDefault(); grab = { x: e.clientX, y: e.clientY, l: lbView.scrollLeft, t: lbView.scrollTop }; }
    });
    window.addEventListener('pointermove', function(e){
      if(!grab){ return; }
      if(Math.abs(e.clientX - grab.x) + Math.abs(e.clientY - grab.y) > 6){ dragged = true; }
      lbView.scrollLeft = grab.l - (e.clientX - grab.x); lbView.scrollTop = grab.t - (e.clientY - grab.y);
    });
    window.addEventListener('pointerup', function(){ grab = null; });
    swipe(lbView, function(){ lbStep(-1); }, function(){ lbStep(1); }, function(){ return lbZoomed || lbList.length < 2; });
    lbView.addEventListener('click', function(e){
      if(dragged){ dragged = false; return; }
      if(e.target === lbImg){ lbZoom(!lbZoomed, e.clientX, e.clientY); } else { lbClose(); }
    });
    document.addEventListener('keydown', function(e){
      if(!lb.classList.contains('on')){ return; }
      if(e.key === 'Escape'){ lbClose(); }
      if(lbZoomed){ return; }
      if(e.key === 'ArrowLeft'){ lbStep(-1); }
      if(e.key === 'ArrowRight'){ lbStep(1); }
    });
  }
})();
