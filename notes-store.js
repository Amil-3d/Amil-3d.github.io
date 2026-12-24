/* Notes (the panel's Notes tab, Amil's GoodNotes replacement, Dec 13 2026): where notebooks are kept.
   - On this device first: IndexedDB (the browser's own database), asked to be kept for good with
     navigator.storage.persist(), so writing never waits on the network and a notebook opens without it.
   - Then on the bot: every changed page is sent a little behind (notes_save), so the iPad, the phone and the
     laptop all see the same notebooks. The bot keeps them in his private data repo (notes.py there).
   - Each page has a revision. A save says which revision it started from; if another device changed that page
     in the meantime, the bot refuses and this file keeps both: the other device's page, and this one's as a
     copy right after it. Nothing is ever written over.
   - Pages go over the network gzipped. PDFs he imports are kept here whole, and on the bot in 2 MB parts.
     A GoodNotes notebook from Drive is read from Drive in 2 MB pieces as it is looked at, and each piece is
     kept here, so it opens fast the next time.
   NotesStore.make(ask, press) returns the store for one signed-in page. Nothing here is shown on the page. */
(function(){
  'use strict';
  var DB = 'notes', VERSION = 1, PART = 2 * 1024 * 1024, SAVE_AFTER = 15000, SAVE_MAX_PAGES = 24, SAVE_MAX_BYTES = 6 * 1024 * 1024;

  /* ---------- the database ---------- */
  var opened = null;
  function db(){
    if(opened){ return opened; }
    opened = new Promise(function(ok, no){
      if(!window.indexedDB){ no(new Error('This browser cannot keep notebooks.')); return; }
      var r = indexedDB.open(DB, VERSION);
      r.onupgradeneeded = function(){
        var d = r.result;
        ['kv', 'books', 'pages', 'blobs', 'thumbs'].forEach(function(n){ if(!d.objectStoreNames.contains(n)){ d.createObjectStore(n); } });
      };
      r.onsuccess = function(){ ok(r.result); };
      r.onerror = function(){ no(r.error || new Error('The notebook database did not open.')); };
      r.onblocked = function(){ no(new Error('The notebook database is busy in another tab.')); };
      /* Safari on the iPhone and iPad sometimes never answers at all; after 3 seconds, go on without it
         (pages then come straight from the bot) and try again next time */
      setTimeout(function(){ no(new Error('The notebook database did not answer.')); }, 3000);
    });
    opened.catch(function(){ opened = null; });
    if(navigator.storage && navigator.storage.persist){ navigator.storage.persist().catch(function(){}); }
    return opened;
  }
  function tx(store, mode, work){
    return db().then(function(d){
      return new Promise(function(ok, no){
        var t = d.transaction(store, mode), s = t.objectStore(store), out;
        out = work(s);
        t.oncomplete = function(){ ok(out instanceof IDBRequest ? out.result : out); };   /* nothing kept is undefined, never the request itself */
        t.onerror = t.onabort = function(){ no(t.error || new Error('The notebook database said no.')); };
      });
    });
  }
  /* a read that never comes back must not hold up a page: after 3 seconds it counts as nothing saved */
  function get(store, key){
    return Promise.race([tx(store, 'readonly', function(s){ return s.get(key); }),
      new Promise(function(ok, no){ setTimeout(function(){ no(new Error('The notebook database did not answer.')); }, 3000); })]);
  }
  function put(store, key, value){ return tx(store, 'readwrite', function(s){ s.put(value, key); }); }
  function del(store, key){ return tx(store, 'readwrite', function(s){ s.delete(key); }); }
  function delPrefix(store, prefix){
    return tx(store, 'readwrite', function(s){ s.delete(IDBKeyRange.bound(prefix, prefix + '￿')); });
  }
  function keysWith(store, prefix){
    return tx(store, 'readonly', function(s){ return s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '￿')); });
  }

  /* ---------- ids, gzip and base64 ---------- */
  function newId(){
    var a = new Uint8Array(8), out = '';
    (window.crypto || window.msCrypto).getRandomValues(a);
    for(var i = 0; i < a.length; i++){ out += ('0' + a[i].toString(16)).slice(-2); }
    return out;
  }
  var CRC = null;
  function crc32(bytes){
    if(!CRC){ CRC = new Uint32Array(256); for(var n = 0; n < 256; n++){ var c = n; for(var k = 0; k < 8; k++){ c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; } CRC[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for(var i = 0; i < bytes.length; i++){ crc = CRC[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8); }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  /* gzip without packing, for a browser that has no CompressionStream: still a real gzip file */
  function gzipStored(bytes){
    var blocks = Math.max(1, Math.ceil(bytes.length / 65535)), out = new Uint8Array(10 + bytes.length + blocks * 5 + 8), o = 0, i;
    out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255], 0); o = 10;
    for(i = 0; i < blocks; i++){
      var start = i * 65535, len = Math.min(65535, bytes.length - start);
      out[o++] = i === blocks - 1 ? 1 : 0; out[o++] = len & 255; out[o++] = len >> 8; out[o++] = ~len & 255; out[o++] = (~len >> 8) & 255;
      out.set(bytes.subarray(start, start + len), o); o += len;
    }
    var c = crc32(bytes), n = bytes.length;
    out.set([c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24, n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24], o);
    return out;
  }
  function gunzipStored(g){
    var o = 10, parts = [], total = 0, last = 0;
    if(g[3] & 8){ while(g[o++]){} }   /* a file name */
    while(!last){
      last = g[o] & 1;
      if((g[o] >> 1) & 3){ throw new Error('packed'); }
      var len = g[o + 1] | (g[o + 2] << 8); o += 5;
      parts.push(g.subarray(o, o + len)); total += len; o += len;
    }
    var out = new Uint8Array(total), at = 0;
    parts.forEach(function(p){ out.set(p, at); at += p.length; });
    return out;
  }
  function stream(bytes, kind){
    var s = new Blob([bytes]).stream().pipeThrough(new window[kind]('gzip'));
    return new Response(s).arrayBuffer().then(function(b){ return new Uint8Array(b); });
  }
  function pack(obj){
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    if(window.CompressionStream){ return stream(bytes, 'CompressionStream').catch(function(){ return gzipStored(bytes); }); }
    return Promise.resolve(gzipStored(bytes));
  }
  function unpack(bytes){
    var done = function(b){ return JSON.parse(new TextDecoder().decode(b)); };
    try{ return Promise.resolve(done(gunzipStored(bytes))); }catch(e){}
    if(window.DecompressionStream){ return stream(bytes, 'DecompressionStream').then(done); }
    return Promise.reject(new Error('This browser cannot open packed pages.'));
  }
  function toB64(bytes){
    var out = '', step = 0x8000;
    for(var i = 0; i < bytes.length; i += step){ out += String.fromCharCode.apply(null, bytes.subarray(i, i + step)); }
    return btoa(out);
  }
  function fromB64(text){
    var s = atob(text), out = new Uint8Array(s.length);
    for(var i = 0; i < s.length; i++){ out[i] = s.charCodeAt(i); }
    return out;
  }

  /* ---------- a page's contents ---------- */
  function blank(){ return { v: 1, s: [], t: [] }; }
  function tidy(d){
    d = d && typeof d === 'object' ? d : {};
    return { v: 1, s: Array.isArray(d.s) ? d.s.filter(function(s){ return s && Array.isArray(s.p) && s.p.length >= 2; }) : [],
             t: Array.isArray(d.t) ? d.t.filter(function(t){ return t && typeof t.v === 'string'; }) : [] };
  }
  function slim(d){
    var r2 = function(v){ return Math.round(v * 100) / 100; };
    return { v: 1, s: d.s.map(function(s){
      var o = { t: s.t, c: s.c, w: r2(s.w), p: s.p.map(r2) };
      if(s.f){ o.f = s.f.map(function(v){ return Math.round(v * 100) / 100; }); }
      return o;
    }), t: d.t.map(function(t){ return { x: r2(t.x), y: r2(t.y), w: r2(t.w), s: t.s, c: t.c, v: t.v }; }) };
  }

  function make(ask, press){
    var library = null, listeners = [], open = {}, timers = {};

    function told(r){ return r && r.status === 200 && r.body && r.body.ok !== false; }
    function why(r){ return (r && r.body && (r.body.why || r.body.error)) || 'The bot did not answer.'; }
    function emit(){ listeners.forEach(function(fn){ try{ fn(library); }catch(e){} }); }

    /* ---------- the library ---------- */
    function loadLibrary(){
      var local = get('kv', 'library').catch(function(){ return null; });
      return local.then(function(saved){
        if(saved && !library){ library = saved; library.offline = true; emit(); }
        return ask('/panel/notes').then(function(r){
          if(r.status !== 200){ throw new Error(why(r)); }
          library = r.body.library;
          library.on = r.body.on; library.drive = r.body.drive; library.maxPdf = r.body.max_pdf || 50 * 1024 * 1024;
          put('kv', 'library', library).catch(function(){});
          emit();
          return library;
        }).catch(function(e){
          if(library){ library.offline = true; emit(); return library; }
          throw e;
        });
      });
    }
    function setLibrary(shown){
      if(!shown){ return; }
      var keep = library || {};
      library = shown; library.on = keep.on; library.drive = keep.drive; library.maxPdf = keep.maxPdf;
      put('kv', 'library', library).catch(function(){});
      emit();
    }
    function change(args, btn){
      return press('notes_change', args, btn).then(function(r){
        if(!told(r)){ throw new Error(why(r)); }
        setLibrary(r.body.library);
        return r.body;
      });
    }
    function bookIn(id){ return library ? library.books.filter(function(b){ return b.id === id; })[0] : null; }

    /* ---------- one notebook ---------- */
    /* Opens a notebook: what this device has at once, then what the bot has newer.
       Answers { book, pages: [meta], data(pid) -> Promise<page>, changed(pid), structure(pages), ... } */
    function openBook(id, onNews){
      if(open[id]){ open[id].news = onNews || open[id].news; return Promise.resolve(api(open[id])); }
      var me = { id: id, pages: [], rev: 0, dirty: {}, base: {}, gone: [], structDirty: false, cache: {}, ver: {}, saving: null, news: onNews || function(){} };
      open[id] = me;
      return get('books', id).catch(function(){ return null; }).then(function(saved){
        if(saved){ me.pages = saved.pages || []; me.rev = saved.rev || 0; me.base = saved.base || {}; me.dirty = saved.dirty || {};
                   me.gone = saved.gone || []; me.structDirty = !!saved.structDirty; if(saved.makeArgs){ me.makeArgs = saved.makeArgs; } }
        me.book = bookIn(id) || (saved && saved.book) || { id: id, title: 'Notebook' };
        return ask('/panel/notes/book?id=' + encodeURIComponent(id)).then(function(r){
          if(r.status !== 200){ return me; }
          me.book = r.body.book;
          merge(me, r.body.pages, r.body.rev);
          return me;
        }).catch(function(){ me.offline = true; return me; });
      }).then(function(){ keepBook(me); return api(me); });
    }
    function merge(me, remote, rev){
      /* the bot's order, plus pages made here that were not sent yet, each after the page it followed */
      var mine = me.pages, theirs = remote || [], byId = {}, out = [];
      theirs.forEach(function(p){ byId[p.id] = p; });
      var local = {};
      mine.forEach(function(p){ local[p.id] = p; });
      if(me.structDirty){
        /* this device changed the order since the last save: keep its order, add pages only the bot has */
        out = mine.filter(function(p){ return byId[p.id] || me.dirty[p.id] || !(p.id in me.base); }).map(function(p){
          return byId[p.id] ? Object.assign({}, p, { rev: byId[p.id].rev }) : p;
        });
        theirs.forEach(function(p, i){
          if(local[p.id] || me.gone.indexOf(p.id) >= 0){ return; }
          var before = i ? theirs[i - 1].id : null, at = before ? out.findIndex(function(q){ return q.id === before; }) + 1 : 0;
          out.splice(at, 0, p);
        });
      } else {
        out = theirs.slice();
        mine.forEach(function(p, i){
          if(byId[p.id] || !(me.dirty[p.id] && !(p.id in me.base))){ return; }
          var before = i ? mine[i - 1].id : null, at = before ? out.findIndex(function(q){ return q.id === before; }) + 1 : 0;
          out.splice(at, 0, p);
          me.structDirty = true;
        });
      }
      /* pages the bot has newer, that this device has not changed, are fetched fresh */
      out.forEach(function(p){
        var had = me.base[p.id];
        if(byId[p.id] && (had === undefined || byId[p.id].rev > had) && !me.dirty[p.id]){ me.cache[p.id] = null; me.stale = me.stale || {}; me.stale[p.id] = byId[p.id].rev; }
      });
      me.pages = out;
      me.rev = rev;
    }
    function keepBook(me){
      return put('books', me.id, { book: me.book, pages: me.pages, rev: me.rev, base: me.base, dirty: me.dirty, gone: me.gone, structDirty: me.structDirty,
                                   makeArgs: me.makeArgs || null }).catch(function(){});
    }
    function pageKey(me, pid){ return me.id + '/' + pid; }
    function loadPage(me, pid){
      if(me.cache[pid]){ return Promise.resolve(me.cache[pid]); }
      if(me.loading && me.loading[pid]){ return me.loading[pid]; }
      me.loading = me.loading || {};
      var stale = me.stale && me.stale[pid] !== undefined;
      var p = get('pages', pageKey(me, pid)).catch(function(){ return null; }).then(function(saved){
        if(saved && !stale){ return tidy(saved); }
        if(saved && me.dirty[pid]){ return tidy(saved); }
        return fetchPages(me, [pid]).then(function(){ return me.cache[pid] || (saved ? tidy(saved) : blank()); });
      }).then(function(d){ me.cache[pid] = me.cache[pid] || d; delete me.loading[pid]; return me.cache[pid]; },
               function(){ delete me.loading[pid]; me.cache[pid] = me.cache[pid] || blank(); return me.cache[pid]; });
      me.loading[pid] = p;
      return p;
    }
    /* several pages from the bot at once (8 at a time) */
    function fetchPages(me, ids){
      var want = ids.filter(function(pid){ return !me.dirty[pid]; });
      if(!want.length){ return Promise.resolve(); }
      var batches = [];
      for(var i = 0; i < want.length; i += 8){ batches.push(want.slice(i, i + 8)); }
      return batches.reduce(function(chain, batch){
        return chain.then(function(){
          return ask('/panel/notes/pages?book=' + encodeURIComponent(me.id) + '&ids=' + batch.join(',')).then(function(r){
            if(r.status !== 200){ return; }
            var got = r.body.pages || {};
            return Promise.all(batch.map(function(pid){
              var meta = me.pages.filter(function(p){ return p.id === pid; })[0], rev = meta ? meta.rev || 0 : 0;
              var done = function(d){
                me.cache[pid] = d; me.base[pid] = rev; if(me.stale){ delete me.stale[pid]; }
                return put('pages', pageKey(me, pid), d).catch(function(){});
              };
              if(!got[pid]){ return done(blank()); }
              return unpack(fromB64(got[pid])).then(function(d){ return done(tidy(d)); }).catch(function(){});
            }));
          });
        });
      }, Promise.resolve()).then(function(){ keepBook(me); });
    }
    function changed(me, pid){
      me.dirty[pid] = true;
      me.ver[pid] = (me.ver[pid] || 0) + 1;
      put('pages', pageKey(me, pid), slim(me.cache[pid])).catch(function(){});
      keepBook(me);
      later(me);
    }
    function structure(me, pages, gone){
      me.pages = pages.map(function(p){ return { id: p.id, w: p.w, h: p.h, paper: p.paper, color: p.color, pdf: p.pdf, rev: p.rev }; });
      (gone || []).forEach(function(pid){
        if(me.gone.indexOf(pid) < 0){ me.gone.push(pid); }
        delete me.dirty[pid]; delete me.cache[pid];
        del('pages', pageKey(me, pid)).catch(function(){});
      });
      me.structDirty = true;
      if(me.saving){ me.structAgain = true; }
      keepBook(me);
      later(me);
    }
    function later(me){
      clearTimeout(timers[me.id]);
      timers[me.id] = setTimeout(function(){ sync(me); }, SAVE_AFTER);
    }
    /* Sends what changed. Answers a short line for the page to show, or null when there was nothing to send. */
    function sync(me){
      clearTimeout(timers[me.id]);
      if(me.saving){ me.again = true; return me.saving; }
      var ids = Object.keys(me.dirty).filter(function(pid){ return me.cache[pid]; });
      if(!ids.length && !me.structDirty){ return Promise.resolve(null); }
      if(!library || library.on === false){ return Promise.resolve('Saved on this device. The bot is not keeping notebooks right now.'); }
      me.saving = Promise.all(ids.slice(0, SAVE_MAX_PAGES).map(function(pid){
        return pack(slim(me.cache[pid])).then(function(g){ return [pid, toB64(g)]; });
      })).then(function(packed){
        var pages = {}, base = {}, size = 0, sent = [];
        packed.forEach(function(x){
          if(size + x[1].length > SAVE_MAX_BYTES && sent.length){ return; }
          size += x[1].length; pages[x[0]] = x[1]; sent.push(x[0]);
          if(me.base[x[0]] !== undefined){ base[x[0]] = me.base[x[0]]; }
        });
        var args = { book: me.id, pages: pages, base: base, rev: me.rev };
        if(me.structDirty){ args.order = me.pages.map(function(p){ return { id: p.id, w: p.w, h: p.h, paper: p.paper, color: p.color, pdf: p.pdf }; }); args.gone = me.gone.slice(); }
        if(me.makeArgs){ args.make = me.makeArgs; }
        var sentStruct = me.structDirty, versions = {};
        sent.forEach(function(pid){ versions[pid] = me.ver[pid] || 0; });
        return press('notes_save', args).then(function(r){
          if(r.status === 200 && r.body && r.body.conflict){ return conflict(me, r.body.pages).then(function(){ return 'Another device changed a page. Both versions are kept.'; }); }
          if(!told(r)){ throw new Error(why(r)); }
          delete me.makeArgs;
          var revs = r.body.revs || {};
          sent.forEach(function(pid){
            me.base[pid] = revs[pid];
            if((me.ver[pid] || 0) === versions[pid]){ delete me.dirty[pid]; }
          });
          me.pages.forEach(function(p){ if(revs[p.id] !== undefined){ p.rev = revs[p.id]; if(me.base[p.id] === undefined){ me.base[p.id] = revs[p.id]; } } });
          if(sentStruct && !me.structAgain){ me.structDirty = false; me.gone = []; }
          me.structAgain = false;
          me.rev = r.body.rev;
          if(r.body.book){ me.book = r.body.book; replaceInLibrary(r.body.book); }
          return keepBook(me).then(function(){ return 'Saved'; });
        });
      }).then(function(line){
        me.saving = null;
        if(me.again || Object.keys(me.dirty).length){ me.again = false; if(Object.keys(me.dirty).length){ later(me); } }
        return line;
      }, function(e){
        me.saving = null;
        later(me);
        throw e;
      });
      return me.saving;
    }
    /* Another device changed these pages: theirs comes in, and this device's version goes right after it as a new page */
    function conflict(me, pids){
      var mine = {};
      pids.forEach(function(pid){ mine[pid] = me.cache[pid]; delete me.dirty[pid]; me.cache[pid] = null; });
      return ask('/panel/notes/book?id=' + encodeURIComponent(me.id)).then(function(r){
        if(r.status === 200){ me.pages.forEach(function(p){ var t = r.body.pages.filter(function(q){ return q.id === p.id; })[0]; if(t){ p.rev = t.rev; } }); }
        return fetchPages(me, pids);
      }).then(function(){
        pids.forEach(function(pid){
          var at = me.pages.findIndex(function(p){ return p.id === pid; }), copy = Object.assign({}, me.pages[at], { id: newId(), rev: 0 });
          me.pages.splice(at + 1, 0, copy);
          me.cache[copy.id] = mine[pid];
          me.dirty[copy.id] = true;
          put('pages', pageKey(me, copy.id), slim(mine[pid])).catch(function(){});
        });
        me.structDirty = true;
        me.news('conflict');
        return keepBook(me);
      });
    }
    function replaceInLibrary(b){
      if(!library){ return; }
      var i = library.books.findIndex(function(x){ return x.id === b.id; });
      if(i >= 0){ library.books[i] = b; } else { library.books.push(b); }
      put('kv', 'library', library).catch(function(){});
      emit();
    }
    function close(me){
      var done = sync(me).catch(function(){ return null; });
      delete open[me.id];
      return done;
    }
    function api(me){
      return {
        id: me.id, me: me,
        book: function(){ return me.book; },
        pages: function(){ return me.pages; },
        offline: function(){ return !!me.offline; },
        page: function(pid){ return loadPage(me, pid); },
        cached: function(pid){ return me.cache[pid] || null; },
        prefetch: function(ids){ return fetchPages(me, ids.filter(function(pid){ return !me.cache[pid] && me.stale && me.stale[pid] !== undefined; })); },
        changed: function(pid){ changed(me, pid); },
        structure: function(pages, gone){ structure(me, pages, gone); },
        sync: function(){ return sync(me); },
        unsaved: function(){ return Object.keys(me.dirty).length + (me.structDirty ? 1 : 0); },
        saving: function(){ return !!me.saving; },
        /* every page, for the export: what this device has, the rest from the bot 8 at a time */
        loadAll: function(onProgress){
          var ids = me.pages.map(function(p){ return p.id; }), done = 0;
          var need = ids.filter(function(pid){ return !me.cache[pid]; });
          return Promise.all(need.map(function(pid){ return get('pages', pageKey(me, pid)).catch(function(){ return null; }).then(function(d){ return [pid, d]; }); })).then(function(found){
            var fetch = [];
            found.forEach(function(x){
              if(x[1] && !(me.stale && me.stale[x[0]] !== undefined && !me.dirty[x[0]])){ me.cache[x[0]] = tidy(x[1]); } else { fetch.push(x[0]); }
            });
            return fetchPages(me, fetch);
          }).then(function(){
            return ids.map(function(pid){ done++; if(onProgress){ onProgress(done, ids.length); } return me.cache[pid] || blank(); });
          });
        },
        close: function(){ return close(me); }
      };
    }

    /* ---------- a new notebook ---------- */
    /* Made on the bot at once when it answers; pages follow with the first save */
    function newBook(fields, pages){
      var id = fields.id || newId(), me = { id: id, pages: [], rev: 0, dirty: {}, base: {}, gone: [], structDirty: true, cache: {}, ver: {}, news: function(){} };
      me.makeArgs = { title: fields.title, folder: fields.folder || '', cover: fields.cover, src: fields.src || { kind: 'none' } };
      me.book = { id: id, title: fields.title, folder: fields.folder || '', count: pages.length, cover: fields.cover, src: me.makeArgs.src, created: '', updated: '' };
      /* pages that arrive with writing on them (a backup) are kept here at once and sent with the next saves */
      me.pages = pages.map(function(p){
        if(p.data){ me.cache[p.id] = tidy(p.data); me.dirty[p.id] = true; put('pages', pageKey(me, p.id), slim(me.cache[p.id])).catch(function(){}); }
        else { me.cache[p.id] = blank(); }
        return { id: p.id, w: p.w, h: p.h, paper: p.paper, color: p.color, pdf: p.pdf };
      });
      open[id] = me;   /* stays open, so a notebook opened at once shares this one's saves */
      replaceInLibrary(me.book);
      return keepBook(me).then(function(){ return sync(me).catch(function(){ return null; }); }).then(function(){ return id; });
    }

    /* ---------- PDFs ---------- */
    function pdfLocal(id){ return get('blobs', id + '/pdf').catch(function(){ return null; }); }
    function keepPdf(id, bytes){ return put('blobs', id + '/pdf', bytes).catch(function(){}); }
    /* A PDF he imported: kept here at once, then sent to the bot in parts, in order */
    function uploadPdf(id, bytes, onPart, from){
      var parts = Math.max(1, Math.ceil(bytes.length / PART)), n = from || 0;
      function next(){
        if(n >= parts){ return Promise.resolve(true); }
        var piece = bytes.subarray(n * PART, (n + 1) * PART);
        return press('notes_pdf', { book: id, n: n, parts: parts, data: toB64(piece) }).then(function(r){
          if(!told(r)){ throw new Error(why(r)); }
          n++; if(onPart){ onPart(n, parts); }
          return next();
        });
      }
      return next();
    }
    /* A PDF on the bot: this device's copy, or its parts put together */
    function pdfBytes(book){
      return pdfLocal(book.id).then(function(have){
        if(have){ return new Uint8Array(have); }
        var parts = (book.src && book.src.parts) || 0, out = [], total = 0;
        if(!parts){ throw new Error('That PDF has not finished arriving on the bot.'); }
        var chain = Promise.resolve();
        for(var n = 0; n < parts; n++){
          (function(n){ chain = chain.then(function(){
            return ask('/panel/notes/pdf?book=' + encodeURIComponent(book.id) + '&n=' + n).then(function(r){
              if(r.status !== 200){ throw new Error('A part of that PDF could not be read.'); }
              var b = fromB64(r.body.data); out.push(b); total += b.length;
            });
          }); })(n);
        }
        return chain.then(function(){
          var all = new Uint8Array(total), at = 0;
          out.forEach(function(b){ all.set(b, at); at += b.length; });
          keepPdf(book.id, all);
          return all;
        });
      });
    }
    /* A GoodNotes PDF in Drive, read in 2 MB pieces through the bot and kept here, piece by piece */
    function driveReader(book){
      var stamp = (book.src && book.src.modified) || '', prefix = book.id + '/r/' + stamp + '/', total = 0, asking = {};
      function piece(n){
        if(asking[n]){ return asking[n]; }
        asking[n] = get('blobs', prefix + n).catch(function(){ return null; }).then(function(have){
          if(have){ return new Uint8Array(have); }
          return ask('/panel/notes/drive/bytes?book=' + encodeURIComponent(book.id) + '&start=' + n * PART + '&length=' + PART).then(function(r){
            if(r.status !== 200){ throw new Error(why(r)); }
            total = r.body.total || total;
            var b = fromB64(r.body.data);
            put('blobs', prefix + n, b).catch(function(){});
            put('kv', 'size/' + book.id + '/' + stamp, total).catch(function(){});
            return b;
          });
        }).then(function(b){ return b; }, function(e){ delete asking[n]; throw e; });
        return asking[n];
      }
      function range(begin, end){
        var first = Math.floor(begin / PART), last = Math.floor((end - 1) / PART), want = [];
        for(var n = first; n <= last; n++){ want.push(piece(n)); }
        return Promise.all(want).then(function(list){
          var out = new Uint8Array(end - begin), at = 0;
          list.forEach(function(b, i){
            var from = (first + i) * PART, s = Math.max(begin, from) - from, e = Math.min(end, from + b.length) - from;
            if(e > s){ out.set(b.subarray(s, e), at); at += e - s; }
          });
          return out.subarray(0, at);
        });
      }
      function start(){
        /* old pieces of an older backup are let go */
        keysWith('blobs', book.id + '/r/').then(function(keys){
          keys.forEach(function(k){ if(String(k).indexOf(prefix) !== 0){ del('blobs', k).catch(function(){}); } });
        }).catch(function(){});
        return get('kv', 'size/' + book.id + '/' + stamp).catch(function(){ return null; }).then(function(size){
          return piece(0).then(function(first){ total = size || total || (book.src && book.src.size) || first.length; return { total: total, first: first }; });
        });
      }
      return { start: start, range: range, all: function(){ return start().then(function(s){ return range(0, s.total); }); } };
    }

    /* ---------- thumbnails ---------- */
    function thumb(id){ return get('thumbs', id).catch(function(){ return null; }); }
    function keepThumb(id, blob){ return put('thumbs', id, blob).catch(function(){}); }

    /* ---------- search through typed text kept on this device ---------- */
    function searchText(word){
      word = word.toLowerCase();
      return Promise.resolve().then(function(){
        return db().then(function(d){
          return new Promise(function(ok){
            var hits = {}, t = d.transaction('pages', 'readonly'), c = t.objectStore('pages').openCursor();
            c.onsuccess = function(){
              var cur = c.result;
              if(!cur){ ok(hits); return; }
              var v = cur.value, key = String(cur.key), book = key.split('/')[0];
              if(v && Array.isArray(v.t) && v.t.some(function(x){ return String(x.v).toLowerCase().indexOf(word) >= 0; })){ hits[book] = (hits[book] || 0) + 1; }
              cur.continue();
            };
            c.onerror = function(){ ok(hits); };
          });
        });
      }).catch(function(){ return {}; });
    }
    function forget(id){
      ['pages', 'blobs'].forEach(function(s){ delPrefix(s, id + '/').catch(function(){}); });
      del('books', id).catch(function(){}); del('blobs', id + '/pdf').catch(function(){}); del('thumbs', id).catch(function(){});
    }
    /* everything still waiting to go to the bot, sent now (the page is being left or hidden) */
    function flush(){ return Promise.all(Object.keys(open).map(function(id){ return sync(open[id]).catch(function(){ return null; }); })); }
    document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'hidden'){ flush(); } });
    window.addEventListener('pagehide', flush);

    return {
      library: function(){ return library; }, loadLibrary: loadLibrary, setLibrary: setLibrary, change: change, onLibrary: function(fn){ listeners.push(fn); },
      openBook: openBook, newBook: newBook, newId: newId, forget: forget, flush: flush,
      pdfBytes: pdfBytes, keepPdf: keepPdf, uploadPdf: uploadPdf, driveReader: driveReader,
      thumb: thumb, keepThumb: keepThumb, searchText: searchText,
      pack: pack, unpack: unpack, toB64: toB64, fromB64: fromB64, blank: blank, tidy: tidy, slim: slim, told: told, why: why
    };
  }

  window.NotesStore = { make: make, newId: newId, toB64: toB64, fromB64: fromB64, pack: function(o){ return pack(o); }, unpack: unpack, gzipStored: gzipStored, gunzipStored: gunzipStored, crc32: crc32 };
})();
