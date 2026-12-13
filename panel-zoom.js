/* Keeps the panel from zooming the whole page on a phone (Amil, Dec 13 2026).
   The panel's own zooms (scratch paper, ideas board) are drawn by the panel and are not affected.

   - Double-tap zoom is off in panel.css (touch-action: manipulation).
   - Typing in a box no longer zooms in: the viewport tag says maximum-scale=1, which iOS reads as "don't zoom on focus"
     but still lets a pinch zoom the page if he wants to.
   - A pinch on the panel itself (outside a canvas that handles its own pinch) does not zoom the page while the page is
     at normal size. Once the page is zoomed in, pinching works again so it can be pinched back out.
   - When the page is zoomed in, a "Back to normal size" button shows at the bottom; it snaps the page back.

   What this can't stop: a pinch or double-tap inside a workbook, which runs in its own sealed frame from the bot. */
(function(){
  'use strict';
  var vv = window.visualViewport;
  var meta = document.querySelector('meta[name="viewport"]');
  function scale(){ return vv ? vv.scale : 1; }
  function zoomed(){ return scale() > 1.04; }

  /* Safari's own pinch: block it while the page is at normal size */
  ['gesturestart', 'gesturechange'].forEach(function(t){
    document.addEventListener(t, function(e){ if(!zoomed()){ e.preventDefault(); } }, { passive: false });
  });

  if(!vv || !meta){ return; }
  var base = meta.getAttribute('content');

  /* snap back: iOS drops its zoom when the viewport tag is rewritten with a lower maximum */
  function reset(){
    meta.setAttribute('content', 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    setTimeout(function(){ meta.setAttribute('content', base); place(); }, 350);
    try{ window.scrollTo(window.scrollX, window.scrollY); }catch(e){}
  }

  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'p-btn p-unzoom'; btn.hidden = true;
  btn.textContent = 'Back to normal size';
  btn.addEventListener('click', reset);
  document.body.appendChild(btn);

  /* the button sits at the bottom of what is visible, at its normal size, however far the page is zoomed */
  var raf = 0;
  function place(){
    raf = 0;
    var on = zoomed();
    btn.hidden = !on;
    if(!on){ return; }
    var s = vv.scale;
    btn.style.left = (vv.offsetLeft + vv.width / 2) + 'px';
    btn.style.top = (vv.offsetTop + vv.height - 16 / s) + 'px';
    btn.style.transform = 'scale(' + (1 / s) + ') translate(-50%, -100%)';
  }
  function later(){ if(!raf){ raf = requestAnimationFrame(place); } }
  vv.addEventListener('resize', later);
  vv.addEventListener('scroll', later);
  place();
})();
