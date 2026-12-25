/* The app's one service worker (Dec 25). Two jobs:
   - The phone app's notifications: it shows what the bot sends and opens the right page on a tap. The message comes
     encrypted for this phone and is shaped like {"web_push": 8030, "notification": {title, body, navigate}}, which newer
     Safari can also show by itself.
   - Opening phone.html and panel.html from this device, with or without signal: it keeps the files each is made of (below).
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

/* ---------- the page files: the app opens from this device ----------
   Each page is kept as one whole set of files, and opens from its newest set at once, without asking the site (Amil,
   Dec 26, on a weak line in Japan). The site is asked behind it, and a new version waits for the next opening or for
   the reload button, which asks for it right away (offline.js, newest()).
   Old and new files never meet:
     - a set is stored only when all of it is here, and a new version only when a second look finds the same files,
       since a look can fall in the middle of an update of the site;
     - an open page is pinned to the set it came from, also for the parts it loads later and after this worker was
       stopped and started again. A set stays until no open page uses it.
   The look is started from here too, not only by the page, so a version whose scripts are broken is still replaced. */
var APP = /^(phone|panel)\.html$/, WAIT = 3000, LOOK_AFTER = 8000, PINS = 'pins';
var pins = {}, looks = {}, looked = {};   /* client -> its set; page -> the look going on; page -> when one last ended well */

function here(url){
  var u = new URL(url), home = new URL(self.registration.scope);
  return u.origin === home.origin && u.pathname.indexOf(home.pathname) === 0 ? u.pathname.slice(home.pathname.length) : null;
}
function wait(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); }
function full(name){ return self.registration.scope + name; }
function sets(page){ return caches.keys().then(function(all){ return all.filter(function(k){ return k.indexOf('app:' + page + ':') === 0; }).sort(); }); }
function newest(page){ return sets(page).then(function(all){ return all[all.length - 1] || ''; }).catch(function(){ return ''; }); }
function from(set, name){ return set ? caches.open(set).then(function(c){ return c.match(full(name)); }).catch(function(){}) : Promise.resolve(); }

/* The answer as the page gets it. no-store: else the browser keeps the script in its own memory for the 10 minutes the
   site allows, and a reloaded page meets the script of the version before. */
function give(r){
  if(!r || r.type !== 'default' && r.type !== 'basic' || r.redirected || !r.ok){ return r; }
  var h = new Headers(r.headers);
  h.set('cache-control', 'no-store');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

/* ---------- which open page uses which set ---------- */
function pin(id, set){
  pins[id] = set;
  return caches.open(PINS).then(function(c){ return c.put(full('pin/' + id), new Response(JSON.stringify({ set: set, at: Date.now() }))); }).catch(function(){});
}
function pinOf(id){
  if(id in pins){ return Promise.resolve(pins[id]); }
  return caches.open(PINS).then(function(c){ return c.match(full('pin/' + id)); }).then(function(r){ return r ? r.json() : null; })
    .then(function(x){ pins[id] = x ? x.set : ''; return pins[id]; }).catch(function(){ return ''; });
}
/* Takes away the older sets that no open page uses */
function tidy(page){
  return Promise.all([sets(page), caches.open(PINS), self.clients.matchAll({ type: 'window', includeUncontrolled: true })]).then(function(x){
    var all = x[0], c = x[1], open = x[2].map(function(w){ return w.id; }), used = [all[all.length - 1]];
    return c.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        return c.match(k).then(function(r){ return r.json(); }).then(function(p){
          /* a page that is only just opening is not in the list of open ones yet */
          if(open.indexOf(k.url.split('/pin/')[1]) >= 0 || Date.now() - p.at < 20000){ used.push(p.set); } else{ return c.delete(k); }
        });
      }));
    }).then(function(){ return Promise.all(all.filter(function(k){ return used.indexOf(k) < 0; }).map(function(k){ return caches.delete(k); })); });
  }).catch(function(){});
}

