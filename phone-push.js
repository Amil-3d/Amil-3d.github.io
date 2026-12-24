/* Notifications on the phone app (Dec 25): More, Notifications. phone.js hands page() its own helpers, so this file
   holds only what is about push: asking iOS, the phone's address at Apple's push service, and what notifies.
   The bot's side is push.py. iOS gives notifications only to an app opened from the Home Screen (iOS 16.4 and up). */
window.PhonePush = (function(){
  var KEPT = 'assistant-push';   /* the address the bot has for this phone, so a changed one is sent again */
  function kept(value){
    try{
      if(value === undefined){ return localStorage.getItem(KEPT); }
      if(value){ localStorage.setItem(KEPT, value); } else { localStorage.removeItem(KEPT); }
    }catch(e){}
    return null;
  }
  function can(){ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function bytes(text){
    var raw = atob(text.replace(/-/g, '+').replace(/_/g, '/')), out = new Uint8Array(raw.length);
    for(var i = 0; i < raw.length; i++){ out[i] = raw.charCodeAt(i); }
    return out;
  }
  function same(a, b){
    if(!a){ return true; }   /* a browser that does not say which key it used */
    a = new Uint8Array(a);
    return a.length === b.length && a.every(function(x, i){ return x === b[i]; });
  }
  function worker(){
    return navigator.serviceWorker.register('assistant-sw.js', { scope: './' }).then(function(){ return navigator.serviceWorker.ready; });
  }
  /* This phone's address, made again when it belongs to another key (a new password changes the bot's) */
  function subscribe(key){
    var wanted = bytes(key);
    return worker().then(function(reg){
      return reg.pushManager.getSubscription().then(function(sub){
        if(sub && same(sub.options && sub.options.applicationServerKey, wanted)){ return sub; }
        return (sub ? sub.unsubscribe() : Promise.resolve()).then(function(){
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
        });
      });
    });
  }
  function tell(sub, press, btn){
    var s = sub.toJSON();
    return press('push_on', { endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth }, btn).then(function(r){
      if(r.status === 200 && r.body.ok){ kept(s.endpoint); }
      return r;
    });
  }
  /* On every start of the app: a phone that has them on is told to the bot again when its address changed or it
     signed in anew. Quiet: nothing on the screen, whatever happens. */
  function start(ask){
    if(!can() || !kept() || Notification.permission !== 'granted'){ return; }
    ask('/panel/push').then(function(r){
      if(r.status !== 200 || !r.body.on){ return; }
      return subscribe(r.body.key).then(function(sub){
        if(r.body.here && sub.endpoint === kept()){ return; }
        return tell(sub, function(name, args){ return ask('/panel/do/' + name, { json: args }); });
      });
    }).catch(function(){});
  }
  function off(){
    kept('');
    return navigator.serviceWorker.getRegistration('./').then(function(reg){
      return reg && reg.pushManager.getSubscription();
    }).then(function(sub){ return sub && sub.unsubscribe(); }).catch(function(){});
  }

  function page(root, alive, on){
    var el = on.el, add = on.add, wait = on.skeleton(root, 1);
    function draw(){ if(alive()){ on.render(); } }
    on.ask('/panel/push').then(function(r){
      if(!alive()){ return; }
      wait.forEach(function(w){ w.remove(); });
      if(r.status !== 200){ on.unread(root); return; }
      var p = r.body, c = on.card(root, 'This phone');
      if(!p.on){ c.appendChild(el('p', 'note', 'The bot can\'t send notifications right now.')); return; }
      var installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
      if(!can()){
        c.appendChild(el('p', 'note', installed ? 'This phone can\'t show them. They need iOS 16.4 or newer.'
          : 'Notifications work only in the Home Screen app. In Safari tap Share, then Add to Home Screen, and open it from there.'));
        return;
      }
      var here = p.here && Notification.permission === 'granted' && !!kept();
      if(Notification.permission === 'denied'){
        c.appendChild(el('p', 'note', 'They are blocked for this app. Turn them on in Settings, Notifications, Assistant, then come back.'));
        return;
      }
      c.appendChild(el('p', 'note', here ? 'On. They show up like any other app\'s.' : 'Your texts stay as they are. This adds only what a text can\'t tell you.'));
      var a = add(c, el('div', 'btns gap')).lastChild;
      if(!here){
        on.button(a, 'Turn on notifications', 'go wide', function(b){
          b.disabled = true;
          /* asked first, right in the tap: iOS refuses it any later */
          var asked = false;   /* the bot was asked: the press says by itself what went wrong */
          Notification.requestPermission().then(function(said){
            if(said !== 'granted'){ draw(); return; }
            return subscribe(p.key).then(function(sub){ asked = true; return tell(sub, on.press, b); }).then(function(r2){
              if(on.told(r2, 'Notifications are on.')){ draw(); }
            });
          }).catch(function(e){
            b.disabled = false;
            if(asked || (e && e.message === 'signed out')){ return; }
            on.toast('The phone would not turn them on. Close the app, open it and try again.', true);
          });
        });
        return;
      }
      on.button(a, 'Send a test', 'wide', function(b){
        on.press('push_test', {}, b).then(function(r2){
          if(!on.told(r2, 'Sent.') && r2.status === 200 && /switched off/.test(r2.body.why || '')){ off().then(draw); }
        }).catch(function(){});
      });
      on.button(a, 'Turn off', 'quiet wide', function(b){
        on.press('push_off', {}, b).then(function(r2){
          if(on.told(r2, 'Notifications are off on this phone.')){ off().then(draw); }
        }).catch(function(){});
      });
      var list = add(on.card(root, 'What notifies'), el('ul', 'list')).lastChild;
      p.kinds.forEach(function(k){
        var s = el('button', 'switch');
        s.type = 'button'; s.setAttribute('role', 'switch'); s.setAttribute('aria-label', k.title); s.setAttribute('aria-checked', k.on ? 'true' : 'false');
        s.addEventListener('click', function(){
          on.press('push_set', { name: k.id, on: !k.on }, s).then(function(r2){
            if(on.told(r2)){ k.on = !k.on; s.setAttribute('aria-checked', k.on ? 'true' : 'false'); }
          }).catch(function(){});
        });
        add(list, add(el('li'), add(el('div', 'item'), add(el('div', 'item-main'), el('div', 'item-title', k.title), el('div', 'item-sub', k.sub)), s)));
      });
    }).catch(function(e){ if(alive()){ on.failed(root, e); } });
  }
  return { start: start, page: page };
})();
