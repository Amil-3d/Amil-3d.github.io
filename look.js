/* Which look the site wears: "board" (the green board drawing) or "clean" (the default since Dec 16: flat black,
   no dots, big bold numbers, round buttons, the system font). Kept in localStorage as "look", like "theme",
   so one choice covers the portfolio, the panel and the phone app. A link with ?look=clean or ?look=board
   switches it and remembers it. Loaded in <head> before the page draws, so it never flashes the other look. */
(function(){
  var KEY = 'look', LOOKS = ['board', 'clean'], root = document.documentElement;
  /* Clean is the default from Dec 16 (Amil's ask); Board stays one press away and is kept once picked */
  function read(){ try{ return localStorage.getItem(KEY) || 'clean'; }catch(e){ return 'clean'; } }
  function apply(v){
    if(LOOKS.indexOf(v) < 0){ v = 'clean'; }
    if(v === 'board'){ root.removeAttribute('data-look'); } else { root.setAttribute('data-look', v); }
    return v;
  }
  function set(v){
    v = apply(v);
    try{ localStorage.setItem(KEY, v); }catch(e){}
    return v;
  }
  var asked = (location.search.match(/[?&]look=(\w+)/) || [])[1];
  if(asked && LOOKS.indexOf(asked) >= 0){ set(asked); } else { apply(read()); }

  /* The Clean look's second color (Dec 16): green stays the main color (buttons, the open tab, money up);
     the second one marks card labels, open chips and a soft tint on the top card. Kept as "accent2". */
  var AKEY = 'accent2', ACCENTS = ['violet', 'blue', 'amber', 'none'],
      ANAMES = { violet: 'Violet', blue: 'Blue', amber: 'Amber', none: 'Green only' };
  function readA(){ try{ return localStorage.getItem(AKEY) || 'violet'; }catch(e){ return 'violet'; } }
  function applyA(v){ if(ACCENTS.indexOf(v) < 0){ v = 'violet'; } root.setAttribute('data-accent2', v); return v; }
  function setA(v){ v = applyA(v); try{ localStorage.setItem(AKEY, v); }catch(e){} return v; }
  var askedA = (location.search.match(/[?&]accent=(\w+)/) || [])[1];
  if(askedA && ACCENTS.indexOf(askedA) >= 0){ setA(askedA); } else { applyA(readA()); }
  window.Look = {
    get: function(){ return root.getAttribute('data-look') || 'board'; },
    set: set,
    flip: function(){ return set(this.get() === 'clean' ? 'board' : 'clean'); },
    name: function(v){ return (v || this.get()) === 'clean' ? 'Clean' : 'Board'; },
    accent: function(){ return root.getAttribute('data-accent2') || 'violet'; },
    setAccent: setA,
    nextAccent: function(){ return setA(ACCENTS[(ACCENTS.indexOf(this.accent()) + 1) % ACCENTS.length]); },
    accentName: function(v){ return ANAMES[v || this.accent()]; },
    /* one button through every choice: Board, then Clean with each second color */
    cycle: function(){
      if(this.get() !== 'clean'){ set('clean'); setA('violet'); return; }
      if(this.accent() === 'none'){ set('board'); return; }
      this.nextAccent();
    },
    label: function(){ return this.get() === 'clean' ? 'Clean, ' + this.accentName() : 'Board'; }
  };
  /* another tab changed it: follow */
  window.addEventListener('storage', function(e){
    if(e.key === KEY){ apply(e.newValue || 'clean'); }
    if(e.key === AKEY){ applyA(e.newValue || 'violet'); }
  });
})();
