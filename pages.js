/* About and Contact: the Copy buttons, and the photos opening large. Both pages work without it: a photo is a plain link
   to its file, and the Copy buttons only show where the browser can copy. */
(function(){
  /* ---- contact: copy the address or the number ---- */
  var said = document.getElementById('copied');
  Array.prototype.forEach.call(document.querySelectorAll('.copy'), function(b){
    var back = null;
    if(!navigator.clipboard || !navigator.clipboard.writeText){ return; }
    b.hidden = false;
    function show(text){
      b.textContent = text;
      if(said){ said.textContent = text; }
      clearTimeout(back);
      back = setTimeout(function(){ b.textContent = 'Copy'; if(said){ said.textContent = ''; } }, 2000);
    }
    b.addEventListener('click', function(){
      navigator.clipboard.writeText(b.dataset.copy).then(function(){ show('Copied'); }, function(){ show('Not copied'); });
    });
  });

  /* ---- about: the whole photo, uncropped. A dialog keeps the keyboard inside and gives it back when it closes. ---- */
  var links = Array.prototype.slice.call(document.querySelectorAll('.offgrid a.ph'));
  if(!links.length || !window.HTMLDialogElement){ return; }
  var box = document.createElement('dialog'), img = document.createElement('img'), cap = document.createElement('p'), at = 0;
  box.className = 'photo';
  function button(cls, label, path, press){
    var b = document.createElement('button'), ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label);
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', path); s.appendChild(p); b.appendChild(s);
    b.addEventListener('click', press);
    return b;
  }
  function show(i){
    at = (i + links.length) % links.length;
    var small = links[at].querySelector('img');
    img.src = links[at].href; img.alt = small.alt;
    cap.textContent = links[at].parentNode.querySelector('figcaption').textContent;
    box.setAttribute('aria-label', cap.textContent);
  }
  box.appendChild(button('x', 'Close', 'M6 6l12 12M18 6L6 18', function(){ box.close(); }));
  box.appendChild(img);
  box.appendChild(cap);
  box.appendChild(button('prev', 'Previous photo', 'M15 5l-7 7 7 7', function(){ show(at - 1); }));
  box.appendChild(button('next', 'Next photo', 'M9 5l7 7-7 7', function(){ show(at + 1); }));
  document.body.appendChild(box);
  box.addEventListener('click', function(e){ if(e.target === box){ box.close(); } });
  box.addEventListener('keydown', function(e){
    if(e.key === 'ArrowLeft'){ show(at - 1); }
    if(e.key === 'ArrowRight'){ show(at + 1); }
  });
  box.addEventListener('close', function(){ document.documentElement.style.overflow = ''; img.removeAttribute('src'); });
  links.forEach(function(a, i){
    a.addEventListener('click', function(e){
      if(e.metaKey || e.ctrlKey || e.shiftKey){ return; }   /* he asked for a new tab */
      e.preventDefault();
      show(i);
      document.documentElement.style.overflow = 'hidden';
      box.showModal();
    });
  });
})();
