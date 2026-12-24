/* The service worker behind the phone app's notifications (Dec 25). It holds nothing, keeps nothing and reads no
   request: it only shows what the bot sends and opens the right page on a tap. The message comes encrypted for this
   phone and is shaped like {"web_push": 8030, "notification": {title, body, navigate}}, which newer Safari can also
   show by itself. Registered by phone-push.js. Keep the scope './': another one would drop the phone's subscription. */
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
