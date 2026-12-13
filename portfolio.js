/* Portfolio pages: theme toggle, footer year, home page (rotating figure + project index),
   project page (gallery + lightbox). Content comes from projects.json, same shape as before,
   so editor.html keeps working. The Assistant pages keep using site.js. */
(function(){
  var root = document.documentElement;

  /* ---- theme (same localStorage key as site.js, so the choice carries across every page) ---- */
  var saved = null;
  try{ saved = localStorage.getItem('theme'); }catch(e){}
  if(saved){ root.setAttribute('data-theme', saved); }
  var tbtn = document.getElementById('theme');
  if(tbtn){
    /* The new theme sweeps out from the button in a circle where the browser can do it
       (View Transitions), and cross-fades everywhere else. Instant for reduced motion. */
    tbtn.addEventListener('click', function(){
      var cur = root.getAttribute('data-theme');
      var sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      var next = cur === 'light' ? 'dark' : 'light';   /* dark is the default look; light is the choice */
      function apply(){
        root.setAttribute('data-theme', next);
        try{ localStorage.setItem('theme', next); }catch(e){}
      }
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){ apply(); return; }
      if(document.startViewTransition){
        var r = tbtn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        var R = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
        root.classList.add('flip');
        var vt = document.startViewTransition(apply);
        vt.ready.then(function(){
          root.animate({ clipPath:['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)'] },
            { duration:600, easing:'cubic-bezier(.2,.7,.2,1)', pseudoElement:'::view-transition-new(root)' });
        }).catch(function(){});
        vt.finished.then(function(){ root.classList.remove('flip'); }, function(){ root.classList.remove('flip'); });
        return;
      }
      root.classList.add('fade');
      apply();
      setTimeout(function(){ root.classList.remove('fade'); }, 450);
    });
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
    if(s.length <= n){ return s; }
    return s.slice(0, n).replace(/\s+\S*$/, '') + '…';
  }
  /* images (and a video, if there is one) as slides; accepts "images" or a legacy single "image" */
  function mediaOf(p){
    var out = [];
    var imgs = p.images;
    if(!imgs && p.image){ imgs = [p.image]; }
    (imgs || []).forEach(function(it){
      var src = typeof it === 'string' ? it : it.src;
      if(!src){ return; }
      out.push({ type:'image', src:src, alt:(typeof it === 'string' ? p.title : (it.alt || p.title)) });
    });
    if(p.video && p.video.src){
      /* the video goes second, right after the lead photo: proof it flew, one tap in (persona review, Dec 2026) */
      out.splice(Math.min(1, out.length), 0, { type:'video', src:p.video.src, poster:p.video.poster || '',
        alt:(p.video.label || 'Video') + ': ' + p.title });
    }
    return out;
  }
  function lead(p){
    var m = mediaOf(p).filter(function(x){ return x.type === 'image'; })[0];
    return m ? m.src : '';
  }
  function pageURL(p){ return 'project.html?p=' + encodeURIComponent(slug(p.title)); }
  var projectsP = null;
  function loadProjects(){
    if(!projectsP){
      projectsP = fetch('projects.json').then(function(r){
        if(!r.ok){ throw new Error('projects.json ' + r.status); }
        return r.json();
      });
    }
    return projectsP;
  }
  /* Rows fade up the first time they scroll into view. Skipped for reduced motion. */
  function reveal(host){
    if(!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches){ return; }
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){
        if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin:'0px 0px -6% 0px' });
    var k = 0;
    host.querySelectorAll('.row').forEach(function(r){
      if(r.getBoundingClientRect().top < window.innerHeight){ r.style.transitionDelay = (k++ * 60) + 'ms'; }
      r.classList.add('rv'); io.observe(r);
    });
  }
  /* Drag (mouse) or swipe (touch) sideways on el to step through photos.
     A drag also swallows the click that would follow it, so a link or zoom button underneath does not fire. */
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
      if(!down){ return; }
      var dx = e.clientX - x0;
      if(!moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - y0)){
        moved = true; el.classList.add('dragging');
        try{ el.setPointerCapture(e.pointerId); }catch(err){}
      }
      if(moved){ el.style.setProperty('--dx', Math.max(-60, Math.min(60, dx * .35)) + 'px'); }
    });
    function end(e){
      if(!down){ return; }
      down = false;
      el.classList.remove('dragging'); el.style.removeProperty('--dx');
      if(!moved){ return; }
      var dx = e.clientX - x0;
      if(e.type === 'pointerup' && Math.abs(dx) > 40){ (dx < 0 ? onNext : onPrev)(); }
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', function(e){
      if(moved){ e.preventDefault(); e.stopPropagation(); moved = false; }
    }, true);
  }
  /* A looping ring of slides. Every slide sits edge to edge with its neighbours and the last one joins
     back onto the first, so dragging pulls the next photo in beside the current one, in either
     direction, for ever. Releasing snaps to the nearest slide; a quick flick moves one on.
     Returns { step(d), jump(k), cur() }. onChange(k) fires as soon as a new slide is chosen. */
  function ring(host, htmlList, onChange){
    var n = htmlList.length, N = n === 2 ? 4 : n, GAP = 14, TILT = 16;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    host.innerHTML = '';
    host.classList.add('ringhost');
    var els = [];
    for(var j = 0; j < N; j++){
      var d = document.createElement('div');
      d.className = 'sl'; d.innerHTML = htmlList[j % n];
      if(j >= n){ d.setAttribute('aria-hidden', 'true'); }
      host.appendChild(d); els.push(d);
    }
    var pos = 0, tgt = 0, raf = 0;
    function mod(a, m){ return ((a % m) + m) % m; }
    function layout(){
      for(var j = 0; j < N; j++){
        var off = N > 1 ? mod(j - pos + N / 2, N) - N / 2 : 0;
        var near = Math.abs(off) < 1.55;
        els[j].style.visibility = near ? 'visible' : 'hidden';
        if(near){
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
      tgt = t;
      if(changed){ settle(); }
      if(calm){ pos = tgt; layout(); return; }
      var p0 = pos, t0 = null, D = Math.min(700, 380 + Math.abs(tgt - p0) * 160);
      (function frame(now){
        if(t0 === null){ t0 = now; }
        var k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
        pos = p0 + (tgt - p0) * e; layout();
        if(k < 1){ raf = requestAnimationFrame(frame); } else { pos = tgt; layout(); }
      })(performance.now());
    }
    layout();
    if(N > 1 && window.PointerEvent){
      var x0 = 0, y0 = 0, pd = 0, w = 1, t0 = 0, down = false, moved = false;
      host.classList.add('drag');
      host.addEventListener('dragstart', function(e){ e.preventDefault(); });
      host.addEventListener('pointerdown', function(e){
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
  /* Drag a row of thumbnails sideways with the mouse. Touch already scrolls it. */
  function dragScroll(el){
    if(!el || !window.PointerEvent){ return; }
    var x0 = 0, s0 = 0, down = false, moved = false;
    el.addEventListener('dragstart', function(e){ e.preventDefault(); });
    el.addEventListener('pointerdown', function(e){
      if(e.pointerType !== 'mouse' || e.button){ return; }
      down = true; moved = false; x0 = e.clientX; s0 = el.scrollLeft;
    });
    window.addEventListener('pointermove', function(e){
      if(!down){ return; }
      var dx = e.clientX - x0;
      if(Math.abs(dx) > 5){ moved = true; el.classList.add('dragging'); }
      if(moved){ el.scrollLeft = s0 - dx; }
    });
    window.addEventListener('pointerup', function(){ down = false; el.classList.remove('dragging'); });
    el.addEventListener('click', function(e){
      if(moved){ e.preventDefault(); e.stopPropagation(); moved = false; }
    }, true);
  }
  var LOAD_FAIL = '<p class="empty m">Projects load from projects.json. View this page over http, not by opening the file.</p>';

  var page = document.body.getAttribute('data-page');

  /* =================== motion ===================
     Everything here is skipped when the system asks for reduced motion. */
  var PF = document.body.classList.contains('pf');
  var CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* Fade and slide things up the first time they scroll into view, staggered within a group. */
  var fxIO = null;
  function fx(root){
    /* Off since the Dec 2026 brand pass: fade-ups on every block read as a template. */
    if(true || !PF || CALM || !('IntersectionObserver' in window)){ return; }
    if(!fxIO){
      fxIO = new IntersectionObserver(function(es){
        es.forEach(function(e){
          if(!e.isIntersecting){ return; }
          e.target.classList.add('fx-in'); fxIO.unobserve(e.target);
          var n = e.target.querySelectorAll ? e.target.querySelectorAll('[data-count]') : [];
          Array.prototype.forEach.call(n, countUp);
          if(e.target.hasAttribute('data-count')){ countUp(e.target); }
        });
      }, { rootMargin:'0px 0px -8% 0px' });
    }
    var sel = '.glance>div,.kf>div,.did li,.spec tr,.ask,.pn a,.about>div>p,.path li,.skills dt,.skills dd,.me,' +
      '.off .h,.offgrid figure,.clist li,.note,.closer .m,.idx .h,.flt,.ticker,.proj .gal,.lab2,.proj .txt>p';
    var groups = [];
    (root || document).querySelectorAll(sel).forEach(function(el){
      if(el.classList.contains('fx')){ return; }
      var par = el.parentNode, g = null;
      groups.forEach(function(x){ if(x.p === par){ g = x; } });
      if(!g){ g = { p:par, n:0 }; groups.push(g); }
      el.style.setProperty('--fxd', Math.min(g.n++, 8) * 70 + 'ms');
      el.classList.add('fx'); fxIO.observe(el);
    });
  }
  /* Count the numbers in a key fact up from zero: "80 → 300+" runs both numbers. */
  function countUp(el){
    if(el.fxDone){ return; }
    el.fxDone = true;
    var full = el.getAttribute('data-count'), parts = full.split(/(\d+(?:\.\d+)?)/);
    if(parts.length < 2 || CALM){ return; }
    var t0 = null, D = 1100;
    function frame(t){
      if(t0 === null){ t0 = t; }
      var k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
      el.textContent = parts.map(function(x, i){
        if(i % 2 === 0){ return x; }
        var dec = (x.split('.')[1] || '').length;
        return (parseFloat(x) * e).toFixed(dec);
      }).join('');
      if(k < 1){ requestAnimationFrame(frame); } else { el.textContent = full; }
    }
    requestAnimationFrame(frame);
  }
  /* Split a line into words that rise in one after another when it scrolls into view. */
  function words(el){
    if(!el || CALM || !('IntersectionObserver' in window)){ return; }
    var i = 0;
    (function walk(node){
      Array.prototype.slice.call(node.childNodes).forEach(function(c){
        if(c.nodeType === 3){
          var f = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(function(w){
            if(!w){ return; }
            if(/^\s+$/.test(w)){ f.appendChild(document.createTextNode(' ')); return; }
            var o = document.createElement('span'); o.className = 'w';
            var n = document.createElement('span'); n.textContent = w; n.style.transitionDelay = (i++ * 45) + 'ms';
            o.appendChild(n); f.appendChild(o);
          });
          node.replaceChild(f, c);
        } else if(c.nodeType === 1){ walk(c); }
      });
    })(el);
    el.classList.add('words');
    new IntersectionObserver(function(es, io){
      es.forEach(function(e){ if(e.isIntersecting){ el.classList.add('fx-in'); io.disconnect(); } });
    }, { rootMargin:'0px 0px -12% 0px' }).observe(el);
  }
  if(PF){
    /* scroll progress along the bottom edge of the title block */
    var tbar = document.querySelector('.tb');
    if(tbar){
      var prog = document.createElement('i'); prog.className = 'prog'; prog.setAttribute('aria-hidden', 'true');
      tbar.appendChild(prog);
      var tick = false;
      var upd = function(){
        tick = false;
        var max = document.documentElement.scrollHeight - window.innerHeight;
        prog.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ')';
        tbar.classList.toggle('stuck', window.scrollY > 30);
      };
      window.addEventListener('scroll', function(){ if(!tick){ tick = true; requestAnimationFrame(upd); } }, { passive:true });
      upd();
    }
    fx(document);
    /* the closing line no longer rises in word by word (Dec 2026 brand pass): it is just there */
  }
  /* Hero figure: crosshair lines and a coordinate readout follow the cursor, and the photo leans a little. */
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
  /* A slow ticker of every skill tag, between the hero and the index. */
  function ticker(list){
    var host = document.getElementById('ticker');
    if(!host){ return; }
    var tags = [];
    list.forEach(function(p){ (p.tags || []).forEach(function(t){ if(tags.indexOf(t) < 0){ tags.push(t); } }); });
    if(tags.length < 4){ host.hidden = true; return; }
    var run = '<span class="run">' + tags.map(function(t){
      return '<a href="index.html?tag=' + encodeURIComponent(t) + '#work">' + esc(t) + '</a><i>+</i>';
    }).join('') + '</span>';
    host.innerHTML = '<div class="tk-view"><div class="belt">' + run + (CALM ? '' : run.replace('class="run"', 'class="run" aria-hidden="true"')) + '</div></div>';
    host.style.setProperty('--tdur', Math.round(tags.length * 2.6) + 's');
    if(!CALM){
      host.querySelectorAll('.run[aria-hidden] a').forEach(function(a){ a.tabIndex = -1; });
      /* touch has no hover, so the belt gets its own pause button */
      var stop = document.createElement('button');
      stop.type = 'button';
      stop.className = 'tk-pause';
      stop.setAttribute('aria-label', 'Pause the skills ticker');
      stop.setAttribute('aria-pressed', 'false');
      stop.textContent = '❚❚';
      stop.addEventListener('click', function(){
        var on = host.classList.toggle('stopped');
        stop.setAttribute('aria-pressed', on ? 'true' : 'false');
        stop.textContent = on ? '▶' : '❚❚';
        stop.setAttribute('aria-label', on ? 'Play the skills ticker' : 'Pause the skills ticker');
      });
      host.appendChild(stop);
    }
  }

  /* "Now" in the at-a-glance strip: every project whose Role ends in "present" (set in the editor).
     The text written in index.html stays when it already points at the one current project,
     so the wording only changes when the projects do. */
  function nowLine(list){
    var dd = document.getElementById('now');
    if(!dd){ return; }
    var cur = list.filter(function(p){ return /present/i.test(roleParts(p).period); });
    if(!cur.length){ return; }
    var a = dd.querySelector('a');
    if(cur.length === 1 && a && a.getAttribute('href') === pageURL(cur[0])){ return; }
    dd.innerHTML = cur.slice(0, 2).map(function(p){
      var r = roleParts(p);
      return '<a href="' + pageURL(p) + '">' + esc((r.detail ? r.detail.split(' · ')[0] + ', ' : '') + p.title) + '</a>';
    }).join('<br>');
  }

  /* Hovering a row in the index brings its thumbnail to life: a project with a video plays it
     (muted, looping), and one with several photos flips through them. Mouse only, so phones
     load nothing extra; skipped for reduced motion and for Save-Data. */
  var SAVE = !!(navigator.connection && navigator.connection.saveData);
  function preview(host, list){
    if(!PF || CALM || !FINE || SAVE || host.pvOn){ return; }
    host.pvOn = true;
    var row = null, timer = 0, layer = null;
    function stop(){
      clearInterval(timer); timer = 0;
      if(layer){
        var l = layer, r = row;
        l.classList.remove('on');
        if(r){ r.classList.remove('pv-on'); }
        setTimeout(function(){
          var v = l.querySelector('video');
          if(v){ v.pause(); v.removeAttribute('src'); v.load(); }
          if(l.parentNode){ l.parentNode.removeChild(l); }
        }, 260);
      }
      layer = null; row = null;
    }
    function start(r, p){
      var th = r.querySelector('.th');
      if(!th || !p){ return; }
      var media = mediaOf(p), imgs = media.filter(function(m){ return m.type === 'image'; }),
          vid = media.filter(function(m){ return m.type === 'video'; })[0];
      if(!vid && imgs.length < 2){ return; }
      row = r;
      var l = layer = document.createElement('span');
      l.className = 'pv'; l.setAttribute('aria-hidden', 'true');
      var tag = document.createElement('b'); tag.className = 'pvt m';
      function lit(){ if(layer === l){ l.classList.add('on'); r.classList.add('pv-on'); } }
      if(vid){
        var v = document.createElement('video');
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.src = vid.src;
        tag.textContent = '▶ ' + ((p.video && p.video.label) || 'Video');
        l.appendChild(v); l.appendChild(tag); th.appendChild(l);
        v.addEventListener('playing', lit);
        var pr = v.play();
        if(pr && pr.catch){ pr.catch(function(){}); }
        return;
      }
      var k = 0, a = document.createElement('img'), b = document.createElement('img'), shown = null;
      a.alt = b.alt = ''; a.draggable = b.draggable = false;
      l.appendChild(a); l.appendChild(b); l.appendChild(tag); th.appendChild(l);
      function go(){
        k = (k + 1) % imgs.length;
        var next = shown === a ? b : a, n = k;
        next.onload = function(){
          if(layer !== l){ return; }
          next.classList.add('cur'); if(shown && shown !== next){ shown.classList.remove('cur'); } shown = next;
          tag.textContent = pad(n + 1) + ' / ' + pad(imgs.length);
          lit();
        };
        next.src = imgs[k].src;
        var pre = new Image(); pre.src = imgs[(k + 1) % imgs.length].src;
      }
      go();
      timer = setInterval(go, 1150);
    }
    host.addEventListener('pointerover', function(e){
      if(e.pointerType && e.pointerType !== 'mouse'){ return; }
      var r = e.target.closest && e.target.closest('.row');
      if(!r || r === row){ return; }
      stop();
      start(r, list[+r.getAttribute('data-k')]);
    });
    host.addEventListener('pointerout', function(e){
      if(row && !row.contains(e.relatedTarget)){ stop(); }
    });
    document.addEventListener('visibilitychange', function(){ if(document.hidden){ stop(); } });
  }

  /* =================== Work dropdown in the nav ===================
     Lists every project, grouped by area, on every portfolio page. Opens on hover or on the
     caret button, closes on Escape, on a click outside, or when focus leaves it. */
  if(document.body.classList.contains('pf') && page !== '404'){
    loadProjects().then(workMenu).catch(function(){});
  }
  function workMenu(list){
    var tb = document.querySelector('.tb'), nav = tb && tb.querySelector('.nav');
    var work = nav && nav.querySelector('a[href*="#work"]');
    if(!work || !list.length){ return; }
    var here = page === 'project' ? (new URLSearchParams(location.search).get('p') || '') : null;
    var cats = [], by = {};
    list.forEach(function(p, i){
      var c = p.category || 'Projects';
      if(!by[c]){ by[c] = []; cats.push(c); }
      by[c].push({ p:p, n:i + 1 });
    });
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ddbtn'; btn.id = 'ddbtn';
    btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'ddmenu');
    btn.setAttribute('aria-label', 'Show all projects');
    btn.innerHTML = '<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    var wrap = document.createElement('span');
    wrap.className = 'ddwrap';
    work.parentNode.insertBefore(wrap, work);
    wrap.appendChild(work); wrap.appendChild(btn);

    var menu = document.createElement('div');
    menu.className = 'ddmenu'; menu.id = 'ddmenu'; menu.hidden = true;
    menu.innerHTML = '<div class="ddhead m"><span>Project index</span><span class="muted">' + list.length + ' entries</span></div>' +
      '<div class="ddcols">' + cats.map(function(c){
        return '<div class="ddgroup"><a class="ddcat m" href="index.html?cat=' + encodeURIComponent(c) + '#work">' + esc(c) + '</a>' +
          by[c].map(function(x){
            var cur = here !== null && slug(x.p.title) === here;
            return '<a class="dditem" href="' + pageURL(x.p) + '"' + (cur ? ' aria-current="page"' : '') + '>' +
              '<span class="m">' + pad(x.n) + '</span><span>' + esc(x.p.title) + '</span></a>';
          }).join('') + '</div>';
      }).join('') + '</div>' +
      '<a class="ddall m" href="index.html#work">See every project</a>';
    tb.appendChild(menu);

    var open = false, timer = null;
    function set(v){
      clearTimeout(timer);
      if(v === open){ return; }
      open = v;
      btn.setAttribute('aria-expanded', String(v));
      if(v){
        menu.hidden = false;
        void menu.offsetWidth;
        menu.classList.add('on');
      } else {
        menu.classList.remove('on');
        timer = setTimeout(function(){ if(!open){ menu.hidden = true; } }, 200);
      }
    }
    function later(v, ms){ clearTimeout(timer); timer = setTimeout(function(){ set(v); }, ms); }
    btn.addEventListener('click', function(){ set(!open); });
    var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if(fine){
      wrap.addEventListener('mouseenter', function(){ later(true, 90); });
      wrap.addEventListener('mouseleave', function(){ later(false, 220); });
      menu.addEventListener('mouseenter', function(){ clearTimeout(timer); });
      menu.addEventListener('mouseleave', function(){ later(false, 220); });
    }
    document.addEventListener('keydown', function(e){
      if(!open){ return; }
      if(e.key === 'Escape'){ set(false); btn.focus(); return; }
      if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){
        var items = Array.prototype.slice.call(menu.querySelectorAll('a'));
        var k = items.indexOf(document.activeElement);
        k = e.key === 'ArrowDown' ? (k + 1) % items.length : (k <= 0 ? items.length - 1 : k - 1);
        items[k].focus(); e.preventDefault();
      }
    });
    document.addEventListener('pointerdown', function(e){
      if(open && !menu.contains(e.target) && !wrap.contains(e.target)){ set(false); }
    });
    tb.addEventListener('focusout', function(e){
      if(open && e.relatedTarget && !menu.contains(e.relatedTarget) && !wrap.contains(e.relatedTarget)){ set(false); }
    });
  }

  /* =================== home =================== */
  /* The board trace down the left of the hero: from a pad at the first line, past the headline, to a pad by the
     buttons, routed with 45° bends like a PCB track. Drawn from the real positions, so it fits any width. */
  function trace(){
    var l = document.querySelector('.hero .l');
    if(!l || window.innerWidth <= 620){ return; }
    var old = l.querySelector('.trace'); if(old){ old.remove(); }
    var box = l.getBoundingClientRect();
    function mid(sel){ var e = l.querySelector(sel); if(!e){ return null; } var r = e.getBoundingClientRect(); return { top: r.top - box.top, mid: r.top - box.top + r.height / 2, bot: r.bottom - box.top }; }
    var a = mid('.m'), h = mid('h1'), c = mid('.cta');
    if(!a || !h || !c){ return; }
    var x1 = 5, x2 = 17, y0 = a.mid, y1 = h.bot - 10, y2 = c.mid;
    var d = 'M' + x1 + ' ' + y0 + ' V' + (h.top + 20) + ' L' + x2 + ' ' + (h.top + 32) + ' V' + y1 + ' L' + x1 + ' ' + (y1 + 12) + ' V' + y2;
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'trace'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('height', box.height);
    var path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.appendChild(path);
    function dot(y, cls, r, at){ var c0 = document.createElementNS(ns, 'circle'); c0.setAttribute('cx', cls === 'pad' ? x1 : x2); c0.setAttribute('cy', y); c0.setAttribute('r', r); if(cls){ c0.setAttribute('class', cls); } c0.style.setProperty('--at', at + 's'); svg.appendChild(c0); }
    dot(y0, 'pad', 4, .2); dot((h.top + 32 + y1) / 2, '', 4, 1); dot(y2, 'pad', 4, 1.7);
    l.insertBefore(svg, l.firstChild);
    var len = path.getTotalLength ? Math.ceil(path.getTotalLength()) : 1200;
    svg.style.setProperty('--len', len);
  }
  if(page === 'home'){
    trace();
    var traceT = null;
    window.addEventListener('resize', function(){ clearTimeout(traceT); traceT = setTimeout(function(){ trace(); var p0 = document.querySelector('.trace path'); if(p0){ p0.style.animation = 'none'; p0.style.strokeDashoffset = 0; } document.querySelectorAll('.trace circle').forEach(function(c){ c.style.animation = 'none'; c.style.opacity = 1; }); }, 150); });
    loadProjects().then(function(list){
      ticker(list);
      nowLine(list);
      renderIndex(list);
      heroRotate(list);
      crosshair(document.getElementById('fig'));
    }).catch(function(){
      document.getElementById('projects').innerHTML = LOAD_FAIL;
    });
  }

  /* Project index with filters. The filter lives in the URL (?cat=Drones or ?tag=Onshape),
     so a filtered view can be linked to: the About page and the project pages do that. */
  function renderIndex(list){
    var host = document.getElementById('projects'), bar = document.getElementById('filters'),
        count = document.getElementById('count');
    var q = new URLSearchParams(location.search);
    var cat = q.get('cat') || '', tag = q.get('tag') || '';
    var cats = [];
    list.forEach(function(p){ if(p.category && cats.indexOf(p.category) < 0){ cats.push(p.category); } });
    if(cat && cats.indexOf(cat) < 0){ cat = ''; }
    function hasTag(p, t){
      return (p.tags || []).some(function(x){ return x.toLowerCase() === t.toLowerCase(); });
    }
    function match(p){
      if(cat && p.category !== cat){ return false; }
      if(tag && !hasTag(p, tag)){ return false; }
      return true;
    }
    function draw(){
      var shown = 0;
      host.innerHTML = list.map(function(p, i){
        if(!match(p)){ return ''; }
        shown++;
        var r = roleParts(p), src = lead(p), f = (p.facts || [])[0];
        return '<a class="row" href="' + pageURL(p) + '" data-k="' + i + '">' +
          '<div class="n m">' + pad(i + 1) + '</div>' +
          (src ? '<span class="th"><img src="' + esc(src) + '" alt="" loading="lazy">' +
            (p.video && p.video.src ? '<b class="vb m">▶ ' + esc(p.video.label || 'Video') + '</b>' : '') + '</span>' : '<div></div>') +
          '<div class="ti"><h3>' + esc(p.title) + '<span class="go" aria-hidden="true"> →</span></h3><div class="m muted">' +
            esc([r.org, r.period].filter(Boolean).join(' · ')) + '</div></div>' +
          '<p>' + esc(p.brief || short(p.summary, 130)) + '</p>' +
          '<div class="fact">' + (f ? '<b>' + esc(f.value) + '</b><span>' + esc(f.label) + '</span>' : '') + '</div></a>';
      }).join('') || '<p class="empty">Nothing matches that filter. <a href="index.html#work">Show everything</a>.</p>';
      if(count){ count.textContent = (shown === list.length ? list.length : shown + ' of ' + list.length) + ' entries'; }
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
    reveal(host);
    preview(host, list);
    var dim = document.getElementById('dimtxt');
    if(dim){
      var yrs = (list.map(function(p){ return p.role || ''; }).join(' ').match(/\b(19|20)\d{2}\b/g) || []).map(Number);
      dim.textContent = list.length + ' projects' + (yrs.length ? ' · ' + Math.min.apply(null, yrs) + ' to now' : '');
    }
    if((cat || tag) && location.hash !== '#work'){
      var w = document.getElementById('work');
      if(w){ w.scrollIntoView(); }
    }
  }

  /* Hero figure: cycles through the lead photo of each featured project on a timer.
     Pauses on hover, on keyboard focus, when the tab is hidden, or with the pause button.
     Starts paused for people who ask their system for reduced motion. */
  function heroRotate(list){
    var fig = document.getElementById('fig');
    if(!fig){ return; }
    var picks = list.filter(function(p){ return p.featured && lead(p); });
    if(picks.length < 2){ picks = list.filter(function(p){ return lead(p); }); }
    if(!picks.length){ return; }
    var DUR = 6000;
    fig.style.setProperty('--dur', DUR + 'ms');
    var ph = fig.querySelector('.ph'), cap = document.getElementById('figcap'),
        meta = document.getElementById('figmeta'), ticks = fig.querySelector('.ticks'),
        pbtn = document.getElementById('figpause');
    var rg = ring(ph, picks.map(function(p){
      var al = (mediaOf(p).filter(function(x){ return x.type === 'image'; })[0] || {}).alt || p.title;
      return '<img src="' + esc(lead(p)) + '" alt="' + esc(al) + '" draggable="false">';
    }), function(k){ render(k); });
    ticks.innerHTML = picks.map(function(){ return '<i></i>'; }).join('');
    var bars = ticks.querySelectorAll('i');
    var idx = 0, timer = null, userPaused = false, hover = false;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){ userPaused = true; }

    function show(i){
      var k = (i + picks.length) % picks.length;
      if(k === idx){ render(k); }
      else if(i === idx + 1 || i === idx - 1){ rg.step(i - idx); }
      else { rg.jump(k); }
    }
    function render(k){
      idx = k;
      var p = picks[idx], r = roleParts(p);
      bars.forEach(function(b, k){
        b.classList.remove('on'); b.classList.toggle('done', k < idx);
      });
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
    function setHover(v){
      hover = v;
      if(v){ clearTimeout(timer); fig.classList.add('paused'); }
      else { show(idx); }   // resume from the start of this photo
    }
    fig.addEventListener('mouseenter', function(){ setHover(true); });
    fig.addEventListener('mouseleave', function(){ setHover(false); });
    fig.addEventListener('focusin', function(){ setHover(true); });
    fig.addEventListener('focusout', function(e){ if(!fig.contains(e.relatedTarget)){ setHover(false); } });
    document.addEventListener('visibilitychange', function(){ if(!document.hidden){ show(idx); } else { schedule(); } });
    document.getElementById('figprev').addEventListener('click', function(){ show(idx - 1); });
    document.getElementById('fignext').addEventListener('click', function(){ show(idx + 1); });
    function syncPause(){
      pbtn.textContent = userPaused ? '▶' : '❚❚';
      pbtn.setAttribute('aria-label', userPaused ? 'Play slideshow' : 'Pause slideshow');
      pbtn.setAttribute('aria-pressed', String(userPaused));
    }
    pbtn.addEventListener('click', function(){ userPaused = !userPaused; syncPause(); schedule(); });
    syncPause();
    render(0);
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
    document.getElementById('pno').textContent = pad(i + 1);
    document.getElementById('psheet').textContent = pad(i + 1) + ' / ' + pad(list.length);
    document.getElementById('ptitle').textContent = p.title;
    document.getElementById('prole').textContent = p.role || '';

    var gal;
    if(!slides.length){
      gal = '<div class="stage"><p class="empty m">No photos yet</p></div>';
    } else {
      gal = '<div class="stagewrap"><div class="stage" id="stage"></div>' +
        (slides.length > 1 ? '<button type="button" class="gnav prev" id="gprev" aria-label="Previous photo">&larr;</button>' +
          '<button type="button" class="gnav next" id="gnext" aria-label="Next photo">&rarr;</button>' : '') + '</div>' +
        '<div class="gcap m"><span id="gcap"></span><span id="gnum"></span></div>' +
        (slides.length > 1 ? '<div class="strip" id="strip">' + slides.map(function(m, k){
          var t = m.type === 'video' ? m.poster : m.src;
          return '<button data-i="' + k + '" aria-current="' + (k === 0) + '" aria-label="' + esc(m.alt) + '">' +
            (t ? '<img src="' + esc(t) + '" alt="" loading="lazy">' : '') +
            (m.type === 'video' ? '<span class="play">&#9654;</span>' : '') + '</button>';
        }).join('') + '</div>' : '');
    }
    var desc = document.querySelector('meta[name="description"]');
    if(desc && (p.brief || p.summary)){ desc.setAttribute('content', p.brief || short(p.summary, 150)); }
    var brief = document.getElementById('pbrief');
    if(brief){ brief.textContent = p.brief || ''; brief.hidden = !p.brief; }
    var kf = document.getElementById('pfacts'), facts = (p.facts || []).filter(function(f){ return f && f.value; });
    if(kf){
      kf.hidden = !facts.length;
      kf.innerHTML = facts.map(function(f){
        return '<div><dt>' + esc(f.label || '') + '</dt><dd data-count="' + esc(f.value) + '">' + esc(f.value) + '</dd></div>';
      }).join('');
    }

    var rows = [];
    if(r.org){ rows.push(['Team', r.org]); }
    if(r.detail){ rows.push(['Role', r.detail]); }
    if(r.period){ rows.push(['Period', r.period]); }
    if(p.category){
      rows.push(['Area', '<a href="index.html?cat=' + encodeURIComponent(p.category) + '#work">' + esc(p.category) + '</a>', true]);
    }
    var tags = (p.tags || []).map(function(t){
      return '<a class="chip" href="index.html?tag=' + encodeURIComponent(t) + '#work" title="Other projects with ' + esc(t) + '">' + esc(t) + '</a>';
    }).join('');
    if(tags){ rows.push(['Skills', '<div class="chips">' + tags + '</div>', true]); }
    var more = p.link ? '<p><a class="btn p" href="' + esc(p.link) + '">More on this project</a></p>' : '';
    var did = (p.did || []).length
      ? '<div class="m muted lab2">What I did</div><ul class="did">' +
        p.did.map(function(d){ return '<li>' + esc(d) + '</li>'; }).join('') + '</ul>'
      : '';

    document.getElementById('pmain').innerHTML =
      '<div class="proj"><div class="gal">' + gal + '</div>' +
      '<div class="txt">' + did + '<div class="m muted lab2">' + (did ? 'The story' : 'Notes') + '</div><p>' + esc(p.summary) + '</p>' +
      '<table class="spec">' + rows.map(function(x){
        return '<tr><th class="m">' + esc(x[0]) + '</th><td>' + (x[2] ? x[1] : esc(x[1])) + '</td></tr>';
      }).join('') + '</table>' + more + '</div></div>' +
      '<div class="ask"><span>Want the details on this build, or the CAD?</span>' +
      '<span class="cta"><a class="btn p" href="mailto:amild@vt.edu?subject=' + encodeURIComponent('Your ' + p.title + ' project') + '">Email me about it</a>' +
      '<button type="button" class="btn" id="pprint">Print this sheet</button></span></div>';
    document.getElementById('pprint').addEventListener('click', function(){ window.print(); });
    fx(document);

    var prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
    document.getElementById('pn').innerHTML =
      '<a href="' + pageURL(prev) + '"><span class="m muted">&larr; Previous</span><b>' + esc(prev.title) + '</b></a>' +
      '<a href="' + pageURL(next) + '"><span class="m muted">Next &rarr;</span><b>' + esc(next.title) + '</b></a>';

    if(!slides.length){ return; }
    var stage = document.getElementById('stage'), cur = 0;
    var rg = ring(stage, slides.map(function(m){
      if(m.type === 'video'){
        return '<video controls playsinline preload="metadata"' + (m.poster ? ' poster="' + esc(m.poster) + '"' : '') +
          '><source src="' + esc(m.src) + '" type="video/mp4">Your browser cannot play this video.</video>';
      }
      return '<img src="' + esc(m.src) + '" alt="' + esc(m.alt) + '" draggable="false">' +
        '<button class="open" aria-label="View larger"></button>';
    }), function(k){ render(k); });
    function show(k){
      k = (k + slides.length) % slides.length;
      if(k === cur){ render(k); } else { rg.jump(k); }
    }
    function step(d){ rg.step(d); }
    function render(k){
      cur = k;
      var m = slides[k];
      document.getElementById('gcap').textContent = m.alt;
      document.getElementById('gnum').textContent = (k + 1) + ' / ' + slides.length;
      if(m.type === 'video' && typeof vidCheck === 'function'){ setTimeout(vidCheck, 0); }
      var strip = document.getElementById('strip');
      if(strip){ strip.querySelectorAll('button').forEach(function(b){
        var on = +b.getAttribute('data-i') === k;
        b.setAttribute('aria-current', String(on));
        if(on && b.scrollIntoView && strip.scrollWidth > strip.clientWidth){ strip.scrollLeft = b.offsetLeft - strip.clientWidth / 2 + b.clientWidth / 2; }
      }); }
    }
    render(0);
    /* A video plays by itself (muted, looping) while it is the photo on show and on screen,
       the way a flight clip would on a monitor. Its controls still unmute or pause it.
       Reduced motion and Save-Data leave it waiting for a press of play. */
    var autoVid = !CALM && !SAVE, onScreen = true;
    function vidCheck(){
      if(!autoVid){ return; }
      var v = rg.el() && rg.el().querySelector('video');
      if(!v){ return; }
      if(!onScreen || document.hidden){ if(!v.paused){ v.pause(); v.pvAuto = true; } return; }
      if(v.pvStopped){ return; }
      if(!v.pvSeen){ v.pvSeen = true; v.muted = true; v.loop = true; v.playsInline = true;
        v.addEventListener('pause', function(){ if(!v.pvAuto && onScreen && !document.hidden && rg.el() && rg.el().contains(v)){ v.pvStopped = true; } v.pvAuto = false; });
      }
      if(v.paused){ var pr = v.play(); if(pr && pr.catch){ pr.catch(function(){}); } }
    }
    if(autoVid && slides.some(function(m){ return m.type === 'video'; })){
      if('IntersectionObserver' in window){
        new IntersectionObserver(function(es){ onScreen = es[0].isIntersecting; vidCheck(); }, { threshold:.5 }).observe(stage);
      }
      document.addEventListener('visibilitychange', vidCheck);
    }
    var strip = document.getElementById('strip');
    if(strip){ strip.addEventListener('click', function(e){ var b = e.target.closest('button'); if(b){ show(+b.getAttribute('data-i')); } }); }
    dragScroll(strip);
    var gp = document.getElementById('gprev'), gn = document.getElementById('gnext');
    if(gp){ gp.addEventListener('click', function(){ step(-1); }); }
    if(gn){ gn.addEventListener('click', function(){ step(1); }); }
    document.addEventListener('keydown', function(e){
      if(slides.length < 2 || (lb && lb.classList.contains('on'))){ return; }
      if(/^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test((e.target.tagName || ''))){ return; }
      if(e.key === 'ArrowLeft'){ step(-1); }
      if(e.key === 'ArrowRight'){ step(1); }
    });
    stage.addEventListener('click', function(e){
      if(e.target.closest('.open')){ lbOpen(slides.filter(function(m){ return m.type === 'image'; }), slides[cur].src); }
    });
  }

  /* ---- lightbox ---- */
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
