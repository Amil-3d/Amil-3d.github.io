/* The Misc section: drop a file here and the Assistant keeps it, with a short note if you want one.
   Documents also go to the "Assistant Misc" folder in Google Drive by themselves; photos and the rest stay
   here until you send them. The Assistant can find and read these later when you text about one.
   Like the rest of the panel it holds no data: the list is read from the bot (/panel/misc), every change is a
   press of a misc button, so it lands in the log, and every name and note is put on the page as text. */
(function(){
  var P = window.Panel, el = P.el;
  var CHOICES = [['auto', 'Assistant decides'], ['no', 'Keep here only'], ['yes', 'Also put in Drive']];
  var st = null;

  function alive(mine){ return st === mine && document.body.contains(mine.root); }
  function told(r, good){
    if(r.status !== 200){ return false; }
    if(r.body.ok === false){ P.say(r.body.why || 'That did not work.', true); return false; }
    if(good){ P.say(good); }
    return true;
  }
  function twice(parent, text, again, kind, onSure){
    var armed = 0;
    var b = P.button(parent, text, kind, function(){
      if(Date.now() - armed < 4000){ armed = 0; b.textContent = text; onSure(b); return; }
      armed = Date.now();
      b.textContent = again;
      setTimeout(function(){ if(armed && Date.now() - armed >= 4000){ armed = 0; b.textContent = text; } }, 4100);
    });
    return b;
  }
  function sizeText(n){ return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  /* ---------- reading ---------- */
  function load(s){
    return P.ask('/panel/misc').then(function(r){
      if(!alive(s)){ return; }
      if(r.status !== 200){ P.say('Misc could not be read just now.', true); return; }
      s.data = r.body;
      draw(s);
      /* a file on its way to Drive: look again in a few seconds */
      if((r.body.files || []).some(function(f){ return f.drive.state === 'sending'; })){
        clearTimeout(s.timer);
        s.timer = setTimeout(function(){ if(alive(s)){ load(s); } }, 4000);
      }
    }).catch(function(e){ if(e.message !== 'signed out' && alive(s)){ P.say('The bot did not answer. Try again in a minute.', true); } });
  }

  /* ---------- the drop box ---------- */
  function dropCard(s){
    var d = s.data, c = P.card(s.root, 'Drop a file');
    c.appendChild(el('p', 'p-note', 'The Assistant keeps it so it can find it later when you text about it. ' +
      'Documents (PDFs, Word, Excel, slides, text) also go to the "' + d.drive_folder + '" folder in your Drive; ' +
      'photos and the rest stay here unless you say. Up to ' + d.max_text + ' a file.'));
    var zone = el('div', 'p-drop' + (s.staged.length ? ' has-files' : ''));
    zone.tabIndex = 0;
    zone.setAttribute('role', 'button');
    zone.setAttribute('aria-label', 'Drop files here, or press to pick files');
    zone.appendChild(el('strong', '', s.staged.length ? s.staged.length + (s.staged.length === 1 ? ' file ready' : ' files ready') : 'Drop files here'));
    zone.appendChild(el('span', 'p-row-meta', s.staged.length ? s.staged.map(function(f){ return f.name; }).join(', ') : 'or tap to pick them'));
    var input = el('input', 'p-drop-input');
    input.type = 'file';
    input.multiple = true;
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    function stage(list){
      Array.prototype.forEach.call(list || [], function(f){ s.staged.push(f); });
      draw(s);
    }
    input.addEventListener('change', function(){ stage(input.files); });
    zone.addEventListener('click', function(){ input.click(); });
    zone.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); input.click(); } });
    zone.addEventListener('dragover', function(e){ e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', function(){ zone.classList.remove('over'); });
    zone.addEventListener('drop', function(e){ e.preventDefault(); zone.classList.remove('over'); stage(e.dataTransfer && e.dataTransfer.files); });
    c.appendChild(zone);
    c.appendChild(input);

    var box = el('div', 'p-edit p-add-box');
    box.appendChild(el('label', 'p-label', 'Note (optional)'));
    var note = el('input', 'p-input');
    note.type = 'text';
    note.maxLength = 300;
    note.placeholder = 'What it is, so the Assistant knows';
    note.value = s.note;
    note.addEventListener('input', function(){ s.note = note.value; });
    box.appendChild(note);
    box.appendChild(el('label', 'p-label', 'Google Drive'));
    var seg = el('div', 'p-seg');
    seg.setAttribute('role', 'tablist');
    CHOICES.forEach(function(ch){
      var b = P.button(seg, ch[1], 'p-seg-btn', function(){
        s.choice = ch[0];
        Array.prototype.forEach.call(seg.children, function(x){ x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      });
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', ch[0] === s.choice ? 'true' : 'false');
    });
    box.appendChild(seg);
    if(!d.drive_on){ box.appendChild(el('p', 'p-row-meta', 'Google is not connected, so files stay here for now.')); }
    else if(d.paused){ box.appendChild(el('p', 'p-row-meta', 'Everything is paused, so nothing goes to Drive by itself right now.')); }
    var a = el('div', 'p-actions');
    P.button(a, s.staged.length > 1 ? 'Save ' + s.staged.length + ' files' : 'Save', 'main', function(b){ send(s, b); });
    if(s.staged.length){ P.button(a, 'Clear', 'quiet', function(){ s.staged = []; draw(s); }); }
    box.appendChild(a);
    c.appendChild(box);
  }

  function readFile(f){
    return new Promise(function(done, fail){
      var reader = new FileReader();
      reader.onload = function(){ done(String(reader.result).replace(/^data:[^,]*,/, '')); };
      reader.onerror = function(){ fail(new Error('unreadable')); };
      reader.readAsDataURL(f);
    });
  }
  function send(s, btn){
    var files = s.staged.slice(), max = s.data.max_bytes, saved = 0, problems = [];
    if(!files.length){ P.say('Drop or pick a file first.', true); return; }
    btn.disabled = true;
    var chain = Promise.resolve();
    files.forEach(function(f){
      chain = chain.then(function(){
        if(f.size > max){ problems.push(f.name + ' is over ' + s.data.max_text); return; }
        P.say('Saving ' + f.name + '…');
        return readFile(f).then(function(data){
          return P.press('misc_add', { name: f.name, type: f.type || '', data: data, note: s.note, drive: s.choice });
        }).then(function(r){
          if(r.status === 200 && r.body.ok){ saved++; s.staged = s.staged.filter(function(x){ return x !== f; }); }
          else { problems.push(f.name + ': ' + ((r.body && (r.body.why || r.body.error)) || 'not saved')); }
        }).catch(function(e){ if(e.message !== 'signed out'){ problems.push(f.name + ' could not be sent'); } });
      });
    });
    chain.then(function(){
      btn.disabled = false;
      if(!alive(s)){ return; }
      if(!problems.length){ s.note = ''; }
      P.say((saved ? 'Saved ' + saved + (saved === 1 ? ' file.' : ' files.') : '') + (problems.length ? ' ' + problems.join('. ') + '.' : ''), problems.length > 0);
      load(s);
    });
  }

  /* ---------- the list ---------- */
  function download(f, b){
    b.disabled = true;
    P.ask('/panel/misc/file?id=' + encodeURIComponent(f.id)).then(function(r){
      b.disabled = false;
      if(r.status !== 200){ P.say('That file could not be fetched.', true); return; }
      var raw = atob(r.body.data), bytes = new Uint8Array(raw.length);
      for(var i = 0; i < raw.length; i++){ bytes[i] = raw.charCodeAt(i); }
      var url = URL.createObjectURL(new Blob([bytes], { type: r.body.type }));
      var link = el('a');
      link.href = url;
      link.download = r.body.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 10000);
    }).catch(function(){ b.disabled = false; });
  }
  function fileRow(s, list, f){
    var li = P.row(list, f.name, f.size_text + ' · ' + P.when(f.added), f.note || '', f.decided || '');
    var top = el('div', 'p-misc-tags');   /* the pills get their own line, so a long name keeps its width on a phone */
    li.insertBefore(top, li.children[1] || null);
    var dr = f.drive || {};
    if(dr.state === 'sent'){
      var go = el('a', 'p-pill ok', 'In Drive');
      go.href = dr.link;
      go.target = '_blank';
      go.rel = 'noopener noreferrer';
      top.appendChild(go);
    } else if(dr.state === 'sending'){ P.pill(top, 'Sending to Drive', ''); }
    else if(dr.state === 'failed'){ P.pill(top, 'Drive refused', 'bad'); li.appendChild(el('div', 'p-row-meta', 'Drive said: ' + dr.why)); }
    else { P.pill(top, 'Kept here', ''); }
    if(f.from === 'text'){ P.pill(top, 'from a text', ''); }

    var a = el('div', 'p-actions');
    P.button(a, 'Download', 'quiet p-link', function(b){ download(f, b); });
    if(dr.state !== 'sent' && dr.state !== 'sending' && s.data.drive_on){
      P.button(a, dr.state === 'failed' ? 'Try Drive again' : 'Send to Drive', 'quiet p-link', function(b){
        P.press('misc_drive', { id: f.id }, b).then(function(r){ if(told(r, 'In your Drive now.')){ load(s); } }).catch(function(){});
      });
    }
    P.button(a, 'Edit note', 'quiet p-link', function(){
      a.hidden = true;
      var box = el('div', 'p-edit');
      var input = el('input', 'p-input');
      input.type = 'text';
      input.maxLength = 300;
      input.value = f.note || '';
      box.appendChild(input);
      var ba = el('div', 'p-actions');
      P.button(ba, 'Save note', 'main', function(b){
        P.press('misc_note', { id: f.id, note: input.value }, b).then(function(r){ if(told(r, 'Note saved.')){ load(s); } }).catch(function(){});
      });
      P.button(ba, 'Cancel', 'quiet', function(){ box.remove(); a.hidden = false; });
      box.appendChild(ba);
      li.appendChild(box);
      input.focus();
    });
    twice(a, 'Delete', 'Tap again to delete', 'quiet p-link p-danger-link', function(b){
      P.press('misc_delete', { id: f.id }, b).then(function(r){
        if(told(r, r.body.kept_in_drive ? 'Deleted here. The copy in your Drive stays.' : 'Deleted.')){ load(s); }
      }).catch(function(){});
    });
    li.appendChild(a);
  }

  function draw(s){
    s.root.textContent = '';
    var d = s.data;
    if(!d.on){
      var off = P.card(s.root, 'Misc');
      off.appendChild(el('p', 'p-empty', 'Misc needs the data repo. Connect it under System first.'));
      return;
    }
    dropCard(s);
    var c = P.card(s.root, 'Your files');
    if(!d.files.length){ c.appendChild(el('p', 'p-empty', 'Nothing here yet. Drop a file above, or text the Assistant a file and say "save this".')); return; }
    c.appendChild(el('p', 'p-row-meta', d.files.length + (d.files.length === 1 ? ' file, ' : ' files, ') + d.used_text + ' of ' + d.max_total_text + ' used.'));
    var list = P.rows(c);
    list.classList.add('p-misc-list');
    d.files.forEach(function(f){ fileRow(s, list, f); });
  }

  Panel.section({ id: 'misc', title: 'Misc', after: 'ideas', render: function(root){
    if(st){ clearTimeout(st.timer); }
    st = { root: root, data: null, staged: [], note: '', choice: 'auto', timer: null };
    root.appendChild(el('p', 'p-empty', 'Loading…'));
    load(st);
  }});

  /* A file dropped anywhere on the page while Misc is open is staged, not opened by the browser */
  window.addEventListener('dragover', function(e){ if(st && alive(st)){ e.preventDefault(); } });
  window.addEventListener('drop', function(e){
    if(!st || !alive(st) || !st.data || !st.data.on){ return; }
    e.preventDefault();
    if(e.target.closest && e.target.closest('.p-drop')){ return; }   /* the box handles its own */
    Array.prototype.forEach.call((e.dataTransfer && e.dataTransfer.files) || [], function(f){ st.staged.push(f); });
    draw(st);
  });
})();
