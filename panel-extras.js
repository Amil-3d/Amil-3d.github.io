/* The panel's extras: the chat box, the trading card and long jobs. The Today, Inbox and Settings
   views in panel-daily.js show them. Like the rest of the panel this file holds no data, and
   nothing from the bot is ever put on the page as HTML: a reply's tables, lists and links are built
   piece by piece as text, and a link is only made for an https address. Styles come from panel.css. */
(function(){
  var P = window.Panel, el = P.el;

  /* ---------- text with tables, lists and links, built safely ---------- */
  var INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s<>()]+)/g;
  function link(text, href){
    var a = el('a', 'p-a', text);
    if(/^https:\/\/[^\s]+$/.test(href)){ a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }
  function inline(parent, text){
    String(text).split(INLINE).forEach(function(part){
      if(!part){ return; }
      var m;
      if(/^\*\*[^*]+\*\*$/.test(part)){ parent.appendChild(el('strong', '', part.slice(2, -2))); }
      else if(/^`[^`]+`$/.test(part)){ parent.appendChild(el('code', 'p-code', part.slice(1, -1))); }
      else if((m = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part))){ parent.appendChild(link(m[1], m[2])); }
      else if(/^https:\/\//.test(part)){
        var end = /[.,;:!?]+$/.exec(part), href = end ? part.slice(0, -end[0].length) : part;
        parent.appendChild(link(href, href));
        if(end){ parent.appendChild(document.createTextNode(end[0])); }
      }
      else { parent.appendChild(document.createTextNode(part)); }
    });
    return parent;
  }
  function cells(row){ return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function(c){ return c.trim(); }); }
  function table(rows){
    var wrap = el('div', 'p-table-wrap'), t = el('table', 'p-table'), head = true;
    rows.forEach(function(row){
      if(/^[\s|:\-]+$/.test(row)){ return; }
      var tr = el('tr');
      cells(row).forEach(function(c){ tr.appendChild(inline(el(head ? 'th' : 'td'), c)); });
      t.appendChild(tr);
      head = false;
    });
    wrap.appendChild(t);
    return wrap;
  }
  var BULLET = /^\s*[-•*]\s+/;
  /* headings: true for a report, where a short line after a gap is a section title */
  function rich(text, headings){
    var box = el('div', 'p-rich'), lines = String(text || '').split('\n'), i = 0;
    while(i < lines.length){
      var line = lines[i];
      if(line.trim() === ''){ i++; continue; }
      if(/^\s*\|.*\|\s*$/.test(line)){
        var rows = [];
        while(i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])){ rows.push(lines[i]); i++; }
        box.appendChild(table(rows));
        continue;
      }
      if(BULLET.test(line)){
        var ul = el('ul', 'p-list');
        while(i < lines.length && BULLET.test(lines[i])){ ul.appendChild(inline(el('li'), lines[i].replace(BULLET, ''))); i++; }
        box.appendChild(ul);
        continue;
      }
      var gapBefore = i === 0 || lines[i - 1].trim() === '';
      if(/^#{1,4}\s+/.test(line) || (headings && gapBefore && line.trim().length <= 40 && i + 1 < lines.length && lines[i + 1].trim() !== '')){
        box.appendChild(inline(el('h3', 'p-rich-h'), line.replace(/^#{1,4}\s+/, '')));
        i++;
        continue;
      }
      var p = el('p');
      while(i < lines.length && lines[i].trim() !== '' && !BULLET.test(lines[i]) && !/^\s*\|.*\|\s*$/.test(lines[i])){
        if(p.childNodes.length){ p.appendChild(el('br')); }
        inline(p, lines[i]);
        i++;
      }
      box.appendChild(p);
    }
    return box;
  }

  /* ---------- Chat ---------- */
  /* Claude or Local (Amil, Dec 17). Claude is the default each time the chat opens: the same as texting me. Local is
     the small model on his Mac, through the bot (his devices never reach the Mac): no tools, nothing sent or changed,
     and a yes typed for Local is not a yes. Local is only offered while the bot runs at home. One photo per message
     (homework pictures); it is read as a file and sent to the bot as text, never shown here as a picture, so the
     page's rules on images stay as they are. */
  function readPhoto(f){
    return new Promise(function(done, fail){
      var reader = new FileReader();
      reader.onload = function(){ done(String(reader.result).replace(/^data:[^,]*,/, '')); };
      reader.onerror = function(){ fail(new Error('unreadable')); };
      reader.readAsDataURL(f);
    });
  }
  function chat(body, alive){
    var timer = null, list = null, typing = null, input = null, go = null, shown = -1;
    var model = 'claude', photo = null, most = 15 * 1024 * 1024, seg = null, chip = null, pick = null, segNote = null;
    function draw(messages, busy){
      if(messages.length !== shown){
        list.textContent = '';
        if(!messages.length){ list.appendChild(el('p', 'p-empty', 'Nothing yet. Ask me anything you would text me.')); }
        messages.forEach(function(m){
          var row = el('div', 'p-msg ' + (m.who === 'you' ? 'you' : 'bot'));
          var bubble = el('div', 'p-bubble');
          if(m.photo){ bubble.appendChild(el('div', 'p-chat-photo', '📷 Photo')); }
          if(m.who === 'you'){ if(m.text){ bubble.appendChild(document.createTextNode(m.text)); } }
          else { bubble.appendChild(rich(m.text, false)); }
          row.appendChild(bubble);
          row.appendChild(el('div', 'p-msg-at', (m.model === 'local' ? 'Local · ' : '') + P.when(m.at)));
          list.appendChild(row);
        });
        shown = messages.length;
        list.scrollTop = list.scrollHeight;
      }
      typing.textContent = model === 'local' ? 'Thinking on the Mac…' : 'Thinking…';
      typing.hidden = !busy;
      go.disabled = !!busy;
      clearTimeout(timer);
      if(busy){ timer = setTimeout(look, 2500); }
    }
    function setModel(m){
      model = m;
      Array.prototype.forEach.call(seg.children, function(x){ x.setAttribute('aria-pressed', x.dataset.model === m ? 'true' : 'false'); });
      segNote.textContent = m === 'local'
        ? 'Local: the small model on your Mac. Free, private, no tools: it can\'t text, send, look things up or change anything, and a yes here is not a yes.'
        : 'Claude: the same as texting me. A yes here counts, and jobs still report back by text.';
      input.placeholder = m === 'local' ? 'Message the Mac' : 'Message';
    }
    function showPhoto(){
      chip.textContent = '';
      chip.hidden = !photo;
      if(!photo){ return; }
      chip.appendChild(el('span', '', '📷 ' + (photo.name || 'Photo')));
      var x = el('button', 'p-btn quiet p-chat-x', 'Remove');
      x.type = 'button';
      x.setAttribute('aria-label', 'Remove the photo');
      x.addEventListener('click', function(){ photo = null; pick.value = ''; showPhoto(); });
      chip.appendChild(x);
    }
    function look(){
      if(!alive()){ return; }
      P.ask('/panel/chat').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200){ P.say('The chat could not be read just now.', true); return; }
        if(r.body.most_photo){ most = r.body.most_photo; }
        seg.hidden = !r.body.local;
        if(!r.body.local && model === 'local'){ setModel('claude'); }
        draw(r.body.messages, r.body.busy);
      }).catch(function(e){ if(e.message !== 'signed out' && alive()){ timer = setTimeout(look, 6000); } });
    }
    function send(){
      var text = input.value.trim();
      if((!text && !photo) || go.disabled){ return; }
      if(photo && photo.size > most){ P.say('That photo is over 15 MB.', true); return; }
      go.disabled = true;
      var ready = photo ? readPhoto(photo) : Promise.resolve('');
      ready.then(function(data){
        var args = { text: text, model: model };
        if(data){ args.photo = data; }
        if(data){ P.say('Sending the photo…'); }
        return P.press('chat_send', args, go);
      }).then(function(r){
        if(r.status !== 200){ return; }
        if(r.body.started === false){ P.say(r.body.why || 'That did not send.', true); return; }
        P.say('');
        input.value = '';
        photo = null; pick.value = ''; showPhoto();
        draw(r.body.messages, true);
      }).catch(function(e){
        go.disabled = false;
        if(e && e.message === 'unreadable'){ P.say('That photo could not be read.', true); }
      });
    }
    body.textContent = '';
    var c = P.card(body, 'Chat');
    seg = el('div', 'p-seg p-chat-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Who answers');
    seg.hidden = true;
    [['claude', 'Claude'], ['local', 'Local (Mac)']].forEach(function(o){
      var b = P.button(seg, o[1], 'p-seg-btn', function(){ setModel(o[0]); input.focus(); });
      b.dataset.model = o[0];
    });
    c.appendChild(seg);
    segNote = el('p', 'p-note');
    c.appendChild(segNote);
    list = el('div', 'p-chat');
    list.setAttribute('aria-live', 'polite');
    c.appendChild(list);
    typing = el('p', 'p-empty p-typing', 'Thinking…');
    typing.hidden = true;
    c.appendChild(typing);
    chip = el('div', 'p-chat-chip');
    chip.hidden = true;
    c.appendChild(chip);
    var form = el('form', 'p-chat-form');
    pick = el('input', 'p-drop-input');
    pick.type = 'file';
    pick.accept = 'image/*';
    pick.setAttribute('aria-hidden', 'true');
    pick.tabIndex = -1;
    pick.addEventListener('change', function(){ photo = pick.files && pick.files[0] || null; showPhoto(); });
    var add = el('button', 'p-btn quiet p-chat-add', 'Photo');
    add.type = 'button';
    add.setAttribute('aria-label', 'Add a photo');
    add.addEventListener('click', function(){ pick.click(); });
    input = el('textarea', 'p-input p-chat-input');
    input.rows = 2;
    input.setAttribute('aria-label', 'Message to the Assistant');
    go = el('button', 'p-btn main', 'Send');
    go.type = 'submit';
    form.appendChild(add);
    form.appendChild(input);
    form.appendChild(go);
    form.appendChild(pick);
    form.addEventListener('submit', function(e){ e.preventDefault(); send(); });
    input.addEventListener('keydown', function(e){ if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); send(); } });
    input.addEventListener('paste', function(e){
      var items = (e.clipboardData && e.clipboardData.files) || [];
      if(items.length && /^image\//.test(items[0].type)){ e.preventDefault(); photo = items[0]; showPhoto(); }
    });
    c.appendChild(form);
    setModel('claude');
    var a = el('div', 'p-actions'), armed = 0;
    var clear = P.button(a, 'Clear the chat', 'quiet p-link', function(b){
      if(Date.now() - armed > 4000){ armed = Date.now(); clear.textContent = 'Tap again to clear'; setTimeout(function(){ clear.textContent = 'Clear the chat'; }, 4100); return; }
      armed = 0;
      P.press('chat_clear', {}, b).then(function(r){
        if(r.status === 200 && r.body.ok){ shown = -1; draw([], false); P.say('Cleared.'); }
        else if(r.status === 200){ P.say(r.body.why || 'Not cleared.', true); }
      }).catch(function(){});
    });
    c.appendChild(a);
    look();
  }

  /* ---------- Trading card: only drawn when the bot says there is a summary ---------- */
  function trading(parent){
    P.ask('/panel/trading').then(function(r){
      if(r.status !== 200 || !r.body.show || !parent.isConnected){ return; }
      var c = P.card(parent, 'Trading');
      c.appendChild(rich(r.body.text.replace(/^(Trading check|Weekly trading review)[^\n]*\n?/, ''), false));
      c.appendChild(el('p', 'p-row-meta p-after', (r.body.kind === 'weekly' ? 'Weekly review' : r.body.kind === 'daily' ? 'Daily review' : 'Summary') +
        (r.body.at ? ', ' + P.when(r.body.at) : '') + '. From the trading bot\'s own log. I can\'t see or touch Robinhood.'));
    }).catch(function(){});
  }

  /* ---------- Long jobs in the Claude app ---------- */
  var STATUS = { asked: ['Working', ''], late: ['Late', 'bad'], done: ['Back', 'ok'] };
  function answerText(text){   /* the task writes Markdown: headings become plain lines, code fences go */
    return String(text || '').replace(/^```.*$/gm, '').replace(/^#{1,6}\s+/gm, '');
  }
  function jobs(body, alive, open){
    P.ask('/panel/jobs').then(function(r){
      if(!alive()){ return; }
      body.textContent = '';
      if(r.status !== 200){ body.appendChild(el('p', 'p-empty', 'That could not be read just now. Try again in a minute.')); return; }
      var j = r.body, c = P.card(body, 'Long jobs');
      if(!j.on || !j.ready){
        c.appendChild(el('p', 'p-empty', j.on ? 'Not connected.' : (j.why || 'Off.')));
        if(!(j.jobs || []).length){ return; }
      } else if(j.paused){
        c.appendChild(el('p', 'p-note', 'Web and writing jobs that run in the Claude app on your subscription. I text you when one is back.'));
        c.appendChild(el('p', 'p-note', 'Everything is paused, so no job is sent until you turn it back on.'));
      } else {
        c.appendChild(el('p', 'p-note', 'Web and writing jobs that run in the Claude app on your subscription. I text you when one is back.'));
        var input = el('textarea', 'p-input p-area');
        input.rows = 4;
        input.placeholder = 'What should it do? Say everything it needs to know.';
        input.setAttribute('aria-label', 'The job');
        c.appendChild(input);
        var a = el('div', 'p-actions');
        P.button(a, 'Send to the Claude app', 'main', function(b){
          var text = input.value.trim();
          if(!text){ P.say('Say what the job is first.', true); return; }
          P.press('job_send', { job: text }, b).then(function(r){
            if(r.status !== 200){ return; }
            if(r.body.ok === false){ P.say(r.body.why || 'Not sent.', true); return; }
            P.say('Sent as ' + r.body.id + '. I\'ll text you when it\'s back.');
            jobs(body, alive);
          }).catch(function(){});
        });
        c.appendChild(a);
        c.appendChild(el('p', 'p-row-meta', j.today + ' of ' + j.most + ' sent today.'));
      }
      if(j.problem){ c.appendChild(el('p', 'p-note', 'The last check for answers failed (' + j.problem + '). It tries again in 5 minutes.')); }
      var list = P.card(body, 'Sent');
      if(!(j.jobs || []).length){ list.appendChild(el('p', 'p-empty', 'No long job yet.')); return; }
      var ul = P.rows(list);
      j.jobs.forEach(function(job){
        var li = P.row(ul, job.title, P.when(job.at), null, job.status === 'done' ? 'Back ' + P.when(job.done_at) : null);
        var s = STATUS[job.status] || [job.status, ''];
        P.pill(li.querySelector('.p-row-top'), s[0], s[1]);
        if(job.status === 'done'){
          var show = el('div', 'p-actions');
          P.button(show, open === job.id ? 'Hide the answer' : 'Read the answer', 'quiet', function(){ jobs(body, alive, open === job.id ? '' : job.id); });
          li.appendChild(show);
        }
        if(open === job.id){ answer(li, job.id); }
      });
    }).catch(function(e){
      if(e.message !== 'signed out' && alive()){ body.textContent = ''; body.appendChild(el('p', 'p-empty', 'The bot did not answer. Try again in a minute.')); }
    });
  }
  function answer(parent, id){
    var box = el('div', 'p-answer');
    box.appendChild(el('p', 'p-empty', 'Loading…'));
    parent.appendChild(box);
    P.ask('/panel/jobs?id=' + encodeURIComponent(id)).then(function(r){
      box.textContent = '';
      if(r.status !== 200){ box.appendChild(el('p', 'p-empty', 'That answer could not be read just now.')); return; }
      box.appendChild(el('p', 'p-row-meta', 'You asked: ' + r.body.job));
      box.appendChild(rich(answerText(r.body.text), true));
    }).catch(function(){});
  }

  window.PanelExtras = { chat: chat, trading: trading, jobs: jobs, rich: rich };
})();
