/* The app's one service worker (Dec 25). Two jobs:
   - The phone app's notifications: it shows what the bot sends and opens the right page on a tap. The message comes
     encrypted for this phone and is shaped like {"web_push": 8030, "notification": {title, body, navigate}}, which newer
     Safari can also show by itself.
   - Opening phone.html and panel.html with no signal: it keeps a copy of the files each is made of (below).
   It never sees a request to the bot and keeps no answer from it; what the pages show with no signal is offline.js's.
   Registered by phone-push.js and offline.js, both with the scope './': another one would drop the phone's subscription. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

/* Only ever a page of this app, whatever a message says */
function pageOf(link){
  var home = self.registration.scope + 'phone.html';
  try{
    var url = new URL(link, home);
    return url.href.indexOf(self.registration.scope) === 0 && /\/(phone|panel)\.html$/.test(url.pathname) ? url.href : home;
  }catch(e){ return home; }
}

self.addEventListener('push', function(e){
  var n = {};
  try{ n = (e.data && e.data.json().notification) || {}; }catch(x){}
  /* always shows something: iOS takes the permission away from an app that gets a push and stays silent */
  e.waitUntil(self.registration.showNotification(String(n.title || 'Assistant'), {
    body: String(n.body || 'Open the app to see it.'), icon: 'apple-touch-icon.png', data: { page: pageOf(n.navigate) }
  }));
});

self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var page = pageOf(e.notification.data && e.notification.data.page);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(all){
    var open = all.filter(function(c){ return /\/(phone|panel)\.html$/.test(new URL(c.url).pathname); })[0];
    if(!open){ return self.clients.openWindow(page); }
    return open.focus().then(function(c){
      if(c.url === page){ return c; }
      return c.navigate(page).catch(function(){ return self.clients.openWindow(page); });
    });
  }));
});

/* ---------- the page files, for when there is no signal ----------
   A page tells which files it is made of once it is up (offline.js), and they are kept together as one set, so an old
   page never meets a newer script. With signal nothing changes: everything comes from the site as before. The kept set
   opens when the site can't be reached, or doesn't answer within 3 seconds. */
var APP = /^(phone|panel)\.html$/, WAIT = 3000;
var fromKept = {};   /* the open pages that came from their kept set: their files do too */

function here(url){
  var u = new URL(url), home = new URL(self.registration.scope);
  return u.origin === home.origin && u.pathname.indexOf(home.pathname) === 0 ? u.pathname.slice(home.pathname.length) : null;
}
function sets(page){ return caches.keys().then(function(all){ return all.filter(function(k){ return k.indexOf('app:' + page + ':') === 0; }).sort(); }); }
function kept(page, name){
  return sets(page).then(function(all){
    return all.length ? caches.open(all[all.length - 1]).then(function(c){ return c.match(self.registration.scope + name); }) : undefined;
  }).catch(function(){});
}

self.addEventListener('message', function(e){
  var d = e.data || {}, id = e.source && e.source.id;
  if(!APP.test(d.keep) || !Array.isArray(d.files) || (id && fromKept[id])){ return; }   /* an old page would only keep itself again */
  var files = d.files.filter(function(f){ return typeof f === 'string' && here(new URL(f, self.registration.scope).href) !== null; });
  var name = 'app:' + d.keep + ':' + Date.now();
  e.waitUntil(caches.open(name).then(function(c){
    return Promise.all(files.map(function(f){
      return fetch(f).then(function(r){ if(!r.ok || r.redirected){ throw new Error(f); } return c.put(self.registration.scope + f, r); });
    }));
  }).then(function(){
    return sets(d.keep).then(function(all){ return Promise.all(all.filter(function(k){ return k !== name; }).map(function(k){ return caches.delete(k); })); });
  }).catch(function(){ return caches.delete(name); }));   /* one file missing: the older whole set stays */
});

function openPage(e, page){
  var id = e.resultingClientId;
  return kept(page, page).then(function(copy){
    function old(){ if(id){ fromKept[id] = true; } return copy; }
    if(copy && self.navigator.onLine === false){ return old(); }
    var net = fetch(e.request);
    if(!copy){ return net.catch(function(){ return nothing(); }); }
    return new Promise(function(ok){
      var t = setTimeout(function(){ ok(old()); }, WAIT);
      net.then(function(r){ clearTimeout(t); ok(r.status >= 500 ? old() : r); }, function(){ clearTimeout(t); ok(old()); });
    });
  });
}
function nothing(){
  return new Response('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No signal</title>' +
    '<body style="background:#000;color:#fff;font:17px system-ui;padding:80px 24px;text-align:center"><p>No signal, and this page has not been opened on this device before.</p>' +
    '<p><a href="phone.html" style="color:#4ade80;display:inline-block;padding:12px">Back to the app</a></p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
function file(e, name){
  return self.clients.get(e.clientId).then(function(c){
    var page = c && here(c.url.split(/[?#]/)[0]);
    if(!page || !APP.test(page)){ return fetch(e.request); }
    if(fromKept[e.clientId]){ return kept(page, name).then(function(copy){ return copy || fetch(e.request); }); }
    return fetch(e.request).catch(function(x){ return kept(page, name).then(function(copy){ if(copy){ return copy; } throw x; }); });
  });
}
self.addEventListener('fetch', function(e){
  var r = e.request, name = r.method === 'GET' ? here(r.url.split('#')[0]) : null, search = new URL(r.url).search;
  if(name === null || r.cache === 'reload' || r.cache === 'no-store'){ return; }   /* the reload buttons always ask the site */
  if(r.mode === 'navigate'){ if(APP.test(name)){ e.respondWith(openPage(e, name)); } return; }
  /* favicon.png?... is how steady.js tells no signal from a bot that is down, so anything with a ? goes past */
  if(e.clientId && !search && /\.(js|css|svg|png|webmanifest)$/.test(name)){ e.respondWith(file(e, name)); }
});
