/* The Now section, the panel's opening view: the next deadline counting down, everything due in the next days,
   tests and finals, what the assistant is doing, today's slot and to-dos, quick actions and the newest texts.
   Drawn by pulse.js (shared with the phone page), which reads /panel/pulse and /panel/today after the login.
   Also wires the light/dark button in the top bar, with the same circle wipe as the rest of the site. */
(function(){
  var P = window.Panel;
  P.section({ id: 'now', render: function(root){
    window.Pulse.mount(root, {
      ask: P.ask, press: P.press, wide: true,
      openChat: function(){ location.hash = 'assistant/chat'; },
      openDay: function(){ location.hash = 'assistant/today'; }
    });
  }});
  var t = document.getElementById('themebtn');
  if(t){ t.addEventListener('click', function(){ window.Pulse.flipTheme(t); }); }
  /* Board or Clean (Dec 16): the site's look, kept by look.js and shared with the phone app and the portfolio */
  var lk = document.getElementById('lookbtn');
  if(lk && window.Look){
    /* each press moves on: Board, Clean with violet, blue, amber, green only, then Board again */
    var name = function(){ var t = 'Look: ' + window.Look.label() + '. Press for the next one'; lk.setAttribute('aria-label', t); lk.title = 'Look: ' + window.Look.label(); };
    name();
    lk.addEventListener('click', function(){ window.Look.cycle(); name(); });
  } else if(lk){ lk.hidden = true; }
})();
