/* The closet (Dec 25): his clothes from photos, in two closets (everything, and only what is at Virginia Tech), five
   ready-made outfits, and what goes with a piece he picks. The same views for the phone app (phone.js, page "closet")
   and the panel (panel-closet.js), loaded by PanelCache.need('closet') when first opened.
     Closet.mount(root, io)   the closet: Outfits (with a box for a vibe in plain words), Clothes, Saved
     Closet.piece(root, io)   one piece: what goes with it, and outfits around it (Closet.pick(id) says which)
     io: ask, press, say(text, bad), alive(), btn and chip (the page's class names), sheet(build) or none,
         open(id) opens a piece, back() leaves it, twice(parent, text, again, cls, onSure)
   - The bot's side is closet.py: it reads each photo, cuts the background out and makes the outfits.
   - Pictures come as base64 and are drawn on canvases (the page's rules allow no other pictures), only the ones in
     view. Nothing is kept on the device. Everything from the bot goes on the page as text, never as HTML. */
window.Closet = (function(){
  'use strict';
  var GROUPS = [['top', 'Tops'], ['layer', 'Layers'], ['bottom', 'Bottoms'], ['full', 'One piece'], ['shoes', 'Shoes'], ['extra', 'Extras'], ['other', 'Other']];
  var FEELS = [['cold', 'Cold'], ['cool', 'Cool'], ['warm', 'Warm'], ['hot', 'Hot']];
  var DRESS = [[1, 'Casual'], [2, 'Smart'], [3, 'Dressy']], WARM = [[1, 'Light'], [2, 'Medium'], [3, 'Warm']];
  var NEXT = ['Less formal', 'More dressed up', 'Warmer', 'Other shoes', 'More color'];
  var NEED = { top: 'a top', bottom: 'something for your legs' };
  var EDGE = 1600, QUALITY = 0.86, LOOK_AGAIN = 4000, FIND_AGAIN = 12000;
  /* where he is in the closet, for as long as the app is open; which closet is also kept on the device */
  var S = { book: null, closet: kept() || 'all', view: 'outfits', group: '', sort: 'new', feel: 'auto', dress: 1, turn: 0, picking: null, together: [],
            talk: [], talks: {}, typed: '', asking: false,
            later: {}, telling: '' };   /* later: questions about a piece he skipped for now. telling: the answer he is typing. talk: the vibes he typed and what came back, {text, say, outfits} */
  /* photos on their way: they go on while he looks at something else in the app */
  var Q = { files: [], sent: 0, total: 0, bad: [], busy: false, io: null };
  var redraw = null;   /* draws the open closet again when a photo has gone */

  function kept(value){
    try{ if(value){ localStorage.setItem('closet', value); } return localStorage.getItem('closet'); }catch(e){ return null; }
  }
  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }
  function count(n, one, many){ return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function days(iso){ return Math.round((Date.parse(today()) - Date.parse(iso)) / 86400000); }
  function ago(iso){
    var n = days(iso);
    return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? n + ' days ago' : n < 60 ? Math.round(n / 7) + ' weeks ago' : Math.round(n / 30) + ' months ago';
  }
  /* in a list of what he wore: past two weeks the date says more than "3 months ago" */
  function dated(iso){
    if(days(iso) < 14){ return cap(ago(iso)); }
    var d = new Date(iso + 'T12:00:00'), opts = { month: 'short', day: 'numeric' };
    if(d.getFullYear() !== new Date().getFullYear()){ opts.year = 'numeric'; }
    return d.toLocaleDateString('en-US', opts);
  }
  function wears(it){ return it.worn ? 'Worn ' + (it.worn === 1 ? 'once' : it.worn + ' times') + ', ' + ago(it.last) : 'Not worn yet'; }
  /* the other closet: what he asked in this one waits here until he comes back */
  function swap(id){
    if(id === S.closet){ return false; }
    S.talks[S.closet] = S.talk;
    S.closet = kept(id); S.talk = S.talks[id] || [];
    return true;
  }
  function item(id){ return S.book.items.filter(function(i){ return i.id === id; })[0]; }
  function mine(){ return S.book.items.filter(function(i){ return S.closet !== 'vt' || i.vt; }); }
  function same(a, b){ return a.length === b.length && a.every(function(x){ return b.indexOf(x) >= 0; }); }
  function cap(t){ return t.charAt(0).toUpperCase() + t.slice(1); }

  function btn(io, parent, text, cls, onTap){
    var b = el('button', io.btn + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    b.addEventListener('click', function(){ onTap(b); });
    parent.appendChild(b);
    return b;
  }
  /* A row of choices; the one that is on is filled */
  function choices(io, parent, list, on, onPick, label){
    var row = add(parent, el('div', 'cl-chips')).lastChild;
    row.setAttribute('role', 'group');
    if(label){ row.setAttribute('aria-label', label); }
    list.forEach(function(x){
      var b = btn(io, row, x[1], io.chip, function(){
        Array.prototype.forEach.call(row.children, function(c){ if(c.type === 'button'){ c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); } });
        onPick(x[0]);
      });
      b.setAttribute('aria-pressed', x[0] === on ? 'true' : 'false');
    });
    return row;
  }

  /* ---------- pictures ---------- */
  var blobs = {}, order = [], asking = {}, timer = null, watcher = null;
  function keep(key, blob){
    blobs[key] = blob; order.push(key);
    if(order.length > 600){ delete blobs[order.shift()]; }
  }
  /* the small ones are asked for together, up to 24 at a time */
  function flush(io){
    timer = null;
    ['', 'big'].forEach(function(size){
      var keys = Object.keys(asking).filter(function(k){ return !asking[k].out && asking[k].size === size; });
      for(var n = 0; n < keys.length; n += 24){ fetchSome(io, size, keys.slice(n, n + 24)); }
    });
  }
  function fetchSome(io, size, keys){
    keys.forEach(function(k){ asking[k].out = true; });
    io.ask('/panel/closet/pics?ids=' + keys.map(function(k){ return asking[k].id; }).join(',') + (size ? '&big=1' : '')).then(function(r){
      keys.forEach(function(k){
        var a = asking[k], raw = r.status === 200 && r.body.pics[a.id];
        delete asking[k];
        if(!raw){ return; }
        var text = atob(raw), bytes = new Uint8Array(text.length);
        for(var i = 0; i < text.length; i++){ bytes[i] = text.charCodeAt(i); }
        keep(k, new Blob([bytes], { type: 'image/webp' }));
        a.wait.forEach(function(done){ done(blobs[k]); });
      });
    }).catch(function(){ keys.forEach(function(k){ delete asking[k]; }); });
  }
  function blobOf(io, it, big, done){
    var k = it.id + ':' + it.pic + (big ? ':big' : '');
    if(blobs[k]){ done(blobs[k]); return; }
    if(!asking[k]){ asking[k] = { id: it.id, size: big ? 'big' : '', wait: [], out: false }; }
    asking[k].wait.push(done);
    if(!timer){ timer = setTimeout(function(){ flush(io); }, 15); }
  }
  function show(c){
    if(c.width > 1){ return; }
    blobOf(c.io, c.it, c.big, function(blob){
      createImageBitmap(blob).then(function(img){
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        if(img.close){ img.close(); }
        c.classList.add('in');
      }).catch(function(){});
    });
  }
  /* A canvas out of view gives its memory back: a phone stops drawing when a big closet keeps them all */
  function picture(io, it, big){
    var c = el('canvas', 'cl-pic');
    c.width = c.height = 1; c.io = io; c.it = it; c.big = big;
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', it.name);
    if(!window.IntersectionObserver){ show(c); return c; }
    watcher = watcher || new IntersectionObserver(function(seen){
      seen.forEach(function(e){
        if(e.isIntersecting){ show(e.target); }
        else if(!e.target.isConnected){ watcher.unobserve(e.target); }
        else if(!e.target.big){ e.target.width = e.target.height = 1; e.target.classList.remove('in'); }
      });
    }, { rootMargin: '500px 200px' });
    watcher.observe(c);
    return c;
  }
  /* A piece as a button: its picture, and its name under it when asked */
  function tile(io, it, named, onTap){
    var b = el('button', 'cl-tile');
    b.type = 'button';
    b.setAttribute('aria-label', it.name); b.title = it.name;
    add(b, add(el('span', 'cl-frame'), picture(io, it)), named ? el('span', 'cl-name', it.name) : null);
    b.addEventListener('click', function(){ onTap(b); });
    return b;
  }

  /* ---------- adding photos ---------- */
  function shrink(file){
    return (window.createImageBitmap ? createImageBitmap(file) : Promise.reject(new Error('old'))).then(function(img){
      var k = Math.min(1, EDGE / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      var x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      if(img.close){ img.close(); }
      return new Promise(function(done){ c.toBlob(function(b){ c.width = c.height = 1; done(b || file); }, 'image/jpeg', QUALITY); });
    }).catch(function(){ return file; });   /* one this browser can't open goes as it is: the bot can */
  }
  function base64(blob){
    return new Promise(function(done, fail){
      var r = new FileReader();
      r.onload = function(){ done(String(r.result).replace(/^data:[^,]*,/, '')); };
      r.onerror = function(){ fail(new Error('unreadable')); };
      r.readAsDataURL(blob);
    });
  }
  /* One after the other, so a slow connection finishes some instead of none */
  function send(io, files, vt){
    Array.prototype.forEach.call(files, function(f){ Q.files.push({ file: f, vt: vt }); Q.total++; });
    Q.io = io;
    if(!Q.busy){ next(); }
    if(redraw){ redraw(); }
  }
  function next(){
    var one = Q.files[0];
    if(!one){
      Q.busy = false;
      if(Q.sent && !Q.bad.length){ Q.io.say(count(Q.sent, 'photo') + ' sent. The clothes in ' + (Q.sent === 1 ? 'it' : 'them') + ' show up here in a moment.'); }
      Q.sent = Q.total = 0;
      if(redraw){ redraw(true); }
      return;
    }
    Q.busy = true;
    shrink(one.file).then(base64).then(function(data){ return Q.io.press('closet_add', { photo: data, vt: one.vt }); }).then(function(r){
      if(r.status === 200 && r.body.ok){ Q.sent++; } else { one.why = r.body.why || 'It did not go through'; Q.bad.push(one); }
    }).catch(function(e){ one.why = e.message; Q.bad.push(one); }).then(function(){
      Q.files.shift();
      if(redraw){ redraw(Q.sent % 4 === 0); }
      next();
    });
  }
  function picker(io, parent, text, cls, then){
    var input = el('input'), b = btn(io, parent, text, cls, function(){ input.click(); });
    input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.hidden = true;
    input.addEventListener('change', function(){ if(input.files.length){ send(io, input.files, S.closet === 'vt'); if(then){ then(); } } input.value = ''; });
    parent.appendChild(input);
    return b;
  }

  /* Adding: photos, or a piece in words with where it is from. It stays open, for the next one he thinks of */
  function adder(io, done){
    (io.sheet || dialog)(function(box, me){
      box.classList.add('cl-form');
      add(box, el('h2', 'cl-h', S.closet === 'vt' ? 'Add to the VT closet' : 'Add clothes'));
      picker(io, box, 'Choose photos', 'main', function(){ me.close(); });
      add(box, el('p', 'cl-note', 'Or say what it is. A picture of it is looked for online.'));
      var form = add(box, el('form', 'cl-form')).lastChild, what = el('input', io.input), from = el('input', io.input);
      [[what, 'What is it', 'Black zip hoodie', 300], [from, 'Where is it from, if you know', 'Nike', 100]].forEach(function(x){
        var l = el('label', 'cl-field');
        x[0].type = 'text'; x[0].placeholder = x[2]; x[0].maxLength = x[3]; x[0].autocomplete = 'off';
        add(form, add(l, el('span', '', x[1]), x[0]));
      });
      var go = add(form, el('button', io.btn, 'Add it')).lastChild, said = add(form, el('p', 'cl-note')).lastChild;
      go.type = 'submit'; said.setAttribute('role', 'status');
      form.addEventListener('submit', function(e){
        e.preventDefault();
        if(!what.value.trim() || go.disabled){ what.focus(); return; }
        said.textContent = 'Adding it…';
        io.press('closet_describe', { text: what.value.trim(), from: from.value.trim(), vt: S.closet === 'vt' }, go).then(function(r){
          if(r.status !== 200){ said.textContent = 'It did not go through.'; return; }
          if(!r.body.ok){ said.textContent = r.body.why + '.'; return; }
          said.textContent = 'Added: ' + r.body.names.join(', ') + '. Add another?';
          what.value = from.value = '';
          done();
        }, function(){ said.textContent = 'It did not go through.'; });
      });
      btn(io, box, 'Done', 'quiet', function(){ me.close(); });
    });
  }

  /* ---------- the closet ---------- */
  function mount(root, io){
    var body, poll = null, first = true;
    function alive(){ return io.alive() && root.isConnected; }
    redraw = function(fresh){ if(!alive()){ return; } if(fresh || !S.book){ load(); } else { strip(); } };
    function load(){
      return io.ask('/panel/closet').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200){ throw new Error('unread'); }
        var was = JSON.stringify(S.book);
        S.book = r.body;
        if(first || was !== JSON.stringify(S.book)){ first = false; draw(); }
        again();
      }).catch(function(e){
        if(!alive() || e.message === 'signed out'){ return; }
        if(!S.book){
          root.textContent = '';
          add(root, el('p', 'cl-note', 'The closet did not load.'));
          btn(io, root, 'Try again', '', load);
        } else { again(); }
      });
    }
    /* while photos are being read, look again every few seconds; while products are looked for, a bit less often.
       Never while he is typing: drawing it again would take the keyboard away */
    function again(){
      clearTimeout(poll);
      if(!S.book || !S.book.on){ return; }
      var reading = S.book.photos.some(function(p){ return p.state === 'waiting'; }), f = S.book.finding;
      if(!reading && !(f && f.left && !f.why)){ return; }
      poll = setTimeout(function(){
        if(!alive()){ return; }
        var on = document.activeElement;
        if(document.hidden || S.picking || S.asking || (on && root.contains(on) && /^(INPUT|SELECT)$/.test(on.tagName))){ again(); } else { load(); }
      }, reading ? LOOK_AGAIN : FIND_AGAIN);
    }
    function draw(){
      root.style.minHeight = root.offsetHeight + 'px';   /* the page keeps its place while it is drawn again */
      setTimeout(function(){ root.style.minHeight = ''; }, 60);
      root.textContent = '';
      if(!S.book.on){ add(root, el('p', 'cl-note', 'The closet is on the home server\'s drive, which isn\'t there right now.')); return; }
      var all = S.book.items.length, vt = S.book.items.filter(function(i){ return i.vt; }).length;
      var top = add(root, el('div', 'cl-switch')).lastChild;
      top.setAttribute('role', 'group'); top.setAttribute('aria-label', 'Which closet');
      [['all', 'Full closet', all], ['vt', 'VT closet', vt]].forEach(function(x){
        var b = el('button', ''); b.type = 'button';
        add(b, el('span', '', x[1]), el('small', '', x[2]));
        b.setAttribute('aria-pressed', S.closet === x[0] ? 'true' : 'false');
        b.addEventListener('click', function(){ if(!swap(x[0])){ return; } S.turn = 0; S.picking = null; draw(); });
        top.appendChild(b);
      });
      add(root, el('div', 'cl-strip'));
      strip();
      if(!all && !S.book.photos.length && !Q.total){ empty(); return; }
      if(mine().some(function(i){ return i.new || (i.find && i.find.at === 'ask'); })){   /* the bar's Add is far down then */
        btn(io, root, 'Add clothes', 'cl-first', function(){ adder(io, load); });
      }
      question();
      check();
      var bar = add(root, el('div', 'cl-bar')).lastChild;
      choices(io, bar, [['outfits', 'Outfits'], ['clothes', 'Clothes'], ['saved', 'Saved']], S.view, function(v){ S.view = v; S.picking = null; draw(); }, 'What to show');
      btn(io, bar, 'Add', 'main cl-add', function(){ adder(io, load); }).setAttribute('aria-label', S.closet === 'vt' ? 'Add clothes to the VT closet' : 'Add clothes');
      body = add(root, el('div', 'cl-body')).lastChild;
      ({ outfits: drawOutfits, clothes: drawClothes, saved: drawSaved })[S.view]();
    }
    function empty(){
      var c = add(root, el('div', 'cl-empty')).lastChild;
      add(c, el('h2', '', S.closet === 'vt' ? 'Add what you keep at VT' : 'Add your clothes from photos'),
        el('p', '', 'Pick as many photos as you like. Each piece is found, cut out and sorted for you.'),
        el('p', '', 'Lay a few things out in one photo, or use what is already on your phone: outfit pictures and screenshots of orders work too.'));
      picker(io, c, 'Choose photos', 'main');
      btn(io, c, 'Describe a piece', '', function(){ adder(io, load); });
    }
    /* photos going out, being read, or that did not work */
    function strip(){
      var s = root.querySelector('.cl-strip');
      if(!s){ return; }
      s.textContent = '';
      var waiting = S.book.photos.filter(function(p){ return p.state === 'waiting'; }).length;
      if(Q.total){
        var line = add(s, el('div', 'cl-line')).lastChild, m = el('div', 'cl-meter'), i = el('i');
        i.style.transform = 'scaleX(' + (Q.total - Q.files.length) / Q.total + ')';
        add(line, el('span', '', 'Sending ' + Math.min(Q.total, Q.total - Q.files.length + 1) + ' of ' + Q.total + '. Keep the app open.'), add(m, i));
      } else if(waiting){ add(s, add(el('div', 'cl-line'), el('span', '', 'Finding the clothes in ' + count(waiting, 'photo') + '. You can close the app.'))); }
      var f = S.book.finding;
      if(f && f.left && !waiting && !Q.total){
        add(s, add(el('div', 'cl-line'), el('span', '', f.why === 'paused' ? count(f.left, 'piece') + ' still to find online. Everything is paused.' :
          f.why ? count(f.left, 'piece') + ' still to find online. That goes on tomorrow.' : 'Finding ' + count(f.left, 'piece') + ' online. You can close the app.')));
      }
      if(Q.bad.length){
        var bad = add(s, el('div', 'cl-line bad')).lastChild;
        add(bad, el('span', '', count(Q.bad.length, 'photo') + ' did not go through. ' + Q.bad[0].why));
        btn(io, bad, 'Try again', '', function(){ var b = Q.bad; Q.bad = []; Q.files = Q.files.concat(b); Q.total += b.length; if(!Q.busy){ next(); } strip(); });
        btn(io, bad, 'Drop', 'quiet', function(){ Q.bad = []; strip(); });
      }
      S.book.photos.filter(function(p){ return p.state === 'failed'; }).forEach(function(p){
        var f = add(s, el('div', 'cl-line bad')).lastChild;
        add(f, el('span', '', p.why + '.'));
        btn(io, f, 'Try again', '', function(b){ io.press('closet_photo', { id: p.id, again: true }, b).then(load, function(){}); });
        btn(io, f, 'Drop it', 'quiet', function(b){ io.press('closet_photo', { id: p.id }, b).then(load, function(){}); });
      });
    }
    /* A piece the bot isn't sure about: is it one of these, or where is it from. One at a time, any of them can wait */
    function question(){
      var open = mine().filter(function(i){ return i.find && i.find.at === 'ask'; }), left = open.filter(function(i){ return !S.later[i.id + i.find.turn]; });
      if(!left.length){ return; }
      var it = left[0], f = it.find, some = f.choices.length;
      var c = add(root, el('section', 'cl-check cl-quiz')).lastChild;
      function told(args, b, text){
        args.id = it.id;
        io.press('closet_find', args, b).then(function(r){
          if(r.status !== 200){ return; }
          if(!r.body.ok){ io.say(r.body.why, true); } else { S.telling = ''; if(text){ io.say(r.body.tag ? 'Read the tag: ' + r.body.tag + '. Looking for it.' : text); } }
          load();
        }, function(){});
      }
      function say(text, b){ if(text){ told({ say: text }, b, 'Looking for it again.'); } }
      add(c, add(el('div', 'cl-quiz-top'), el('h2', '', some ? (f.choices.every(function(x){ return x.like; }) ? 'Closest I found' : 'Is it one of these?') : 'What is this one?'), left.length > 1 ? el('span', 'cl-where', left.length + ' to go') : null));
      var about = f.note || (f.said && !some ? 'You said: ' + f.said + '. No picture of it found yet. A photo of its tag or a link helps most.' : f.turn > 1 && !some ? 'Still not found. A photo of its tag or a link works best.' : f.ask || 'Where is it from?');
      add(c, add(el('div', 'cl-quiz-piece'), add(el('span', 'cl-frame'), picture(io, it)), add(el('div', 'cl-row-main'), el('strong', '', it.name), el('small', '', some ? (it.drawn ? 'What you added' : 'Your photo') : about))));
      if(some){
        var row = add(c, el('div', 'cl-mini big')).lastChild;
        f.choices.forEach(function(x){
          var t = tile(io, { id: x.id, pic: f.look || f.turn, name: x.name || 'This one' }, true, function(b){ told({ pick: x.n }, b); });
          add(t, el('span', 'cl-wears', (x.like ? 'Similar, ' : '') + x.shop));
          row.appendChild(t);
        });
        add(c, el('p', 'cl-note', 'None of these? ' + about));
      }
      if(f.maybe.length){
        var maybe = add(c, el('div', 'cl-chips')).lastChild;
        maybe.setAttribute('role', 'group'); maybe.setAttribute('aria-label', 'Brands it could be');
        f.maybe.forEach(function(m){ btn(io, maybe, m, io.chip, function(b){ say(m, b); }); });
      }
      var form = add(c, el('form', 'cl-ask')).lastChild, box = el('input', io.input), go = el('button', io.btn, 'Find it');
      box.type = 'text'; box.maxLength = 300; box.autocomplete = 'off'; box.enterKeyHint = 'send'; go.type = 'submit';
      box.placeholder = 'Brand, shop or a link'; box.setAttribute('aria-label', 'Where ' + it.name + ' is from: a brand, a shop or a link');
      box.value = S.telling;
      box.addEventListener('input', function(){ S.telling = box.value; });
      add(form, box, go);
      form.addEventListener('submit', function(e){ e.preventDefault(); box.blur(); say(box.value.trim(), go); });
      var acts = add(c, el('div', 'cl-one-acts')).lastChild, shot = el('input');
      shot.type = 'file'; shot.accept = 'image/*'; shot.hidden = true;
      shot.addEventListener('change', function(){
        var file = shot.files[0];
        if(file){ shrink(file).then(base64).then(function(data){ told({ photo: data }, give, 'That is its picture now.'); }, function(){ io.say('That picture would not open.', true); }); }
        shot.value = '';
      });
      add(c, shot);
      var give = btn(io, acts, 'Snap its tag', '', function(){ shot.click(); });
      give.title = 'A photo of its tag, or a picture of it saved from a shop';
      btn(io, acts, it.drawn ? 'Keep it like this' : 'Keep my photo', '', function(b){ told({ own: true }, b); });
      btn(io, acts, 'Skip', 'quiet', function(){ S.later[it.id + f.turn] = true; S.telling = ''; draw(); });
      if(left.length > 3){
        io.twice(acts, 'Keep all ' + left.length + ' as they are', 'Tap again to keep them all', 'quiet', function(b){
          io.press('closet_find', { ids: left.map(function(i){ return i.id; }), own: true }, b).then(load, function(){});
        });
      }
    }
    function notIt(io, parent, it, done){
      btn(io, parent, 'Not it', 'quiet', function(b){ io.press('closet_find', { id: it.id, wrong: true }, b).then(done, function(){}); });
    }
    /* what was just found, to look over once; the ones still being looked for online come last */
    function check(){
      var fresh = mine().filter(function(i){ return i.new; }), busy = function(i){ return i.find && i.find.at === 'todo' ? 1 : 0; };
      fresh.sort(function(a, b){ return busy(a) - busy(b); });
      if(!fresh.length){ return; }
      var c = add(root, el('section', 'cl-check')).lastChild;
      add(c, el('h2', '', count(fresh.length, 'new piece') + ' to check'), el('p', 'cl-note', 'Tap one to fix it.'));
      var list = add(c, el('ul', '')).lastChild;
      fresh.slice(0, 12).forEach(function(it){
        var li = el('li'), b = el('button', 'cl-row'); b.type = 'button';
        var twin = it.same && item(it.same);
        add(b, add(el('span', 'cl-frame'), picture(io, it)), add(el('span', 'cl-row-main'), el('strong', '', it.name), el('small', '', facts(it, true))));
        b.addEventListener('click', function(){ edit(io, it, load); });
        add(li, b);
        btn(io, li, 'Remove', 'quiet', function(x){ io.press('closet_delete', { ids: [it.id] }, x).then(load, function(){}); });
        if(it.find && it.find.at === 'found'){
          var from = add(li, el('div', 'cl-from')).lastChild;
          add(from, el('span', '', it.link ? 'Picture from ' + shopOf(it) : 'The picture you added'));
          notIt(io, from, it, load);
        } else if(busy(it)){ add(li, el('p', 'cl-from', 'Still looking for its picture online')); }
        if(twin){ add(li, el('p', 'cl-twin', 'Looks like your ' + twin.name.toLowerCase() + '. Remove it if it is the same one.')); }
        list.appendChild(li);
      });
      btn(io, c, fresh.length > 12 ? 'These 12 look right' : fresh.length > 1 ? 'All look right' : 'Looks right', 'main cl-wide', function(b){
        io.press('closet_keep', { ids: fresh.slice(0, 12).map(function(i){ return i.id; }) }, b).then(load, function(){});
      });
    }
    /* A vibe in plain words (the button closet_ask): outfits from his own clothes, and then what to change about them */
    function asker(deck){
      var form = add(body, el('form', 'cl-ask')).lastChild, box = el('input', io.input), go = el('button', io.btn + ' main', 'Ask');
      box.type = 'text'; box.maxLength = 400; box.autocomplete = 'off'; box.enterKeyHint = 'send'; go.type = 'submit';
      box.placeholder = S.talk.length ? 'Change it, or a new vibe' : 'Describe an outfit: cozy coffee date';
      box.setAttribute('aria-label', S.talk.length ? 'What to change about these outfits, or a new vibe' : 'The vibe you want an outfit for');
      box.value = S.typed;
      box.addEventListener('input', function(){ S.typed = box.value; });
      add(form, box, go);
      form.addEventListener('submit', function(e){ e.preventDefault(); box.blur(); send(box.value.trim(), go, deck()); });
    }
    /* which outfit he is looking at, when only one fits on the screen */
    function onScreen(d){
      var cards = d ? d.children : [];
      if(cards.length === 1){ return 0; }
      if(!cards.length || d.scrollWidth <= d.clientWidth + 4){ return -1; }
      return Math.min(cards.length - 1, Math.round(d.scrollLeft / (cards[1].offsetLeft - cards[0].offsetLeft)));
    }
    function send(text, b, deck){
      if(!text || S.asking){ return; }
      var closet = S.closet, at = onScreen(deck);
      S.asking = true;
      body.classList.add('asking');
      var wait = body.querySelector('.cl-said') || body.insertBefore(el('p', 'cl-said'), body.querySelector('.cl-ask').nextSibling);
      wait.setAttribute('role', 'status');
      wait.textContent = 'Looking through your clothes for "' + text + '"';
      function over(){ S.asking = false; if(alive() && S.view === 'outfits' && !S.picking){ draw(); } }
      io.press('closet_ask', { text: text, closet: closet, feel: S.feel, dress: S.dress, at: at, talk: S.talk.map(function(t){
        return { text: t.text, say: t.say, outfits: t.outfits.map(function(o){ return o.items; }) }; }) }, b).then(function(r){
        if(r.status === 200 && r.body.ok && closet === S.closet){
          S.talk = S.talk.concat([{ text: text, say: r.body.say, outfits: r.body.outfits }]).slice(-8);
          S.typed = '';
        } else if(r.status === 200 && !r.body.ok){ S.typed = text; io.say(r.body.why, true); }
        over();
      }, function(){ S.typed = text; over(); });
    }
    function drawTalk(){
      var last = S.talk[S.talk.length - 1], made = S.talk.filter(function(t){ return t.outfits.length; }).pop(), d = null;
      asker(function(){ return d; });
      add(body, add(el('div', 'cl-said'), el('small', '', S.talk.map(function(t){ return t.text; }).slice(-3).join(', then ')), el('p', '', last.say)));
      if(made){
        d = add(body, el('div', 'cl-deck')).lastChild;
        made.outfits.forEach(function(o, n){ d.appendChild(outfit(io, o, load, made.outfits.length > 1 ? (n + 1) + ' of ' + made.outfits.length : ' ')); });
        var row = add(body, el('div', 'cl-chips')).lastChild;
        row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Change these outfits');
        NEXT.forEach(function(t){ btn(io, row, t, io.chip, function(b){ send(t.toLowerCase(), b, d); }); });
      }
      btn(io, body, 'Back to today\'s outfits', 'cl-wide', function(){ S.talk = []; S.typed = ''; draw(); });
    }
    function drawOutfits(){
      if(S.talk.length){ drawTalk(); return; }
      var row = el('div', 'cl-mood'), deck = el('div');
      if(mine().some(function(i){ return !i.new; })){ asker(function(){ return null; }); }
      add(body, row, deck);
      function pick(){ S.turn = 0; ask(); }
      choices(io, row, DRESS, S.dress, function(v){ S.dress = v; pick(); }, 'How dressed up');
      var feel = choices(io, row, [['auto', 'Today']].concat(FEELS), S.feel, function(v){ S.feel = v; pick(); }, 'How it feels outside');
      deck.onEmpty = function(){ S.turn++; ask(); };   /* he turned all of them down */
      function ask(){
        outfits(io, deck, [], S.turn, function(r){
          var w = r.weather;
          feel.firstChild.textContent = w ? w.feels + '° ' + w.place + (w.sky ? ', ' + w.sky : '') : 'Today';
          if(r.outfits.length){
            var turn = add(deck, el('div', 'cl-turn')).lastChild;
            if(S.turn){ btn(io, turn, 'Previous five', '', function(){ S.turn--; ask(); }); }
            if(r.outfits.length >= 5){ btn(io, turn, 'Five more', '', function(){ S.turn++; ask(); }); }
            add(deck, el('p', 'cl-note cl-hint', 'Tap any piece to see what goes with it.'));
          } else { need(deck, r.missing); }
        }, load);
      }
      ask();
    }
    function need(into, missing){
      var left = mine().filter(function(i){ return i.new; }).length;
      add(into, el('p', 'cl-note', left ? 'Check the new pieces above and your outfits show up here.' :
        'To make outfits, the ' + (S.closet === 'vt' ? 'VT closet' : 'closet') + ' still needs ' + (missing.map(function(m){ return NEED[m]; }).join(' and ') || 'a few more pieces') + '.'));
      if(S.closet === 'vt'){ btn(io, into, 'Pick from the full closet', '', pickForVt); }
    }
    function pickForVt(){ swap('all'); S.view = 'clothes'; S.picking = []; draw(); }
    function drawClothes(){
      var here = mine().filter(function(i){ return !i.new; });
      if(!here.length){ need(body, ['top', 'bottom']); return; }
      var groups = GROUPS.filter(function(g){ return here.some(function(i){ return i.group === g[0]; }); });
      if(groups.length > 1){ choices(io, body, [['', 'All']].concat(groups), S.group, function(g){ S.group = g; grid(); }, 'Which clothes'); }
      var tools = add(body, el('div', 'cl-tools')).lastChild, box = add(body, el('div')).lastChild;
      var sort = el('select', io.input);
      sort.setAttribute('aria-label', 'Order');
      [['new', 'Newest first'], ['old', 'Not worn lately'], ['worn', 'Most worn'], ['color', 'By color']]
        .concat(here.some(function(i){ return i.brand; }) || S.sort === 'brand' ? [['brand', 'By brand']] : []).forEach(function(x){ var o = el('option', '', x[1]); o.value = x[0]; sort.appendChild(o); });
      sort.value = S.sort;
      sort.addEventListener('change', function(){ S.sort = sort.value; grid(); });
      tools.appendChild(sort);
      btn(io, tools, S.picking ? 'Cancel' : 'Select', '', function(){ S.picking = S.picking ? null : []; draw(); });
      if(!S.picking){ body.insertBefore(el('p', 'cl-note', 'Tap a piece to see what goes with it.'), box); }
      function grid(){
        box.textContent = '';
        var colors = S.book.colors.map(function(c){ return c[0]; }), g = add(box, el('div', 'cl-grid')).lastChild;
        var list = here.filter(function(i){ return !S.group || i.group === S.group; });
        if(S.sort === 'old'){ list.sort(function(a, b){ return a.last < b.last ? -1 : a.last > b.last ? 1 : 0; }); }
        if(S.sort === 'worn'){ list.sort(function(a, b){ return b.worn - a.worn; }); }
        if(S.sort === 'color'){ list.sort(function(a, b){ return colors.indexOf(a.color) - colors.indexOf(b.color); }); }
        if(S.sort === 'brand'){ list.sort(function(a, b){ return !a.brand - !b.brand || String(a.brand || '').localeCompare(b.brand || ''); }); }
        list.forEach(function(it){
          var t = tile(io, it, true, function(b){
            if(!S.picking){ pickOne(it.id); io.open(it.id); return; }
            var at = S.picking.indexOf(it.id);
            if(at >= 0){ S.picking.splice(at, 1); } else { S.picking.push(it.id); }
            b.setAttribute('aria-pressed', at < 0 ? 'true' : 'false');
            acts();
          });
          if(S.picking){ t.setAttribute('aria-pressed', S.picking.indexOf(it.id) >= 0 ? 'true' : 'false'); }
          if(S.sort === 'old' || S.sort === 'worn'){ add(t, el('span', 'cl-wears', wears(it))); t.setAttribute('aria-label', it.name + ', ' + wears(it)); }
          if(S.sort === 'brand' && it.brand){ add(t, el('span', 'cl-wears', it.brand)); }
          if(it.vt && S.closet === 'all'){ add(t.firstChild, el('span', 'cl-tag', 'VT')); }
          g.appendChild(t);
        });
        if(S.picking){ add(box, el('div', 'cl-acts')); acts(); }
      }
      function acts(){
        var a = box.querySelector('.cl-acts'), n = S.picking.length;
        a.textContent = '';
        add(a, el('p', '', n ? count(n, 'piece') + ' picked' : 'Tap the pieces you want'));
        var set = function(vt){ return function(b){ io.press('closet_edit', { ids: S.picking, vt: vt }, b).then(function(r){
          if(r.status !== 200 || !r.body.ok){ return; }
          io.say(count(n, 'piece') + (vt ? ' now in the VT closet.' : ' taken out of the VT closet.')); S.picking = null; load();
        }, function(){}); }; };
        var on = btn(io, a, 'Add to VT', 'main', set(true)), off = btn(io, a, 'Take out of VT', '', set(false));
        on.disabled = off.disabled = !n;
      }
      grid();
    }
    function drawSaved(){
      var list = S.book.outfits.filter(function(o){ return S.closet !== 'vt' || o.items.every(function(i){ return (item(i) || {}).vt; }); });
      add(body, el('h2', 'cl-h', 'Saved outfits'));
      if(!list.length){ add(body, el('p', 'cl-note', 'Outfits you save show up here.')); }
      else{ var d = add(body, el('div', 'cl-deck')).lastChild; list.forEach(function(o){ d.appendChild(outfit(io, { items: o.items, name: o.name, id: o.id }, load)); }); }
      add(body, el('h2', 'cl-h', 'What you wore'));
      if(!S.book.log.length){ add(body, el('p', 'cl-note', 'Tap "Wear today" on an outfit and it is kept here, so the same one isn\'t offered the next day.')); return; }
      var u = add(body, el('ul', 'cl-log')).lastChild;
      S.book.log.slice(0, 30).forEach(function(l){
        var row = el('div', 'cl-mini');
        l.items.forEach(function(i){ var it = item(i); if(it){ row.appendChild(tile(io, it, false, function(){ pickOne(i); io.open(i); })); } });
        add(u, add(el('li'), el('span', 'cl-day', dated(l.day)), row));
      });
    }
    if(S.book){ first = false; draw(); }
    else { add(root, el('p', 'cl-note', 'Opening the closet…')); }
    load();
  }

  function facts(it, where){
    return [it.brand, cap(it.type), it.color + (it.color2 ? ' and ' + it.color2 : ''), it.pattern === 'plain' ? '' : it.pattern, where && it.vt ? 'at VT' : ''].filter(Boolean).join(', ');
  }

  function shopOf(it){ try{ return new URL(it.link).hostname.replace(/^www\./, ''); }catch(e){ return 'a shop'; } }

  /* ---------- outfits ---------- */
  function outfits(io, into, base, turn, then, changed){
    var mark = into.mark = {};
    turnedDown(true);   /* the bot should know before it picks again */
    into.setAttribute('aria-busy', 'true');
    io.ask('/panel/closet/outfits?closet=' + S.closet + '&feel=' + S.feel + '&dress=' + S.dress + '&turn=' + turn + (base.length ? '&with=' + base.join(',') : '')).then(function(r){
      if(!into.isConnected || into.mark !== mark){ return; }
      if(r.status !== 200 || !r.body.on){ throw new Error('unread'); }
      into.removeAttribute('aria-busy');
      into.textContent = '';
      if(r.body.outfits.length){
        var d = add(into, el('div', 'cl-deck')).lastChild, said = {};
        d.onEmpty = into.onEmpty;
        r.body.outfits.forEach(function(o, n){
          d.appendChild(outfit(io, said[o.why] ? { items: o.items } : o, changed, (n + 1) + ' of ' + r.body.outfits.length));
          said[o.why] = true;   /* the same reason under every one says nothing */
        });
      }
      then(r.body);
    }).catch(function(e){
      if(!into.isConnected || into.mark !== mark || e.message === 'signed out'){ return; }
      into.removeAttribute('aria-busy');
      into.textContent = '';
      add(into, el('p', 'cl-note', 'The outfits did not load.'));
      btn(io, into, 'Try again', '', function(){ outfits(io, into, base, turn, then, changed); });
    });
  }
  /* "Not this" can be taken back for a few seconds: the bot is told only after that, or when he closes the app */
  var HOLD = 6000, down = [];
  function turnedDown(all){
    down.slice().forEach(function(x){ if(all || Date.now() >= x.at){ x.go(); } });
  }
  window.addEventListener('pagehide', function(){ turnedDown(true); });
  document.addEventListener('visibilitychange', function(){ if(document.hidden){ turnedDown(true); } });
  function number(deck){
    var cards = deck.querySelectorAll('.cl-outfit:not(.gone)');
    Array.prototype.forEach.call(cards, function(c, n){ var w = c.querySelector('.cl-where'); if(w && w.textContent.trim()){ w.textContent = (n + 1) + ' of ' + cards.length; } });
    return cards.length;
  }
  function hide(io, c, items){
    var deck = c.parentNode, inside = Array.prototype.slice.call(c.childNodes), tall = c.offsetHeight;
    var x = { at: Date.now() + HOLD, go: function(){
      over();
      io.press('closet_no', { items: items }).catch(function(){});
      var held = c.contains(document.activeElement), next = c.nextElementSibling || c.previousElementSibling;
      c.remove();
      if(held && next){ next.querySelector('button').focus({ preventScroll: true }); }
      if(deck.isConnected && !deck.children.length && deck.onEmpty){ deck.onEmpty(); }
    } };
    function over(){ clearTimeout(x.timer); down.splice(down.indexOf(x), 1); }
    c.textContent = ''; c.classList.add('gone'); c.style.minHeight = tall + 'px';
    add(c, el('p', '', 'Hidden. These are put together less from now on.'));
    var back = btn(io, c, 'Undo', '', function(){
      over();
      c.textContent = ''; c.classList.remove('gone'); c.style.minHeight = '';
      inside.forEach(function(n){ c.appendChild(n); });
      number(deck);
    });
    back.focus({ preventScroll: true });
    number(deck);
    down.push(x);
    x.timer = setTimeout(x.go, HOLD);
  }
  /* Wear today and Save, under an outfit and under what he put together himself. then runs after either one worked. */
  function wearButton(io, parent, items, off, cls, then){
    var day = today(), worn = S.book.log.some(function(l){ return l.day === day && same(l.items, items); });
    var b = btn(io, parent, '', '', function(b){
      io.press('closet_wear', { items: items, day: day, off: worn }, b).then(function(r){
        if(r.status !== 200 || !r.body.ok){ if(r.status === 200){ io.say(r.body.why, true); } return; }
        worn = !worn;
        paint();
        if(worn){ S.book.log.unshift({ day: day, items: items }); } else { S.book.log = S.book.log.filter(function(l){ return !(l.day === day && same(l.items, items)); }); }
        io.say(worn ? 'Kept as what you wore today. Tap again to take it back.' : 'Taken back.');
        if(then){ then(); }
      }, function(){});
    });
    function paint(){ b.textContent = worn ? 'Worn today' : off; if(cls){ b.classList.toggle(cls, !worn); } }
    paint();
    return b;
  }
  function saveButton(io, parent, items){
    var saved = S.book.outfits.filter(function(x){ return same(x.items, items); })[0];
    var b = btn(io, parent, '', '', function(b){
      io.press('closet_outfit', saved ? { id: saved.id, off: true } : { items: items }, b).then(function(r){
        if(r.status !== 200 || !r.body.ok){ return; }
        if(saved){ S.book.outfits = S.book.outfits.filter(function(x){ return x.id !== saved.id; }); saved = null; }
        else { saved = { id: r.body.id, items: items, name: '' }; S.book.outfits.unshift(saved); }
        paint();
      }, function(){});
    });
    function paint(){ b.textContent = saved ? 'Saved' : 'Save'; b.setAttribute('aria-pressed', saved ? 'true' : 'false'); }
    paint();
    return b;
  }
  /* A saved outfit can have a name */
  function nameIt(io, o, done){
    (io.sheet || dialog)(function(box, me){
      box.classList.add('cl-form');
      var i = el('input', io.input), l = el('label', 'cl-field');
      i.value = o.name || ''; i.maxLength = 40;
      add(box, el('h2', 'cl-h', 'Name this outfit'), add(l, el('span', '', 'Name'), i));
      var row = add(box, el('div', 'cl-one-acts')).lastChild;
      btn(io, row, 'Save', 'main', function(b){
        io.press('closet_outfit', { id: o.id, name: i.value.trim() }, b).then(function(r){
          if(r.status !== 200){ return; }
          if(!r.body.ok){ io.say(r.body.why, true); return; }
          me.close(); done();
        }, function(){});
      });
      btn(io, row, 'Cancel', '', function(){ me.close(); });
    });
  }
  /* One outfit laid out the way it is worn: layers and top on the left, legs and shoes on the right */
  function outfit(io, o, changed, where){
    var c = el('article', 'cl-outfit'), board = el('div', 'cl-board'), up = el('div', 'cl-up'), low = el('div', 'cl-down');
    var pieces = o.items.map(item).filter(Boolean), say = el('div', 'cl-say');
    pieces.forEach(function(it){
      var t = tile(io, it, false, function(){ pickOne(it.id); io.open(it.id); });
      t.classList.add('g-' + it.group);
      (it.group === 'layer' || it.group === 'top' ? up : low).appendChild(t);
    });
    if(!up.children.length || !low.children.length){ board.classList.add('one'); }
    else if(up.children.length === 3){ board.classList.add('three'); }   /* a phone gives the outer one its own column */
    add(board, up, low);
    if(o.name){ add(say, el('strong', '', o.name)); }
    add(say, el('p', '', pieces.map(function(p){ return p.name; }).join(', ')));
    if(o.why || where){ add(say, add(el('div', 'cl-why'), el('small', '', o.why), where ? el('span', 'cl-where', where) : null)); }
    add(c, board, say);
    var acts = add(c, el('div', 'cl-outfit-acts')).lastChild;
    wearButton(io, acts, o.items, 'Wear today', 'main');
    saveButton(io, acts, o.items);
    if(o.id){ btn(io, acts, o.name ? 'Rename' : 'Name it', 'quiet', function(){ nameIt(io, o, changed); }); }
    if(where){ btn(io, acts, 'Not this', 'quiet', function(){ hide(io, c, o.items); }); }
    return c;
  }

  /* ---------- one piece, and what goes with it ---------- */
  function pickOne(id){ S.together = [id]; }
  function piece(root, io){
    var it = S.book && item(S.together[0]);
    if(!it){ io.back(); return; }
    var alive = function(){ return io.alive() && root.isConnected; };
    if(S.closet === 'vt' && !it.vt){ swap('all'); }
    function reload(){
      return io.ask('/panel/closet').then(function(r){
        if(r.status !== 200){ return; }
        S.book = r.body;
        S.together = S.together.filter(item);
        if(!alive()){ return; }
        if(!S.together.length){ io.back(); return; }
        it = item(S.together[0]);
        draw();
      }).catch(function(){});
    }
    /* the picture, what he put with it, the outfits, then the pieces that go with it; with room, the outfits get a
       column of their own beside the rest */
    function draw(){
      root.textContent = '';
      var page = add(root, add(el('div', 'cl-piece-box'), el('div', 'cl-piece'))).lastChild.firstChild;
      var top = add(page, el('section', 'cl-one')).lastChild, side = el('div', 'cl-one-side');
      add(top, add(el('span', 'cl-frame'), picture(io, it, true)), side);
      var worn = el('p', 'cl-note'), cost = el('p', 'cl-note');
      function counts(){
        worn.textContent = wears(it);
        cost.textContent = it.price ? '$' + it.price + (it.worn ? ', $' + (it.price / it.worn).toFixed(2) + ' a wear' : '') : '';
      }
      counts();
      /* after a wear: only the count changes, so the page stays where he is */
      function recount(){
        io.ask('/panel/closet').then(function(r){
          if(r.status !== 200){ return; }
          S.book = r.body;
          var now = item(it.id);
          if(now && alive()){ it = now; counts(); }
        }).catch(function(){});
      }
      add(side, el('h2', '', it.name), el('p', 'cl-note', facts(it)), el('p', 'cl-note', it.vt ? 'In the VT closet' : 'Not in the VT closet'), worn, cost, it.note ? el('p', 'cl-note', it.note) : null);
      var acts = add(side, el('div', 'cl-one-acts')).lastChild;
      wearButton(io, acts, [it.id], 'Wore it today', '', recount);
      btn(io, acts, it.vt ? 'Take out of VT' : 'Add to VT', '', function(b){ io.press('closet_edit', { ids: [it.id], vt: !it.vt }, b).then(reload, function(){}); });
      btn(io, acts, 'Edit', '', function(){ edit(io, it, reload); });
      /* its picture: the shop's or his own */
      var at = it.find && it.find.at;
      if(at === 'found'){
        if(/^https:\/\//.test(it.link || '')){
          var link = el('a', '', 'See it at ' + shopOf(it));
          link.href = it.link; link.target = '_blank'; link.rel = 'noopener noreferrer';
          side.insertBefore(add(el('p', 'cl-note'), link), acts);
        }
        btn(io, acts, 'Not this product', 'quiet', function(b){ io.press('closet_find', { id: it.id, wrong: true }, b).then(reload, function(){}); });
      } else if(at === 'own' || at === 'ask'){
        btn(io, acts, 'Find it online', 'quiet', function(b){ io.press('closet_find', { id: it.id, again: true }, b).then(function(r){
          if(r.status === 200 && r.body.ok){ io.say('Looking for it. This takes a minute or so.'); } reload(); }, function(){}); });
      }
      var both = add(page, el('div', 'cl-both')).lastChild, looks = add(page, el('div', 'cl-looks')).lastChild, goes = add(page, el('div', 'cl-goes')).lastChild;
      add(looks, el('h2', 'cl-h', 'Outfits with it'));
      var made = add(looks, el('div')).lastChild;
      /* what he has put with it so far; the rows and the outfits follow */
      function follow(){
        outfits(io, made, S.together, 0, function(r){
          rows(r.goes);
          if(!r.outfits.length){ add(made, el('p', 'cl-note', 'Nothing in this closet makes an outfit with ' + (S.together.length > 1 ? 'these' : 'it') + ' yet.')); }
        }, reload);
      }
      function together(){
        both.textContent = '';
        if(S.together.length > 1){
          add(both, el('h2', 'cl-h', 'Together'));
          var t = add(both, el('div', 'cl-mini big')).lastChild;
          S.together.forEach(function(id, n){
            var b = tile(io, item(id), false, function(){ if(n){ S.together.splice(n, 1); together(); follow(); } });
            if(n){ b.setAttribute('aria-label', 'Take off ' + item(id).name); add(b.firstChild, el('span', 'cl-x', '×')); }
            t.appendChild(b);
          });
          var a = add(both, el('div', 'cl-one-acts')).lastChild, items = S.together.slice();
          wearButton(io, a, items, 'Wear today', 'main', recount);
          saveButton(io, a, items);
        }
      }
      function rows(by){
        goes.textContent = '';
        var some = GROUPS.filter(function(g){ return by[g[0]] && by[g[0]].length; });
        if(some.length){ add(goes, el('h2', 'cl-h', S.together.length > 1 ? 'Add to it' : 'Goes with it'), el('p', 'cl-note', 'Best match first. Tap one to put it with this.')); }
        some.forEach(function(g){
          var row = el('div', 'cl-mini big');
          by[g[0]].forEach(function(id){ var x = item(id); if(x){ row.appendChild(tile(io, x, true, function(){
            S.together.push(id); together(); follow();
            if(both.getBoundingClientRect().top < 70){ both.scrollIntoView({ block: 'start' }); }   /* what he just put together, not the row he left */
          })); } });
          add(goes, el('h3', 'cl-group', g[1]), row);
        });
      }
      together(); follow();
    }
    draw();
  }

  /* ---------- changing a piece ---------- */
  function dialog(build){
    var d = el('dialog', 'cl-dialog'), b = add(d, el('div', 'cl-form-box')).lastChild;
    var me = { close: function(){ d.close(); } };
    d.addEventListener('close', function(){ d.remove(); });
    d.addEventListener('click', function(e){ if(e.target === d){ d.close(); } });
    document.body.appendChild(d);
    build(b, me);
    d.showModal();
    return me;
  }
  function edit(io, it, done){
    (io.sheet || dialog)(function(box, me){
      var change = { ids: [it.id] }, colors = S.book.colors.map(function(c){ return [c[0], cap(c[0])]; });
      box.classList.add('cl-form');
      add(box, el('h2', 'cl-h', 'Edit'));
      function field(label, node){ var l = el('label', 'cl-field'); add(box, add(l, el('span', '', label), node)); return node; }
      function text(label, key, most, kind){
        var i = field(label, el('input', io.input));
        i.value = it[key] || ''; i.maxLength = most;
        if(kind){ i.inputMode = kind; }
        i.addEventListener('input', function(){ change[key] = kind ? parseFloat(i.value) || 0 : i.value; });
      }
      function select(label, key, list){
        var s = field(label, el('select', io.input));
        list.forEach(function(x){ var o = el('option', '', x[1]); o.value = x[0]; s.appendChild(o); });
        s.value = it[key] || '';
        s.addEventListener('change', function(){ change[key] = s.value; });
      }
      function chips(label, key, list){
        add(box, el('span', 'cl-label', label));
        choices(io, box, list, it[key], function(v){ change[key] = v; }, label);
      }
      text('Name', 'name', 60);
      select('Type', 'type', S.book.types.map(function(t){ return [t[0], cap(t[0])]; }));
      select('Color', 'color', colors);
      select('Second color', 'color2', [['', 'None']].concat(colors));
      select('Pattern', 'pattern', S.book.patterns.map(function(p){ return [p, cap(p)]; }));
      chips('How warm', 'warmth', WARM);
      chips('How dressed up', 'dress', DRESS);
      chips('Where it is', 'vt', [[true, 'At VT'], [false, 'Not at VT']]);
      text('Brand', 'brand', 40);
      text('Price in dollars, to see cost per wear', 'price', 9, 'decimal');
      text('Note', 'note', 200);
      var row = add(box, el('div', 'cl-one-acts')).lastChild;
      btn(io, row, 'Save', 'main', function(b){
        if(Object.keys(change).length === 1){ me.close(); return; }
        io.press('closet_edit', change, b).then(function(r){
          if(r.status !== 200){ return; }
          if(!r.body.ok){ io.say(r.body.why, true); return; }
          me.close(); done();
        }, function(){});
      });
      btn(io, row, 'Cancel', '', function(){ me.close(); });
      io.twice(row, 'Delete', 'Tap again to delete', 'danger', function(b){
        io.press('closet_delete', { ids: [it.id] }, b).then(function(r){ if(r.status === 200 && r.body.ok){ me.close(); done(); } }, function(){});
      });
    });
  }

  return { mount: mount, piece: piece, pick: pickOne };
})();
