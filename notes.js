/* Notes: the library and the notebook screen (the panel's Notes tab and the phone's Notes tab, Dec 13 2026).
   Amil's own GoodNotes: notebooks in folders, pages on paper of his choice, a pencil that writes without the page
   zooming or getting selected, PDFs to write on, export to PDF and to a backup file, and his GoodNotes notebooks
   brought in from the GoodNotes folders in his Google Drive (read only: Drive is never changed).
   - notes-store.js keeps everything (this device first, then the bot), notes-ink.js is the page you write on,
     notes-pdf.js reads and writes PDFs. This file is the screens.
   - Every value from the bot or a file goes on the page as text, never as HTML. Every button that changes
     something goes through the host's press(), so it is in the panel's log.
   NotesApp.mount(root, host) draws the library into root. host = { ask, press, say(text, bad) }. */
(function(){
  'use strict';
  var I, PDF, store = null, host = null;
  var COVERS = { green: '#2f7a52', blue: '#2f5d9e', orange: '#d9822b', pink: '#d4588f', yellow: '#e8c547', gray: '#7c8288', black: '#26282b', white: '#eceae4' };
  var PAPERS = [['blank', 'Blank'], ['lined', 'Lined'], ['narrow', 'Narrow lines'], ['grid', 'Graph'], ['dots', 'Dots'], ['cornell', 'Cornell'], ['music', 'Music']];
  var COLORS = [['white', 'White'], ['cream', 'Cream'], ['gray', 'Gray'], ['dark', 'Dark'], ['black', 'Black']];
  var SIZES = [['letter', 'Letter', 612, 792], ['landscape', 'Letter, sideways', 792, 612], ['a4', 'A4', 595.28, 841.89]];
  var NS = 'http://www.w3.org/2000/svg';
  var ICONS = {
    back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', more: 'M5 12h.01M12 12h.01M19 12h.01',
    pages: 'M4 4h7v9H4zM13 4h7v9h-7zM4 15h7v5H4zM13 15h7v5h-7z', share: 'M12 15V3M7 8l5-5 5 5M5 13v8h14v-8',
    folder: 'M3 6h7l2 2h9v11H3z', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.8-4.8',
    up: 'M12 19V5M5 12l7-7 7 7', down: 'M12 5v14M5 12l7 7 7-7', copy: 'M8 8h12v12H8zM4 16V4h12', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    import: 'M12 3v12M7 10l5 5 5-5M5 21h14', drive: 'M8 3h8l6 11-4 7H6l-4-7z'
  };

  function el(tag, cls, text){ var n = document.createElement(tag); if(cls){ n.className = cls; } if(text != null && text !== ''){ n.textContent = String(text); } return n; }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }
  function icon(name){
    var s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    p.setAttribute('d', ICONS[name]); s.appendChild(p); return s;
  }
  function btn(parent, text, cls, onTap, iconName){
    var b = el('button', 'nb-btn' + (cls ? ' ' + cls : '')); b.type = 'button';
    if(iconName){ b.appendChild(icon(iconName)); }
    if(text){ b.appendChild(el('span', '', text)); }
    b.addEventListener('click', function(e){ e.stopPropagation(); onTap(b, e); });
    if(parent){ parent.appendChild(b); }
    return b;
  }
  function iconBtn(parent, iconName, label, onTap){ var b = btn(parent, '', 'nb-icon', onTap, iconName); b.setAttribute('aria-label', label); b.title = label; return b; }
  /* removes or deletes only on a second tap within 4 seconds */
  function twice(parent, text, again, cls, onSure){
    var armed = 0, b = btn(parent, text, cls, function(b, e){
      if(e && e.isTrusted && Date.now() - armed < 400){ return; }   /* the second half of a double click */
      if(Date.now() - armed < 4000){ armed = 0; b.lastChild.textContent = text; onSure(b); return; }
      armed = Date.now(); b.lastChild.textContent = again;
      setTimeout(function(){ if(armed && Date.now() - armed >= 4000){ armed = 0; b.lastChild.textContent = text; } }, 4100);
    });
    b.dataset.hold = '1'; b.title = 'Tap twice, or press and hold';   /* hold to confirm: motion.js */
    return b;
  }
  function say(text, bad){ if(host){ host.say(text, bad); } }
  function failed(e){ if(e && e.message === 'signed out'){ return; } say((e && e.message) || 'That did not work.', true); }
  function pref(key, value){
    try{
      if(value === undefined){ return JSON.parse(localStorage.getItem('nb-' + key)); }
      localStorage.setItem('nb-' + key, JSON.stringify(value));
    }catch(e){ return null; }
  }
  function ago(stamp){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(stamp || '');
    if(!m){ return ''; }
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + (+m[3]);
  }
  function pdfPid(i){ return 'pdf' + ('00000' + i).slice(-5); }
  function lockPage(on){ document.documentElement.classList.toggle('nb-open', !!on); }

  /* ---------- a dialog over everything (both pages) ---------- */
  var openDialogs = [];
  function dialog(title, build, wide){
    var scrim = el('div', 'nb-scrim'), box = el('div', 'nb-dialog' + (wide ? ' wide' : ''));
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    var head = add(el('div', 'nb-dialog-head'), el('h3', '', title));
    var me = { close: function(){ var i = openDialogs.indexOf(me); if(i < 0){ return; } openDialogs.splice(i, 1); scrim.remove(); document.removeEventListener('keydown', esc, true); if(me.onClose){ me.onClose(); } } };
    iconBtn(head, 'plus', 'Close', function(){ me.close(); }).classList.add('nb-x');
    var body = el('div', 'nb-dialog-body');
    add(box, head, body); scrim.appendChild(box);
    /* a row under the scrolling part, for the button that finishes the dialog, so it is always in view */
    me.foot = function(){ if(!me.footEl){ me.footEl = add(el('div', 'nb-dialog-foot'), el('div', 'nb-row-btns')).lastChild; box.appendChild(me.footEl.parentNode); } return me.footEl; };
    scrim.addEventListener('click', function(e){ if(e.target === scrim){ me.close(); } });
    function esc(e){ if(e.key === 'Escape' && openDialogs[openDialogs.length - 1] === me){ e.stopPropagation(); me.close(); } }
    document.addEventListener('keydown', esc, true);
    document.body.appendChild(scrim);
    openDialogs.push(me);
    build(body, me);
    var first = body.querySelector('input, select, textarea'); if(first && !matchMedia('(pointer: coarse)').matches){ first.focus(); }
    return me;
  }
  function closeDialogs(){ openDialogs.slice().forEach(function(d){ d.close(); }); }
  function field(parent, label, value, max){
    var l = add(el('label', 'nb-field'), el('span', '', label)), i = el('input', 'nb-input');
    i.type = 'text'; i.value = value || ''; i.maxLength = max || 120; i.autocomplete = 'off'; i.spellcheck = false;
    l.appendChild(i); parent.appendChild(l); return i;
  }
  function choice(parent, label, options, value, onPick){
    var wrap = add(el('div', 'nb-choice'), el('span', 'nb-choice-label', label)), row = el('div', 'nb-chips');
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', label);
    var cur = value;
    options.forEach(function(o){
      var b = btn(row, o[1], 'nb-chip', function(){ cur = o[0]; Array.prototype.forEach.call(row.children, function(x){ x.setAttribute('aria-checked', x.dataset.v === cur ? 'true' : 'false'); }); if(onPick){ onPick(cur); } });
      b.dataset.v = o[0]; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', o[0] === value ? 'true' : 'false');
      if(o[2]){ b.style.setProperty('--sw', o[2]); b.classList.add('nb-chip-color'); }
    });
    wrap.appendChild(row); parent.appendChild(wrap);
    return function(){ return cur; };
  }
  function coverChoices(){ return Object.keys(COVERS).map(function(k){ return [k, k[0].toUpperCase() + k.slice(1), COVERS[k]]; }); }
  function paperPreview(parent){
    var c = el('canvas', 'nb-paper-preview'); c.width = 120; c.height = 155; parent.appendChild(c);
    return function(paper, color, size){
      var s = SIZES.filter(function(x){ return x[0] === size; })[0] || SIZES[0], k = Math.min(120 / s[2], 155 / s[3]);
      c.width = Math.round(s[2] * k * 2); c.height = Math.round(s[3] * k * 2);
      c.style.width = Math.round(s[2] * k) + 'px'; c.style.height = Math.round(s[3] * k) + 'px';
      var ctx = c.getContext('2d'); ctx.scale(k * 2, k * 2);
      I.drawPaper(ctx, { w: s[2], h: s[3], paper: paper, color: color });
    };
  }

  /* =====================================================================
     The library
     ===================================================================== */
  var lib = { root: null, folder: '', query: '', deleted: false, hits: {}, alive: false };
  function books(){ var L = store.library(); return L ? L.books : []; }
  function folders(){ var L = store.library(); return L ? L.folders : []; }
  function folderOf(id){ return folders().filter(function(f){ return f.id === id; })[0] || null; }
  function trail(id){ var out = [], seen = {}; while(id && !seen[id]){ seen[id] = 1; var f = folderOf(id); if(!f){ break; } out.unshift(f); id = f.parent; } return out; }
  function within(fid){
    /* every notebook in a folder and its folders, for the count on its tile */
    var ids = {}; ids[fid] = 1;
    var grew = true; while(grew){ grew = false; folders().forEach(function(f){ if(ids[f.parent] && !ids[f.id]){ ids[f.id] = 1; grew = true; } }); }
    return books().filter(function(b){ return !b.deleted && ids[b.folder]; }).length;
  }
  function byRecent(a, b){ return (b.updated || '') > (a.updated || '') ? 1 : (b.updated || '') < (a.updated || '') ? -1 : a.title.localeCompare(b.title); }

  function mount(root, h){
    host = h;
    I = window.NotesInk; PDF = window.NotesPdf;
    if(!store){ store = window.NotesStore.make(h.ask, h.press); store.onLibrary(function(){ if(lib.alive && lib.root && lib.root.isConnected){ drawLibrary(); } }); }
    lib.root = root; lib.alive = true;
    lib.folder = pref('folder') || '';
    root.classList.add('nb-lib');
    root.textContent = '';
    root.appendChild(el('p', 'nb-empty', 'Loading your notebooks…'));
    store.loadLibrary().then(function(){ drawLibrary(); resumeUploads(); }, function(e){
      if(e && e.message === 'signed out'){ return; }
      root.textContent = ''; root.appendChild(el('p', 'nb-empty', 'The bot did not answer, and this device has no notebooks kept yet. Try again in a minute.'));
    });
    return { leave: function(){ lib.alive = false; closeDialogs(); } };
  }

  function drawLibrary(){
    var root = lib.root, L = store.library();
    if(!root || !L){ return; }
    if(lib.folder && !folderOf(lib.folder)){ lib.folder = ''; }
    var keepFocus = document.activeElement && document.activeElement.classList.contains('nb-search') ? document.activeElement.selectionStart : null;
    root.textContent = '';

    /* the row of actions */
    var top = add(root, el('div', 'nb-lib-top')).lastChild;
    btn(top, 'New notebook', 'main', function(){ newNotebook(); }, 'plus');
    btn(top, 'Import', '', function(){ importFile(); }, 'import');
    btn(top, 'New folder', '', function(){ newFolder(lib.folder); }, 'folder');
    if(L.drive){ btn(top, 'GoodNotes from Drive', '', function(){ fromDrive(); }, 'drive'); }

    if(L.on === false){ root.appendChild(el('p', 'nb-note bad', 'The bot is not keeping notebooks right now (its data repo is off). What you write stays on this device until it is back.')); }
    else if(L.offline){ root.appendChild(el('p', 'nb-note', 'Showing what this device has. The bot did not answer just now.')); }

    /* search: titles, folder names, and typed text in pages this device has */
    var sbox = add(root, el('div', 'nb-searchbox')).lastChild;
    sbox.appendChild(icon('search'));
    var q = el('input', 'nb-input nb-search'); q.type = 'search'; q.placeholder = 'Search notebooks, folders and typed text'; q.value = lib.query;
    q.setAttribute('aria-label', 'Search notebooks'); q.autocomplete = 'off'; q.spellcheck = false;
    sbox.appendChild(q);
    var searchT = 0;
    q.addEventListener('input', function(){
      lib.query = q.value;
      clearTimeout(searchT);
      searchT = setTimeout(function(){
        var word = lib.query.trim();
        if(word.length < 2){ lib.hits = {}; drawLibrary(); return; }
        store.searchText(word).then(function(hits){ if(lib.query.trim() === word){ lib.hits = hits; drawLibrary(); } });
      }, 250);
    });
    if(keepFocus != null){ q.focus(); try{ q.setSelectionRange(keepFocus, keepFocus); }catch(e){} }

    var word = lib.query.trim().toLowerCase(), grid;
    if(word){
      var fs = folders().filter(function(f){ return f.name.toLowerCase().indexOf(word) >= 0; });
      var bs = books().filter(function(b){ return !b.deleted && (b.title.toLowerCase().indexOf(word) >= 0 || lib.hits[b.id]); }).sort(byRecent);
      root.appendChild(el('p', 'nb-crumb-line', (fs.length + bs.length) ? 'Found ' + (fs.length + bs.length) : 'Nothing found for "' + lib.query.trim() + '"'));
      grid = add(root, el('div', 'nb-grid')).lastChild;
      fs.forEach(function(f){ folderTile(grid, f, true); });
      bs.forEach(function(b){ bookTile(grid, b, true); });
      return;
    }
    if(lib.deleted){
      var back = add(root, el('div', 'nb-crumbs')).lastChild;
      btn(back, 'Notes', 'nb-crumb', function(){ lib.deleted = false; drawLibrary(); }, 'back');
      back.appendChild(el('span', 'nb-here', 'Recently deleted'));
      root.appendChild(el('p', 'nb-note', 'Deleted notebooks stay here for 30 days, then go for good.'));
      var gone = books().filter(function(b){ return b.deleted; }).sort(function(a, b){ return a.deleted < b.deleted ? 1 : -1; });
      var list = add(root, el('ul', 'nb-list')).lastChild;
      if(!gone.length){ root.appendChild(el('p', 'nb-empty', 'Nothing here.')); }
      gone.forEach(function(b){
        var li = add(list, el('li')).lastChild;
        add(li, add(el('div', 'nb-list-main'), el('strong', '', b.title), el('span', '', 'Deleted ' + ago(b.deleted))));
        btn(li, 'Put back', '', function(x){ store.change({ op: 'book_restore', id: b.id }, x).then(function(){ say('Put back.'); }, failed); });
      });
      return;
    }

    /* where he is */
    var crumbs = add(root, el('nav', 'nb-crumbs')).lastChild;
    crumbs.setAttribute('aria-label', 'Folder');
    var path = trail(lib.folder);
    btn(crumbs, 'Notes', path.length ? 'nb-crumb' : 'nb-crumb here', function(){ goFolder(''); });
    path.forEach(function(f, i){
      crumbs.appendChild(el('span', 'nb-sep', '›'));
      btn(crumbs, f.name, i === path.length - 1 ? 'nb-crumb here' : 'nb-crumb', function(){ goFolder(f.id); });
    });

    grid = add(root, el('div', 'nb-grid')).lastChild;
    var fs2 = folders().filter(function(f){ return (f.parent || '') === lib.folder; }).sort(function(a, b){ return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var bs2 = books().filter(function(b){ return !b.deleted && (b.folder || '') === lib.folder; }).sort(byRecent);
    fs2.forEach(function(f){ folderTile(grid, f); });
    bs2.forEach(function(b){ bookTile(grid, b); });
    if(!fs2.length && !bs2.length){
      root.appendChild(el('p', 'nb-empty', lib.folder ? 'This folder is empty.' : L.drive ? 'No notebooks yet. Make one, import a PDF, or bring in your GoodNotes notebooks from Drive.' : 'No notebooks yet. Make one or import a PDF.'));
    }
    var n = books().filter(function(b){ return b.deleted; }).length;
    var foot = add(root, el('div', 'nb-foot')).lastChild;
    if(n){ btn(foot, 'Recently deleted (' + n + ')', 'quiet', function(){ lib.deleted = true; drawLibrary(); }, 'trash'); }
  }
  function goFolder(id){ lib.folder = id; pref('folder', id); drawLibrary(); }

  function folderTile(grid, f, showPath){
    var t = add(grid, el('div', 'nb-tile nb-folder')).lastChild;
    var b = el('button', 'nb-tile-open'); b.type = 'button';
    b.addEventListener('click', function(){ lib.query = ''; goFolder(f.id); });
    var art = add(el('div', 'nb-folder-art'), icon('folder'));
    var count = within(f.id);
    add(b, art, add(el('div', 'nb-tile-text'), el('strong', '', f.name), el('span', '', (showPath ? pathText(f.parent) + ' · ' : '') + count + (count === 1 ? ' notebook' : ' notebooks'))));
    t.appendChild(b);
    iconBtn(t, 'more', 'Options for ' + f.name, function(){ folderMenu(f); }).classList.add('nb-tile-more');
  }
  function pathText(fid){ var p = trail(fid); return p.length ? p.map(function(f){ return f.name; }).join(' › ') : 'Notes'; }
  function bookTile(grid, b, showPath){
    var t = add(grid, el('div', 'nb-tile nb-book')).lastChild;
    var o = el('button', 'nb-tile-open'); o.type = 'button';
    o.addEventListener('click', function(){ openNotebook(b.id); });
    var cover = el('canvas', 'nb-cover'); cover.width = 180; cover.height = 232;
    drawCover(cover, b);
    var sub = [showPath ? pathText(b.folder) : '', b.count ? b.count + (b.count === 1 ? ' page' : ' pages') : (b.src && b.src.kind === 'drive' ? 'From Drive' : ''), ago(b.updated)].filter(Boolean).join(' · ');
    add(o, add(el('div', 'nb-cover-wrap'), cover), add(el('div', 'nb-tile-text'), el('strong', '', b.title), el('span', '', sub)));
    t.appendChild(o);
    iconBtn(t, 'more', 'Options for ' + b.title, function(){ bookMenu(b); }).classList.add('nb-tile-more');
  }
  function drawCover(c, b){
    var ctx = c.getContext('2d'), col = COVERS[b.cover] || COVERS.green;
    ctx.fillStyle = col; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, 14, c.height);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(28, 34, c.width - 56, 44);
    ctx.fillStyle = '#222'; ctx.font = '600 15px system-ui, -apple-system, sans-serif'; ctx.textBaseline = 'middle';
    var title = b.title; while(title.length > 1 && ctx.measureText(title).width > c.width - 72){ title = title.slice(0, -2) + '…'; }
    ctx.fillText(title, 36, 56);
    store.thumb(b.id).then(function(blob){
      if(!blob || !window.createImageBitmap){ return; }
      return createImageBitmap(blob).then(function(img){
        var k = Math.min(c.width / img.width, c.height / img.height), w = img.width * k, h = img.height * k;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, (c.width - w) / 2, 0, w, h);
        if(img.close){ img.close(); }
      });
    }).catch(function(){});
  }

  /* ---------- making and changing ---------- */
  function newFolder(parent){
    dialog('New folder', function(body, d){
      var name = field(body, 'Name', '', 80);
      var row = add(body, el('div', 'nb-row-btns')).lastChild;
      btn(row, 'Make the folder', 'main', function(x){
        store.change({ op: 'folder_add', id: store.newId(), name: name.value.trim() || 'New folder', parent: parent || '' }, x).then(function(){ d.close(); say('Folder made.'); }, failed);
      });
      name.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ row.firstChild.click(); } });
    });
  }
  function newNotebook(){
    var last = pref('new') || { paper: 'lined', color: 'white', size: 'letter', cover: 'green' };
    dialog('New notebook', function(body, d){
      var title = field(body, 'Title', '', 120);
      var cols = add(body, el('div', 'nb-new-cols')).lastChild, left = add(cols, el('div')).lastChild, right = add(cols, el('div', 'nb-new-preview')).lastChild;
      var preview = paperPreview(right), paper, color, size, cover;
      function show(){ preview(paper(), color(), size()); }
      paper = choice(left, 'Paper', PAPERS, last.paper, show);
      color = choice(left, 'Paper color', COLORS.map(function(c){ return [c[0], c[1], I.PAPER[c[0]]]; }), last.color, show);
      size = choice(left, 'Size', SIZES.map(function(s){ return [s[0], s[1]]; }), last.size, show);
      cover = choice(left, 'Cover', coverChoices(), last.cover);
      show();
      var row = d.foot();
      btn(row, 'Make it', 'main', function(x){
        var s = SIZES.filter(function(z){ return z[0] === size(); })[0];
        var pick = { paper: paper(), color: color(), size: size(), cover: cover() };
        pref('new', pick);
        x.disabled = true;
        var page = { id: store.newId(), w: s[2], h: s[3], paper: pick.paper, color: pick.color };
        store.newBook({ title: title.value.trim() || 'Untitled notebook', folder: lib.folder, cover: pick.cover }, [page]).then(function(id){
          d.close(); openNotebook(id);
        }, function(e){ x.disabled = false; failed(e); });
      });
    }, true);
  }
  function bookMenu(b){
    dialog(b.title, function(body, d){
      var name = field(body, 'Title', b.title, 120);
      var r1 = add(body, el('div', 'nb-row-btns')).lastChild;
      btn(r1, 'Rename', '', function(x){ var v = name.value.trim(); if(!v || v === b.title){ return; } store.change({ op: 'book_rename', id: b.id, title: v }, x).then(function(){ d.close(); say('Renamed.'); }, failed); });
      btn(r1, 'Move', '', function(){ d.close(); pickFolder('Move "' + b.title + '" to', b.folder, null, function(fid, x, d2){ store.change({ op: 'book_move', id: b.id, folder: fid }, x).then(function(){ d2.close(); say('Moved.'); }, failed); }); });
      var cov = choice(body, 'Cover', coverChoices(), b.cover || 'green', function(v){ store.change({ op: 'book_cover', id: b.id, cover: v }).then(function(){}, failed); });
      void cov;
      var r2 = add(body, el('div', 'nb-row-btns')).lastChild;
      btn(r2, 'Export as PDF', '', function(x){ exportBook(b.id, 'pdf', x); }, 'share');
      btn(r2, 'Save a backup file', '', function(x){ exportBook(b.id, 'backup', x); }, 'copy');
      if(b.src && b.src.kind === 'drive'){ body.appendChild(el('p', 'nb-note', 'Its pages come from "' + (b.src.name || b.title) + '" in your GoodNotes folder in Drive. Drive is only read, never changed.')); }
      var r3 = add(body, el('div', 'nb-row-btns')).lastChild;
      twice(r3, 'Delete', 'Tap again to delete', 'danger', function(x){
        store.change({ op: 'book_delete', id: b.id }, x).then(function(){ d.close(); say('In Recently deleted for 30 days.'); }, failed);
      });
    });
  }
  function folderMenu(f){
    dialog(f.name, function(body, d){
      var name = field(body, 'Name', f.name, 80);
      var r1 = add(body, el('div', 'nb-row-btns')).lastChild;
      btn(r1, 'Rename', '', function(x){ var v = name.value.trim(); if(!v || v === f.name){ return; } store.change({ op: 'folder_rename', id: f.id, name: v }, x).then(function(){ d.close(); }, failed); });
      btn(r1, 'Move', '', function(){ d.close(); pickFolder('Move "' + f.name + '" to', f.parent, f.id, function(fid, x, d2){ store.change({ op: 'folder_move', id: f.id, parent: fid }, x).then(function(){ d2.close(); say('Moved.'); }, failed); }); });
      btn(r1, 'New folder inside', '', function(){ d.close(); newFolder(f.id); });
      body.appendChild(el('p', 'nb-note', 'Removing a folder keeps everything in it: its notebooks and folders move up one level.'));
      var r2 = add(body, el('div', 'nb-row-btns')).lastChild;
      twice(r2, 'Remove the folder', 'Tap again to remove it', 'danger', function(x){ store.change({ op: 'folder_delete', id: f.id }, x).then(function(){ d.close(); }, failed); });
    });
  }
  /* a list of folders to choose from; "not" hides a folder and everything inside it */
  function pickFolder(title, current, not, onPick){
    dialog(title, function(body, d){
      var list = add(body, el('ul', 'nb-tree')).lastChild;
      function row(fid, name, depth){
        var li = add(list, el('li')).lastChild;
        var b = btn(li, name, (fid === (current || '') ? 'here' : ''), function(x){ onPick(fid, x, d); }, 'folder');
        b.style.paddingLeft = (10 + depth * 18) + 'px';
      }
      row('', 'Notes (top level)', 0);
      (function walk(parent, depth){
        folders().filter(function(f){ return (f.parent || '') === parent && f.id !== not; }).sort(function(a, b){ return a.name.localeCompare(b.name, undefined, { numeric: true }); })
          .forEach(function(f){ row(f.id, f.name, depth); walk(f.id, depth + 1); });
      })('', 1);
    });
  }

  /* ---------- import ---------- */
  function importFile(){
    var input = el('input'); input.type = 'file'; input.accept = 'application/pdf,.pdf,application/json,.json'; input.hidden = true;
    document.body.appendChild(input);
    input.addEventListener('change', function(){
      var f = input.files && input.files[0]; input.remove();
      if(!f){ return; }
      say('Reading ' + f.name + '…');
      f.arrayBuffer().then(function(buf){
        var bytes = new Uint8Array(buf);
        if(/\.json$/i.test(f.name) || bytes[0] === 0x7b){ return importBackup(new TextDecoder().decode(bytes)); }
        if(String.fromCharCode.apply(null, bytes.subarray(0, 5)) !== '%PDF-'){ throw new Error('That file is not a PDF or a notebook backup.'); }
        return importPdf(bytes, f.name.replace(/\.pdf$/i, ''));
      }).catch(failed);
    });
    input.click();
  }
  function importPdf(bytes, title){
    return PDF.inspect(bytes).then(function(sizes){
      if(!sizes.length){ throw new Error('That PDF has no pages.'); }
      if(sizes.length > 2000){ throw new Error('A notebook holds at most 2000 pages.'); }
      var id = store.newId(), max = (store.library() && store.library().maxPdf) || 50 * 1024 * 1024;
      var pages = sizes.map(function(s, i){ return { id: pdfPid(i), w: s.w, h: s.h, paper: 'blank', color: 'white', pdf: i }; });
      return store.keepPdf(id, bytes).then(function(){
        return store.newBook({ id: id, title: title || 'Imported PDF', folder: lib.folder, cover: 'blue', src: { kind: 'upload', size: bytes.length, name: title } }, pages);
      }).then(function(){
        if(bytes.length > max){ say('Imported. It is over ' + Math.round(max / 1048576) + ' MB, so it stays on this device.' + ((store.library() || {}).drive ? ' Put big PDFs in your GoodNotes folder in Drive to see them everywhere.' : '')); return; }
        say('Imported ' + sizes.length + (sizes.length === 1 ? ' page' : ' pages') + '. Sending the PDF to the bot…');
        return store.uploadPdf(id, bytes, function(n, of){ if(n < of){ say('Sending the PDF to the bot: ' + n + ' of ' + of + '…'); } }).then(function(){ say('Imported and kept on the bot.'); }, function(e){ say('Imported here. The PDF will finish going to the bot next time (' + e.message + ').', true); });
      });
    });
  }
  function resumeUploads(){
    books().forEach(function(b){
      var s = b.src || {};
      if(s.kind !== 'upload' || s.done || b.deleted){ return; }
      var max = (store.library() && store.library().maxPdf) || 50 * 1024 * 1024;
      if(s.size > max){ return; }
      store.pdfBytes(b).then(function(bytes){ return store.uploadPdf(b.id, bytes, null, s.parts || 0); }).catch(function(){});
    });
  }
  function importBackup(text){
    var bk = PDF.readBackup(text), id = store.newId();
    var pages = bk.pages.slice(0, 2000).map(function(p){ return { id: store.newId(), w: +p.w || 612, h: +p.h || 792, paper: p.paper, color: p.color, pdf: Number.isInteger(p.pdf) ? p.pdf : undefined, data: p.data }; });
    var pdfBytes = bk.pdf ? window.NotesStore.fromB64(bk.pdf) : null, src = { kind: 'none' };
    if(bk.src && bk.src.kind === 'drive' && bk.src.file){ src = { kind: 'drive', file: bk.src.file, name: bk.src.name || bk.title }; }
    else if(pdfBytes){ src = { kind: 'upload', size: pdfBytes.length, name: bk.title }; }
    if(src.kind === 'none'){ pages.forEach(function(p){ delete p.pdf; }); }
    var first = pdfBytes ? store.keepPdf(id, pdfBytes) : Promise.resolve();
    return first.then(function(){ return store.newBook({ id: id, title: bk.title || 'Restored notebook', folder: lib.folder, cover: bk.cover, src: src }, pages); }).then(function(){
      say('Brought back "' + (bk.title || 'notebook') + '" with ' + pages.length + ' pages.');
      if(pdfBytes && pdfBytes.length <= ((store.library() && store.library().maxPdf) || 0)){ store.uploadPdf(id, pdfBytes).catch(function(){}); }
    });
  }

  /* ---------- GoodNotes from Google Drive (read only) ---------- */
  function fromDrive(){
    dialog('GoodNotes from Drive', function(body, d){
      body.appendChild(el('p', 'nb-note', 'These are the PDFs in your Drive folders named GoodNotes. Each one becomes a notebook here, in folders like the ones in Drive. Drive is only read: nothing there is moved, renamed or deleted. Your GoodNotes handwriting comes in as the page underneath, and you write on top of it.'));
      var status = add(body, el('p', 'nb-empty', 'Looking in Drive…')).lastChild;
      var list = add(body, el('ul', 'nb-list nb-drive-list')).lastChild;
      var row = add(body, el('div', 'nb-row-btns')).lastChild;
      host.ask('/panel/notes/drive?fresh=1').then(function(r){
        if(r.status !== 200 || !r.body.on){ status.textContent = (r.body && r.body.why) || 'Drive could not be read just now.'; return; }
        var files = r.body.files || [], fresh = files.filter(function(f){ return !f.book; });
        status.textContent = files.length ? files.length + ' PDFs found, ' + fresh.length + ' not brought in yet.' : 'No PDFs in a folder named GoodNotes.';
        files.forEach(function(f){
          var li = add(list, el('li')).lastChild;
          add(li, add(el('div', 'nb-list-main'), el('strong', '', f.name), el('span', '', [f.path || 'GoodNotes', f.size ? (f.size / 1048576).toFixed(f.size > 10485760 ? 0 : 1) + ' MB' : '', f.book ? 'already here' : ''].filter(Boolean).join(' · '))));
        });
        if(!files.length){ return; }
        btn(row, fresh.length ? 'Bring in all ' + fresh.length : 'Check them for new pages', 'main', function(x){
          host.press('notes_drive_import', { all: true }, x).then(function(res){
            if(!store.told(res)){ throw new Error(store.why(res)); }
            store.setLibrary(res.body.library);
            d.close();
            say(res.body.made ? 'Brought in ' + res.body.made + ' notebooks from Drive. Each opens from Drive the first time you look at it.' : res.body.updated ? res.body.updated + ' notebooks have a newer backup in Drive.' : 'Everything in Drive is already here.');
          }).catch(failed);
        });
      }).catch(function(e){ if(e.message !== 'signed out'){ status.textContent = 'The bot did not answer.'; } });
    }, true);
  }

  /* ---------- export from the library or the notebook ---------- */
  function exportBook(id, kind, button){
    var b = books().filter(function(x){ return x.id === id; })[0];
    if(!b){ return; }
    if(button){ button.disabled = true; }
    var done = function(){ if(button){ button.disabled = false; } };
    say('Getting the pages ready…');
    var api = null, src = null;
    store.openBook(id).then(function(a){
      api = a;
      return api.loadAll(function(n, of){ if(of > 20 && n % 10 === 0){ say('Getting the pages ready: ' + n + ' of ' + of + '…'); } });
    }).then(function(datas){
      var pages = api.pages().map(function(m, i){ return { meta: m, data: datas[i] }; });
      var hasPdf = pages.some(function(p){ return p.meta.pdf != null; });
      if(hasPdf && b.src && b.src.kind === 'drive' && (b.src.size || 0) > 60 * 1048576){ say('This notebook\'s Drive PDF is big (' + Math.round(b.src.size / 1048576) + ' MB), so this takes a while.'); }
      if(kind === 'backup'){
        var getPdf = hasPdf && b.src && b.src.kind === 'upload' ? store.pdfBytes(b) : Promise.resolve(null);
        return getPdf.then(function(bytes){
          var text = JSON.stringify(PDF.backup(b, pages, bytes));
          return PDF.save(new TextEncoder().encode(text), PDF.fileName(b.title, '.notes.json'), 'application/json');
        }).then(function(){ say('Backup file made. Import it here any time to bring this notebook back.'); });
      }
      return (hasPdf ? PDF.open(store, b) : Promise.resolve(null)).then(function(s){
        src = s;
        return PDF.exportPdf(b.title, pages, src, function(n, of){ if(of > 10 && n % 5 === 0){ say('Making the PDF: page ' + n + ' of ' + of + '…'); } });
      }).then(function(bytes){
        if(src){ src.close(); }
        return PDF.save(bytes, PDF.fileName(b.title, '.pdf'), 'application/pdf');
      }).then(function(){ say('PDF made.'); });
    }).catch(function(e){ if(src){ src.close(); } failed(e); }).then(done);
  }

  /* =====================================================================
     A notebook
     ===================================================================== */
  var ed = null;
  function openNotebook(id){
    if(ed){ return; }
    closeDialogs();
    var shell = el('div', 'nb-full'), top = el('div', 'nb-top'), bar = el('div', 'nb-bar'), stage = el('div', 'nb-stage-wrap');
    shell.setAttribute('role', 'dialog'); shell.setAttribute('aria-modal', 'true');
    bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Pens and tools');
    add(shell, top, bar, stage);
    document.body.appendChild(shell);
    lockPage(true);
    ed = { id: id, shell: shell, closing: false };
    var back = btn(top, 'Notes', 'nb-back', function(){ closeNotebook(); }, 'back');
    void back;
    var titleBtn = btn(top, 'Opening…', 'nb-title', function(){ renameHere(); });
    var where = el('span', 'nb-where'); top.appendChild(where);
    var saved = el('span', 'nb-saved'); top.appendChild(saved);
    var right = add(top, el('div', 'nb-top-right')).lastChild;
    iconBtn(right, 'plus', 'Add a page after this one', function(){ addPage(); });
    iconBtn(right, 'pages', 'Pages', function(){ pagesSheet(); });
    iconBtn(right, 'share', 'Export', function(){ exportMenu(); });
    stage.appendChild(el('p', 'nb-empty', 'Opening…'));

    store.openBook(id, function(news){
      if(news === 'conflict' && ed && ed.ink){ ed.ink.setPages(ed.api.pages()); say('Another device changed a page you also changed. Both are kept: yours is the page right after.', true); }
    }).then(function(api){
      if(!ed || ed.id !== id){ return; }
      ed.api = api;
      var b = api.book();
      titleBtn.lastChild.textContent = b.title;
      shell.setAttribute('aria-label', b.title);
      var src = b.src || {}, ready = Promise.resolve();
      if(src.kind === 'drive' || src.kind === 'upload'){
        if(src.kind === 'drive'){ stage.firstChild.textContent = 'Opening "' + b.title + '" from Drive…'; }
        ed.pdfP = PDF.open(store, b).then(function(doc){ ed.pdf = doc; return doc; }, function(e){ say('The PDF under this notebook could not be read: ' + (e.message || 'try again in a minute') + '. You can still write.', true); return null; });
        ready = ed.pdfP.then(function(doc){ return doc ? grow(api, doc) : null; });
      }
      return ready.then(function(){
        if(!api.pages().length){ api.structure([{ id: store.newId(), w: 612, h: 792, paper: 'lined', color: 'white' }], []); }
        if(!ed || ed.id !== id){ return; }
        stage.textContent = '';
        /* the pages go in a box of their own inside the wrap. The ink makes its box .nb-stage (absolute, inset 0);
           given the wrap itself, that took the wrap out of the column and it covered the bar with Back and the pens
           (Amil, Dec 13: "Why can't I do anything here?") */
        var host = add(stage, el('div')).lastChild;
        var prefs = pref('prefs') || {};
        ed.ink = I.create(host, bar, {
          pages: api.pages(), prefs: prefs, keepPrefs: function(p){ pref('prefs', p); },
          peek: api.cached, load: api.page, changed: function(pid){ api.changed(pid); },
          start: Math.min(+pref('at:' + id) || 0, api.pages().length - 1),
          background: function(m, px){ return ed && ed.pdf && m.pdf < ed.pdf.count ? ed.pdf.render(m.pdf, px).then(function(c){ fixSize(m); return c; }) : null; },
          addPage: function(){ addPage(api.pages().length - 1); },
          onPage: function(i, n){ where.textContent = (i + 1) + ' / ' + n; ed.at = i; pref('at:' + id, i); }
        });
        host.focus({ preventScroll: true });
        ed.tick = setInterval(function(){ showSaved(saved); }, 1500);
      });
    }).catch(function(e){ failed(e); closeNotebook(); });
  }
  /* A notebook from a PDF gets a page for each PDF page. The ids follow the PDF page, so two devices opening the
     same Drive notebook for the first time make the same pages, and pages added to the backup later come in. */
  function grow(api, doc){
    var pages = api.pages().slice(), seen = pref('seen:' + api.id);
    var have = pages.reduce(function(n, p){ return p.pdf != null ? Math.max(n, p.pdf + 1) : n; }, 0);
    if(seen == null || seen < have){ seen = have; }
    if(doc.count <= seen){ return; }
    return doc.size(seen).then(function(s0){
      var ids = {}; pages.forEach(function(p){ ids[p.id] = 1; });
      for(var i = seen; i < doc.count; i++){ if(!ids[pdfPid(i)]){ pages.push({ id: pdfPid(i), w: s0.w, h: s0.h, paper: 'blank', color: 'white', pdf: i }); } }
      api.structure(pages, []);
      pref('seen:' + api.id, doc.count);
      if(seen){ say((doc.count - seen) + ' new pages came in from the backup.'); }
    });
  }
  /* pages are first made the size of the PDF's first page; one that is really another size is fixed while it is still empty */
  function fixSize(m){
    if(!ed || !ed.pdf){ return; }
    ed.pdf.size(m.pdf).then(function(s){
      if(Math.abs(s.w - m.w) < 1 && Math.abs(s.h - m.h) < 1){ return; }
      var d = ed.api.cached(m.id);
      if(d && (d.s.length || d.t.length)){ return; }
      var pages = ed.api.pages().map(function(p){ return p.id === m.id ? Object.assign({}, p, { w: s.w, h: s.h }) : p; });
      ed.api.structure(pages, []);
      ed.ink.setPages(ed.api.pages()); ed.ink.redraw(m.id);
    }).catch(function(){});
  }
  function showSaved(line){
    if(!ed || !ed.api){ return; }
    var L = store.library(), n = ed.api.unsaved();
    line.textContent = L && L.on === false ? 'On this device' : ed.api.saving() ? 'Saving…' : n ? 'Edited' : 'Saved';
    line.dataset.state = L && L.on === false ? 'local' : n || ed.api.saving() ? 'busy' : 'ok';
  }
  function closeNotebook(){
    if(!ed || ed.closing){ return; }
    var e = ed; e.closing = true;
    closeDialogs();
    clearInterval(e.tick);
    var finish = function(){
      if(e.ink){ e.ink.destroy(); }
      if(e.pdf){ e.pdf.close(); }
      e.shell.remove(); lockPage(false);
      if(ed === e){ ed = null; }
      if(lib.alive){ drawLibrary(); }
    };
    if(!e.api){ finish(); return; }
    if(e.ink){ e.ink.commit(); }
    var sync = e.api.close().then(function(line){ if(typeof line === 'string'){ say(line); } }, function(){ say('Kept on this device. It goes to the bot next time it answers.'); });
    /* Back always leaves: the cover picture and the save each get a short wait, never more */
    function wait(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); }
    Promise.race([makeThumb(e), wait(1500)]).then(function(){ return Promise.race([sync, wait(1500)]); }).then(finish, finish);
  }
  function makeThumb(e){
    var m = e.api.pages()[0];
    if(!m){ return Promise.resolve(); }
    var d = e.api.cached(m.id);
    var bg = m.pdf != null && e.pdf ? e.pdf.render(m.pdf, 360) : Promise.resolve(null);
    return bg.then(function(c){
      var t = I.thumbnail(m, d, c, 360);
      return new Promise(function(ok){ t.toBlob(function(blob){ if(blob){ store.keepThumb(e.id, blob); } ok(); }, 'image/png'); });
    }).catch(function(){});
  }
  function renameHere(){
    if(!ed || !ed.api){ return; }
    var b = ed.api.book();
    dialog('Rename', function(body, d){
      var name = field(body, 'Title', b.title, 120);
      var row = add(body, el('div', 'nb-row-btns')).lastChild;
      btn(row, 'Rename', 'main', function(x){
        var v = name.value.trim(); if(!v){ return; }
        store.change({ op: 'book_rename', id: b.id, title: v }, x).then(function(){ d.close(); b.title = v; ed.shell.querySelector('.nb-title').lastChild.textContent = v; }, failed);
      });
      name.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ row.firstChild.click(); } });
    });
  }
  function addPage(after){
    if(!ed || !ed.ink){ return; }
    var pages = ed.api.pages().slice(), at = after == null ? ed.ink.current() : after, cur = pages[at] || pages[pages.length - 1];
    var p = { id: store.newId(), w: cur.pdf != null ? 612 : cur.w, h: cur.pdf != null ? 792 : cur.h, paper: cur.pdf != null ? 'lined' : cur.paper, color: cur.color || 'white' };
    if(cur.pdf != null && cur.w > cur.h){ p.w = 792; p.h = 612; }
    var d = store.blank();
    ed.api.me.cache[p.id] = d;
    pages.splice(at + 1, 0, p);
    ed.api.structure(pages, []);
    ed.ink.setPages(ed.api.pages());
    ed.ink.goTo(at + 1);
    say('Page added.');
  }
  function exportMenu(){
    if(!ed || !ed.api){ return; }
    var id = ed.id;
    dialog('Export', function(body, d){
      body.appendChild(el('p', 'nb-note', 'A PDF opens anywhere and keeps the pages sharp. Dark pages come out on white paper, with the white ink turned black. A backup file brings the whole notebook back here, ink and all, if you ever need it.'));
      var row = add(body, el('div', 'nb-row-btns')).lastChild;
      btn(row, 'Export as PDF', 'main', function(x){ ed.ink.commit(); ed.api.sync().catch(function(){}); exportBook(id, 'pdf', x); d.close(); }, 'share');
      btn(row, 'Save a backup file', '', function(x){ ed.ink.commit(); exportBook(id, 'backup', x); d.close(); }, 'copy');
    });
  }

  /* ---------- the pages sheet: every page, to jump to, move, copy, delete or change the paper ---------- */
  function pagesSheet(){
    if(!ed || !ed.api){ return; }
    var e = ed;
    dialog('Pages', function(body, d){
      var grid = add(body, el('div', 'nb-pages')).lastChild;
      var watch = window.IntersectionObserver ? new IntersectionObserver(function(list){
        list.forEach(function(x){ if(x.isIntersecting){ watch.unobserve(x.target); x.target.draw(); } });
      }, { root: body }) : null;
      d.onClose = function(){ if(watch){ watch.disconnect(); } };
      function draw(){
        grid.textContent = '';
        e.api.pages().forEach(function(m, i){
          var cell = add(grid, el('div', 'nb-page-cell' + (i === e.at ? ' here' : ''))).lastChild;
          var open = el('button', 'nb-page-open'); open.type = 'button';
          open.setAttribute('aria-label', 'Page ' + (i + 1));
          var c = el('canvas', 'nb-page-thumb'); c.width = 150; c.height = Math.round(150 * m.h / m.w);
          var ctx = c.getContext('2d'); ctx.fillStyle = I.PAPER[m.color] || '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          c.draw = function(){
            Promise.all([e.api.page(m.id), m.pdf != null && e.pdf ? e.pdf.render(m.pdf, 150) : null]).then(function(r){
              ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.scale(c.width / m.w, c.height / m.h); I.paint(ctx, m, r[0], { bg: r[1] });
            }).catch(function(){});
          };
          add(open, c, el('span', 'nb-page-n', String(i + 1)));
          open.addEventListener('click', function(){ d.close(); e.ink.goTo(i); });
          cell.appendChild(open);
          iconBtn(cell, 'more', 'Options for page ' + (i + 1), function(){ pageMenu(i, draw); }).classList.add('nb-tile-more');
          if(watch){ watch.observe(c); } else { c.draw(); }
        });
        var plus = add(grid, el('div', 'nb-page-cell')).lastChild;
        btn(plus, 'Add a page at the end', 'nb-page-add', function(){ addPage(e.api.pages().length - 1); draw(); }, 'plus');
      }
      draw();
    }, true);
  }
  function pageMenu(i, redraw){
    var e = ed, pages = e.api.pages(), m = pages[i];
    dialog('Page ' + (i + 1), function(body, d){
      function save(list, gone, msg){ e.api.structure(list, gone || []); e.ink.setPages(e.api.pages()); if(msg){ say(msg); } d.close(); redraw(); }
      var r1 = add(body, el('div', 'nb-row-btns')).lastChild;
      if(i > 0){ btn(r1, 'Move up', '', function(){ var l = pages.slice(); l.splice(i - 1, 0, l.splice(i, 1)[0]); save(l); }, 'up'); }
      if(i < pages.length - 1){ btn(r1, 'Move down', '', function(){ var l = pages.slice(); l.splice(i + 1, 0, l.splice(i, 1)[0]); save(l); }, 'down'); }
      btn(r1, 'Duplicate', '', function(){
        e.api.page(m.id).then(function(src){
          var copy = Object.assign({}, m, { id: store.newId(), rev: 0 }), l = pages.slice();
          e.api.me.cache[copy.id] = JSON.parse(JSON.stringify(src));
          l.splice(i + 1, 0, copy);
          e.api.structure(l, []);
          e.api.changed(copy.id);
          e.ink.setPages(e.api.pages()); say('Page copied.'); d.close(); redraw();
        });
      }, 'copy');
      if(m.pdf == null){
        var paper = choice(body, 'Paper', PAPERS, m.paper || 'blank'), color = choice(body, 'Paper color', COLORS.map(function(c){ return [c[0], c[1], I.PAPER[c[0]]]; }), m.color || 'white');
        var r2 = add(body, el('div', 'nb-row-btns')).lastChild;
        btn(r2, 'Use this paper', '', function(){ var l = pages.map(function(p, k){ return k === i ? Object.assign({}, p, { paper: paper(), color: color() }) : p; }); save(l, [], 'Paper changed.'); e.ink.redraw(m.id); });
        btn(r2, 'For every page', '', function(){ var l = pages.map(function(p){ return p.pdf == null ? Object.assign({}, p, { paper: paper(), color: color() }) : p; }); save(l, [], 'Paper changed on every page.'); e.ink.redraw(); });
      } else {
        body.appendChild(el('p', 'nb-note', 'This page is page ' + (m.pdf + 1) + ' of the notebook\'s PDF.'));
      }
      if(pages.length > 1){
        var r3 = add(body, el('div', 'nb-row-btns')).lastChild;
        twice(r3, 'Delete the page', 'Tap again to delete it', 'danger', function(){ var l = pages.slice(); l.splice(i, 1); save(l, [m.id], 'Page deleted.'); });
      }
    });
  }

  window.NotesApp = { mount: mount, open: openNotebook, close: closeNotebook, isOpen: function(){ return !!ed; } };
})();

/* In the panel, Notes is its own tab, right after Study */
(function(){
  'use strict';
  var P = window.Panel;
  if(!P || !P.section){ return; }
  var shown = null;
  P.section({ id: 'notes', title: 'Notes', after: 'study', render: function(root){
    shown = window.NotesApp.mount(root, { ask: P.ask, press: P.press, say: P.say });
  }, leave: function(){
    if(shown){ shown.leave(); shown = null; }
    if(!window.NotesApp.isOpen()){ return; }
    /* Back with a notebook open: it covers the window, so it goes at once and finishes saving behind the next view */
    window.NotesApp.close();
    var full = document.querySelector('.nb-full');
    if(full){ full.hidden = true; }
    document.documentElement.classList.remove('nb-open');
  } });
})();
