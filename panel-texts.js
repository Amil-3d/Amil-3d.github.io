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

  P.section({ id: 'texts', render: function(root){
    var c = P.card(root, 'Your texts with the assistant');
    var bar = P.el('div', 'p-texts-bar');
    var find = P.el('input', 'p-input p-texts-find');
    find.type = 'search';
    find.placeholder = 'Find in the texts shown';
    find.setAttribute('aria-label', 'Find in the texts shown');
    bar.appendChild(find);
    var newer = P.button(bar, 'Refresh', 'quiet', function(){ start(); });
    c.appendChild(bar);
    var olderBtn = P.button(c, 'Older texts', 'quiet p-texts-older', function(b){ older(b); });
    olderBtn.hidden = true;
    var note = P.el('p', 'p-empty', 'Loading…');
    c.appendChild(note);
    var thread = P.el('div', 'pu pu-thread p-texts');
    thread.setAttribute('role', 'log');
    c.appendChild(thread);

    var got = 0, zone = '', all = [];

    function bubble(m){
      var b = P.el('div', 'pu-msg' + (m.from === 'you' ? ' you' : ''));
      b.appendChild(P.el('time', '', (m.from === 'you' ? 'You' : 'Assistant') + ' · ' + stamp(m.at, zone)));
      if(m.text){ b.appendChild(document.createTextNode(m.text)); }
      (m.media || []).forEach(function(x){
        var line = P.el('div', 'p-texts-media', MARK[x.kind] || 'File');
        if(x.words){ line.textContent = MARK.voice + ': “' + x.words + '”'; }
        b.appendChild(line);
      });
      b.dataset.words = ((m.text || '') + ' ' + (m.media || []).map(function(x){ return x.words || ''; }).join(' ')).toLowerCase();
      return b;
    }
    function filter(){
      var q = find.value.trim().toLowerCase();
      Array.prototype.forEach.call(thread.children, function(b){ b.hidden = !!q && b.dataset.words.indexOf(q) < 0; });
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
        all = body.texts || [];
        got = all.length;
        note.hidden = !!all.length;
        note.textContent = 'No texts yet.';
        all.forEach(function(m){ thread.appendChild(bubble(m)); });
        olderBtn.hidden = !body.more;
        filter();
        var last = thread.lastChild;
        if(last && last.scrollIntoView){ last.scrollIntoView({ block: 'end' }); }
      }).catch(function(e){
        newer.disabled = false;
        if(e.message !== 'signed out'){ note.hidden = false; note.textContent = 'Your texts could not be read just now.'; }
      });
    }
    function older(btn){
      btn.disabled = true;
      var keep = thread.firstChild;
      read(got).then(function(body){
        btn.disabled = false;
        var list = body.texts || [];
        got += list.length;
        list.slice().reverse().forEach(function(m){ thread.insertBefore(bubble(m), thread.firstChild); });
        olderBtn.hidden = !body.more || !list.length;
        filter();
        if(keep && keep.scrollIntoView){ keep.scrollIntoView({ block: 'start' }); }
      }).catch(function(e){
        btn.disabled = false;
        if(e.message !== 'signed out'){ P.say('The older texts could not be read just now.', true); }
      });
    }
    start();
  }});
})();
