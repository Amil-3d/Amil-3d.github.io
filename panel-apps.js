/* Homelab, Overview (Amil, Dec 23: the homelab apps "fully integrated with my assistant panel on phone and laptop";
   Dec 24: what is up, what is down and since when, at a glance). The view itself is homelab.js, shared with the phone
   app. Its address stays #apps, so old links keep working. */
(function(){
  var P = window.Panel;
  P.section({ id: 'apps', render: function(root){
    window.Homelab.mount(root, { ask: P.ask, openAi: function(){ location.hash = 'lab/now'; }, card: function(parent, title){
      var c = P.el('section', 'p-card');
      if(title){ c.appendChild(P.el('h2', '', title)); }
      parent.appendChild(c);
      return c;
    } });
  } });
})();
