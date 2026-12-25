/* The closet in the full panel (Today, Closet): the same views as the phone app's, from closet.js. Tapping a piece
   opens it in the same place, with a button back. */
(function(){
  var P = window.Panel, open = false;
  function render(root){
    var note = P.el('p', 'p-empty', 'Loading…');
    root.appendChild(note);
    window.PanelCache.need('closet').then(function(){ if(root.isConnected){ draw(root); } })
      .catch(function(){ note.textContent = 'The closet could not be loaded. Open the tab again to try again.'; });
  }
  function draw(root){
    root.textContent = '';
    var box = P.el('div', 'cl-root'), io = {
      ask: P.ask, press: P.press, say: P.say, alive: function(){ return box.isConnected; }, twice: P.twice,
      btn: 'p-btn', chip: 'p-chip', input: 'p-input',
      open: function(){ open = true; draw(root); window.scrollTo(0, 0); },
      back: function(){ open = false; draw(root); }
    };
    if(open){ P.button(root, 'Back to the closet', 'quiet cl-back', io.back); }
    root.appendChild(box);
    window.Closet[open ? 'piece' : 'mount'](box, io);
  }
  P.section({ id: 'closet', render: render, leave: function(){ open = false; } });
})();
