/* Apps (Amil, Dec 23: the homelab apps "fully integrated with my assistant panel on phone and laptop"): each app on
   the home server, whether it answers, and one click to open it. Read from GET /panel/apps every 30 seconds while the
   view is open. Read only. The links come from the bot and open only on a device with Tailscale on.
   Every value from the bot is put on the page as text, never as HTML. */
(function(){
  var P = window.Panel;

  function render(root){
    var timer = null;
    var c = P.card(root, 'Apps at home');
    var list = P.rows(c);
    var note = P.el('p', 'p-note', 'Reading…');
    c.appendChild(note);

    function draw(b){
      list.textContent = '';
      if(!b.on){ note.textContent = 'The apps live on the home server, and the backup cannot see them.'; return; }
      b.apps.forEach(function(a){
        var li = P.row(list, a.name, '', a.what), side = P.el('span', 'p-row-side');
        li.firstChild.appendChild(side);
        P.pill(side, a.up ? 'up' : 'down', a.up ? 'ok' : 'bad');
        if(/^https:\/\//.test(a.url)){
          var open = P.el('a', 'p-btn', 'Open');
          open.href = a.url; open.target = '_blank'; open.rel = 'noopener';
          open.setAttribute('aria-label', 'Open ' + a.name);
          open.style.marginLeft = '12px';
          side.appendChild(open);
        }
      });
      note.textContent = 'They open only with Tailscale on. Checked ' + new Date(b.at * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + '.';
    }
    function poll(){
      if(!document.body.contains(root)){ return; }
      P.ask('/panel/apps').then(function(r){
        if(r.status === 200){ draw(r.body); } else { note.textContent = 'Could not read the apps just now.'; }
      }).catch(function(){ note.textContent = 'Could not read the apps just now.'; })
        .then(function(){ clearTimeout(timer); timer = setTimeout(poll, 30000); });
    }
    poll();
  }

  P.section({ id: 'apps', render: render });
})();
