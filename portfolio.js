/* Portfolio pages: theme button, footer year, the home page (featured figure, board trace, project index)
   and the project page (gallery and photo viewer). Content comes from projects.json, which editor.html writes. */
(function(){
  var root = document.documentElement;
  var CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- theme: dark is the default, light is a choice; the same localStorage key as the panel and phone page ---- */
  var saved = null;
  try{ saved = localStorage.getItem('theme'); }catch(e){}
  if(saved){ root.setAttribute('data-theme', saved); }
  var tbtn = document.getElementById('theme');
  if(tbtn){
    tbtn.addEventListener('click', function(){
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try{ localStorage.setItem('theme', next); }catch(e){}
    });
  }
  /* ---- look: Board or Clean (Dec 16), kept by look.js; a quiet switch at the end of the footer ---- */
  var fnav = document.querySelector('.foot nav');
  if(fnav && window.Look){
    var lb = document.createElement('button');
    lb.type = 'button'; lb.className = 'look-btn';
    var label = function(){ lb.textContent = (window.Look.get() === 'clean' ? 'Board' : 'Clean') + ' look'; };
    label();
    lb.addEventListener('click', function(){ window.Look.flip(); label(); tb.hidden = window.Look.get() !== 'clean'; });
    fnav.appendChild(lb);
    /* the Clean look's third color, on or off (Dec 16) */
    var tb = document.createElement('button');
    tb.type = 'button'; tb.className = 'look-btn'; tb.setAttribute('role', 'switch');
    var tlabel = function(){ var on = window.Look.third(); tb.textContent = 'Magenta ' + (on ? 'on' : 'off'); tb.setAttribute('aria-checked', on ? 'true' : 'false'); };
    tlabel(); tb.hidden = window.Look.get() !== 'clean';
    tb.addEventListener('click', function(){ window.Look.flipThird(); tlabel(); });
    fnav.appendChild(tb);
  }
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
  function roleParts(p){
    var parts = String(p.role || '').split('·').map(function(s){ return s.trim(); }).filter(Boolean);
    var period = parts.length > 1 && /\d{4}/.test(parts[parts.length - 1]) ? parts.pop() : '';
    return { org: parts[0] || '', detail: parts.slice(1).join(' · '), period: period };
  }
  function short(s, n){
    s = String(s || '');
    return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
  }
  /* photos (and a video, if there is one) as slides; accepts "images" or a legacy single "image" */
  function mediaOf(p){
    var out = [];
    (p.images || (p.image ? [p.image] : [])).forEach(function(it){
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
  function firstImage(p){ return mediaOf(p).filter(function(x){ return x.type === 'image'; })[0] || null; }
  function pageURL(p){ return 'project.html?p=' + encodeURIComponent(slug(p.title)); }
  function loadProjects(){
    return fetch('projects.json').then(function(r){
      if(!r.ok){ throw new Error('projects.json ' + r.status); }
      return r.json();
    });
  }
  /* Drag (mouse) or swipe (touch) sideways on el to step through photos.
     A drag swallows the click that would follow it, so a link or zoom button underneath does not fire. */
  function swipe(el, onPrev, onNext){
    if(!el || !window.PointerEvent){ return; }
    var x0 = 0, y0 = 0, down = false, moved = false;
    el.classList.add('drag');
    el.addEventListener('dragstart', function(e){ e.preventDefault(); });
    el.addEventListener('pointerdown', function(e){
      if(e.button || e.target.closest('video')){ return; }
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
  var LOAD_FAIL = '<p class="empty">Projects load from projects.json. View this page over http, not by opening the file.</p>';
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
    function match(p){
      if(cat && p.category !== cat){ return false; }
      if(tag && !(p.tags || []).some(function(x){ return x.toLowerCase() === tag.toLowerCase(); })){ return false; }
      return true;
    }
    function draw(){
      var shown = 0;
      host.innerHTML = list.map(function(p, i){
        if(!match(p)){ return ''; }
        shown++;
        var r = roleParts(p), im = firstImage(p), f = (p.facts || [])[0];
        return '<a class="row" href="' + pageURL(p) + '">' +
          (im ? '<span class="th"><img src="' + esc(im.src) + '" alt="" loading="lazy">' +
            (p.video && p.video.src ? '<b class="vb">▶ ' + esc(p.video.label || 'Video') + '</b>' : '') + '</span>' : '<span></span>') +
          '<div class="ti"><span class="n m">' + pad(i + 1) + '</span><h3>' + esc(p.title) + '</h3><div class="meta m muted">' +
            esc([r.org, r.period].filter(Boolean).join(' · ')) + '</div></div>' +
          '<p>' + esc(p.brief || short(p.summary, 130)) + '</p>' +
          '<div class="fact">' + (f ? '<b>' + esc(f.value) + '</b><span>' + esc(f.label) + '</span>' : '') + '</div></a>';
      }).join('') || '<p class="empty">Nothing matches that filter. <a href="index.html#work">Show everything</a>.</p>';
      if(count){ count.textContent = (shown === list.length ? list.length : shown + ' of ' + list.length) + ' projects'; }
      if(bar){
        var btn = function(label, value, n){
          return '<button type="button" data-cat="' + esc(value) + '" aria-pressed="' + (cat === value && !tag) + '">' +
            esc(label) + ' <i>' + n + '</i></button>';
        };
        bar.innerHTML = btn('All', '', list.length) + cats.map(function(c){
          return btn(c, c, list.filter(function(p){ return p.category === c; }).length);
        }).join('') + (tag ? '<button type="button" class="tagf" data-cat="" aria-label="Remove the ' + esc(tag) +
          ' filter">Skill: ' + esc(tag) + ' ×</button>' : '');
      }
    }
    if(bar){
      bar.addEventListener('click', function(e){
        var b = e.target.closest('button');
        if(!b){ return; }
        cat = b.getAttribute('data-cat'); tag = '';
        try{ history.replaceState(null, '', (cat ? '?cat=' + encodeURIComponent(cat) : location.pathname) + '#work'); }catch(err){}
        draw();
      });
    }
    draw();
    if((cat || tag) && location.hash !== '#work'){
      var w = document.getElementById('work');
      if(w){ w.scrollIntoView(); }
    }
  }

  /* Featured figure: the lead photo of each featured project, cross-faded every 6 seconds.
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
    ph.innerHTML = picks.map(function(p, k){
      var im = firstImage(p);
      return '<img src="' + esc(im.src) + '" alt="' + esc(im.alt) + '"' + (k ? ' loading="lazy"' : ' class="on"') + ' draggable="false">';
    }).join('');
    var imgs = ph.querySelectorAll('img');
    ticks.innerHTML = picks.map(function(){ return '<i></i>'; }).join('');
    var bars = ticks.querySelectorAll('i');
    var idx = 0, timer = null, userPaused = CALM, hover = false;

    function show(i){
      idx = (i + picks.length) % picks.length;
      var p = picks[idx], r = roleParts(p);
      imgs.forEach(function(im, k){ im.classList.toggle('on', k === idx); });
      bars.forEach(function(b, k){ b.classList.remove('on'); b.classList.toggle('done', k < idx); });
      void ticks.offsetWidth;            // restart the progress animation
      bars[idx].classList.add('on');
      ph.href = pageURL(p);
      ph.setAttribute('aria-label', 'Open ' + p.title);
      cap.innerHTML = '<a href="' + pageURL(p) + '">' + esc(p.title) + '</a>';
      meta.textContent = [r.org, r.period].filter(Boolean).join(' · ');
      schedule();
    }
    function paused(){ return userPaused || hover || document.hidden; }
    function schedule(){
      clearTimeout(timer);
      fig.classList.toggle('paused', paused());
      if(!paused()){ timer = setTimeout(function(){ show(idx + 1); }, DUR); }
    }
    function setHover(v){ hover = v; if(v){ schedule(); } else { show(idx); } }
    fig.addEventListener('mouseenter', function(){ setHover(true); });
    fig.addEventListener('mouseleave', function(){ setHover(false); });
    fig.addEventListener('focusin', function(){ setHover(true); });
    fig.addEventListener('focusout', function(e){ if(!fig.contains(e.relatedTarget)){ setHover(false); } });
    document.addEventListener('visibilitychange', function(){ if(document.hidden){ schedule(); } else { show(idx); } });
    document.getElementById('figprev').addEventListener('click', function(){ show(idx - 1); });
    document.getElementById('fignext').addEventListener('click', function(){ show(idx + 1); });
    swipe(ph, function(){ show(idx - 1); }, function(){ show(idx + 1); });
    function syncPause(){
      pbtn.textContent = userPaused ? '▶' : '❚❚';
      pbtn.setAttribute('aria-label', userPaused ? 'Play slideshow' : 'Pause slideshow');
      pbtn.setAttribute('aria-pressed', String(userPaused));
    }
    pbtn.addEventListener('click', function(){ userPaused = !userPaused; syncPause(); schedule(); });
    syncPause();
    show(0);
  }

  /* =================== project page =================== */
  if(page === 'project'){
    var want = new URLSearchParams(location.search).get('p') || '';
    loadProjects().then(function(list){
      var i = -1;
      list.forEach(function(p, k){ if(slug(p.title) === want){ i = k; } });
      if(i < 0){
        document.getElementById('ptitle').textContent = 'Project not found';
        document.getElementById('pmain').innerHTML = '<p class="empty">That project is not on the list any more. <a href="index.html#work">See all projects</a>.</p>';
        return;
      }
      renderProject(list, i);
    }).catch(function(){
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
    kf.innerHTML = facts.map(function(f){
      return '<div><dt>' + esc(f.label || '') + '</dt><dd>' + esc(f.value) + '</dd></div>';
    }).join('');

    var gal;
    if(!slides.length){
      gal = '<div class="stage"><p class="empty">No photos yet</p></div>';
    } else {
      gal = '<div class="stagewrap"><div class="stage" id="stage"></div>' +
        (slides.length > 1 ? '<button type="button" class="gnav prev" id="gprev" aria-label="Previous photo">&larr;</button>' +
          '<button type="button" class="gnav next" id="gnext" aria-label="Next photo">&rarr;</button>' : '') + '</div>' +
        '<div class="gcap m"><span id="gcap"></span><span id="gnum"></span></div>' +
        (slides.length > 1 ? '<div class="strip" id="strip">' + slides.map(function(m, k){
          var t = m.type === 'video' ? m.poster : m.src;
          return '<button type="button" data-i="' + k + '" aria-current="' + (k === 0) + '" aria-label="' + esc(m.alt) + '">' +
            (t ? '<img src="' + esc(t) + '" alt="" loading="lazy">' : '') +
            (m.type === 'video' ? '<span class="play">&#9654;</span>' : '') + '</button>';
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
    var more = p.link ? '<p><a class="btn p" href="' + esc(p.link) + '">More on this project</a></p>' : '';
    var did = (p.did || []).length
      ? '<div class="m lab2">What I did</div><ul class="did">' + p.did.map(function(d){ return '<li>' + esc(d) + '</li>'; }).join('') + '</ul>'
      : '';

    document.getElementById('pmain').innerHTML =
      '<div class="proj"><div class="gal">' + gal + '</div>' +
      '<div class="txt">' + did + '<div class="m lab2">' + (did ? 'The story' : 'Notes') + '</div><p>' + esc(p.summary) + '</p>' +
      '<table class="spec">' + rows.map(function(x){ return '<tr><th class="m">' + x[0] + '</th><td>' + x[1] + '</td></tr>'; }).join('') +
      '</table>' + more + '</div></div>' +
      '<div class="ask"><span>Want the details on this build, or the CAD?</span>' +
      '<a class="btn p" href="mailto:amild@vt.edu?subject=' + encodeURIComponent('Your ' + p.title + ' project') + '">Email me about it</a></div>';

    var prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
    document.getElementById('pn').innerHTML =
      '<a href="' + pageURL(prev) + '"><span class="m muted">&larr; Previous</span><b>' + esc(prev.title) + '</b></a>' +
      '<a href="' + pageURL(next) + '"><span class="m muted">Next &rarr;</span><b>' + esc(next.title) + '</b></a>';

    if(!slides.length){ return; }
    var stage = document.getElementById('stage'), strip = document.getElementById('strip'), cur = 0;
    var els = slides.map(function(m){
      var d = document.createElement('div');
      d.innerHTML = m.type === 'video'
        ? '<video controls playsinline preload="metadata"' + (m.poster ? ' poster="' + esc(m.poster) + '"' : '') +
          '><source src="' + esc(m.src) + '" type="video/mp4">Your browser cannot play this video.</video>'
        : '<img src="' + esc(m.src) + '" alt="' + esc(m.alt) + '" draggable="false"><button type="button" class="open" aria-label="View larger"></button>';
      return d;
    });
    function show(k){
      var v = stage.querySelector('video'); if(v && !v.paused){ v.pause(); }
      cur = (k + slides.length) % slides.length;
      stage.replaceChildren(els[cur]);
      document.getElementById('gcap').textContent = slides[cur].alt;
      document.getElementById('gnum').textContent = (cur + 1) + ' / ' + slides.length;
      if(strip){ strip.querySelectorAll('button').forEach(function(b){
        var on = +b.getAttribute('data-i') === cur;
        b.setAttribute('aria-current', String(on));
        if(on && strip.scrollWidth > strip.clientWidth){ strip.scrollLeft = b.offsetLeft - strip.clientWidth / 2 + b.clientWidth / 2; }
      }); }
    }
    show(0);
    if(strip){ strip.addEventListener('click', function(e){ var b = e.target.closest('button'); if(b){ show(+b.getAttribute('data-i')); } }); }
    var gp = document.getElementById('gprev'), gn = document.getElementById('gnext');
    if(gp){ gp.addEventListener('click', function(){ show(cur - 1); }); }
    if(gn){ gn.addEventListener('click', function(){ show(cur + 1); }); }
    if(slides.length > 1){ swipe(stage, function(){ show(cur - 1); }, function(){ show(cur + 1); }); }
    document.addEventListener('keydown', function(e){
      if(slides.length < 2 || lb.classList.contains('on')){ return; }
      if(/^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(e.target.tagName || '')){ return; }
      if(e.key === 'ArrowLeft'){ show(cur - 1); }
      if(e.key === 'ArrowRight'){ show(cur + 1); }
    });
    stage.addEventListener('click', function(e){
      if(e.target.closest('.open')){ lbOpen(slides.filter(function(m){ return m.type === 'image'; }), slides[cur].src); }
    });
  }

  /* ---- photo viewer ---- */
  var lb = document.getElementById('lb'), lbList = [], lbI = 0;
  function lbShow(){
    if(!lbList.length){ return; }
    lbI = (lbI + lbList.length) % lbList.length;
    var m = lbList[lbI];
    document.getElementById('lbimg').src = m.src;
    document.getElementById('lbimg').alt = m.alt;
    document.getElementById('lbcap').textContent = m.alt + '  (' + (lbI + 1) + '/' + lbList.length + ')';
  }
  function lbOpen(list, src){
    lbList = list; lbI = 0;
    list.forEach(function(m, k){ if(m.src === src){ lbI = k; } });
    lb.classList.add('on'); document.body.style.overflow = 'hidden';
    lbShow();
    document.getElementById('lbclose').focus();
  }
  function lbClose(){
    lb.classList.remove('on'); document.getElementById('lbimg').src = ''; document.body.style.overflow = '';
  }
  if(lb){
    document.getElementById('lbclose').addEventListener('click', lbClose);
    document.getElementById('lbprev').addEventListener('click', function(e){ e.stopPropagation(); lbI--; lbShow(); });
    document.getElementById('lbnext').addEventListener('click', function(e){ e.stopPropagation(); lbI++; lbShow(); });
    swipe(lb, function(){ lbI--; lbShow(); }, function(){ lbI++; lbShow(); });
    lb.addEventListener('click', function(e){ if(e.target === lb || e.target.id === 'lbimg'){ lbClose(); } });
    document.addEventListener('keydown', function(e){
      if(!lb.classList.contains('on')){ return; }
      if(e.key === 'Escape'){ lbClose(); }
      if(e.key === 'ArrowLeft'){ lbI--; lbShow(); }
      if(e.key === 'ArrowRight'){ lbI++; lbShow(); }
    });
  }
})();
