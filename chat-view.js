/* The chat (Amil, Dec 24): one component for every chat he has, so the phone and the desk work the same.
     ChatView.assistant(root, io)   the Assistant: the same as texting it, or Local on his own machines (phone More > Chat, panel Today > Chat)
     ChatView.lab(root, io)         Hermes and the models at home (phone Homelab > Chat, panel Homelab > Chat)
   io is what the page lends it: { ask, press, say, alive, tools, focus, docked }. focus: he came to write. docked: the chat
   is a column beside a page, which stays free to scroll. tools is a bar to put Past chats and New chat in (the
   phone's top bar); without one it makes its own. Both return a function that puts everything back when the page is left.

   How it behaves:
   - Only the message list scrolls. The page is held still and sized to what is visible above the keyboard.
   - The view follows a reply until his question reaches the top, then holds still, so a long answer is read from its
     start. If he scrolls, nothing moves him; the arrow takes him to the newest words and follows them.
   - A reply is added to, never redrawn: only the paragraph being written changes, so a selection or a place is kept.
   - His message shows the moment he sends it. If it did not go through, it says so and keeps his words.
   - Every value from the bot goes on the page as text, never as HTML; a link is only made for an https address. Photos are
     drawn on a canvas from the file he picked (the page's rules allow no other pictures) and forgotten with the page.
   - Works with a bot that is older than this file: `can` in its answer says which buttons it knows. */
