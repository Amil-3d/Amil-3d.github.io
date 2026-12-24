/* Reads STEP and 3MF files off the main thread, so the page keeps scrolling while a big part loads.
   In:  { kind: 'step' | '3mf', buffer }
   Out: { meshes: [{ name, color, position, normal, index, colors }] } in millimetres, or { error }.
   STEP is read by OpenCascade (vendor/occt, about 3 MB over the network, fetched only for a STEP file). */
/* global importScripts, occtimportjs, fflate */
'use strict';

self.onmessage = function(e){
  var bytes = new Uint8Array(e.data.buffer);
  Promise.resolve().then(function(){
    return e.data.kind === 'step' ? readStep(bytes) : read3mf(bytes);
  }).then(function(meshes){
    if(!meshes.length){ throw new Error('no solid parts in the file'); }
    var move = [];
    meshes.forEach(function(m){
      ['position', 'normal', 'index', 'colors'].forEach(function(k){ if(m[k]){ move.push(m[k].buffer); } });
    });
    self.postMessage({ meshes: meshes }, move);
  }).catch(function(err){ self.postMessage({ error: String((err && err.message) || err) }); });
};

function readStep(bytes){
  importScripts('vendor/occt/occt-import-js.js');
  return occtimportjs({ locateFile: function(f){ return 'vendor/occt/' + f; } }).then(function(occt){
    var r = occt.ReadStepFile(bytes, { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio',
      linearDeflection: 0.0008, angularDeflection: 0.3 });
    if(!r.success){ throw new Error('not a readable STEP file'); }
    return r.meshes.map(function(m){
      var out = { name: m.name || '', color: m.color || null,
        position: new Float32Array(m.attributes.position.array),
        normal: m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null,
        index: new Uint32Array(m.index.array), colors: null };
      /* faces painted one by one: every face has its own vertices, so its colour can go on them */
      var painted = (m.brep_faces || []).filter(function(f){ return f.color; });
      if(painted.length){
        var base = m.color || [0.72, 0.74, 0.72], c = out.colors = new Float32Array(out.position.length);
        for(var i = 0; i < c.length; i++){ c[i] = base[i % 3]; }
        painted.forEach(function(f){
          for(var k = f.first * 3; k < (f.last + 1) * 3; k++){ c.set(f.color, out.index[k] * 3); }
        });
      }
      return out;
    }).filter(function(m){ return m.index.length; });
  });
}

/* 3MF is a zip of XML. The mesh lists are scanned as text rather than parsed into a document, which a phone could not
   hold for a big print. Bambu Studio and Orca keep each object in its own file and point at it with p:path. */
