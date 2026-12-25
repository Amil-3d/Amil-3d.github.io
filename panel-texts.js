/* The Texts view (Today, Texts; Amil, Dec 17): the whole thread with the assistant, what he sent and what it sent
   back, every text in full, newest at the bottom. Reads /panel/texts after the login, 50 at a time; "Older texts"
   reads the page before. Read only: no buttons that send or change anything.
   Every value from the bot is put on the page as text, never as HTML. Photos, files and voice notes come as
   markers with no links; a voice note shows what he said when the bot has written it out. */
(function(){
  var P = window.Panel;
  var MARK = { photo: 'Photo', video: 'Video', file: 'File', voice: 'Voice note' };

  function stamp(iso, zone){
    var d = new Date(iso);
    if(isNaN(d)){ return ''; }
    try{
      return d.toLocaleString('en-US', { timeZone: zone || undefined, month: 'short', day: 'numeric',
                                         hour: 'numeric', minute: '2-digit' });
    }catch(e){ return d.toLocaleString(); }
  }

  function dayOf(iso, zone){
    var d = new Date(iso);
    if(isNaN(d)){ return ''; }
    try{ return d.toLocaleDateString('en-US', { timeZone: zone || undefined, weekday: 'short', month: 'short', day: 'numeric' }); }catch(e){ return d.toDateString(); }
  }
  function time(iso, zone){
    var d = new Date(iso);
    if(isNaN(d)){ return ''; }
    try{ return d.toLocaleTimeString('en-US', { timeZone: zone || undefined, hour: 'numeric', minute: '2-digit' }); }catch(e){ return stamp(iso, zone); }
  }
  /* The words with what he looks for marked, and web addresses as links. Built from text nodes, never from HTML. */
  function write(box, text, q){
    box.textContent = '';
    text.split(/(https:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/).forEach(function(part, i){
      var into = box;
      if(i % 2){
        into = P.el('a');
        into.href = part; into.target = '_blank'; into.rel = 'noopener noreferrer';
        box.appendChild(into);
      }
      var low = part.toLowerCase(), at = 0, hit;
      while(q && (hit = low.indexOf(q, at)) >= 0){
        into.appendChild(document.createTextNode(part.slice(at, hit)));
        into.appendChild(P.el('mark', '', part.slice(hit, hit + q.length)));
        at = hit + q.length;
      }
      into.appendChild(document.createTextNode(part.slice(at)));
    });
  }

  P.section({ id: 'texts', render: function(root){
    var c = P.card(root, 'Your texts with the assistant');
    c.classList.add('p-texts-card');
    var bar = P.el('div', 'p-texts-bar');
    var find = P.el('input', 'p-input p-texts-find');
    find.type = 'search';
    find.placeholder = 'Find in these texts';
    find.setAttribute('aria-label', 'Find in the texts on this page');
    bar.appendChild(find);
    var newer = P.button(bar, 'Refresh', 'quiet', function(){ start(); });
    var count = P.el('p', 'p-texts-count');
    count.setAttribute('role', 'status');
    bar.appendChild(count);
    c.appendChild(bar);
    var olderBtn = P.button(c, 'Older texts', 'quiet p-texts-older', function(b){ older(b); });
    olderBtn.hidden = true;
    var note = P.el('p', 'p-empty', 'Loading…');
    c.appendChild(note);
    var thread = P.el('div', 'pu pu-thread p-texts');
    thread.setAttribute('role', 'log');
    c.appendChild(thread);

    var got = 0, zone = '', more = false;

    function copy(text){
      if(!navigator.clipboard){ P.say('Select the text and copy it.', true); return; }
      navigator.clipboard.writeText(text).then(function(){ P.say('Copied.'); }, function(){ P.say('Select the text and copy it.', true); });
    }
    function bubble(m){
      var b = P.el('div', 'pu-msg' + (m.from === 'you' ? ' you' : ''));
      var top = P.el('time', '', time(m.at, zone));
      top.title = stamp(m.at, zone);
      top.insertBefore(P.el('span', 'p-sr', (m.from === 'you' ? 'You, ' : 'Assistant, ')), top.firstChild);   /* the side and the color say who */
      var line1 = P.el('div', 'p-texts-top');
      line1.appendChild(top);
      if(m.text){ P.button(line1, 'Copy', 'quiet p-link p-texts-copy', function(){ copy(m.text); }).setAttribute('aria-label', 'Copy this text'); }
      b.appendChild(line1);
      if(m.text){
        var words = P.el('div', 'p-texts-words');
        write(words, m.text, '');
        words.whole = m.text;
        b.appendChild(words);
      }
      (m.media || []).forEach(function(x){
        var line = P.el('div', 'p-texts-media', MARK[x.kind] || 'File');
        if(x.words){ line.textContent = MARK.voice + ': “' + x.words + '”'; }
        b.appendChild(line);
      });
      b.dataset.words = ((m.text || '') + ' ' + (m.media || []).map(function(x){ return x.words || ''; }).join(' ')).toLowerCase();
      b.dataset.day = dayOf(m.at, zone);
      return b;
    }
    function bubbles(){ return Array.prototype.slice.call(thread.querySelectorAll('.pu-msg')); }
    /* a line with the date before the first text of each day that shows */
    function days(){
      Array.prototype.forEach.call(thread.querySelectorAll('.p-texts-day'), function(x){ x.remove(); });
      var last = '';
      bubbles().forEach(function(b){
        if(b.hidden || !b.dataset.day || b.dataset.day === last){ return; }
        last = b.dataset.day;
        thread.insertBefore(P.el('p', 'p-texts-day', last), b);
      });
    }
    function filter(){
      var q = find.value.trim().toLowerCase(), all = bubbles(), n = 0;
      all.forEach(function(b){
        var hit = !q || b.dataset.words.indexOf(q) >= 0, words = b.querySelector('.p-texts-words');
        b.hidden = !hit;
        if(hit && q){ n++; }
        if(words && (q || words.querySelector('mark'))){ write(words, words.whole, q); }
      });
      count.textContent = !q || !all.length ? '' : (n ? n + ' of ' + all.length + ' texts here' : 'No match in the ' + all.length + ' texts here') + (more ? '. Older texts looks further back.' : '.');
      days();
    }
    find.addEventListener('input', filter);

    function read(offset){
      return P.ask('/panel/texts?offset=' + offset + '&limit=50').then(function(r){
        if(r.status !== 200){ throw new Error('status ' + r.status); }
        zone = r.body.zone || zone;
        return r.body;
      });
    }
    function start(){
      newer.disabled = true;
      read(0).then(function(body){
        newer.disabled = false;
        thread.textContent = '';
        var all = body.texts || [];
        got = all.length;
        note.hidden = !!all.length;
        note.textContent = 'No texts yet.';
        all.forEach(function(m){ thread.appendChild(bubble(m)); });
        olderBtn.hidden = !(more = !!body.more);
        filter();
        var last = thread.lastChild;
        if(last && last.scrollIntoView){ last.scrollIntoView({ block: 'end' }); }
      }).catch(function(e){
        newer.disabled = false;
        if(e.message === 'signed out'){ return; }
        if(got){ P.say('Your texts could not be read just now. These are from before.', true); return; }
        note.hidden = false; note.textContent = 'Your texts could not be read just now. Refresh tries again.';
      });
    }
    function older(btn){
      btn.disabled = true;
      var keep = thread.querySelector('.pu-msg');
      read(got).then(function(body){
        btn.disabled = false;
        var list = body.texts || [];
        got += list.length;
        list.slice().reverse().forEach(function(m){ thread.insertBefore(bubble(m), thread.firstChild); });
        olderBtn.hidden = !(more = !!body.more && !!list.length);
        filter();
        if(keep && !keep.hidden){ keep.scrollIntoView({ block: 'start' }); }
      }).catch(function(e){
        btn.disabled = false;
        if(e.message !== 'signed out'){ P.say('The older texts could not be read just now.', true); }
      });
    }
    start();
  }});
})();
