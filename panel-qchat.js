/* The Qwen chat (Amil, Dec 20): a normal chat app inside the panel. Replies come from the desktop first, then the Mac,
   then Claude Haiku, and each one says which machine wrote it. The bot does the choosing (qchat.py is deskchat.py in the
   bot repo); this page holds no key and no address, only the words it is sent.
     GET  /panel/qchat?id=   the chats, the open chat's messages, the reply being written, the three machines' lights
     POST qchat_send / qchat_stop / qchat_delete   through Panel.press like every other button
   While a reply is coming the page asks about three times a second for the words so far (the same as the lab's old chat
   box); otherwise every 20 seconds for the lights. On a phone the page is a fixed-height app: only the message list
   scrolls, the box stays above the keyboard (the visual viewport is read, as iOS does not shrink the page for it), and
   the page behind never moves. History is a drawer on a phone and a column on a desk. Every value from the bot is put
   on the page as text, never as HTML. */
(function(){
  var P = window.Panel;
  var SIDE = { hermes: 'Hermes', desk: 'Desktop', mac: 'Mac', claude: 'Claude' };

  function secs(s){ return s < 60 ? (Math.round(s * 10) / 10) + ' s' : Math.floor(s / 60) + ' min ' + Math.round(s % 60) + ' s'; }
  function ago(t){
    var d = Math.max(0, Date.now() / 1000 - t);
    if(d < 90){ return 'now'; }
    if(d < 5400){ return Math.round(d / 60) + ' min'; }
    if(d < 129600){ return Math.round(d / 3600) + ' h'; }
    return Math.round(d / 86400) + ' d';
  }

  /* the page is a fixed-height app only while this view is open */
  function lock(on){
    document.documentElement.classList.toggle('qc-app', on);
    document.body.classList.toggle('qc-app', on);
    if(!on){ document.body.classList.remove('qc-keyed'); document.documentElement.style.removeProperty('--qc-vh'); document.documentElement.style.removeProperty('--qc-top'); }
  }

  function render(root){
    var timer = null, dead = false;
    var activeId = '', last = null, sending = false, harder = false, signature = '';
    root.classList.add('qc2-root');
    lock(true);

    var app = P.el('div', 'qc2');
    root.appendChild(app);

    /* top bar: history, title, the machines' lights, new chat */
    var top = P.el('div', 'qc2-top');
    var histBtn = P.el('button', 'p-btn qc2-histbtn', 'History');
    histBtn.type = 'button';
    var lights = P.el('div', 'qc2-lights');
    lights.setAttribute('aria-label', 'Which machines are answering');
    var fresh = P.el('button', 'p-btn qc2-new', 'New chat');
    fresh.type = 'button';
    top.appendChild(histBtn); top.appendChild(lights); top.appendChild(fresh);
    app.appendChild(top);

    var body = P.el('div', 'qc2-body');
    app.appendChild(body);
    var hist = P.el('aside', 'qc2-hist');
    hist.setAttribute('aria-label', 'Chat history');
    body.appendChild(hist);
    var scrim = P.el('div', 'qc2-scrim');
    body.appendChild(scrim);
    var main = P.el('div', 'qc2-main');
    body.appendChild(main);

    var list = P.el('div', 'qc2-list');
    list.setAttribute('aria-live', 'polite');
    main.appendChild(list);
    var down = P.el('button', 'qc2-down', '↓');
    down.type = 'button'; down.hidden = true; down.setAttribute('aria-label', 'Go to the newest message');
    main.appendChild(down);

    var box = P.el('form', 'p-chat-box qc2-box');
    var input = P.el('textarea', 'p-chat-input');
    input.rows = 1; input.maxLength = 4000; input.placeholder = 'Ask Hermes';
    input.setAttribute('aria-label', 'Message to Qwen');
    input.setAttribute('enterkeyhint', 'send');
    box.appendChild(input);
    /* one photo per message (Amil, Dec 20), like the old chat: read as a file and sent to the bot as text, never shown
       here as a picture. The bot sends it to a machine that can see it (Claude; the desktop's Qwen takes no images). */
    var photo = null, mostPhoto = 15 * 1024 * 1024;
    var chip = P.el('div', 'p-chat-chip'); chip.hidden = true;
    box.insertBefore(chip, input);
    var pick = P.el('input', 'p-drop-input');
    pick.type = 'file'; pick.accept = 'image/*'; pick.tabIndex = -1; pick.setAttribute('aria-hidden', 'true');
    box.appendChild(pick);
    var bar = P.el('div', 'p-chat-bar');
    var add = P.el('button', 'p-chat-round qc2-add', '+');
    add.type = 'button'; add.setAttribute('aria-label', 'Add a photo'); add.title = 'Add a photo (answered by Claude)';
    bar.appendChild(add);
    var hw = P.el('label', 'qc-harder');
    var sw = P.el('button', 'p-switch');
    sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', 'false'); sw.setAttribute('aria-label', 'Think harder');
    sw.appendChild(P.el('span', 'p-switch-knob'));
    hw.appendChild(sw);
    hw.appendChild(P.el('span', 'qc-harder-text', 'Think harder'));
    bar.appendChild(hw);
    var stop = P.el('button', 'p-btn qc-stop', 'Stop');
    stop.type = 'button'; stop.hidden = true;
    bar.appendChild(stop);
    var go = P.el('button', 'p-chat-send', '↑');
    go.type = 'submit'; go.setAttribute('aria-label', 'Send'); go.title = 'Send';
    bar.appendChild(go);
    box.appendChild(bar);
    main.appendChild(box);

    function answering(){ return !!(last && last.busy); }
    function anyUp(){ var s = (last && last.status) || {}; return !!(s.hermes && s.hermes.ok || s.desk && s.desk.ok || s.mac && s.mac.ok || s.claude && s.claude.ok); }
    function canSend(){ go.disabled = sending || answering() || !(input.value.trim() || photo) || !(last && anyUp()); }
    function showPhoto(){
      chip.textContent = '';
      chip.hidden = !photo;
      if(photo){
        chip.appendChild(P.el('span', '', '📷 ' + (photo.name || 'Photo') + ' · Claude reads photos'));
        var x = P.el('button', 'p-chat-x', 'Remove');
        x.type = 'button'; x.setAttribute('aria-label', 'Remove the photo');
        x.addEventListener('click', function(){ photo = null; pick.value = ''; showPhoto(); });
        chip.appendChild(x);
      }
      canSend();
    }
    function readPhoto(f){
      return new Promise(function(done, fail){
        var reader = new FileReader();
        reader.onload = function(){ done(String(reader.result).replace(/^data:[^,]*,/, '')); };
        reader.onerror = function(){ fail(new Error('unreadable')); };
        reader.readAsDataURL(f);
      });
    }
    function near(){ return list.scrollHeight - list.scrollTop - list.clientHeight < 140; }
    function toEnd(){ list.scrollTop = list.scrollHeight; }
    function grow(){ input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 160) + 'px'; }
    function closeHist(){ document.body.classList.remove('qc-hist-open'); }

    /* ---- the lights ---- */
    function drawLights(d){
      lights.textContent = '';
      var s = d.status || {};
      ['hermes', 'desk', 'mac', 'claude'].forEach(function(k){
        if(!s[k]){ return; }
        var l = P.el('span', 'qc2-light' + (s[k].ok ? ' ok' : s[k].standby ? ' standby' : ''));
        l.appendChild(P.el('i'));
        l.appendChild(P.el('span', '', SIDE[k] + (!s[k].ok && s[k].standby ? ' · Standby' : '')));
        if(s[k].why){ l.title = s[k].why; }
        lights.appendChild(l);
      });
    }

    /* ---- history ---- */
    function drawHist(d){
      hist.textContent = '';
      var h = P.el('div', 'qc2-hist-head');
      h.appendChild(P.el('strong', '', 'Chats'));
      var nb = P.el('button', 'p-btn qc2-new2', 'New chat');
      nb.type = 'button';
      nb.addEventListener('click', newChat);
      h.appendChild(nb);
      hist.appendChild(h);
      var cs = d.chats || [];
      if(!cs.length){ hist.appendChild(P.el('p', 'p-empty', 'No chats yet.')); }
      cs.forEach(function(c){
        var row = P.el('div', 'qc2-chat' + (c.id === d.active && activeId ? ' on' : ''));
        var open = P.el('button', 'qc2-chat-open');
        open.type = 'button';
        open.appendChild(P.el('span', 'qc2-chat-title', c.title));
        open.appendChild(P.el('span', 'qc2-chat-at', ago(c.updated)));
        open.addEventListener('click', function(){ activeId = c.id; signature = ''; closeHist(); poll(); });
        var del = P.el('button', 'qc2-chat-del', '×');
        del.type = 'button'; del.setAttribute('aria-label', 'Delete this chat'); del.title = 'Delete';
        del.addEventListener('click', function(){
          if(!del.classList.contains('armed')){ del.classList.add('armed'); del.textContent = 'Delete?'; setTimeout(function(){ del.classList.remove('armed'); del.textContent = '×'; }, 3000); return; }
          P.press('qchat_delete', { id: c.id }, del).then(function(r){
            if(r.status === 200 && r.body && r.body.ok === false){ P.say(r.body.why || 'Could not delete it.', true); }
            if(c.id === activeId){ activeId = ''; }
            signature = ''; poll();
          }, function(){});
        });
        row.appendChild(open); row.appendChild(del);
        hist.appendChild(row);
      });
    }

    /* ---- messages ---- */
    function thinking(parent, text, open){
      if(!text){ return; }
      var d = P.el('details', 'qc-think');
      if(open){ d.open = true; }
      d.appendChild(P.el('summary', '', 'Thinking (' + text.length.toLocaleString() + ' characters)'));
      d.appendChild(P.el('div', 'qc-think-text', text));
      parent.appendChild(d);
    }
    function who(d, m){
      var names = d.names || {};
      var tag = P.el('span', 'p-chat-tag', names[m.machine] || 'Qwen');
      return tag;
    }
    function msg(d, m){
      var you = m.who === 'you';
      var n = P.el('div', 'p-msg ' + (you ? 'you' : 'bot'));
      if(you){
        var bub = P.el('div', 'p-bubble');
        if(m.photo){ bub.appendChild(P.el('div', 'p-chat-photo', '📷 Photo')); }
        if(m.text){ bub.appendChild(document.createTextNode(m.text)); }
        n.appendChild(bub);
        if(m.think_harder){ var f = P.el('div', 'p-msg-foot'); f.appendChild(P.el('span', 'p-chat-tag', 'think harder')); n.appendChild(f); }
        return n;
      }
      thinking(n, m.think, false);
      if(m.text){ n.appendChild(P.el('div', 'p-msg-text qc-text', m.text)); }
      if(m.why){ n.appendChild(P.el('div', 'qc-stopped', m.why)); }
      if(m.note){ n.appendChild(P.el('div', 'p-muted', m.note)); }
      var foot = P.el('div', 'p-msg-foot');
      foot.appendChild(who(d, m));
      var bits = [];
      if(m.tok_s != null){ bits.push((Math.round(m.tok_s * 10) / 10) + ' tok/s'); }
      if(m.seconds != null){ bits.push(secs(m.seconds)); }
      if(m.skipped && m.skipped.length){ bits.push('after ' + m.skipped.map(function(k){ return SIDE[k] || k; }).join(' and ') + ' did not answer'); }
      if(bits.length){ foot.appendChild(P.el('span', 'p-msg-at', bits.join(' · '))); }
      if(m.text){
        var copy = P.el('button', 'qc2-copy', 'Copy');
        copy.type = 'button';
        copy.addEventListener('click', function(){
          var done = function(){ copy.textContent = 'Copied'; setTimeout(function(){ copy.textContent = 'Copy'; }, 1500); };
          if(navigator.clipboard){ navigator.clipboard.writeText(m.text).then(done, function(){}); }
        });
        foot.appendChild(copy);
      }
      n.appendChild(foot);
      return n;
    }
    function live(d, cur){
      var n = P.el('div', 'p-msg bot qc-live');
      var words = { starting: 'Starting…', thinking: 'Thinking…', writing: 'Writing…', working: 'Working (tools, browser)…' };
      thinking(n, cur.think, cur.state === 'thinking');
      if(cur.text){ n.appendChild(P.el('div', 'p-msg-text qc-text', cur.text)); }
      else {
        var t = P.el('div', 'p-chat-typing'); t.appendChild(P.el('i')); t.appendChild(P.el('i')); t.appendChild(P.el('i'));
        n.appendChild(t);
      }
      var foot = P.el('div', 'p-msg-foot');
      foot.appendChild(who(d, cur));
      var bits = [words[cur.state] || 'Working…'];
      if(cur.for_s > 1 && (cur.think || cur.text)){ bits.push('about ' + Math.round(((cur.think || '').length + (cur.text || '').length) / 4 / cur.for_s) + ' tok/s'); }
      if(cur.for_s != null){ bits.push(secs(cur.for_s)); }
      foot.appendChild(P.el('span', 'p-msg-at', bits.join(' · ')));
      n.appendChild(foot);
      return n;
    }
    function drawList(d){
      var cur = d.current;
      var sig = (d.active || '') + '|' + (d.messages || []).length + '|' + (cur ? cur.state + cur.machine + (cur.text || '').length + (cur.think || '').length + '|' + Math.floor(cur.for_s || 0) : '') +
        '|' + ((d.messages || []).length ? (d.messages[d.messages.length - 1].text || '').length : 0);
      if(sig === signature){ return; }
      signature = sig;
      var stick = near();
      var openThinks = [];
      list.querySelectorAll('details.qc-think').forEach(function(x, i){ if(x.open){ openThinks.push(i); } });
      list.textContent = '';
      var ms = d.messages || [];
      if(!ms.length && !cur){
        var e = P.el('div', 'p-chat-empty');
        e.appendChild(P.el('h3', '', 'Ask Hermes anything'));
        e.appendChild(P.el('p', 'p-muted', 'Hermes (with its tools and browser) answers first. If the desktop is off or in Windows, plain Qwen answers from the desktop, then the Mac, then Claude, with no tools, and the reply says so.'));
        list.appendChild(e);
      }
      ms.forEach(function(m){ list.appendChild(msg(d, m)); });
      if(cur){ list.appendChild(live(d, cur)); }
      list.querySelectorAll('details.qc-think').forEach(function(x, i){ if(openThinks.indexOf(i) >= 0){ x.open = true; } });
      if(stick){ toEnd(); }
      down.hidden = near();
    }

    /* ---- polling ---- */
    function poll(){
      clearTimeout(timer);
      if(dead){ return; }
      var q = '/panel/qchat' + (activeId ? '?id=' + encodeURIComponent(activeId) : '');
      P.ask(q).then(function(r){
        if(dead){ return; }
        if(r.status !== 200 || !r.body){ throw new Error('bad'); }
        var d = r.body;
        if(!activeId && d.current && d.active){ activeId = d.active; }
        last = d;
        stop.hidden = !answering();
        fresh.disabled = false;
        drawLights(d); drawHist(d); drawList(d); canSend();
        timer = setTimeout(poll, answering() ? 350 : 20000);
      }).catch(function(e){
        if(dead || e.message === 'signed out'){ return; }
        lights.textContent = '';
        lights.appendChild(P.el('span', 'qc2-light', 'The bot did not answer. Trying again.'));
        timer = setTimeout(poll, 5000);
      });
    }

    function newChat(){
      activeId = ''; signature = ''; closeHist();
      if(last){ last.messages = []; last.current = null; last.active = null; drawList(last); drawHist(last); }
      input.focus();
    }
    function send(){
      var text = input.value.trim();
      if((!text && !photo) || sending || answering()){ return; }
      if(photo && photo.size > mostPhoto){ P.say('That photo is over 15 MB.', true); return; }
      sending = true; canSend();
      var sent = photo;
      (photo ? readPhoto(photo) : Promise.resolve('')).then(function(data){
        var args = { text: text, think_harder: harder, id: activeId };
        if(data){ args.photo = data; P.say('Sending the photo…'); }
        return P.press('qchat_send', args, go);
      }).then(function(r){
        sending = false;
        if(r.status === 200 && r.body && r.body.started){
          activeId = r.body.id || activeId; input.value = ''; grow(); signature = '';
          if(photo === sent){ photo = null; pick.value = ''; showPhoto(); }
          if(last){ last.busy = true; }
          poll();
        } else if(r.status === 200 && r.body){
          P.say(r.body.why || 'Qwen could not take that.', true); poll();
        }
        canSend();
      }, function(e){
        sending = false; canSend();
        if(e && e.message === 'unreadable'){ P.say('That photo could not be read.', true); }
      });
    }

    add.addEventListener('click', function(){ pick.click(); });
    pick.addEventListener('change', function(){ photo = pick.files && pick.files[0] || null; showPhoto(); });
    input.addEventListener('paste', function(e){
      var items = Array.prototype.filter.call((e.clipboardData && e.clipboardData.files) || [], function(f){ return /^image\//.test(f.type); });
      if(items.length){ e.preventDefault(); photo = items[0]; showPhoto(); }
    });
    sw.addEventListener('click', function(){ harder = !harder; sw.setAttribute('aria-checked', harder ? 'true' : 'false'); });
    box.addEventListener('submit', function(e){ e.preventDefault(); send(); });
    input.addEventListener('input', function(){ grow(); canSend(); });
    input.addEventListener('keydown', function(e){
      /* Enter sends on a desk; on a phone it is a new line (the send button sends) */
      if(e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(min-width:700px)').matches){ e.preventDefault(); send(); }
    });
    stop.addEventListener('click', function(){ P.press('qchat_stop', {}, stop).then(function(){ poll(); }, function(){}); });
    fresh.addEventListener('click', newChat);
    histBtn.addEventListener('click', function(){ document.body.classList.toggle('qc-hist-open'); });
    scrim.addEventListener('click', closeHist);
    list.addEventListener('scroll', function(){ down.hidden = near(); });
    down.addEventListener('click', function(){ list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' }); });

    /* the keyboard: iOS keeps the page the same size and slides the keyboard over it, so the app is sized to the
       visual viewport and the page is held at the top; the bottom tabs hide while the keyboard is up */
    /* "keyed" can't rely on innerHeight alone: a home-screen app on newer iOS shrinks the layout viewport with the
       keyboard too, so innerHeight - visualViewport.height stays near 0 and the tabs used to float above the keys.
       So the keyboard counts as up when a text box in the chat has focus on a touch screen, or when the visible
       height drops well below the tallest height seen with nothing focused. */
    var vv = window.visualViewport;
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var tall = 0;
    function typing(){
      var a = document.activeElement;
      return !!a && root.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'checkbox'));
    }
    function fit(){
      if(dead){ return; }
      var h = vv ? vv.height : window.innerHeight;
      var focused = touch && typing();
      if(!focused){ tall = Math.max(tall, h, window.innerHeight); }
      var keyed = focused || (tall - h > 120);
      document.documentElement.style.setProperty('--qc-vh', Math.round(h) + 'px');
      document.documentElement.style.setProperty('--qc-top', Math.round(vv ? vv.offsetTop : 0) + 'px');
      document.body.classList.toggle('qc-keyed', keyed);
      if(window.scrollY){ window.scrollTo(0, 0); }
      if(keyed && near()){ toEnd(); }
    }
    function fitSoon(){ setTimeout(fit, 60); setTimeout(fit, 350); }
    if(vv){ vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
    root.addEventListener('focusin', fitSoon);
    root.addEventListener('focusout', fitSoon);
    window.addEventListener('orientationchange', function(){ tall = 0; setTimeout(fit, 250); });
    window.addEventListener('resize', fit);
    fit();

    /* leaving: the page notices its view is gone (the panel redraws #view without telling sections) */
    var gone = new MutationObserver(function(){
      if(document.body.contains(root)){ return; }
      dead = true; clearTimeout(timer); gone.disconnect(); lock(false);
      if(vv){ vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
      window.removeEventListener('resize', fit);
      document.body.classList.remove('qc-hist-open');
    });
    gone.observe(document.getElementById('view'), { childList: true });

    canSend();
    poll();
  }

  P.section({ id: 'qchat', render: render });
})();
