/* Notes: PDFs (the panel's Notes tab, Amil's GoodNotes replacement, Dec 13 2026).
   - Reading: pdf.js (Mozilla, Apache 2.0) in vendor/pdfjs, loaded only when a PDF is opened. It runs with
     eval off and draws fonts as shapes, so the site's strict content rules stay as they are.
     A PDF he imported is read whole. A GoodNotes notebook in Drive is read in pieces as pages are looked at
     (pdf.js asks for byte ranges; notes-store.js gets each 2 MB piece through the bot once and keeps it).
   - Writing: pdf-lib (MIT) in vendor/pdf-lib makes the exported PDF. The notebook's own PDF pages are copied in
     as they are, the paper is drawn as lines, the ink as filled shapes and the text as real text, so the export
     stays sharp at any zoom and is small.
   - Backup: a .notes.json file holds a whole notebook (pages, paper, ink, text, and an imported PDF) and imports
     back as a new notebook on any device.
   NotesPdf.open(store, book) answers { count, size(i), render(i, px), bytes(), close() }. */
(function(){
  'use strict';
  var lib = null, pdfLib = null, here = '';
  (function(){ var s = document.currentScript; here = s ? s.src.replace(/[^/]*$/, '') : ''; })();

  function pdfjs(){
    if(!lib){
      lib = import(here + 'vendor/pdfjs/pdf.min.js').then(function(m){
        m.GlobalWorkerOptions.workerSrc = here + 'vendor/pdfjs/pdf.worker.min.js';
        return m;
      }, function(e){ lib = null; throw e; });
    }
    return lib;
  }
  function pdflib(){
    if(window.PDFLib){ return Promise.resolve(window.PDFLib); }
    if(!pdfLib){
      pdfLib = new Promise(function(ok, no){
        var s = document.createElement('script');
        s.src = here + 'vendor/pdf-lib/pdf-lib.min.js';
        s.onload = function(){ window.PDFLib ? ok(window.PDFLib) : no(new Error('The PDF writer did not load.')); };
        s.onerror = function(){ pdfLib = null; no(new Error('The PDF writer did not load.')); };
        document.head.appendChild(s);
      });
    }
    return pdfLib;
  }
  var OPTS = { isEvalSupported: false, disableFontFace: true, useSystemFonts: false, disableAutoFetch: true, disableStream: true,
               rangeChunkSize: 1 << 20, stopAtErrors: false, enableXfa: false };

  /* Opens raw bytes (an upload, or a PDF chosen on this device) */
  function fromBytes(bytes){
    return pdfjs().then(function(m){ return m.getDocument(Object.assign({ data: bytes.slice() }, OPTS)).promise; });
  }
  /* Opens a Drive notebook a piece at a time */
  function fromReader(reader){
    return Promise.all([pdfjs(), reader.start()]).then(function(r){
      var m = r[0], s = r[1], first = s.first.slice(0, Math.min(s.first.length, s.total));
      if(first.length >= s.total){ return m.getDocument(Object.assign({ data: first }, OPTS)).promise; }
      var t = new m.PDFDataRangeTransport(s.total, first);
      t.requestDataRange = function(begin, end){
        reader.range(begin, end).then(function(chunk){ t.onDataRange(begin, chunk); }, function(){ t.abort && t.abort(); });
      };
      return m.getDocument(Object.assign({ range: t, length: s.total }, OPTS)).promise;
    });
  }

  /* One notebook's PDF, opened once and shared by the page backgrounds, the thumbnails and the export */
  function open(store, book){
    var src = book.src || {}, docP;
    if(src.kind === 'drive'){ var reader = store.driveReader(book); docP = fromReader(reader); }
    else if(src.kind === 'upload'){ docP = store.pdfBytes(book).then(fromBytes); }
    else { return Promise.resolve(null); }
    return docP.then(function(doc){
      var sizes = {}, queue = Promise.resolve(), closed = false;
      function size(i){
        if(sizes[i]){ return Promise.resolve(sizes[i]); }
        return doc.getPage(i + 1).then(function(pg){
          var v = pg.getViewport({ scale: 1 });
          sizes[i] = { w: Math.round(v.width * 100) / 100, h: Math.round(v.height * 100) / 100, rotate: pg.rotate || 0 };
          return sizes[i];
        });
      }
      /* pages are drawn one at a time, so a phone is never drawing six at once */
      function render(i, px){
        var job = queue.then(function(){
          if(closed){ return null; }
          return doc.getPage(i + 1).then(function(pg){
            var v1 = pg.getViewport({ scale: 1 }), k = Math.max(0.05, px / v1.width), v = pg.getViewport({ scale: k });
            var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(v.width)); c.height = Math.max(1, Math.round(v.height));
            var ctx = c.getContext('2d', { alpha: false });
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
            return pg.render({ canvasContext: ctx, viewport: v, background: '#ffffff' }).promise.then(function(){ pg.cleanup(); return c; });
          });
        });
        queue = job.catch(function(){ return null; });
        return job;
      }
      /* the whole PDF, for the export (a Drive notebook is read in full once) */
      function bytes(){
        if(src.kind === 'drive'){ return reader.all(); }
        return doc.getData();
      }
      return { count: doc.numPages, size: size, render: render, bytes: bytes,
               close: function(){ closed = true; try{ doc.destroy(); }catch(e){} } };
    });
  }

  /* A PDF chosen on this device: how many pages, and each page's size */
  function inspect(bytes){
    return fromBytes(bytes).then(function(doc){
      var out = [], chain = Promise.resolve();
      for(var i = 0; i < doc.numPages; i++){
        (function(i){ chain = chain.then(function(){ return doc.getPage(i + 1).then(function(pg){ var v = pg.getViewport({ scale: 1 }); out.push({ w: Math.round(v.width * 100) / 100, h: Math.round(v.height * 100) / 100 }); }); }); })(i);
      }
      return chain.then(function(){ doc.destroy(); return out; });
    });
  }

  /* ---------- export to PDF ---------- */
  function color(css, P){
    var m = /^#([0-9a-f]{6})$/i.exec(css);
    if(m){ var n = parseInt(m[1], 16); return { c: P.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255), a: 1 }; }
    m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(css.replace(/\s+/g, ''));
    if(m){ return { c: P.rgb(+m[1] / 255, +m[2] / 255, +m[3] / 255), a: m[4] === undefined ? 1 : +m[4] }; }
    return { c: P.rgb(0, 0, 0), a: 1 };
  }
  /* drawPaper (notes-ink.js) draws onto this as if it were a canvas; the lines become two PDF paths */
  function paperOnto(page, P, x0, top, sc){
    var fills = {}, strokes = {}, cur = '', f = function(v){ return Math.round(v * 100) / 100; };
    var ctx = {
      fillStyle: '#ffffff', strokeStyle: '#000000', lineWidth: 1,
      fillRect: function(x, y, w, h){ fills[this.fillStyle] = (fills[this.fillStyle] || '') + 'M' + f(x) + ' ' + f(y) + 'h' + f(w) + 'v' + f(h) + 'h' + f(-w) + 'Z'; },
      beginPath: function(){ cur = ''; },
      moveTo: function(x, y){ cur += 'M' + f(x) + ' ' + f(y); },
      lineTo: function(x, y){ cur += 'L' + f(x) + ' ' + f(y); },
      stroke: function(){ var k = this.strokeStyle + '|' + this.lineWidth; strokes[k] = (strokes[k] || '') + cur; }
    };
    return {
      ctx: ctx,
      done: function(){
        Object.keys(fills).forEach(function(k){ var c = color(k, P); page.drawSvgPath(fills[k], { x: x0, y: top, scale: sc, color: c.c, opacity: c.a, borderWidth: 0 }); });
        Object.keys(strokes).forEach(function(k){
          var parts = k.split('|'), c = color(parts[0], P);
          page.drawSvgPath(strokes[k], { x: x0, y: top, scale: sc, borderColor: c.c, borderOpacity: c.a, borderWidth: +parts[1] * sc });
        });
      }
    };
  }
  /* Typed text uses Helvetica; Greek letters and math signs it can't write (Δ, π, ≤) come from the Symbol font, anything else becomes ? */
  function runs(fonts, text){
    var out = [];
    Array.from(text).forEach(function(ch){
      var f = fonts[0];
      try{ f.encodeText(ch); }catch(e){ try{ fonts[1].encodeText(ch); f = fonts[1]; }catch(e2){ ch = '?'; } }
      var last = out[out.length - 1];
      if(last && last.f === f){ last.s += ch; } else { out.push({ f: f, s: ch }); }
    });
    return out;
  }
  function width(fonts, text, size){
    return runs(fonts, text).reduce(function(w, r){ return w + r.f.widthOfTextAtSize(r.s, size); }, 0);
  }
  function wrap(fonts, t){
    var lines = [];
    String(t.v).split('\n').forEach(function(par){
      var words = par.split(/(\s+)/), line = '';
      words.forEach(function(w){
        var test = line + w;
        if(line && width(fonts, test, t.s) > t.w){ lines.push(line.replace(/\s+$/, '')); line = w.replace(/^\s+/, ''); } else { line = test; }
      });
      lines.push(line);
    });
    return lines;
  }
  /* A dark or black page exports on white paper (Amil, Dec 14), so it prints and reads like the rest. Ink that shows
     white on the dark page (the black pen does) comes out black, and ink that shows black comes out white; every
     other color, and an imported PDF page or picture under the ink, stays exactly as it is. */
  function lightness(css){
    var m = /^#([0-9a-f]{6})$/i.exec(css);
    if(!m){ return 0.5; }
    var n = parseInt(m[1], 16);
    return (0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255;
  }
  function onWhite(css){
    var l = lightness(css);
    return l > 0.85 ? '#1b1d21' : l < 0.15 ? '#eceef0' : css;
  }
  function exportInk(c, m){
    var I = window.NotesInk, shown = I.inkColor(c, m.color);
    return I.darkPaper && I.darkPaper(m.color) ? onWhite(shown) : shown;
  }
  function inkOnto(page, P, fonts, m, d, x0, top, sc){
    var I = window.NotesInk;
    if(!d){ return; }
    d.s.filter(function(s){ return s.t === 'h'; }).forEach(function(s){
      var c = color(I.darkPaper && I.darkPaper(m.color) ? onWhite(s.c) : s.c, P);
      page.drawSvgPath(I.svgPath(s), { x: x0, y: top, scale: sc, borderColor: c.c, borderOpacity: 0.42, borderWidth: s.w * sc, borderLineCap: P.LineCapStyle.Butt });
    });
    d.s.filter(function(s){ return s.t !== 'h'; }).forEach(function(s){
      var c = color(exportInk(s.c, m), P);
      page.drawSvgPath(I.svgPath(s), { x: x0, y: top, scale: sc, color: c.c, borderWidth: 0 });
    });
    d.t.forEach(function(t){
      var c = color(exportInk(t.c, m), P), lh = t.s * 1.3;
      wrap(fonts, t).forEach(function(line, i){
        if(!line){ return; }
        var x = x0 + t.x * sc, y = top - (t.y + i * lh + t.s * 0.08 + t.s * 0.8) * sc, size = t.s * sc;
        runs(fonts, line).forEach(function(r){
          page.drawText(r.s, { x: x, y: y, size: size, font: r.f, color: c.c });
          x += r.f.widthOfTextAtSize(r.s, size);
        });
      });
    });
  }
  function canvasBytes(c){
    return new Promise(function(ok){ c.toBlob(function(b){ b.arrayBuffer().then(function(a){ ok(new Uint8Array(a)); }); }, 'image/jpeg', 0.86); });
  }
  /* pages: [{ meta, data }] in order. source: the notebook's open PDF (from open()), or null. Answers PDF bytes. */
  function exportPdf(title, pages, source, onPage){
    return pdflib().then(function(P){
      return P.PDFDocument.create().then(function(out){
        out.setTitle(title || 'Notebook'); out.setCreator('Amil\'s Notes'); out.setProducer('pdf-lib');
        var srcDoc = null, srcTried = false;
        function sourceDoc(){
          if(srcTried){ return Promise.resolve(srcDoc); }
          srcTried = true;
          if(!source){ return Promise.resolve(null); }
          return Promise.resolve(source.bytes()).then(function(b){ return P.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false }); })
            .then(function(d){ srcDoc = d; return d; }, function(){ return null; });
        }
        return Promise.all([out.embedFont(P.StandardFonts.Helvetica), out.embedFont(P.StandardFonts.Symbol)]).then(function(font){
          var chain = Promise.resolve();
          pages.forEach(function(pg, n){
            chain = chain.then(function(){
              var m = pg.meta, usesPdf = m.pdf != null && source;
              return (usesPdf ? sourceDoc() : Promise.resolve(null)).then(function(sd){
                if(usesPdf && sd && m.pdf < sd.getPageCount()){
                  var probe = sd.getPage(m.pdf);
                  if(!(probe.getRotation().angle % 360)){
                    return out.copyPages(sd, [m.pdf]).then(function(c){
                      var page = out.addPage(c[0]), box = page.getCropBox(), sc = box.width / m.w;
                      inkOnto(page, P, font, m, pg.data, box.x, box.y + box.height, sc);
                    });
                  }
                }
                if(usesPdf){
                  /* a page that could not be copied as it is (turned, or locked) goes in as a sharp picture */
                  return source.render(m.pdf, Math.min(2400, m.w * 3)).then(function(c){ return c ? canvasBytes(c) : null; }).then(function(jpg){
                    var page = out.addPage([m.w, m.h]);
                    var after = function(){ inkOnto(page, P, font, m, pg.data, 0, m.h, 1); };
                    if(!jpg){ after(); return; }
                    return out.embedJpg(jpg).then(function(img){ page.drawImage(img, { x: 0, y: 0, width: m.w, height: m.h }); after(); });
                  });
                }
                var page = out.addPage([m.w, m.h]), paper = paperOnto(page, P, 0, m.h, 1);
                /* a dark page's paper and ruling come out as white paper's */
                var I = window.NotesInk, light = I.darkPaper && I.darkPaper(m.color) ? Object.assign({}, m, { color: 'white' }) : m;
                I.drawPaper(paper.ctx, light); paper.done();
                inkOnto(page, P, font, m, pg.data, 0, m.h, 1);
              });
            }).then(function(){ if(onPage){ onPage(n + 1, pages.length); } });
          });
          return chain.then(function(){ return out.save(); });
        });
      });
    });
  }

  /* ---------- the .notes.json backup ---------- */
  function backup(book, pages, pdfBytes){
    var S = window.NotesStore;
    return {
      kind: 'amil-notes', v: 1, title: book.title, cover: book.cover, saved: new Date().toISOString(),
      src: book.src && book.src.kind === 'drive' ? { kind: 'drive', file: book.src.file, name: book.src.name } : { kind: pdfBytes ? 'upload' : 'none' },
      pdf: pdfBytes ? S.toB64(pdfBytes) : null,
      pages: pages.map(function(pg){ var m = pg.meta; return { w: m.w, h: m.h, paper: m.paper, color: m.color, pdf: m.pdf, data: pg.data || { v: 1, s: [], t: [] } }; })
    };
  }
  function readBackup(text){
    var b = JSON.parse(text);
    if(!b || b.kind !== 'amil-notes' || !Array.isArray(b.pages)){ throw new Error('That file is not a notebook backup from here.'); }
    return b;
  }

  /* ---------- handing a file to him ---------- */
  function save(bytes, name, type){
    var file = new Blob([bytes], { type: type });
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if(touch && navigator.canShare){
      try{
        var f = new File([file], name, { type: type });
        if(navigator.canShare({ files: [f] })){ return navigator.share({ files: [f], title: name }).catch(function(e){ if(e && e.name === 'AbortError'){ return; } return download(file, name); }); }
      }catch(e){}
    }
    return download(file, name);
  }
  function download(blob, name){
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    return Promise.resolve();
  }
  function fileName(title, ext){ return (String(title || 'Notebook').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Notebook') + ext; }

  window.NotesPdf = { open: open, inspect: inspect, fromBytes: fromBytes, exportPdf: exportPdf, backup: backup, readBackup: readBackup,
                      save: save, fileName: fileName, pdfjs: pdfjs, pdflib: pdflib };
})();
