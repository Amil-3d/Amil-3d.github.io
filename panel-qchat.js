/* Hermes and the models at home, in the panel's Homelab area. The chat itself is chat-view.js (Amil, Dec 24: one chat for
   everything), the same one the phone app opens. */
(function(){
  var P = window.Panel;
  P.section({ id: 'qchat', render: function(root){
    window.ChatView.lab(root, { ask: P.ask, press: P.press, say: P.say, alive: function(){ return root.isConnected; } });
  }});
})();
