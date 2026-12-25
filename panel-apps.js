/* Homelab, Overview (Amil, Dec 23: the homelab apps "fully integrated with my assistant panel on phone and laptop";
   Dec 24: what is up, what is down and since when, at a glance). The view itself is homelab.js, shared with the phone
   app. Its address stays #apps, so old links keep working. */
(function(){
  var P = window.Panel;
  P.section({ id: 'apps', render: function(root){
    window.Homelab.mount(root, { ask: P.ask, press: P.press, done: function(text, undo){ P.say(text, false, undo); }, openAi: function(){ P.go('lab/now'); }, openDevices: function(){ P.go('tailnet'); },
      openMachine: function(id){ return id === 'mac' ? function(){ P.go('mac'); } : null; }, card: function(parent, title){
      var c = P.el('section', 'p-card');
      if(title){ c.appendChild(P.el('h2', '', title)); }
      parent.appendChild(c);
      return c;
    } });
  } });

  /* Homelab, Devices: every machine on his Tailscale network, the same list the phone app has under More. What is off
     comes first, then a key about to run out. Read again every 30 seconds while it is open; read only. */
  function ago(ms){
    var m = Math.max(0, Math.round((Date.now() - ms) / 60000));
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago';
  }
  P.section({ id: 'tailnet', render: function(root){
    var d = null, at = 0, timer = null, c, list, note;
    root.appendChild(P.el('p', 'p-empty', 'Loading…'));
    function keyDays(x){ var t = Date.parse(x.key_expires || ''); return isNaN(t) ? 99 : Math.ceil((t - Date.now()) / 86400000); }
    function rank(x){ return !x.online ? 0 : keyDays(x) <= 14 ? 1 : 2; }
    function copy(ip){
      if(!navigator.clipboard){ P.say(ip); return; }
      navigator.clipboard.writeText(ip).then(function(){ P.say(ip + ' is copied.'); }, function(){ P.say(ip); });
    }
    function draw(){
      root.textContent = '';
      var all = d.on === false ? [] : (d.devices || []).slice();
      c = P.card(root, all.length ? all.filter(function(x){ return x.online; }).length + ' of ' + all.length + (d.stale ? ' were online' : ' online') : 'Devices');
      if(!all.length){ c.appendChild(P.el('p', 'p-empty', 'No device list right now. It is read again every 30 seconds. The backup server never has one.')); }
      list = P.rows(c);
      all.sort(function(a, b){ return rank(a) - rank(b); }).forEach(function(x){
        var left = keyDays(x), sub = [x.os, x.self ? 'the server' : x.online ? x.how || 'connected' : '',
          !x.online && !x.self && Date.parse(x.last_seen || '') ? 'last seen ' + ago(Date.parse(x.last_seen)) : '',
          x.exit_node ? 'your exit node now' : x.offers_exit ? 'can be an exit node' : ''].filter(Boolean).join(' · ');
        var li = P.row(list, x.name, '', sub), top = li.querySelector('.p-row-top');
        if(left <= 14){ li.appendChild(P.el('div', 'p-row-sub p-over', left < 0 ? 'Its key has run out' : left < 1 ? 'Its key runs out today' : 'Its key runs out in ' + left + (left === 1 ? ' day' : ' days'))); }
        if(x.ip){ P.button(top, x.ip, 'quiet p-link p-ip', function(){ copy(x.ip); }).setAttribute('aria-label', 'Copy ' + x.name + '\'s address, ' + x.ip); }
        P.pill(top, (d.stale ? 'was ' : '') + (x.online ? 'online' : 'offline'), x.online && !d.stale ? 'ok' : '');
      });
      note = P.el('p', 'p-note p-mac-note');
      c.appendChild(note);
      say('');
    }
    function say(bad){
      var from = ago(at - (d.age_s || 0) * 1000);
      list.classList.toggle('p-old', !!(bad || d.stale));
      note.textContent = bad ? bad + ' The list is from ' + from + '.' : (d.stale ? 'The server has not reported since ' : 'The server reported this ') + from + '.';
    }
    function read(){
      clearTimeout(timer);
      if(!root.isConnected){ return; }
      if(document.hidden){ timer = setTimeout(read, 30000); return; }
      P.ask('/panel/tailnet').then(function(r){
        if(!root.isConnected){ return; }
        if(r.status !== 200 || !r.body){ throw new Error('unread'); }
        d = r.body; at = r.at || Date.now();
        draw();
      }).catch(function(e){
        if(e.message === 'signed out' || !root.isConnected){ return; }
        if(d){ say('Could not check just now.'); } else { P.failed(root, 'Devices', 'The device list could not be read just now.', read); }
      }).then(function(){ clearTimeout(timer); timer = setTimeout(read, 30000); });
    }
    read();
  } });
})();