window.ChatView = (function(){
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var ICONS = {
    up: 'M12 19V6M6 11.5l6-6 6 6', down: 'M12 5v13M6 12.5l6 6 6-6', plus: 'M12 5v14M5 12h14', stop: 'M7 7h10v10H7z',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1', again: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5', edit: 'M4 20h4L19 9l-4-4L4 16z',
    past: 'M12 7v5l3.5 2M4 12a8 8 0 1 0 2.3-5.6M4 4v5h5', fresh: 'M12 5H5v14h14v-7M10 14l1-3.5L18.5 3 21 5.5 13.500 13z',
    x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.500 4.500L19 7'
  };
  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  function icon(name){
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', name === 'stop' ? 'currentColor' : 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'square'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ICONS[name]); s.appendChild(p);
    return s;
  }
  function btn(cls, label, iconName, text, onTap){
    var b = el('button', cls);
    b.type = 'button';
    if(iconName){ b.appendChild(icon(iconName)); }
    if(text){ b.appendChild(el('span', '', text)); } else { b.setAttribute('aria-label', label); b.title = label; }
    if(onTap){ b.addEventListener('click', function(e){ onTap(b, e); }); }
    return b;
  }
  function secs(s){ return s < 60 ? Math.round(s) + ' s' : Math.floor(s / 60) + ' min ' + Math.round(s % 60) + ' s'; }
  function two(n){ return (n < 10 ? '0' : '') + n; }
  /* the Assistant's times are "2026-12-24 14:05" in his zone, the lab's are seconds: both become the first kind */
  function stamp(at){
    if(typeof at !== 'number'){ return String(at || ''); }
    var d = new Date(at * 1000);
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  function day(at){
    var m = /^\d{4}-(\d{2})-(\d{2})/.exec(at), now = Date.now() / 1000;
    if(!m){ return ''; }
    return m[0] === stamp(now).slice(0, 10) ? 'Today' : m[0] === stamp(now - 86400).slice(0, 10) ? 'Yesterday' : MONTHS[+m[1] - 1] + ' ' + (+m[2]);
  }
  function clock(at){
    var m = / (\d{2}):(\d{2})/.exec(at);
    return m ? ((+m[1]) % 12 || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : '';
  }
  function copyText(text, b, say){
    if(!navigator.clipboard || !navigator.clipboard.writeText){ say('Copying is not allowed here.', true); return; }
    navigator.clipboard.writeText(text).then(function(){
      var old = b.querySelector('svg'), done = icon('check'), label = b.querySelector('span');
      if(!old || b.classList.contains('done')){ return; }
      b.classList.add('done'); b.replaceChild(done, old);
      if(label){ label.textContent = 'Copied'; }
      setTimeout(function(){ b.classList.remove('done'); b.replaceChild(old, done); if(label){ label.textContent = 'Copy'; } }, 1500);
    }, function(){ say('Could not copy.', true); });
  }

  /* ---------- words to page: Markdown built piece by piece, as text ---------- */
  var INLINE = /(`[^`\n]+`|\*\*[^\n]+?\*\*|~~[^~\n]+~~|\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s<>()]+|\*[^*\s](?:[^*\n]*[^*\s])?\*)/;
  function link(text, href){
    var a = el('a', 'cv-a', text);
    a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }
  function inline(parent, text){
    var parts = String(text).split(INLINE), m;
    parts.forEach(function(part, i){
      if(!part){ return; }
      if(i % 2 === 0){ parent.appendChild(document.createTextNode(part)); return; }
      if(part.charAt(0) === '`'){ parent.appendChild(el('code', 'cv-code', part.slice(1, -1))); }
      else if(part.slice(0, 2) === '**'){ parent.appendChild(inline(el('strong'), part.slice(2, -2))); }
      else if(part.slice(0, 2) === '~~'){ parent.appendChild(inline(el('s'), part.slice(2, -2))); }
      else if((m = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part))){ parent.appendChild(link(m[1], m[2])); }
      else if(/^https:/.test(part)){
        var end = /[.,;:!?*]+$/.exec(part), href = end ? part.slice(0, -end[0].length) : part;
        parent.appendChild(link(href, href));
        if(end){ parent.appendChild(document.createTextNode(end[0])); }
      }
      else if(/\w$/.test(parts[i - 1] || '')){ parent.appendChild(document.createTextNode(part)); }   /* 2*3*4 is not italics */
      else { parent.appendChild(inline(el('em'), part.slice(1, -1))); }
    });
    return parent;
  }
  var FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)/, ITEM = /^(\s*)([-*•+]|\d{1,3}[.)])\s+(.*)$/;
  var RULE = /^\s*([-*_])(\s*\1){2,}\s*$/, HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/, SPLIT = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  function indent(line){ return /^\s*/.exec(line)[0].replace(/\t/g, '    ').length; }
  function tableAt(lines, i){
    return /\|/.test(lines[i]) && ((i + 1 < lines.length && /\|/.test(lines[i + 1]) && SPLIT.test(lines[i + 1])) || /^\s*\|.*\|\s*$/.test(lines[i]));
  }
  function starts(lines, i){ var l = lines[i]; return FENCE.test(l) || HEAD.test(l) || RULE.test(l) || ITEM.test(l) || /^\s*>/.test(l) || tableAt(lines, i); }
  /* text -> blocks, each with the source it came from, so a block that did not change is left alone on the page */
  function blocks(text){
    var lines = String(text || '').replace(/\r/g, '').split('\n'), out = [], i = 0, m, from;
    while(i < lines.length){
      var line = lines[i];
      from = i;
      if(!line.trim()){ i++; continue; }
      if((m = FENCE.exec(line))){
        var mark = m[2], code = [], pad = m[1].length, closed = false;
        for(i++; i < lines.length; i++){
          if(new RegExp('^\\s*' + mark.charAt(0) + '{' + mark.length + ',}\\s*$').test(lines[i])){ closed = true; i++; break; }
          code.push(lines[i].slice(Math.min(pad, indent(lines[i]))));
        }
        out.push({ t: 'code', lang: m[3], code: code.join('\n'), src: 'code' + closed + m[3] + '\n' + code.join('\n') });
        continue;
      }
      if(tableAt(lines, i)){
        while(i < lines.length && /\|/.test(lines[i])){ i++; }
        out.push({ t: 'table', rows: lines.slice(from, i), src: lines.slice(from, i).join('\n') });
        continue;
      }
      if((m = HEAD.exec(line))){ out.push({ t: 'head', level: m[1].length, text: m[2], src: line }); i++; continue; }
      if(RULE.test(line)){ out.push({ t: 'rule', src: line }); i++; continue; }
      if(/^\s*>/.test(line)){
        while(i < lines.length && /^\s*>/.test(lines[i])){ i++; }
        out.push({ t: 'quote', text: lines.slice(from, i).map(function(l){ return l.replace(/^\s*> ?/, ''); }).join('\n'), src: lines.slice(from, i).join('\n') });
        continue;
      }
      if((m = ITEM.exec(line))){
        var base = indent(line), num = /\d/.test(m[2]), items = [], fence = false;
        for(; i < lines.length; i++){
          var l = lines[i], it = fence ? null : ITEM.exec(l);
          if(it && indent(l) <= base + 1 && indent(l) >= base - 1){
            if(/\d/.test(it[2]) !== num){ break; }
            items.push({ cut: l.length - it[3].length, lines: [it[3]] });
            if(FENCE.test(it[3])){ fence = true; }
            continue;
          }
          if(!fence && l.trim() && indent(l) <= base){ break; }
          if(!l.trim() && !fence){   /* a gap: the list goes on only if what follows belongs to it */
            var n = i;
            while(n < lines.length && !lines[n].trim()){ n++; }
            var next = n < lines.length ? ITEM.exec(lines[n]) : null;
            if(n >= lines.length || !(indent(lines[n]) > base + 1 || (next && indent(lines[n]) >= base - 1 && /\d/.test(next[2]) === num))){ break; }
          }
          var own = items[items.length - 1];
          own.lines.push(l.slice(Math.min(own.cut, indent(l))));
          if(FENCE.test(l)){ fence = !fence; }
        }
        out.push({ t: 'list', num: num, start: num ? parseInt(m[2], 10) : 1, items: items.map(function(x){ return x.lines.join('\n'); }), src: lines.slice(from, i).join('\n') });
        continue;
      }
      i++;
      while(i < lines.length && lines[i].trim() && !starts(lines, i)){ i++; }
      out.push({ t: 'para', text: lines.slice(from, i).join('\n'), src: lines.slice(from, i).join('\n') });
    }
    return out;
  }
  function broken(parent, text){ text.split('\n').forEach(function(l, j){ if(j){ parent.appendChild(el('br')); } inline(parent, l); }); return parent; }
  function cells(row){ return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function(c){ return c.trim(); }); }
  function build(b, say){
    var n;
    if(b.t === 'code'){
      n = el('div', 'cv-pre');
      var bar = el('div', 'cv-pre-bar');
      bar.appendChild(el('span', '', b.lang || 'code'));
      bar.appendChild(btn('cv-pre-copy', 'Copy', 'copy', 'Copy', function(me){ copyText(b.code, me, say); }));
      var pre = el('pre'); pre.tabIndex = 0; pre.appendChild(el('code', '', b.code));
      n.appendChild(bar); n.appendChild(pre);
      return n;
    }
    if(b.t === 'table'){
      n = el('div', 'cv-table'); n.tabIndex = 0;
      var t = el('table'), head = true;
      b.rows.forEach(function(row){
        if(SPLIT.test(row)){ return; }
        var tr = el('tr');
        cells(row).forEach(function(c){ tr.appendChild(inline(el(head ? 'th' : 'td'), c)); });
        t.appendChild(tr); head = false;
      });
      n.appendChild(t);
      return n;
    }
    if(b.t === 'head'){ return inline(el('h' + Math.min(6, b.level + 2), 'cv-h' + (b.level < 3 ? ' big' : '')), b.text); }
    if(b.t === 'rule'){ return el('hr'); }
    if(b.t === 'quote'){ n = el('blockquote'); blocks(b.text).forEach(function(x){ n.appendChild(build(x, say)); }); return n; }
    if(b.t === 'list'){
      n = el(b.num ? 'ol' : 'ul');
      if(b.num && b.start !== 1){ n.start = b.start; }
      b.items.forEach(function(text){
        var li = el('li'), box = /^\[([ xX])\]\s+/.exec(text);
        if(box){ li.className = 'cv-task'; text = (box[1] === ' ' ? '☐ ' : '☑ ') + text.slice(box[0].length); }
        blocks(text).forEach(function(x){ if(x.t === 'para'){ broken(li.appendChild(el('div')), x.text); } else { li.appendChild(build(x, say)); } });
        n.appendChild(li);
      });
      return n;
    }
    return broken(el('p'), b.text);
  }
  /* Puts text in body, touching only the blocks that changed. live: the last line may stop inside **bold** or `code`. */
  function write(body, text, live, say){
    if(live){
      text = text.replace(/\n\s*(`{1,2}|\*{1,2}|#{1,6}|[-+]|\|[^\n]*)$/, '\n');   /* a mark whose words are still coming */
    }
    var had = body.cvBlocks || [], now = blocks(text), last = now[now.length - 1];
    if(live && last && last.t === 'para'){
      if((last.text.match(/\*\*/g) || []).length % 2){ last.text = /\*\*$/.test(last.text) ? last.text.slice(0, -2) : last.text + '**'; }
      if((last.text.match(/`/g) || []).length % 2){ last.text = /`$/.test(last.text) ? last.text.slice(0, -1) : last.text + '`'; }
      last.src = last.text;
    }
    now.forEach(function(b, i){
      var old = had[i];
      if(old && old.t === b.t && old.src === b.src){ b.node = old.node; return; }
      if(old && b.t === 'code' && old.t === 'code' && old.lang === b.lang){   /* a growing code block keeps its sideways scroll */
        b.node = old.node; b.node.querySelector('code').textContent = b.code;
        var c = b.node.querySelector('.cv-pre-copy'), fresh = btn('cv-pre-copy', 'Copy', 'copy', 'Copy', function(me){ copyText(b.code, me, say); });
        c.parentNode.replaceChild(fresh, c);
        return;
      }
      b.node = build(b, say);
      if(old){ body.replaceChild(b.node, old.node); } else { body.appendChild(b.node); }
    });
    had.slice(now.length).forEach(function(b){ body.removeChild(b.node); });
    body.cvBlocks = now;
  }

  /* ---------- photos: drawn on a canvas, and made smaller before they are sent ---------- */
  var thumbs = {}, thumbOrder = [];   /* photo id -> canvas, for as long as the page is open */
  function keepThumb(id, canvas){
    if(!id || !canvas || thumbs[id]){ return; }
    thumbs[id] = canvas; thumbOrder.push(id);
    if(thumbOrder.length > 8){ delete thumbs[thumbOrder.shift()]; }
  }
  function drawn(source, edge){
    var k = Math.min(1, edge / Math.max(source.width, source.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(source.width * k)); c.height = Math.max(1, Math.round(source.height * k));
    var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);   /* a see-through screenshot goes on white, as the bot does it */
    x.drawImage(source, 0, 0, c.width, c.height);
    return c;
  }
  function readFile(f){
    return new Promise(function(done, fail){
      var r = new FileReader();
      r.onload = function(){ done(String(r.result).replace(/^data:[^,]*,/, '')); };
      r.onerror = function(){ fail(new Error('unreadable')); };
      r.readAsDataURL(f);
    });
  }
  /* {file, thumb, data}: data is what is sent. A photo this browser cannot open (some HEIC) goes as it is. */
  function openPhoto(file){
    var out = { file: file, thumb: null, name: file.name || 'Photo' };
    out.ready = (window.createImageBitmap ? createImageBitmap(file) : Promise.reject(new Error('old'))).then(function(img){
      out.thumb = drawn(img, 1000);
      var big = file.size > 500 * 1024 ? drawn(img, 2000) : null;
      if(img.close){ img.close(); }
      return new Promise(function(done){ if(big){ big.toBlob(done, 'image/jpeg', 0.88); } else { done(null); } });
    }).catch(function(){ return null; }).then(function(small){
      out.blob = small && small.size < file.size ? small : file;
      return out;
    });
    return out;
  }

  /* ---------- the chat itself ---------- */
  var TOUCH = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  var CALM = window.matchMedia ? matchMedia('(prefers-reduced-motion:reduce)') : { matches: false };

  function mount(root, src, io){
    var say = io.say, dead = false, timer = null, asked = 0, failedLooks = 0;
    var pic = { can: {}, busy: false, live: null, most: 2000, mostPhoto: 15 * 1024 * 1024 };
    var rows = [], pend = [], live = null, photo = null, loaded = false, stopping = false;

    var cv = el('div', 'cv narrow cv-' + src.kind + (io.docked ? ' docked' : ''));
    var side = el('aside', 'cv-side'), shade = el('div', 'cv-shade'), main = el('div', 'cv-main');
    side.setAttribute('aria-label', 'Past chats');
    cv.appendChild(side); cv.appendChild(shade); cv.appendChild(main);
    root.appendChild(cv);

    /* ---- the bar: past chats, who can answer, new chat ---- */
    var bar = el('div', 'cv-bar'), info = el('div', 'cv-info'), tools = io.tools || bar;
    var pastB = btn('cv-tool cv-past', 'Past chats', 'past', '', function(){ drawer(!cv.classList.contains('open')); });
    pastB.setAttribute('aria-expanded', 'false');
    var freshB = btn('cv-tool cv-fresh', 'New chat', 'fresh', io.tools ? '' : 'New chat', newChat);
    if(io.tools){ var spot = io.tools.querySelector('#reload'); tools.insertBefore(pastB, spot); tools.insertBefore(freshB, spot); bar.appendChild(info); }
    else { bar.appendChild(pastB); bar.appendChild(info); bar.appendChild(freshB); }
    main.appendChild(bar);

    var list = el('div', 'cv-list'), inner = el('div', 'cv-inner'), empty = el('div', 'cv-empty');
    list.setAttribute('role', 'log'); list.setAttribute('aria-live', 'off'); list.setAttribute('aria-label', 'Messages'); list.tabIndex = -1;
    list.appendChild(inner); main.appendChild(list);
    var aloud = el('p', 'cv-aloud'); aloud.setAttribute('role', 'status'); main.appendChild(aloud);

    /* ---- the box ---- */
    var dock = el('div', 'cv-dock');
    var downB = btn('cv-down', 'Go to the newest message', 'down', '', function(){ follow = 'end'; glide(); });
    var downText = el('span'); downB.appendChild(downText); downB.hidden = true;
    dock.appendChild(downB);
    var box = el('form', 'cv-box'), chip = el('div', 'cv-chip'), input = el('textarea', 'cv-input'), pick = el('input'), row = el('div', 'cv-row-tools');
    chip.hidden = true;
    input.rows = 1; input.setAttribute('aria-label', 'Message'); input.setAttribute('enterkeyhint', TOUCH ? 'enter' : 'send');
    pick.type = 'file'; pick.accept = 'image/*'; pick.hidden = true;
    var plus = btn('cv-round', 'Add a photo', 'plus', '', function(){ pick.click(); });
    var count = el('span', 'cv-count'), go = btn('cv-round cv-go', 'Send', 'up', '');
    go.type = 'submit';
    row.appendChild(plus);
    src.controls(row, { focus: function(){ if(!TOUCH){ input.focus(); } }, changed: words });
    row.appendChild(count); row.appendChild(go);
    box.appendChild(chip); box.appendChild(input); box.appendChild(pick); box.appendChild(row);
    dock.appendChild(box);
    var about = el('p', 'cv-about'); dock.appendChild(about);
    main.appendChild(dock);
    function words(){ input.placeholder = src.placeholder(); about.textContent = src.about(); about.hidden = !about.textContent; about.classList.toggle('stays', !!(src.warns && src.warns())); if(loaded){ drawEmpty(); } fit(); }

    /* the buttons in the box keep the keyboard up */
    row.addEventListener('pointerdown', function(e){ if(document.activeElement === input && e.target !== input){ e.preventDefault(); } });

    function over(){ return input.value.trim().length > pic.most; }
    function sending(){ return pend.some(function(p){ return p.state !== 'failed'; }); }
    function ready(){
      var canStop = !!live && pic.can.stop && !sending();
      go.classList.toggle('stop', canStop);
      if(go.dataset.as !== (canStop ? 'stop' : 'send')){
        go.dataset.as = canStop ? 'stop' : 'send';
        go.replaceChild(icon(canStop ? 'stop' : 'up'), go.firstChild);
        go.title = canStop ? 'Stop' : 'Send'; go.setAttribute('aria-label', go.title);
      }
      go.disabled = canStop ? stopping : pic.busy || sending() || !loaded || over() || (!input.value.trim() && !photo) || !src.up(pic);
      var n = input.value.trim().length;
      count.textContent = n > pic.most * 0.85 ? (over() ? (n - pic.most).toLocaleString() + ' too long' : (pic.most - n).toLocaleString() + ' left') : '';
      count.classList.toggle('bad', over());
    }
    function grow(){
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, Math.max(96, Math.round(cv.clientHeight * 0.4))) + 'px';
      stick();
    }
    function setPhoto(file){
      if(file && file.size > pic.mostPhoto * 3){ say('That photo is too big.', true); return; }
      photo = file ? openPhoto(file) : null;
      pick.value = '';
      drawChip();
      if(photo){ var mine = photo; photo.ready.then(function(){ if(photo === mine){ drawChip(); } }); }
    }
    function drawChip(){
      chip.textContent = '';
      chip.hidden = !photo;
      if(photo){
        if(photo.thumb){ var c = drawn(photo.thumb, 160); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The photo to send'); chip.appendChild(c); }
        chip.appendChild(el('span', '', photo.name));
        chip.appendChild(btn('cv-chip-x', 'Remove the photo', 'x', '', function(){ setPhoto(null); }));
      }
      ready(); stick();
    }

    /* ---- where the list is: 'end' follows the newest words, 'turn' follows until his question is at the top, false stays put ---- */
    var follow = 'end', put = -1, gliding = 0, missed = false;
    function end(){ return Math.max(0, list.scrollHeight - list.clientHeight); }
    function goal(){
      if(follow !== 'turn'){ return end(); }
      var mine = inner.querySelectorAll('.cv-msg.me'), last = mine[mine.length - 1];
      return last ? Math.min(end(), Math.max(0, last.offsetTop - 10)) : end();
    }
    function stick(){
      if(follow && Date.now() > gliding){ var to = goal(); if(Math.abs(list.scrollTop - to) > 1){ list.scrollTop = to; } put = list.scrollTop; }
      arrow();
    }
    function glide(){
      if(CALM.matches){ stick(); return; }
      gliding = Date.now() + 450;
      list.scrollTo({ top: goal(), behavior: 'smooth' });
      setTimeout(function(){ gliding = 0; stick(); }, 460);
    }
    function arrow(){
      var away = end() - list.scrollTop > 60;
      if(!away){ missed = false; }
      downB.hidden = !away;
      downText.textContent = away && live ? 'Still writing' : away && missed ? 'New reply' : '';
      downB.classList.toggle('words', !!downText.textContent);
    }
    function onScroll(){
      if(Date.now() < gliding){ return; }
      if(Math.abs(list.scrollTop - put) > 2){ follow = end() - list.scrollTop < 24 ? 'end' : false; put = -1; }   /* he moved it */
      arrow();
    }
    function hand(){ if(gliding){ gliding = 0; put = -1; follow = false; } }   /* a finger or wheel beats a glide */
    list.addEventListener('scroll', onScroll, { passive: true });
    list.addEventListener('wheel', hand, { passive: true });
    /* pulling the messages down puts the keyboard away, as in Messages */
    var touchY = 0;
    list.addEventListener('touchstart', function(e){ hand(); touchY = e.touches[0].clientY; }, { passive: true });
    list.addEventListener('touchmove', function(e){ if(e.touches[0].clientY - touchY > 40 && document.activeElement === input){ input.blur(); } }, { passive: true });

    /* ---- messages ---- */
    function message(m, dayText, reuse){
      var wrap = el('div', 'cv-turn'), n = el('div', 'cv-msg ' + (m.me ? 'me' : 'bot'));
      if(dayText){ wrap.appendChild(el('div', 'cv-day', dayText)); }
      if(m.think){ n.appendChild(thinking(m.think)); }
      if(m.me){
        if(m.photo){ n.appendChild(picture(m.photo)); }
        if(m.text){
          var b = el('div', 'cv-bubble', m.text);
          n.appendChild(b);
          if(m.text.length > 900 || m.text.split('\n').length > 14){
            b.classList.add('long');
            n.appendChild(btn('cv-more', '', '', 'Show more', function(me){ var on = b.classList.toggle('all'); me.firstChild.textContent = on ? 'Show less' : 'Show more'; }));
          }
          b.addEventListener('click', function(){ if(!String(window.getSelection())){ n.classList.toggle('open'); } });
        }
      } else if(m.text){
        var body = reuse || el('div', 'cv-text');
        write(body, m.text, false, say);
        n.appendChild(body);
      }
      if(m.note){ n.appendChild(el('p', 'cv-note' + (m.bad ? ' bad' : ''), m.note)); }
      var foot = el('div', 'cv-foot');
      if(m.text && !m.quiet){ foot.appendChild(btn('cv-act', 'Copy', 'copy', '', function(me){ copyText(m.text, me, say); })); }
      if(m.me && m.text){ foot.appendChild(btn('cv-act', 'Put these words in the box', 'edit', '', function(){ reuseWords(m.text); })); }
      if(!m.me && m.again && pic.can.again){ foot.appendChild(btn('cv-act cv-again', 'Try again', 'again', m.bad ? 'Try again' : '', again)); }
      if(m.tag){ foot.appendChild(el('span', 'cv-tag', m.tag)); }
      var meta = [clock(m.at)].concat(m.meta || []).filter(Boolean).join(' · ');
      if(meta){ foot.appendChild(el('span', 'cv-at', meta)); }
      n.appendChild(foot);
      wrap.appendChild(n);
      return wrap;
    }
    function picture(id){
      var c = thumbs[id];
      if(!c){ return el('div', 'cv-photo-gone', 'Photo'); }
      var b = el('button', 'cv-photo'), t = drawn(c, 520);
      b.type = 'button'; b.setAttribute('aria-label', 'Open the photo');
      b.appendChild(t);
      b.addEventListener('click', function(){ showBig(c, b); });
      return b;
    }
    function showBig(c, from){
      var d = el('dialog', 'cv-big'), x = drawn(c, 1000);
      d.setAttribute('aria-label', 'Photo');
      d.appendChild(x);
      d.addEventListener('click', function(){ d.close(); });
      d.addEventListener('close', function(){ d.remove(); from.focus(); });
      cv.appendChild(d); d.showModal();
    }
    function thinking(text){
      var d = el('details', 'cv-think');
      d.appendChild(el('summary', '', 'Thinking'));
      d.appendChild(el('div', '', text));
      return d;
    }
    function reuseWords(text){
      input.value = input.value.trim() ? input.value.replace(/\s+$/, '') + '\n' + text : text;
      input.focus(); input.setSelectionRange(input.value.length, input.value.length);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function drawEmpty(){
      var bare = !rows.length && !pend.length && !live;
      if(!bare){ if(empty.parentNode){ empty.parentNode.removeChild(empty); } return; }
      var said = src.welcome();
      empty.textContent = '';
      empty.appendChild(el('h2', '', said.title));
      empty.appendChild(el('p', '', said.text));
      if(said.tries){
        var t = el('div', 'cv-tries');
        said.tries.forEach(function(x){ t.appendChild(btn('cv-try', '', '', x, function(){ input.value = ''; reuseWords(x); })); });
        empty.appendChild(t);
      }
      inner.insertBefore(empty, inner.firstChild);
    }
    /* The messages, changing only what changed. After 60 the bot lets the oldest go: those rows go, the rest stay. */
    function drawMessages(ms){
      var before = '', sigs = ms.map(function(m){
        var d = day(m.at), show = d && d !== before ? d : '';
        before = d || before;
        return { m: m, day: show, sig: JSON.stringify([m, show, m.photo && !!thumbs[m.photo]]) };
      });
      if(rows.length && sigs.length && rows[0].bare !== JSON.stringify(ms[0])){
        var first = JSON.stringify(ms[0]);
        for(var k = 1; k < rows.length; k++){
          if(rows[k].bare === first){
            var tall = inner.offsetHeight;
            rows.splice(0, k).forEach(function(r){ inner.removeChild(r.node); });
            if(!follow){ list.scrollTop -= tall - inner.offsetHeight; put = list.scrollTop; }
            break;
          }
        }
      }
      var grew = sigs.length > rows.length, gotReply = false;
      sigs.forEach(function(s, i){
        if(rows[i] && rows[i].sig === s.sig){ return; }
        var last = i === sigs.length - 1, reuse = null;
        if(last && live && !s.m.me && !rows[i]){ reuse = live.body; }   /* the reply that was being written: same words, same nodes */
        var node = message(s.m, s.day, reuse), made = { sig: s.sig, bare: JSON.stringify(s.m), node: node };
        if(rows[i]){ inner.replaceChild(node, rows[i].node); }
        else {
          inner.insertBefore(node, rows.length ? rows[rows.length - 1].node.nextSibling : inner.firstChild);
          if(!s.m.me && loaded){ gotReply = true; }
        }
        rows[i] = made;
      });
      rows.splice(sigs.length).forEach(function(r){ inner.removeChild(r.node); });
      rows.forEach(function(r, i){ r.node.classList.toggle('last', i === rows.length - 1); });
      if(grew && gotReply){ aloud.textContent = 'Reply ready'; setTimeout(function(){ aloud.textContent = ''; }, 3000); if(follow === false){ missed = true; } }
      return gotReply;
    }

    /* ---- the reply being written ---- */
    function drawLive(l){
      if(!l){ if(live){ if(live.node.parentNode){ inner.removeChild(live.node); } cancelAnimationFrame(live.frame); live = null; stopping = false; } return; }
      if(!live){
        live = { node: el('div', 'cv-turn cv-live'), body: el('div', 'cv-text'), shown: 0, text: '', frame: 0 };
        var n = el('div', 'cv-msg bot');
        live.think = thinking(''); live.think.hidden = true;
        live.dots = el('div', 'cv-dots'); [0, 1, 2].forEach(function(){ live.dots.appendChild(el('i')); });
        live.foot = el('div', 'cv-foot'); live.tag = el('span', 'cv-tag'); live.at = el('span', 'cv-at');
        live.foot.appendChild(live.tag); live.foot.appendChild(live.at);
        [live.think, live.body, live.dots, live.foot].forEach(function(x){ n.appendChild(x); });
        live.node.appendChild(n);
      }
      if(live.node.parentNode !== inner || live.node.nextSibling){ inner.appendChild(live.node); }
      if((l.text || '').indexOf(live.text) !== 0){ live.shown = 0; }   /* a new step: other words */
      live.text = l.text || '';
      live.since = Date.now() - (l.for_s || 0) * 1000;
      live.l = l;
      live.think.hidden = !l.think;
      if(l.think){ live.think.lastChild.textContent = l.think; }
      live.tag.textContent = l.tag || ''; live.tag.hidden = !l.tag;
      if(l.stopping){ stopping = true; }
      tick();
      if(CALM.matches || document.hidden){ live.shown = live.text.length; }
      if(!live.frame){ live.then = performance.now(); live.frame = requestAnimationFrame(type); }
    }
    /* The words come in lumps, two or three a second; they are let out evenly so they read as typing */
    function type(now){
      if(!live){ return; }
      live.frame = 0;
      var left = live.text.length - live.shown, gap = now - live.then;
      if(left > 0 && gap < 33){ live.frame = requestAnimationFrame(type); return; }
      live.then = now;
      if(left > 0){
        live.shown += Math.max(1, Math.ceil(left * Math.min(1, gap / 320)));
        if(/[\ud800-\udbff]/.test(live.text.charAt(live.shown - 1))){ live.shown++; }
      }
      var text = live.text.slice(0, live.shown);
      if(text !== live.drawn){ live.drawn = text; write(live.body, text, true, say); }
      live.dots.hidden = !!text;
      stick();
      if(live.shown < live.text.length){ live.frame = requestAnimationFrame(type); }
    }
    function tick(){
      if(!live || !live.l){ return; }
      var s = (Date.now() - live.since) / 1000;
      live.at.textContent = failedLooks > 1 ? 'No answer from the bot. Trying again.' : stopping ? 'Stopping' :
        [src.doing(live.l)].concat(s > 3 ? [secs(s)] : []).join(' · ');
    }
    var ticker = setInterval(tick, 1000);

    /* ---- his message, from the moment he sends it ---- */
    function drawPending(p){
      var n = message({ me: true, text: p.text, quiet: true, photo: '' }, '', null), m = n.querySelector('.cv-msg'), foot = n.querySelector('.cv-foot');
      foot.textContent = '';
      if(p.thumb){ var c = drawn(p.thumb, 520), f = el('div', 'cv-photo'); f.appendChild(c); m.insertBefore(f, m.firstChild); }
      else if(p.photo){ m.insertBefore(el('div', 'cv-photo-gone', 'Photo'), m.firstChild); }
      m.classList.add('open', p.state);
      if(p.state === 'failed'){
        foot.appendChild(el('span', 'cv-unsent', (p.unsure ? 'No answer, so it may not have gone through' : 'Not sent') + (p.why ? ': ' + p.why : '')));
        foot.appendChild(btn('cv-act', '', 'again', 'Try again', function(){ if(!pic.busy && !sending()){ deliver(p); } else { say('Wait for the reply to end, then try again.', true); } }));
        foot.appendChild(btn('cv-act', '', 'edit', 'Edit', function(){ drop(p); reuseWords(p.text); if(p.photo){ photo = p.photo; drawChip(); } }));
      } else { foot.appendChild(el('span', 'cv-at', p.photo ? 'Sending the photo' : 'Sending')); }
      if(p.node){ inner.replaceChild(n, p.node); } else { inner.appendChild(n); }
      p.node = n;
    }
    function drop(p){ pend.splice(pend.indexOf(p), 1); if(p.node){ inner.removeChild(p.node); } if(loaded){ drawEmpty(); } ready(); }
    function same(p){ return rows.filter(function(r){ var m = JSON.parse(r.bare); return m.me && (m.text || '') === p.text; }).length; }
    function send(){
      if(go.classList.contains('stop')){ stop(); return; }
      if(go.disabled){
        if(pic.busy && input.value.trim()){ say(live ? 'Still answering. Press stop, or wait for it to end.' : 'Still answering in another chat.', true); }
        return;
      }
      var p = { text: input.value.trim(), photo: photo, thumb: photo && photo.thumb, extra: src.extra() };
      input.value = ''; photo = null; drawChip(); grow();
      pend.push(p);
      deliver(p);
    }
    function deliver(p){
      p.state = 'sending'; p.why = ''; p.unsure = false; p.before = same(p);
      drawEmpty(); drawPending(p); ready();
      follow = 'turn'; put = list.scrollTop; stick();
      (p.photo ? p.photo.ready.then(function(o){
        if(o.blob.size > pic.mostPhoto){ throw new Error('big'); }
        return readFile(o.blob);
      }) : Promise.resolve('')).then(function(data){
        return src.send(p.text, data, p.extra);
      }).then(function(r){
        if(dead){ return; }
        if(r.status !== 200 || !r.body || r.body.started === false){
          fail(p, r.status === 200 && r.body && r.body.why || '');
          return;
        }
        if(window.Steady && Steady.sent){
          Steady.sent(src.kind);
          if(input.value){ input.dispatchEvent(new Event('input', { bubbles: true })); }   /* what he typed meanwhile is kept again */
        }
        p.state = 'sent';
        var now = src.sent(r.body);
        if(now){ apply(now); } else { look(); }
      }, function(e){
        if(dead){ return; }
        var m = e && e.message || '';
        p.unsure = /may have gone|may or may not|not be done twice|went through|still working|middle of that/.test(m);   /* steady.js: it can't tell */
        fail(p, m === 'unreadable' ? 'that photo could not be read' : m === 'big' ? 'that photo is over 15 MB' : '');
        look();   /* the bot may have it although its answer was lost: then the row goes and the real one shows */
      });
    }
    function fail(p, why){ p.state = 'failed'; p.why = why; drawPending(p); ready(); stick(); }

    /* ---- what the bot says ---- */
    function apply(now){
      if(dead){ return; }
      failedLooks = 0;
      ['can', 'most', 'mostPhoto', 'lights'].forEach(function(k){ if(now[k] != null){ pic[k] = now[k]; } });
      pic.busy = !!now.busy;
      if(now.messages){
        var first = !loaded, sent = pend.filter(function(p){ return p.state === 'sent'; })[0];
        if(sent && sent.thumb){
          var withPhoto = now.messages.filter(function(m){ return m.me && m.photo; }).pop();
          if(withPhoto){ keepThumb(withPhoto.photo, sent.thumb); }
        }
        drawMessages(now.messages);
        loaded = true;
        pend.slice().forEach(function(p){ if(p.state === 'sent' || (p.state === 'failed' && same(p) > p.before)){ drop(p); } });
        pend.forEach(function(p){ inner.appendChild(p.node); });
        if(first){ follow = 'end'; if(src.keeps(pic) && !now.chats && !pastSig){ past(); } }
      }
      drawLive(now.live);
      if(loaded){ drawEmpty(); }
      src.info(info, pic);
      pastB.hidden = !src.keeps(pic); cv.classList.toggle('no-past', pastB.hidden);
      ready(); fit(); stick();
      if(now.chats && !find.value.trim()){ drawPast(now.chats); }
      again1(now.next);
    }
    function again1(ms){ clearTimeout(timer); if(ms && !dead){ timer = setTimeout(look, ms); } }
    function look(){
      clearTimeout(timer);
      if(dead){ return; }
      if(!io.alive()){ leave(); return; }
      if(document.hidden){ return; }      /* asked again when he comes back */
      var mine = ++asked;
      src.look(pic).then(function(now){
        if(dead || mine !== asked){ return; }   /* a late answer to an older question, maybe about another chat */
        if(src.took){ src.took(now); }
        apply(now);
      }).catch(function(e){
        if(dead || mine !== asked || (e && e.message === 'signed out')){ return; }
        failedLooks++;
        if(!loaded){ empty.textContent = ''; empty.appendChild(el('p', '', 'The chat could not be read just now. Trying again.')); inner.appendChild(empty); }
        tick();
        again1(Math.min(15000, 1500 * failedLooks));
      });
    }
    function stop(){
      stopping = true; ready(); tick();
      src.stop().then(function(r){ if(r.status !== 200){ stopping = false; } look(); }, function(){ stopping = false; ready(); });
    }
    function again(b){
      if(pic.busy || sending()){ return; }
      b.disabled = true;
      src.again().then(function(r){
        b.disabled = false;
        if(r.status !== 200){ return; }
        if(r.body.started === false){ say(r.body.why || 'That did not work.', true); return; }
        follow = 'turn'; put = list.scrollTop;
        var now = src.sent(r.body);
        if(now){ apply(now); } else { look(); }
      }, function(){ b.disabled = false; });
    }
    /* a different chat is on show: start clean, at its end */
    function reset(){
      asked++;
      rows.forEach(function(r){ inner.removeChild(r.node); }); rows = [];
      pend.slice().forEach(drop);
      drawLive(null);
      loaded = false; follow = 'end'; missed = false;
    }
    var armed = 0;
    function newChat(){
      if(!rows.length && !pend.length){ drawer(false); input.focus(); return; }
      if(!src.keeps(pic) && (Date.now() - armed > 4000 || Date.now() - armed < 450)){ armed = armed && Date.now() - armed < 450 ? armed : Date.now(); say('Tap New chat again to clear this one.'); return; }
      armed = 0;
      src.fresh().then(function(now){
        if(!now || dead){ return; }
        reset(); drawer(false); apply(now); input.focus();
        if(find.value){ find.value = ''; } past();
      }, function(){});
    }

    /* ---- past chats: a column on a wide screen, a drawer on a narrow one ---- */
    var top = el('div', 'cv-side-top'), find = el('input', 'cv-find'), pastList = el('div', 'cv-past-list'), findTimer = null, pastRun = 0, pastSig = '';
    find.type = 'search'; find.placeholder = 'Search chats'; find.setAttribute('aria-label', 'Search chats'); find.setAttribute('enterkeyhint', 'search');
    top.appendChild(find);
    top.appendChild(btn('cv-tool cv-side-new', 'New chat', 'fresh', '', newChat));
    top.appendChild(btn('cv-tool cv-side-x', 'Close', 'x', '', function(){ drawer(false); }));
    side.appendChild(top); side.appendChild(pastList);
    find.addEventListener('input', function(){ clearTimeout(findTimer); findTimer = setTimeout(past, 220); });
    find.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); past(); } });
    function past(){
      if(dead || !src.keeps(pic)){ return; }
      var mine = ++pastRun, words1 = find.value.trim();
      src.past(words1, pic).then(function(chats){ if(!dead && mine === pastRun){ drawPast(chats, words1); } }, function(){});
    }
    function group(t){
      var d = new Date(); d.setHours(0, 0, 0, 0);
      var gap = d.getTime() / 1000 - t;
      return gap <= 0 ? 'Today' : gap <= 86400 ? 'Yesterday' : gap <= 6 * 86400 ? 'This week' : 'Older';
    }
    function drawPast(chats, words1){
      var sig = JSON.stringify([chats, words1, src.open()]);
      if(sig === pastSig || pastList.querySelector('.cv-rename')){ return; }
      if(pastList.querySelector('.armed')){ return; }   /* he is about to delete one: not under his finger */
      pastSig = sig;
      var was = pastList.scrollTop;
      pastList.textContent = '';
      if(!chats.length){ pastList.appendChild(el('p', 'cv-none', words1 ? 'No chat has those words.' : src.none)); return; }
      var head = '';
      chats.forEach(function(c){
        var g = group(c.updated);
        if(g !== head){ pastList.appendChild(el('h3', '', g)); head = g; }
        var r = el('div', 'cv-old' + (c.id === src.open() ? ' on' : ''));
        var b = el('button', 'cv-old-open'); b.type = 'button';
        b.appendChild(el('span', 'cv-old-title', c.title));
        if(c.hit){ b.appendChild(el('span', 'cv-old-hit', c.hit)); }
        b.addEventListener('click', function(){
          b.disabled = true;
          src.go(c.id).then(function(now){
            b.disabled = false;
            if(!now || dead){ return; }
            reset(); drawer(false); if(now !== true){ apply(now); } else { look(); }
            past();
          }, function(){ b.disabled = false; });
        });
        r.appendChild(b);
        if(src.rename && pic.can.rename){ r.appendChild(btn('cv-old-act', 'Rename', 'edit', '', function(){ rename(r, c); })); }
        var armedAt = 0, x = btn('cv-old-act', 'Delete', 'x', '', function(){
          if(!x.classList.contains('armed')){
            armedAt = Date.now(); x.classList.add('armed'); x.textContent = 'Delete?';
            setTimeout(function(){ if(x.isConnected && x.classList.contains('armed')){ x.classList.remove('armed'); x.textContent = ''; x.appendChild(icon('x')); } }, 3500);
            return;
          }
          if(Date.now() - armedAt < 450){ return; }   /* a double click is one click */
          x.classList.remove('armed');
          src.del(c.id).then(function(ok){ if(!ok){ return; } if(ok === 'open'){ reset(); look(); } pastSig = ''; past(); }, function(){});
        });
        r.appendChild(x);
        pastList.appendChild(r);
      });
      pastList.scrollTop = was;
    }
    function rename(r, c){
      var i = el('input', 'cv-rename'), done = false;
      i.value = c.title; i.maxLength = 60; i.setAttribute('aria-label', 'Name of the chat');
      r.textContent = ''; r.appendChild(i); i.focus(); i.select();
      function finish(save){
        if(done){ return; } done = true;
        var name = i.value.trim();
        function back(){ if(i.parentNode){ i.remove(); } pastSig = ''; past(); }
        if(save && name && name !== c.title){ src.rename(c.id, name).then(back, back); } else { back(); }
      }
      i.addEventListener('keydown', function(e){ if(e.key === 'Enter' && !e.isComposing){ finish(true); } if(e.key === 'Escape'){ e.stopPropagation(); finish(false); } });
      i.addEventListener('blur', function(){ finish(true); });
    }
    function drawer(on){
      var was = cv.classList.contains('open');
      cv.classList.toggle('open', on);
      pastB.setAttribute('aria-expanded', on ? 'true' : 'false');
      if(on){ input.blur(); past(); }
      else if(was && side.contains(document.activeElement)){ pastB.focus(); }
    }
    shade.addEventListener('click', function(){ drawer(false); });
    function onKey(e){ if(e.key === 'Escape' && cv.classList.contains('open')){ drawer(false); } }
    document.addEventListener('keydown', onKey);

    /* ---- typing, pasting, dropping ---- */
    box.addEventListener('submit', function(e){ e.preventDefault(); send(); });
    input.addEventListener('input', function(){ grow(); ready(); });
    input.addEventListener('keydown', function(e){
      if(e.isComposing){ return; }
      if(e.key === 'Escape' && !cv.classList.contains('open')){ e.stopPropagation(); input.blur(); return; }   /* out of the box, so the page's own keys work again */
      if(e.key === 'Enter' && !e.shiftKey && !TOUCH){ e.preventDefault(); if(!go.classList.contains('stop')){ send(); } else if(input.value.trim()){ say('Still answering. Press stop, or wait for it to end.', true); } }
      if(e.key === 'ArrowUp' && !input.value && rows.length){   /* up in an empty box: his last words again */
        var mine = rows.map(function(r){ return JSON.parse(r.bare); }).filter(function(m){ return m.me && m.text; }).pop();
        if(mine){ e.preventDefault(); reuseWords(mine.text); }
      }
    });
    function image(files){ return Array.prototype.filter.call(files || [], function(f){ return /^image\//.test(f.type); })[0]; }
    pick.addEventListener('change', function(){ if(pick.files && pick.files[0]){ setPhoto(pick.files[0]); } });
    input.addEventListener('paste', function(e){ var f = image(e.clipboardData && e.clipboardData.files); if(f){ e.preventDefault(); setPhoto(f); } });
    function files(e){ return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
    cv.addEventListener('dragover', function(e){ if(files(e)){ e.preventDefault(); cv.classList.add('drop'); } });
    cv.addEventListener('dragleave', function(e){ if(!cv.contains(e.relatedTarget)){ cv.classList.remove('drop'); } });
    cv.addEventListener('drop', function(e){
      if(!files(e)){ return; }
      e.preventDefault(); cv.classList.remove('drop');
      var f = image(e.dataTransfer.files);
      if(f){ setPhoto(f); input.focus(); } else { say('Only photos can be added here.', true); }
    });

    /* ---- the size: from under the header down to the tabs, or to the keyboard ---- */
    /* iOS slides the keyboard over the page, or shrinks the page with it, depending on the version, so "keyboard up" is:
       the chat's box has focus on a touch screen, or the visible height is well under the tallest seen without focus. */
    var vv = window.visualViewport, tall = 0, html = document.documentElement, fitTimers = [];
    if(!io.docked){ html.classList.add('cv-lock'); }
    function fit(){
      if(dead){ return; }
      cv.classList.toggle('narrow', cv.clientWidth < 760);
      if(io.docked){ stick(); return; }
      var h = vv ? vv.height : window.innerHeight, off = vv ? vv.offsetTop : 0, a = document.activeElement;
      if(vv && vv.scale > 1.05){ return; }     /* pinched in: leave it */
      var typing = TOUCH && a && cv.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName);
      if(!typing){ tall = Math.max(tall, h); }
      var keyed = !!typing || (TOUCH && tall - h > 120);
      html.classList.toggle('cv-keyed', keyed);
      html.style.setProperty('--cv-vh', Math.round(h) + 'px');
      html.style.setProperty('--cv-off', Math.round(off) + 'px');
      if(window.scrollY){ window.scrollTo(0, 0); }
      var from = cv.getBoundingClientRect().top, floor = off + h, tabs = document.getElementById('tabs');
      var t = tabs && !tabs.hidden ? tabs.getBoundingClientRect() : null;
      var barred = t && t.height && t.width > window.innerWidth * 0.5 && t.top > from + 100;
      if(barred){ floor = Math.min(floor, t.top); }
      cv.classList.toggle('bare', !barred && !keyed);      /* nothing under the box: keep off the home bar */
      var tallNow = Math.max(200, Math.floor(floor - from));
      if(cv.style.height !== tallNow + 'px'){ cv.style.height = tallNow + 'px'; }
      stick();
    }
    function fitSoon(){ fitTimers.forEach(clearTimeout); fitTimers = [0, 80, 350, 700].map(function(ms){ return setTimeout(fit, ms); }); }
    function turned(){ tall = 0; fitSoon(); }
    if(vv){ vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', turned);
    cv.addEventListener('focusin', fitSoon);
    cv.addEventListener('focusout', fitSoon);
    var sized = window.ResizeObserver ? new ResizeObserver(function(all){ if(all.some(function(x){ return x.target === cv; })){ fit(); } else { stick(); } }) : null;
    if(sized){ sized.observe(cv); sized.observe(list); sized.observe(inner); }

    function back(){ if(!document.hidden){ look(); fitSoon(); } }
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    window.addEventListener('steady:back', back);
    /* the No signal bar takes a row */
    var signal = document.querySelector('.steady-bar'), signalMoved = new MutationObserver(function(){ requestAnimationFrame(fit); });
    if(signal){ signalMoved.observe(signal, { attributes: true, attributeFilter: ['hidden'] }); }

    var gone = new MutationObserver(function(){ if(!cv.isConnected){ leave(); } });
    gone.observe(io.docked ? document.body : document.getElementById('view') || document.body, { childList: true, subtree: true });
    function leave(){
      if(dead){ return; }
      dead = true;
      clearTimeout(timer); clearTimeout(findTimer); clearInterval(ticker); fitTimers.forEach(clearTimeout);
      if(live){ cancelAnimationFrame(live.frame); }
      gone.disconnect(); if(sized){ sized.disconnect(); }
      if(vv){ vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
      window.removeEventListener('resize', fit); window.removeEventListener('orientationchange', turned); window.removeEventListener('online', back);
      document.removeEventListener('visibilitychange', back); document.removeEventListener('keydown', onKey);
      signalMoved.disconnect(); window.removeEventListener('steady:back', back);
      if(!io.docked){ html.classList.remove('cv-lock', 'cv-keyed'); html.style.removeProperty('--cv-vh'); html.style.removeProperty('--cv-off'); }
      [pastB, freshB].forEach(function(b){ if(b.parentNode){ b.parentNode.removeChild(b); } });
    }

    words(); ready(); fit(); fitSoon(); look();
    if(window.Steady && Steady.draft){ Steady.draft(input, src.kind); grow(); ready(); }
    if(io.focus || (!TOUCH && !io.docked)){ input.focus({ preventScroll: true }); }
    return leave;
  }

  function flags(names){ var out = {}; (names || []).forEach(function(n){ out[n] = true; }); return out; }
  function seg(parent, label, choices, picked, onPick){
    var s = el('div', 'cv-seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', label);
    choices.forEach(function(c){
      var b = btn('', '', '', c[1], function(){ s.set(c[0]); onPick(c[0]); });
      b.dataset.id = c[0]; s.appendChild(b);
    });
    s.set = function(id){ Array.prototype.forEach.call(s.children, function(b){ b.setAttribute('aria-pressed', b.dataset.id === id ? 'true' : 'false'); }); };
    s.set(picked);
    parent.appendChild(s);
    return s;
  }

  /* ---------- the Assistant ----------
     Claude is the default each time the chat opens and is the same as texting it: its tools, its rules, and a yes counts.
     Local is the model on his desktop, or on his Mac when the desktop is off, only offered while the bot runs at home: no
     tools, and a yes there is not a yes. ?who=1 says which machine it is now, for the switch; each reply names its own.
     GET /panel/chat (?live=1 the reply so far, ?old=1&find= past chats); chat_send, chat_stop, chat_again, chat_clear,
     chat_open, chat_delete. */
  function assistant(root, io){
    var SIDE = { desk: 'Desktop', mac: 'Mac' };
    var model = 'claude', picker = null, changed = null, wasBusy = false, who = null, asked = 0, cans = null;
    function machine(){ return who && SIDE[who.machine] || ''; }
    function lookWho(can){
      /* asked on its own, because a machine that is off takes seconds to not answer; the chat never waits for it */
      if(!can || !can.who || Date.now() - asked < 15000){ return; }
      asked = Date.now();
      io.ask('/panel/chat?who=1').then(function(r){
        if(r.status !== 200 || !r.body || typeof r.body.machine !== 'string'){ return; }
        who = r.body;
        picker.lastChild.textContent = 'Local (' + (machine() || 'offline') + ')';
        changed();
      }, function(){});
    }
    function line(m){
      var note = m.stopped ? 'Stopped.' + (m.used ? ' Anything it had already done stays done.' : '') : '';
      return { me: m.who === 'you', text: m.stopped && m.text === 'Stopped.' ? '' : m.text || '', photo: m.photo || '', at: stamp(m.at), tag: m.model === 'local' && m.who !== 'you' ? 'Local' + (SIDE[m.machine] ? ' · ' + SIDE[m.machine] : '') : '',
               note: note, bad: !!(m.failed || m.stopped), again: !!(m.failed || m.stopped || m.model === 'local') };
    }
    function now(b){
      var can = flags(b.can);
      wasBusy = !!b.busy;
      if(b.local === false && model === 'local'){ model = 'claude'; picker.set(model); changed(); }
      if(b.local != null){ picker.hidden = !b.local; }
      cans = can;
      if(b.local){ lookWho(can); }
      return { messages: (b.messages || []).map(line), busy: b.busy, can: can, most: b.most, mostPhoto: b.most_photo,
               live: b.busy ? b.live || { text: '', model: '' } : null, next: b.busy ? (can.live ? 450 : 2500) : 0 };
    }
    return mount(root, {
      kind: io.kind || 'chat', none: 'No past chats yet. New chat puts the open one here.',
      controls: function(row, up){
        changed = up.changed;
        picker = seg(row, 'Who answers', [['claude', 'Claude'], ['local', 'Local']], model, function(id){ model = id; if(id === 'local'){ lookWho(cans); } up.changed(); up.focus(); });
        picker.hidden = true;
      },
      placeholder: function(){ return model === 'local' ? 'Message ' + (machine() ? 'the ' + machine().replace('Desktop', 'desktop') : 'Local') : 'Message your Assistant'; },
      about: function(){ return model === 'local' ? (who && !machine() ? 'Neither home computer can answer right now.' : 'Local can only talk. It can\'t do anything, and a yes here approves nothing.') :
        'Same as texting your Assistant. If it asks before sending or doing something, a yes here is the go-ahead.'; },
      warns: function(){ return model === 'local'; },
      welcome: function(){
        return model === 'local' ? { title: 'Ask ' + (machine() ? 'the ' + machine().replace('Desktop', 'desktop') : 'Local'), text: 'Free and private. It can only talk, and it only knows what you type.' } :
          { title: 'What can I help with?', text: 'Anything you would text your Assistant.', tries: ['What is due this week?', 'What is on my list today?', 'Any news in my inbox?'] };
      },
      info: function(){}, up: function(){ return true; }, keeps: function(p){ return !!p.can.old; },
      doing: function(l){ return l.using ? 'Using ' + l.using : l.text ? 'Writing' : 'Thinking'; },
      extra: function(){ return { model: model }; },
      look: function(p){
        if(wasBusy && p.can.live){
          return io.ask('/panel/chat?live=1').then(function(r){
            if(r.status !== 200){ throw new Error('unread'); }
            if(!r.body.busy){ return whole(); }
            return { busy: true, live: r.body.live || { text: '' }, next: 450 };
          });
        }
        return whole();
      },
      send: function(text, photo, extra){
        var args = { text: text, model: extra.model };
        if(photo){ args.photo = photo; }
        return io.press('chat_send', args);
      },
      sent: function(b){ wasBusy = !!b.messages; return b.messages && { messages: b.messages.map(line), busy: true, live: { text: '', for_s: 0 }, next: 450 }; },
      stop: function(){ return io.press('chat_stop', {}); },
      again: function(){ return io.press('chat_again', {}); },
      fresh: function(){
        return io.press('chat_clear', {}).then(function(r){
          if(r.status !== 200){ return null; }
          if(!r.body.ok){ io.say(r.body.why || 'Not cleared.', true); return null; }
          io.say(r.body.kept ? 'New chat. The old one is in Past chats.' : 'New chat.');
          return { messages: [], busy: false, live: null };
        });
      },
      open: function(){ return ''; },
      past: function(words){ return io.ask('/panel/chat?old=1&find=' + encodeURIComponent(words)).then(function(r){ if(r.status !== 200){ throw new Error('unread'); } return r.body.chats || []; }); },
      go: function(id){
        return io.press('chat_open', { id: id }).then(function(r){
          if(r.status !== 200){ return null; }
          if(!r.body.ok){ io.say(r.body.why || 'That chat could not be opened.', true); return null; }
          return r.body.messages ? { messages: r.body.messages.map(line), busy: false, live: null } : true;
        });
      },
      del: function(id){ return io.press('chat_delete', { id: id }).then(function(r){ if(r.status === 200 && !r.body.ok){ io.say(r.body.why, true); } return r.status === 200 && r.body.ok; }); }
    }, io);
    function whole(){ return io.ask('/panel/chat').then(function(r){ if(r.status !== 200){ throw new Error('unread'); } return now(r.body); }); }
  }

  /* ---------- Hermes and the models at home ----------
     The bot (deskchat.py) picks who answers: Hermes, then the desktop, the Mac, then Claude Haiku. Each reply names the
     machine that wrote it. GET /panel/qchat; qchat_send, qchat_stop, qchat_again, qchat_rename, qchat_delete. */
  function lab(root, io){
    var SIDE = { hermes: 'Hermes', desk: 'Desktop', mac: 'Mac', claude: 'Claude' };
    var DOING = { starting: 'Starting', thinking: 'Thinking', writing: 'Writing', working: 'Working with its tools' };
    var id = '', isNew = false, harder = false, rev = '', names = {}, last = {}, lit = '';
    function line(m){
      var meta = [], me = m.who === 'you';
      if(!me){
        if(m.seconds != null){ meta.push(secs(m.seconds)); }
        if(m.tok_s != null){ meta.push(Math.round(m.tok_s) + ' tok/s'); }
        if(m.skipped && m.skipped.length){ meta.push(m.skipped.map(function(k){ return SIDE[k] || k; }).join(' and ') + ' did not answer'); }
      }
      return { me: me, text: m.text || '', photo: m.photo || '', at: stamp(m.at), think: m.think || '', tag: me ? (m.think_harder ? 'Think harder' : '') : names[m.machine] || 'Qwen',
               meta: meta, note: [m.why, m.note].filter(Boolean).join(' '), bad: !!m.why, again: !me };
    }
    function now(b){
      names = b.names || names; last = b.status || last;
      if(isNew && !(b.current && id)){ return { can: caps(b), busy: b.busy, live: null, lights: last, chats: b.chats, messages: [], most: b.most, mostPhoto: b.most_photo, next: b.busy ? 1500 : 20000 }; }
      var c = b.current;
      return { id: b.active || '', rev: b.rev || '', messages: b.same ? null : (b.messages || []).map(line), busy: b.busy, can: caps(b), most: b.most, mostPhoto: b.most_photo, lights: last, chats: b.chats,
               live: c ? { text: c.text, think: c.think, for_s: c.for_s, state: c.state, tag: names[c.machine] || '' } : null, next: b.busy ? 350 : 20000 };
    }
    function caps(b){ var c = flags(b.can); c.stop = true; return c; }
    function get(query){ return io.ask('/panel/qchat' + query).then(function(r){ if(r.status !== 200 || !r.body){ throw new Error('unread'); } return r.body; }); }
    return mount(root, {
      kind: 'qchat', none: 'No chats yet.',
      took: function(n){ if(n.id && !id && !isNew){ id = n.id; } if(n.id && n.id === id){ rev = n.rev; } },
      controls: function(row, up){
        var b = btn('cv-switch', '', '', 'Think harder', function(){ harder = !harder; b.setAttribute('aria-pressed', harder ? 'true' : 'false'); up.focus(); });
        b.setAttribute('aria-pressed', 'false');
        row.appendChild(b);
      },
      placeholder: function(){ return last.hermes && !last.hermes.ok ? 'Message the model at home' : 'Message Hermes'; },
      about: function(){ return ''; },
      welcome: function(){ return { title: 'Ask Hermes anything', text: 'It has its own tools and browser. If the desktop is off, a plain model answers and the reply says which.' }; },
      info: function(into, p){
        var s = p.lights || {}, sig = JSON.stringify(s);
        if(sig === lit){ return; } lit = sig;
        into.textContent = '';
        ['hermes', 'desk', 'mac', 'claude'].forEach(function(k){
          if(!s[k]){ return; }
          var l = el('span', 'cv-light' + (s[k].ok ? ' ok' : s[k].standby ? ' standby' : ''));
          l.appendChild(el('i')); l.appendChild(el('span', '', SIDE[k]));
          l.title = SIDE[k] + ': ' + (s[k].ok ? 'ready' : s[k].why || 'off');
          l.appendChild(el('span', 'cv-aloud', s[k].ok ? 'ready' : s[k].standby ? 'standby' : 'off'));
          into.appendChild(l);
        });
      },
      up: function(p){ var s = p.lights || {}; return Object.keys(SIDE).some(function(k){ return s[k] && s[k].ok; }); },
      keeps: function(){ return true; },
      doing: function(l){ return DOING[l.state] || 'Working'; },
      extra: function(){ return { think_harder: harder, id: isNew ? '' : id }; },
      look: function(){ return get('?id=' + encodeURIComponent(id) + (rev ? '&have=' + rev : '')).then(now); },
      send: function(text, photo, extra){
        var args = { text: text, think_harder: extra.think_harder, id: extra.id };
        if(photo){ args.photo = photo; }
        return io.press('qchat_send', args);
      },
      sent: function(b){ id = b.id || id; isNew = false; rev = ''; return null; },
      stop: function(){ return io.press('qchat_stop', {}); },
      again: function(){ return io.press('qchat_again', { id: id }); },
      fresh: function(){ id = ''; isNew = true; rev = ''; return Promise.resolve({ messages: [], busy: false, live: null, next: 400 }); },
      open: function(){ return isNew ? '' : id; },
      past: function(words, p){
        return get('?id=' + encodeURIComponent(id) + (words ? '&find=' + encodeURIComponent(words) : '') + (rev ? '&have=' + rev : '')).then(function(b){
          var all = b.chats || [];
          return words && !p.can.find ? all.filter(function(c){ return c.title.toLowerCase().indexOf(words.toLowerCase()) >= 0; }) : all;
        });
      },
      go: function(other){ id = other; isNew = false; rev = ''; return Promise.resolve(true); },
      rename: function(which, title){ return io.press('qchat_rename', { id: which, title: title }); },
      del: function(which){
        return io.press('qchat_delete', { id: which }).then(function(r){
          if(r.status !== 200){ return false; }
          if(r.body.ok === false){ io.say(r.body.why || 'Could not delete it.', true); return false; }
          if(which === id){ id = ''; rev = ''; isNew = false; return 'open'; }
          return true;
        });
      }
    }, io);
  }

  return { assistant: assistant, lab: lab, write: write, blocks: blocks };
})();
