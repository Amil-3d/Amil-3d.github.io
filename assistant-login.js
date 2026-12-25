/* The one login for the dashboard and the panel. Holds no data and no password.
   - The password is checked by the bot. On a device the bot has not seen, the bot texts a 6 digit
     code and this page asks for it.
   - After that the bot remembers this device for 30 days. What the page keeps is the device's own
     token, in this browser only. Signing out throws it away here and on the bot. */
window.AssistantLogin = (function(){
  /* The bot runs on the MateBook, with Render as the backup that takes over when the MateBook is down.
     Only one of them answers at a time: try the one that answered last, and the other one when it
     cannot be reached at all. */
  var HOSTS = ['https://amil-op.tail0e9189.ts.net', 'https://nia-bot-uvyk.onrender.com'];
  var API = HOSTS[0];
  try{ var lastHost = localStorage.getItem('assistant-host'); if(HOSTS.indexOf(lastHost) >= 0){ API = lastHost; } }catch(e){}
  var KEY = 'assistant-device';
  var token = null;
  try{ token = localStorage.getItem(KEY); }catch(e){}
  /* another tab signed in or out: use the same login here */
  function kept(){ try{ return localStorage.getItem(KEY); }catch(e){ return token; } }
  window.addEventListener('storage', function(e){ if(e.key === KEY || e.key === null){ token = kept(); } });
  try{ sessionStorage.removeItem('assistant-login'); }catch(e){}  /* the old 12 hour login */

  function remember(value){
    token = value || null;
    try{ if(token){ localStorage.setItem(KEY, token); } else { localStorage.removeItem(KEY); wipe(/^kept:/); } }catch(e){}
  }
  /* the answers offline.js keeps for when there is no signal: gone with the login they came from */
  function wipe(which){ try{ Object.keys(localStorage).forEach(function(k){ if(which.test(k)){ localStorage.removeItem(k); } }); }catch(e){} }
  /* One request with a time limit, so a dead connection can't hang for good. The limit covers the wait for an answer and,
     counted again, the answer itself. A photo or a file gets longer to go up. */
  function timed(url, options, ms){
    var stop = window.AbortController ? new AbortController() : null, t = null;
    function limit(n){ clearTimeout(t); if(stop){ t = setTimeout(function(){ stop.abort(); }, n); } }
    if(stop){ options.signal = stop.signal; }
    limit(ms + (options.body ? options.body.length / 25 : 0));   /* 25 KB a second */
    return fetch(url, options).then(function(r){
      limit(Math.max(ms, 60000));
      return r.json().catch(function(e){ if(e && e.name !== 'SyntaxError'){ throw e; } return {}; })   /* cut off half way is no answer */
        .then(function(body){ clearTimeout(t); return { status: r.status, body: body }; });
    }).catch(function(e){ clearTimeout(t); throw e; });
  }
  /* Every request to the bot goes through here. Nothing is sent anywhere else.
     wait: the time limit in ms. stay: never hand this request to the other host (a press the first one may have done). */
  function call(path, options){
    options = options || {};
    var ms = options.wait || 45000, stay = options.stay, given = options.headers || {}, used = token;
    delete options.wait; delete options.stay;
    options.mode = 'cors';
    options.cache = 'no-store';
    options.credentials = 'omit';
    if(options.json !== undefined){
      options.method = options.method || 'POST';
      given['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.json);
      delete options.json;
    }
    function send(host){
      options.headers = {};
      Object.keys(given).forEach(function(k){ options.headers[k] = given[k]; });
      used = token;
      if(used){ options.headers['Authorization'] = 'Bearer ' + used; }
      return timed(host + path, options, ms);
    }
    var tried = API;
    return send(tried).catch(function(error){
      if(stay || navigator.onLine === false){ throw error; }
      /* no answer at all (not an error reply): that host is down, so the other one is the live copy */
      var other = HOSTS[1 - HOSTS.indexOf(tried)];
      return send(other).then(function(r){
        API = other;
        try{ localStorage.setItem('assistant-host', other); }catch(e){}
        return r;
      }, function(){ throw error; });
    }).then(function(r){
      /* a late "sign in" for an old login must not throw away the new one he just made */
      var now = kept() || token;   /* maybe made in another tab */
      if(r.status !== 401 || !used || !now || now === used){ return r; }
      token = now;
      return send(API);
    });
  }
  function minutes(seconds){
    var m = Math.ceil(seconds / 60);
    return m >= 120 ? Math.round(m / 60) + ' hours' : m + ' minute' + (m === 1 ? '' : 's');
  }
  function tries(n){ return n + ' tr' + (n === 1 ? 'y' : 'ies') + ' left'; }

  /* Wires one login form. parts: form, label, password, code, button, message (elements), and
     onIn, called once the device is signed in. The same form does both steps. */
  function wire(parts){
    var ticket = null;
    /* The step he is on survives a reload: phones often drop the page while he looks up the code in Messages. The ticket
       is useless without the texted code and runs out with it. */
    var STEP = 'assistant-code-step';
    function keepStep(value){ try{ if(value){ localStorage.setItem(STEP, JSON.stringify(value)); } else { localStorage.removeItem(STEP); } }catch(e){} }
    function say(text, bad){ parts.message.textContent = text; parts.message.className = 'msg' + (bad ? ' bad' : ''); }
    function step(code){
      ticket = code ? ticket : null;
      if(!code){ keepStep(null); }
      parts.code.hidden = !code;
      parts.password.hidden = !!code;
      parts.password.required = !code;
      parts.label.textContent = code ? 'Code from the text' : 'Password';
      parts.label.htmlFor = code ? parts.code.id : parts.password.id;
      parts.button.textContent = code ? 'Confirm' : 'Unlock';
      if(code){ parts.code.value = ''; parts.code.focus(); }
    }
    function done(){ parts.button.disabled = false; }
    function failed(){ done(); say(navigator.onLine === false ? 'No signal. Try again when you are back.' : 'The bot did not answer. Try again in a minute.', true); }
    parts.form.addEventListener('submit', function(e){
      e.preventDefault();
      if(ticket){
        var code = parts.code.value.replace(/\D/g, '');
        if(code.length !== 6){ return say('The code is 6 digits.', true); }
        parts.button.disabled = true;
        say('Checking…', false);
        call('/dash/login/code', { json: { ticket: ticket, code: code } }).then(function(r){
          done();
          if(r.status === 200 && r.body.token){
            remember(r.body.token);
            step(false);
            say('', false);
            parts.onIn();
          } else if(r.body.error === 'wrong_code'){
            parts.code.value = '';
            say('Wrong code. ' + tries(r.body.tries_left) + '.', true);
          } else if(r.status === 429){
            say('Too many requests. Wait a minute.', true);
          } else if(r.status === 503 && r.body.error === 'try_again'){   /* the bot is starting: the code still works */
            say('The bot is starting up. Press Confirm again in a moment.', true);
          } else {
            step(false);
            say('That code ran out. Enter the password again for a new one.', true);
          }
        }).catch(failed);
        return;
      }
      var pw = parts.password.value;
      if(!pw){ return; }
      parts.button.disabled = true;
      say('Checking…', false);
      call('/dash/login', { json: { password: pw } }).then(function(r){
        done();
        parts.password.value = '';
        if(r.status === 200 && r.body.token){          /* a bot from before the code step */
          remember(r.body.token);
          say('', false);
          parts.onIn();
        } else if(r.status === 200 && r.body.need_code){
          ticket = r.body.ticket;
          step(true);
          keepStep({ ticket: ticket, until: Date.now() + r.body.minutes * 60000 });
          say('New device. I texted you a 6 digit code, good for ' + r.body.minutes + ' minutes.', false);
        } else if(r.status === 401){
          say('Wrong password. ' + tries(r.body.tries_left) + ' before it locks.', true);
          parts.password.focus();
        } else if(r.status === 429 && r.body.error === 'too_many_codes'){
          say('Too many codes sent. Try again in ' + minutes(r.body.retry_seconds || 60) + '.', true);
        } else if(r.status === 429){
          say('Locked for ' + minutes(r.body.retry_seconds || 60) + '.', true);
        } else if(r.status === 503 && r.body.error === 'text_failed'){
          say('The code text could not be sent. Try again in a minute.', true);
        } else if(r.status === 503){
          say('No password is set yet.', true);
        } else {
          say('The bot refused the request.', true);
        }
      }).catch(failed);
    });
    var kept = null;
    try{ kept = JSON.parse(localStorage.getItem(STEP)); }catch(e){}
    if(kept && kept.ticket && kept.until > Date.now() && !token){
      ticket = kept.ticket;
      step(true);
      say('Enter the 6 digit code I texted you.', false);
    } else if(kept){ keepStep(null); }
    return { say: say, reset: function(){ step(false); } };
  }

  function signOut(){
    var had = token;
    var sent = had ? call('/dash/logout', { method: 'POST' }).catch(function(){}) : Promise.resolve();
    remember(null);
    wipe(/^offline-/);   /* changes still waiting to be sent */
    return sent;
  }

  return { key: KEY, get api(){ return API; }, call: call, wire: wire, signOut: signOut, forget: function(){ remember(null); },
           has: function(){ return !!token; }, minutes: minutes };
})();
