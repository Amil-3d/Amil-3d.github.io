/* The Mac (Amil, Dec 20: "add a Mac section to the panel showing what's loaded"): what the MacBook Air at home has in
   memory right now, read from GET /panel/mac every 20 seconds while the view is open. Read only: no buttons.
     Inbox model   up, or in standby while the desktop answers (the bot loads it when the desktop goes down)
     Ollama        the models loaded now (the bot's 4B, the memory search's embed model, the chat's 8B)
     Hub           Whisper and Kokoro when loaded, and the hub's peak memory
     Small jobs    where the bot's local-model jobs go now
   Every value from the bot is put on the page as text, never as HTML. */
(function(){
  var P = window.Panel;
  function at(t){ return new Date(t * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }

  function render(root){
    var timer = null;
    var c = P.card(root, 'Mac (amil-ai)');
    var last = 0, said = null, machine = null;
    var list = P.rows(c);
    var note = P.el('p', 'p-note p-mac-note', 'Reading…');
    c.appendChild(note);

    function draw(b){
      list.textContent = '';
      list.classList.remove('p-old');
      said = b; last = b.at || Date.now() / 1000;
      if(machine){   /* the Mac itself first: "not answering" below means something else when it is just asleep */
        var on = machine.state === 'online' || machine.online === true;
        P.row(list, 'Mac', machine.state || (on ? 'online' : 'offline'), on ? '' : 'Nothing below can answer until it is awake.' + (machine.since ? ' Last seen ' + new Date(machine.since * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '.' : ''));
      }
      var inbox = b.inbox || {};
      var state = !inbox.reachable ? 'not answering' : inbox.standby ? 'standby (desktop is answering)' : inbox.up ? 'loaded' : 'not loaded';
      var line = (inbox.last || []).slice(-1)[0];
      P.row(list, 'Inbox model (Qwen 35B, 2-bit)', state,
        inbox.on_demand ? 'Loads when the desktop goes down, unloads after 30 min of the desktop healthy' + (inbox.load_seconds ? '. Last load: ' + inbox.load_seconds + ' s' : '') : 'On-demand switching is off',
        [inbox.pressure ? 'Memory pressure ' + inbox.pressure : '', inbox.swap_gb ? 'swap ' + inbox.swap_gb + ' GB' : '', line ? at(line.at) + ': ' + line.line : ''].filter(Boolean).join(' · '));
      var o = b.ollama;
      P.row(list, 'Ollama', o === null || o === undefined ? 'not answering' : o.length ? o.map(function(m){ return m.name + ' ' + m.gb + ' GB'; }).join(', ') : 'nothing loaded');
      var h = b.hub;
      P.row(list, 'Hub (Whisper, OCR, Kokoro)', !h ? 'not answering' : (h.loaded && h.loaded.length ? h.loaded.join(', ') : 'idle, nothing loaded'),
        h ? 'Peak ' + h.rss_gb + ' GB · memory ' + (h.pressure || '?') : '');
      var r = b.route || {};
      P.row(list, 'Small jobs go to', r.route || '?', r.why || '');
      note.textContent = 'Updated ' + at(last);
    }
    /* what is on the page stays, faded, and says when it is from */
    function stale(){
      list.classList.toggle('p-old', !!last);
      note.textContent = last ? 'Could not refresh. This is from ' + at(last) + '. It tries again every 20 seconds.' : 'Could not read the Mac just now. It tries again every 20 seconds.';
    }
    function poll(){
      if(!document.body.contains(root)){ return; }
      P.ask('/panel/mac').then(function(r){
        if(r.status === 200){ draw(r.body); } else { stale(); }
      }).catch(stale)
        .then(function(){ clearTimeout(timer); timer = setTimeout(poll, 20000); });
    }
    poll();
    P.ask('/panel/homelab').then(function(r){
      machine = (r.status === 200 && r.body && r.body.machines || []).filter(function(m){ return m.id === 'mac'; })[0] || null;
      if(machine && said && document.body.contains(root)){ var old = list.classList.contains('p-old'); draw(said); if(old){ stale(); } }
    }).catch(function(){});
  }

  P.section({ id: 'mac', render: render });
})();
