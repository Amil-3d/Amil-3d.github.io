/* Motion (Dec 16): the moving parts of motion.css, for the phone app, the full panel and the portfolio pages. Loaded after the page's
   own scripts. Nothing here changes what a button does; it only adds classes, except hold to confirm, which
   presses a "Tap again" button twice for you once you have held it for 0.7 seconds. */
(function(){
  var root = document.documentElement;

  /* ---- instant feedback: anything tappable dips as the finger lands ---- */
  var TAP = '.btn,.item,.todo,.tab,.chip,.row-more,.p-btn,.p-tab,.p-subtab,.p-todo,.pu-check,.pu-act,' +
    '.flt button,.fig .ctl button,.gnav,.strip button,.idx .row';   /* the last five are the portfolio's (Dec 16) */
  document.addEventListener('pointerdown', function(e){
    var t = e.target.closest && e.target.closest(TAP);
    if(!t || t.disabled){ return; }
    t.classList.remove('m-tap'); void t.offsetWidth; t.classList.add('m-tap');
  }, true);
  document.addEventListener('animationend', function(e){
    if(e.animationName === 'm-tap'){ e.target.classList.remove('m-tap'); }
    if(e.animationName === 'm-pop'){ e.target.classList.remove('m-pop'); }
  }, true);

  /* ---- pulse to confirm: a to-do box pops when it's pressed ---- */
  document.addEventListener('click', function(e){
    var t = e.target.closest && e.target.closest('.todo,.pu-check,.p-todo,.pin-heart');
    if(!t){ return; }
    var box = t.classList.contains('pu-check') ? t : (t.querySelector('.box,.p-check,.p-box') || t);
    box.classList.remove('m-pop'); void box.offsetWidth; box.classList.add('m-pop');
  }, true);

  /* ---- hold to confirm: on any button made by twice() (data-hold) ---- */
  var holding = null, swallowUntil = 0;
  function endHold(){ if(holding){ clearTimeout(holding.timer); holding.b.classList.remove('m-holding'); holding = null; } }
  document.addEventListener('pointerdown', function(e){
    if(e.button){ return; }
    var b = e.target.closest && e.target.closest('[data-hold]');
    if(!b || b.disabled){ return; }
    endHold();
    holding = { b: b, x: e.clientX, y: e.clientY, timer: setTimeout(function(){
      var it = holding; holding = null;
      if(!it){ return; }
      it.b.classList.remove('m-holding');
      it.b.click(); it.b.click();            /* the first tap arms it, the second does it, as two taps would */
      swallowUntil = Date.now() + 800;       /* the finger lifting is not a third tap */
    }, 700) };
    b.classList.add('m-holding');
  });
  ['pointerup', 'pointercancel'].forEach(function(n){ document.addEventListener(n, endHold, true); });
  /* a finger that slides away has changed its mind; touch sends no pointerleave until it lifts */
  document.addEventListener('pointermove', function(e){
    if(holding && e.pointerType === 'touch' && Math.abs(e.clientX - holding.x) + Math.abs(e.clientY - holding.y) > 14){ endHold(); }
  }, { capture: true, passive: true });
  document.addEventListener('pointerleave', function(e){ if(holding && e.target === holding.b){ endHold(); } }, true);
  document.addEventListener('click', function(e){
    if(Date.now() < swallowUntil && e.isTrusted && e.target.closest && e.target.closest('[data-hold]')){
      swallowUntil = 0; e.stopImmediatePropagation(); e.preventDefault();
    }
  }, true);
  document.addEventListener('contextmenu', function(e){ if(e.target.closest && e.target.closest('[data-hold]')){ e.preventDefault(); } }, true);

  /* ---- tap pill glide: a pill behind the open tab that slides to the next one ---- */
  function glide(bar){
    if(!bar || bar.dataset.glide){ return; }
    bar.dataset.glide = '1';
    bar.classList.add('m-has-glide');
    var pill = document.createElement('span');
    pill.className = 'm-glide'; pill.setAttribute('aria-hidden', 'true');
    function place(){
      if(!pill.isConnected || pill.parentNode !== bar){ bar.insertBefore(pill, bar.firstChild); }
      if(getComputedStyle(bar).position === 'static'){ bar.style.position = 'relative'; }
      var on = bar.querySelector('[aria-current="page"]');
      if(!on || !on.offsetWidth){ pill.classList.remove('m-on'); return; }
      var inset = 6;
      pill.style.width = (on.offsetWidth - inset * 2) + 'px';
      pill.style.height = (on.offsetHeight - inset * 2) + 'px';
      pill.style.transform = 'translate(' + (on.offsetLeft + inset) + 'px,' + (on.offsetTop + inset) + 'px)';
      pill.classList.add('m-on');
      if(!pill.classList.contains('m-ready')){ requestAnimationFrame(function(){ pill.classList.add('m-ready'); }); }
    }
    var queued = false;
    function soon(){ if(queued){ return; } queued = true; requestAnimationFrame(function(){ queued = false; place(); }); }
    new MutationObserver(soon).observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'hidden'] });
    window.addEventListener('resize', function(){ pill.classList.remove('m-ready'); soon(); });
    soon();
  }

  /* ---- a row opens into its page: a workbook grows out of the row he tapped (Dec 25) ---- */
  var from = null;
  document.addEventListener('click', function(e){
    var t = e.target.closest && e.target.closest('.item,.p-rows li,.card.tap');
    if(t){ from = { box: t.getBoundingClientRect(), at: Date.now() }; }
  }, true);
  function grow(page){
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(still || !page.animate || !from || Date.now() - from.at > 4000){ return; }   /* too long ago: just open */
    var b = from.box, W = window.innerWidth, H = window.innerHeight; from = null;
    if(b.bottom < 0 || b.top > H){ return; }
    var inset = [Math.max(0, b.top), Math.max(0, W - b.right), Math.max(0, H - b.bottom), Math.max(0, b.left)].map(function(n){ return Math.round(n) + 'px'; }).join(' ');
    root.classList.add('m-growing');
    var a = page.animate([{ clipPath: 'inset(' + inset + ' round 16px)', opacity: .4 }, { opacity: 1, offset: .4 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }],
      { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });   /* no fill, so nothing is left on the page afterwards */
    a.onfinish = a.oncancel = function(){ root.classList.remove('m-growing'); };
  }
  if(document.getElementById('gate')){ new MutationObserver(function(list){   /* the panel and the app only */
    list.forEach(function(m){ Array.prototype.forEach.call(m.addedNodes, function(n){
      if(n.classList && (n.classList.contains('wb-full') || n.classList.contains('p-book-full'))){ grow(n); }
    }); });
  }).observe(document.body, { childList: true, subtree: true }); }

  /* ---- button to progress: the page scripts mark a button while the bot works on its press ---- */
  window.Motion = {
    busy: function(b, on){ if(b && b.classList){ b.classList.toggle('m-busy', !!on); } },
    /* skeleton handoff and staging: cards rise in when a tab first opens */
    arrive: function(el){ if(el && el.classList){ el.classList.add('m-arrive'); } }
  };

  function start(){ glide(document.getElementById('tabs')); }
  if(document.readyState === 'loading'){ document.addEventListener('DOMContentLoaded', start); } else { start(); }
})();