/* ---------- a new set ---------- */
function ask(name){ return fetch(full(name), { cache: 'no-cache' }); }   /* the site says whether it changed; never this device's own copy unasked */
function tag(r){ return r.headers.get('etag') || r.headers.get('last-modified') || ''; }
/* the files a page names itself */
function named(html){
  var out = [], m, tagged = /<(?:script|link)\b[^>]*>/gi;
  while((m = tagged.exec(html))){
    var u = (/\s(?:src|href)="([^"]+)"/i.exec(m[0]) || [])[1];
    if(u && !/^[a-z]+:|^\/\/|[?#]/i.test(u) && /\.(js|css|svg|png|webmanifest)$/.test(u)){ out.push(u); }
  }
  return out;
}
/* Every file of the page as the site has it now: {name: answer}. must: the page does not work without it. */
function gather(page, more){
  return ask(page).then(function(r){
    if(!r.ok || r.redirected){ throw new Error(page); }
    return r.clone().text().then(function(html){
      var must = named(html), got = {};
      got[page] = r;
      return Promise.all(must.concat(more).filter(function(n, i, a){ return n !== page && a.indexOf(n) === i; }).map(function(n){
        return ask(n).then(function(f){
          if(f.ok && !f.redirected){ got[n] = f; }
          else if(must.indexOf(n) >= 0 || f.status !== 404){ throw new Error(n); }   /* a part that is gone from the site is let go */
        });
      })).then(function(){ return got; });
    });
  });
}
function alike(a, b){
  var n = Object.keys(a);
  return n.length === Object.keys(b).length && n.every(function(k){ return b[k] && tag(a[k]) === tag(b[k]); });
}
/* Is the set exactly these files already? */
function has(set, got){
  if(!set){ return Promise.resolve(false); }
  return caches.open(set).then(function(c){
    return c.keys().then(function(keys){
      var names = Object.keys(got);
      return keys.length === names.length && Promise.all(names.map(function(n){
        return c.match(full(n)).then(function(r){ return !!r && tag(r) !== '' && tag(r) === tag(got[n]); });
      })).then(function(same){ return same.every(Boolean); });
    });
  });
}
function look(page, more){
  function settled(got, tries){
    return gather(page, more).then(function(again){
      if(alike(got, again)){ return again; }
      if(tries >= 3){ throw new Error('the site is being updated'); }
      return wait(1500).then(function(){ return settled(again, tries + 1); });
    });
  }
  return newest(page).then(function(set){
    return from(set, page).then(function(){ return set ? caches.open(set).then(function(c){ return c.keys(); }) : []; }).then(function(keys){
      more = more.concat(keys.map(function(k){ return here(k.url); }));
      return gather(page, more);
    }).then(function(got){
      return has(set, got).then(function(same){
        if(same){ return; }
        return settled(got, 1).then(function(all){
          var name = 'app:' + page + ':' + Date.now();
          return caches.open(name).then(function(c){ return Promise.all(Object.keys(all).map(function(n){ return c.put(full(n), all[n]); })); })
            .catch(function(e){ return caches.delete(name).then(function(){ throw e; }); });   /* no room, or the line broke: the older whole set stays */
        });
      });
    });
  }).then(function(){ looked[page] = Date.now(); return tidy(page); });
}
/* One look at a time for each page. now: he asked for it, so one that began before does not count. */
function lookOnce(page, more, now){
  var before = looks[page];
  if(before && !now){ return before; }
  var mine = (before ? before.catch(function(){}) : Promise.resolve()).then(function(){ return look(page, more); });
  looks[page] = mine;
  function over(){ if(looks[page] === mine){ delete looks[page]; } }
  mine.then(over, over);
  return mine;
}

/* {keep: page, files: [...]}: the page is up, and these are its files. With now: true (the reload button) the port gets
   {began: true} at once and {ok: true or false} when the newest version is here, or could not be had. */
self.addEventListener('message', function(e){
  var d = e.data || {}, port = e.ports && e.ports[0];
  if(!APP.test(d.keep) || !Array.isArray(d.files)){ return; }
  var files = d.files.filter(function(f){ return typeof f === 'string' && !/[?#]/.test(f) && here(new URL(f, self.registration.scope).href) === f; });
  if(port){ port.postMessage({ began: true }); }
  e.waitUntil(lookOnce(d.keep, files, !!d.now).then(function(){ return true; }, function(){ return false; }).then(function(ok){ if(port){ port.postMessage({ ok: ok }); } }));
});

/* ---------- opening a page ---------- */
function openPage(e, page){
  var id = e.resultingClientId, opened = Date.now();
  return newest(page).then(function(set){
    return from(set, page).then(function(copy){
      if(copy && id){
        e.waitUntil(pin(id, set));
        e.waitUntil(wait(LOOK_AFTER).then(function(){ return (looked[page] || 0) > opened ? null : lookOnce(page, []); }).catch(function(){}));
        return copy;
      }
      var net = fetch(e.request);
      if(!copy){ return net.catch(function(){ return nothing(); }); }
      return new Promise(function(ok){   /* a browser that does not say which page this will be */
        var t = setTimeout(function(){ ok(copy); }, WAIT);
        net.then(function(r){ clearTimeout(t); ok(r.status >= 500 ? copy : r); }, function(){ clearTimeout(t); ok(copy); });
      });
    });
  });
}
function nothing(){
  return new Response('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No signal</title>' +
    '<body style="background:#000;color:#fff;font:17px system-ui;padding:80px 24px;text-align:center"><p>No signal, and this page has not been opened on this device before.</p>' +
    '<p><a href="phone.html" style="color:#4ade80;display:inline-block;padding:12px">Back to the app</a></p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
function file(e, name){
  return pinOf(e.clientId).then(function(set){
    if(set){ return from(set, name).then(function(copy){ return copy || fetch(e.request); }); }
    /* opened from the site, before there was a set */
    return fetch(e.request).catch(function(x){
      return self.clients.get(e.clientId).then(function(c){
        var page = c && here(c.url.split(/[?#]/)[0]);
        return page && APP.test(page) ? newest(page).then(function(s){ return from(s, name); }) : undefined;
      }).then(function(copy){ if(copy){ return copy; } throw x; });
    });
  });
}
self.addEventListener('fetch', function(e){
  var r = e.request, name = r.method === 'GET' ? here(r.url.split('#')[0]) : null, search = new URL(r.url).search;
  if(name === null || r.cache === 'reload' || r.cache === 'no-store'){ return; }   /* asked past every kept copy on purpose */
  if(r.mode === 'navigate'){ if(APP.test(name)){ e.respondWith(openPage(e, name).then(give)); } return; }
  /* favicon.png?... is how steady.js tells no signal from a bot that is down, so anything with a ? goes past */
  if(e.clientId && !search && /\.(js|css|svg|png|webmanifest)$/.test(name)){ e.respondWith(file(e, name).then(give)); }
});