var UNIT = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
var ID = [1,0,0, 0,1,0, 0,0,1, 0,0,0];
function attrs(s){
  var o = {}, re = /([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, m;
  while((m = re.exec(s))){ o[m[1].replace(/^.*:/, '')] = m[2] === undefined ? m[3] : m[2]; }
  return o;
}
function matrix(t){ var m = t ? t.trim().split(/\s+/).map(Number) : ID; return m.length === 12 && m.every(isFinite) ? m : ID; }
/* a then b: 3MF matrices are 4 rows of 3 and multiply row vectors */
function times(a, b){
  var o = [];
  for(var r = 0; r < 4; r++){ for(var c = 0; c < 3; c++){
    o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c] + (r === 3 ? b[9 + c] : 0));
  } }
  return o;
}
function read3mf(bytes){
  importScripts('vendor/fflate/fflate.js');
  var zip = fflate.unzipSync(bytes, { filter: function(f){ return /\.(model|rels)$/i.test(f.name); } });
  var files = {};
  Object.keys(zip).forEach(function(n){ files['/' + n.replace(/^\/+/, '').toLowerCase()] = zip[n]; });
  var rels = files['/_rels/.rels'] ? fflate.strFromU8(files['/_rels/.rels']) : '';
  var root = (rels.match(/<Relationship\b[^>]*>/g) || []).map(attrs).filter(function(a){ return /3dmodel$/.test(a.Type || ''); })[0];
  var rootPath = root ? '/' + root.Target.replace(/^\/+/, '') : '/3D/3dmodel.model';

  var models = {};
  function model(path){
    var key = path.toLowerCase();
    if(models[key]){ return models[key]; }
    if(!files[key]){ throw new Error('part of the 3MF is missing'); }
    var xml = fflate.strFromU8(files[key]); files[key] = null;
    var head = attrs((xml.match(/<(?:\w+:)?model\b[^>]*>/) || [''])[0]);
    var out = models[key] = { unit: UNIT[head.unit] || 1, objects: {}, mats: {}, items: [] }, m;
    var reMat = /<(?:\w+:)?basematerials\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?basematerials>/g;
    while((m = reMat.exec(xml))){
      out.mats[attrs(m[1]).id] = (m[2].match(/<(?:\w+:)?base\b[^>]*>/g) || []).map(function(b){ return attrs(b).displaycolor; });
    }
    /* found with indexOf: a pattern across a whole mesh would run the engine out of room */
    var reObj = /<((?:\w+:)?)object\b([^>]*)>/g;
    while((m = reObj.exec(xml))){
      if(/\/$/.test(m[2])){ continue; }
      var end = xml.indexOf('</' + m[1] + 'object>', reObj.lastIndex);
      if(end < 0){ break; }
      var o = attrs(m[2]);
      out.objects[o.id] = { name: o.name || '', type: o.type || 'model', pid: o.pid, pindex: +o.pindex || 0,
        from: reObj.lastIndex, to: end, xml: xml };
      reObj.lastIndex = end;
    }
    var b = xml.search(/<(?:\w+:)?build\b/);
    if(b >= 0){ out.items = (xml.slice(b).match(/<(?:\w+:)?item\b[^>]*>/g) || []).map(attrs); }
    return out;
  }
  function read(o){
    if(o.pos){ return; }
    var body = o.xml.slice(o.from, o.to), pos = [], idx = [], comps = [], re = /<(?:\w+:)?(vertex|triangle|component)\s([^>]*)>/g, m;
    o.xml = null;
    while((m = re.exec(body))){
      var a = attrs(m[2]);
      if(m[1] === 'vertex'){ pos.push(+a.x, +a.y, +a.z); }
      else if(m[1] === 'triangle'){ idx.push(+a.v1, +a.v2, +a.v3); }
      else { comps.push(a); }
    }
    o.pos = pos; o.idx = idx; o.comps = comps;
  }
  var out = [];
  function add(path, id, mat, unit, depth){
    var mod = model(path), o = mod.objects[id];
    if(!o || depth > 20 || o.type === 'support' || o.type === 'other'){ return; }
    read(o);
    if(o.idx.length){
      var p = new Float32Array(o.pos.length);
      for(var i = 0; i < p.length; i += 3){
        var x = o.pos[i], y = o.pos[i + 1], z = o.pos[i + 2];
        for(var c = 0; c < 3; c++){ p[i + c] = (x * mat[c] + y * mat[3 + c] + z * mat[6 + c] + mat[9 + c]) * unit; }
      }
      var ix = new Uint32Array(o.idx);
      /* a mirrored part turns inside out unless its triangles are flipped back */
      var det = mat[0] * (mat[4] * mat[8] - mat[5] * mat[7]) - mat[1] * (mat[3] * mat[8] - mat[5] * mat[6]) + mat[2] * (mat[3] * mat[7] - mat[4] * mat[6]);
      if(det < 0){ for(var k = 0; k < ix.length; k += 3){ var t = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = t; } }
      out.push({ name: o.name, color: (mod.mats[o.pid] || [])[o.pindex] || null, position: p, normal: null, index: ix, colors: null });
    }
    o.comps.forEach(function(k){ add(k.path || path, k.objectid, times(matrix(k.transform), mat), unit, depth + 1); });
  }
  var top = model(rootPath);
  top.items.forEach(function(it){
    if(it.printable === '0'){ return; }
    add(it.path || rootPath, it.objectid, matrix(it.transform), top.unit, 0);
  });
  return out;
}
