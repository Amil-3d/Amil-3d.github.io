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
  /* the magenta third color was removed for good (Dec 17, Amil): forget a saved choice */
  try{ localStorage.removeItem('third'); }catch(e){}

  window.Look = {
    get: function(){ return root.getAttribute('data-look') || 'board'; },
    set: set,
    flip: function(){ return set(this.get() === 'clean' ? 'board' : 'clean'); },
    name: function(v){ return (v || this.get()) === 'clean' ? 'Clean' : 'Board'; }
  };
  /* another tab changed it: follow */
  window.addEventListener('storage', function(e){
    if(e.key === KEY){ apply(e.newValue || 'clean'); }
  });
})();
