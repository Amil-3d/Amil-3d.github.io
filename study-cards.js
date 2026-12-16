/* A card set's study page, Quizlet style (Amil, Dec 15): shared by the panel (panel-study.js) and the phone app
   (phone.js), so both study the same way.

   The set home shows how far along he is (not studied, still learning, mastered), the terms with stars, and four
   ways to study:
     - Flashcards: flip a card, Still learning or Know it (or just page through), shuffle, star.
     - Learn: rounds of 7, multiple choice first and then typed; a card is learned once it is right twice; a miss
       comes back in a later round.
     - Test: a graded mix of written, multiple choice and true or false, with the right answers after.
     - Match: tap a term and its answer, against the clock; only his best time is kept.

   Nothing here is new data: a set is still {q, a} cards. What he did goes back to the bot as it always did:
   cards_review (right and missed, once per card per sitting, so the spaced repeats stay honest), cards_star (his
   stars, gathered for a moment into one press) and cards_match (a Match time). Card text is data and only ever
   set as text, never as HTML.

   StudyCards.open(root, setId, host, options)
     host.ask(path)            -> Promise of {status, body}       (the page's own ask)
     host.press(name, args)    -> Promise of {status, body}       (the page's own press, so the log sees it)
     host.say(text, bad)       a short line on the page's toast
     host.exit()               leave the set (back to the list)
     host.setLeave(fn or null) what to run if he leaves the page mid-way (it saves)
     host.ownBack              true when the page's own top bar has Back, so the set page adds none
   Cards have no due dates (Amil, Dec 15): he puts study on his own to-do list. */
(function(){
  'use strict';

  var ROUND = 7;            /* cards in a Learn round */
  var MATCH_PAIRS = 6;      /* pairs on the Match board */
  var LONG = 70;            /* an answer longer than this is checked by him, not by spelling */
  var OPTS_KEY = 'studycards:options';

  /* ---------- small helpers ---------- */
  function el(tag, cls, text){
    var e = document.createElement(tag);
    if(cls){ e.className = cls; }
    if(text !== undefined && text !== null){ e.textContent = text; }
    return e;
  }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }
  function btn(parent, label, cls, run){
    var b = el('button', 'sc-btn' + (cls ? ' ' + cls : ''), label);
    b.type = 'button';
    b.addEventListener('click', function(e){ e.preventDefault(); run(e); });
    if(parent){ parent.appendChild(b); }
    return b;
  }
  function shuffle(list){
    var a = list.slice();
    for(var i = a.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  /* on a touch screen the hint is about swipes, on a desk about keys */
  function hintFor(track){
    var touch = window.matchMedia && window.matchMedia('(hover: none)').matches;
    if(touch){ return track ? 'Tap to flip. Swipe right if you know it, left if you are still learning.' : 'Tap to flip. Swipe to move.'; }
    return track ? 'Click to flip. ← still learning, → know it, space flips, S stars.' : 'Click to flip. ← → to move, space flips, S stars.';
  }
  function plural(n, one, many){ return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function clock(tenths){ return (tenths / 10).toFixed(1) + 's'; }
  function options(){
    var o = { answer: 'a', starred: false, shuffle: false, track: true, learnTypes: 'both' };
    try{ var kept = JSON.parse(localStorage.getItem(OPTS_KEY) || '{}'); for(var k in o){ if(k in kept){ o[k] = kept[k]; } } } catch(e){}
    return o;
  }
  function keepOptions(o){ try{ localStorage.setItem(OPTS_KEY, JSON.stringify(o)); } catch(e){} }

  /* the side he answers with and the side he is asked */
  function prompt(card, o){ return o.answer === 'q' ? card.a : card.q; }
  function answer(card, o){ return o.answer === 'q' ? card.q : card.a; }

  /* ---------- checking a typed answer ---------- */
  /* Lenient where it is safe (case, spaces, accents, a trailing period, "the", one or two typos in a long word),
     strict where a typo changes the answer: every digit and math sign must match. */
  function norm(t){
    return String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[−–—]/g, '-').replace(/[×⋅]/g, '*').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      .replace(/^\s*(the|a|an)\s+/, '').replace(/[.!\s]+$/, '').replace(/\s+/g, ' ').trim();
  }
  function squash(t){ return norm(t).replace(/[\s,]/g, ''); }
  function hard(t){ return squash(t).replace(/[a-z'"()\-]/g, ''); }   /* digits and signs only */
  function distance(a, b){
    if(a === b){ return 0; }
    var prev = [], cur, i, j;
    for(j = 0; j <= b.length; j++){ prev[j] = j; }
    for(i = 1; i <= a.length; i++){
      cur = [i];
      for(j = 1; j <= b.length; j++){ cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); }
      prev = cur;
    }
    return prev[b.length];
  }
  function oneMatches(typed, right){
    var t = squash(typed), r = squash(right);
    if(!t){ return false; }
    if(t === r){ return true; }
    if(hard(typed) !== hard(right)){ return false; }
    var room = r.length <= 4 ? 0 : r.length <= 8 ? 1 : Math.min(3, Math.floor(r.length * 0.15));
    return distance(t, r) <= room;
  }
  /* an answer written as "x; y" or "x / y" takes either */
  function matches(typed, right){
    if(oneMatches(typed, right)){ return true; }
    var parts = String(right).split(/\s*;\s*|\s+\/\s+/).filter(Boolean);
    return parts.length > 1 && parts.some(function(p){ return oneMatches(typed, p); });
  }
  function isLong(text){ return String(text).length > LONG || /\n/.test(text); }

  /* up to `many` wrong answers from the other cards, close in length to the right one */
  function distractors(card, cards, o, many){
    var right = answer(card, o), seen = {}, pool = [];
    seen[norm(right)] = true;
    shuffle(cards).forEach(function(c){
      var text = answer(c, o), key = norm(text);
      if(c.i === card.i || seen[key]){ return; }
      seen[key] = true;
      pool.push(text);
    });
    pool.sort(function(x, y){ return Math.abs(x.length - right.length) - Math.abs(y.length - right.length); });
    return shuffle(pool.slice(0, many * 2)).slice(0, many);
  }

  /* ---------- what goes back to the bot ---------- */
  /* One verdict per card per sitting: the first answer counts, as the old review did. */
  function Recorder(set, host, mode){
    var verdict = {}, sent = {}, busy = false;
    return {
      mark: function(i, right){ if(!(i in verdict)){ verdict[i] = right; } },
      /* Test's "I was right": turns a miss not yet sent into right */
      override: function(i){ if(!sent[i]){ verdict[i] = true; } },
      missed: function(i){ return verdict[i] === false; },
      flush: function(then){
        var right = [], missed = [];
        Object.keys(verdict).forEach(function(k){ if(!sent[k]){ (verdict[k] ? right : missed).push(+k); } });
        if(busy || !(right.length || missed.length)){ if(then){ then(); } return; }
        busy = true;
        right.concat(missed).forEach(function(k){ sent[k] = true; });
        host.press('cards_review', { set: set.id, right: right, missed: missed, mode: mode }).then(function(r){
          busy = false;
          if(r.status !== 200 || (r.body && r.body.ok === false)){ right.concat(missed).forEach(function(k){ delete sent[k]; }); }
          else{
            right.forEach(function(k){ var c = set.byI[k]; c.seen = true; c.box = Math.min((c.box || 0) + 1, 5); c.right = (c.right || 0) + 1; });
            missed.forEach(function(k){ var c = set.byI[k]; c.seen = true; c.box = 0; c.miss = (c.miss || 0) + 1; });
          }
          if(then){ then(); }
        }).catch(function(){ busy = false; right.concat(missed).forEach(function(k){ delete sent[k]; }); if(then){ then(); } });
      }
    };
  }
  /* Stars: shown at once, sent a moment later as one press */
  function Stars(set, host){
    var want = {}, timer = null;
    function flush(){
      clearTimeout(timer); timer = null;
      var star = [], unstar = [];
      Object.keys(want).forEach(function(k){ (want[k] ? star : unstar).push(+k); });
      want = {};
      if(!(star.length || unstar.length)){ return; }
      host.press('cards_star', { set: set.id, star: star, unstar: unstar }).then(function(r){
        if(r.status !== 200 || (r.body && r.body.ok === false)){ host.say('Your stars were not saved. Try again.', true); }
      }).catch(function(){});
    }
    return {
      toggle: function(card){ card.star = !card.star; want[card.i] = card.star; clearTimeout(timer); timer = setTimeout(flush, 1500); return card.star; },
      flush: flush
    };
  }
  function starButton(card, stars, after){
    var b = el('button', 'sc-star');
    b.type = 'button';
    function show(){ b.textContent = card.star ? '★' : '☆'; b.setAttribute('aria-pressed', card.star ? 'true' : 'false'); b.title = card.star ? 'Unstar' : 'Star'; b.setAttribute('aria-label', b.title); }
    b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); stars.toggle(card); show(); if(after){ after(); } });
    show();
    b.sync = show;
    return b;
  }

  /* Japanese on a card is read out by the phone's own voice (Amil, Dec 16: learning Japanese for the trip).
     Only the Japanese part is spoken, so "ありがとう (arigatou)" says ありがとう. No network: the browser's
     built-in speech. Nothing shows when a side has no Japanese or the browser has no speech. */
  var JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
  function japaneseOf(text){
    var t = String(text || '').replace(/\([^)]*\)/g, ' ').replace(/[A-Za-z]+/g, ' ').replace(/\s+/g, ' ').trim();
    return JAPANESE.test(t) ? t : '';
  }
  function speakButton(text){
    var words = japaneseOf(text);
    if(!words || typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined'){ return null; }
    var b = el('button', 'sc-speak', 'Play');
    b.type = 'button';
    b.setAttribute('aria-label', 'Play it in Japanese');
    b.addEventListener('click', function(e){
      e.preventDefault(); e.stopPropagation();
      try{
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(words);
        u.lang = 'ja-JP';
        var v = (speechSynthesis.getVoices() || []).filter(function(x){ return /^ja/i.test(x.lang || ''); })[0];
        if(v){ u.voice = v; }
        u.rate = 0.9;
        speechSynthesis.speak(u);
      } catch(err){}
    });
    return b;
  }

  /* ---------- the page ---------- */
  function open(root, setId, host){
    var o = options(), set = null, stars = null, keys = null, live = 0, saver = null;

    function stopKeys(){ if(keys){ document.removeEventListener('keydown', keys); keys = null; } }
    function onKeys(fn){
      stopKeys();
      keys = function(e){
        if(!root.isConnected){ stopKeys(); return; }
        if(e.metaKey || e.ctrlKey || e.altKey){ return; }
        var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
        fn(e, typing);
      };
      document.addEventListener('keydown', keys);
    }
    /* what runs when he leaves in the middle: stars and the sitting so far are saved */
    function leaving(fn){
      saver = fn;
      host.setLeave(function(){ stopKeys(); if(stars){ stars.flush(); } if(saver){ saver(); } });
    }
    function frame(title, back){
      var mine = ++live;
      stopKeys();
      root.textContent = '';
      var w = add(root, el('div', 'sc')).lastChild;
      var top = add(w, el('div', 'sc-top')).lastChild;
      if(!back && host.ownBack){ top.hidden = true; }
      btn(top, back ? '‹ ' + set.title : '‹ Back', 'sc-exit', function(){
        if(saver){ var go = saver; saver = null; go(); }
        if(back){ home(); } else{ stopKeys(); if(stars){ stars.flush(); } host.setLeave(null); host.exit(); }
      });
      if(title){ add(top, el('div', 'sc-mode', title)); }
      w.alive = function(){ return mine === live && root.isConnected; };
      return w;
    }
    function pool(){
      var cards = set.cards;
      if(o.starred){ var s = cards.filter(function(c){ return c.star; }); if(s.length){ cards = s; } }
      return cards;
    }

    /* ---------- set home ---------- */
    function load(then){
      root.textContent = '';
      add(root, el('p', 'sc-empty', 'Loading…'));
      host.ask('/panel/study/cards?set=' + encodeURIComponent(setId)).then(function(r){
        if(!root.isConnected){ return; }
        if(r.status !== 200){ root.textContent = ''; add(root, el('p', 'sc-empty', 'That set could not be read just now.')); return; }
        set = r.body;
        set.mastered = set.mastered_box || 3;
        set.byI = {};
        set.cards.forEach(function(c){ set.byI[c.i] = c; });
        stars = Stars(set, host);
        then();
      }).catch(function(e){ if(e && e.message === 'signed out'){ return; } root.textContent = ''; add(root, el('p', 'sc-empty', 'The bot did not answer.')); });
    }
    function stage(c){ return !c.seen ? 'new' : (c.box || 0) >= set.mastered ? 'mastered' : 'learning'; }

    function home(){
      saver = null;
      leaving(null);
      var w = frame('', false);
      var head = add(w, el('div', 'sc-head')).lastChild;
      add(head, el('h2', 'sc-title', set.title));
      add(head, el('p', 'sc-sub', [set['class'], set.test, plural(set.cards.length, 'card')].filter(Boolean).join(' · ')));

      /* progress */
      var counts = { 'new': 0, learning: 0, mastered: 0 };
      set.cards.forEach(function(c){ counts[stage(c)]++; });
      var bar = add(w, el('div', 'sc-progress')).lastChild;
      [['mastered', 'Mastered'], ['learning', 'Still learning'], ['new', 'Not studied']].forEach(function(k){
        if(counts[k[0]]){ var seg = add(bar, el('span', 'sc-seg sc-' + k[0])).lastChild; seg.style.flexGrow = counts[k[0]]; }
      });
      var legend = add(w, el('div', 'sc-legend')).lastChild;
      [['mastered', 'Mastered'], ['learning', 'Still learning'], ['new', 'Not studied']].forEach(function(k){
        add(legend, add(el('span', 'sc-key'), el('i', 'sc-dot sc-' + k[0]), document.createTextNode(k[1] + ' ' + counts[k[0]])));
      });

      /* the ways to study */
      var modes = add(w, el('div', 'sc-modes')).lastChild;
      function tile(name, sub, run, off){
        var b = btn(modes, '', 'sc-tile', run);
        add(b, el('strong', '', name), el('span', '', sub));
        if(off){ b.disabled = true; b.title = off; }
      }
      tile('Flashcards', 'Flip and sort', flashcards);
      tile('Learn', 'Until you know each one', learn);
      tile('Test', 'A graded practice test', testSetup);
      tile('Match', set.best_match ? 'Best ' + clock(set.best_match) : 'Race the clock', match, set.cards.length < 2 ? 'Match needs 2 cards' : '');

      /* options, kept on this device */
      var opts = add(w, el('div', 'sc-opts')).lastChild;
      var starredCount = set.cards.filter(function(c){ return c.star; }).length;
      function toggle(label, on, flip, off){
        var b = btn(opts, label, 'sc-chip', function(){ flip(); keepOptions(o); home(); });
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if(off){ b.disabled = true; b.title = off; }
      }
      toggle('★ Starred only (' + starredCount + ')', o.starred && starredCount, function(){ o.starred = !o.starred; }, starredCount ? '' : 'Star some cards first');
      toggle('Answer with the ' + (o.answer === 'q' ? 'question' : 'answer'), false, function(){ o.answer = o.answer === 'q' ? 'a' : 'q'; });
      toggle('Shuffle', o.shuffle, function(){ o.shuffle = !o.shuffle; });

      /* the terms, as Quizlet lists them: still learning, not studied, mastered */
      [['learning', 'Still learning'], ['new', 'Not studied'], ['mastered', 'Mastered']].forEach(function(k){
        var these = set.cards.filter(function(c){ return stage(c) === k[0]; });
        if(!these.length){ return; }
        add(w, el('p', 'sc-label', k[1] + ' (' + these.length + ')'));
        var list = add(w, el('ul', 'sc-terms')).lastChild;
        these.forEach(function(c){
          var li = add(list, el('li', 'sc-term')).lastChild;
          add(li, el('div', 'sc-term-q', c.q), el('div', 'sc-term-a', c.a), starButton(c, stars));
        });
      });
    }

    /* ---------- Flashcards ---------- */
    function flashcards(){
      var rec = Recorder(set, host, 'flashcards');
      var deck = o.shuffle ? shuffle(pool()) : pool();
      var track = o.track, at = 0, flipped = false, know = [], learning = [];
      leaving(function(){ rec.flush(); });
      var w = frame('Flashcards', true);
      var count = add(w, el('div', 'sc-count')).lastChild;
      var meter = add(w, el('div', 'sc-meter')).lastChild;
      var fill = add(meter, el('span')).lastChild;
      var scene = add(w, el('div', 'sc-scene')).lastChild;
      var flip = add(scene, el('div', 'sc-flip')).lastChild;
      flip.setAttribute('role', 'button');
      flip.tabIndex = 0;
      var front = add(flip, el('div', 'sc-face sc-front')).lastChild;
      var back = add(flip, el('div', 'sc-face sc-back')).lastChild;
      var frontText = add(front, el('div', 'sc-face-text')).lastChild;
      var backText = add(back, el('div', 'sc-face-text')).lastChild;
      var hint = add(w, el('p', 'sc-hint', hintFor(track))).lastChild;
      var row = add(w, el('div', 'sc-row')).lastChild;
      var tools = add(w, el('div', 'sc-tools')).lastChild;
      var starBtn = null, starSlot = add(front, el('div', 'sc-face-star')).lastChild, starSlot2 = add(back, el('div', 'sc-face-star')).lastChild;
      var tr = btn(tools, 'Track progress', 'sc-chip', function(){
          track = o.track = !o.track; keepOptions(o);
          tr.setAttribute('aria-pressed', track ? 'true' : 'false');
          hint.textContent = hintFor(track);
          buttons();
        });
        tr.setAttribute('aria-pressed', track ? 'true' : 'false');
      btn(tools, 'Shuffle', 'sc-chip', function(){ deck = deck.slice(0, at).concat(shuffle(deck.slice(at))); show(); });
      btn(tools, 'Start over', 'sc-chip quiet', function(){ at = 0; know = []; learning = []; show(); });

      function setFlip(on){ flipped = on; flip.classList.toggle('flipped', on); flip.setAttribute('aria-label', on ? 'Answer side. Tap to see the question.' : 'Question side. Tap to see the answer.'); }
      flip.addEventListener('click', function(){ setFlip(!flipped); });
      /* a swipe on a phone: right is know it, left still learning (or next and back) */
      var touch = null;
      flip.addEventListener('touchstart', function(e){ touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
      flip.addEventListener('touchend', function(e){
        if(!touch){ return; }
        var dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
        touch = null;
        if(Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5){ e.preventDefault(); if(dx > 0){ forward(true); } else if(track){ forward(false); } else{ backward(); } }
      });
      function buttons(){
        row.textContent = '';
        if(at >= deck.length){ return; }
        if(track){
          btn(row, '← Still learning', 'sc-btn-learning', function(){ forward(false); });
          btn(row, 'Know it →', 'sc-btn-know', function(){ forward(true); });
        } else{
          var prev = btn(row, '← Back', '', backward);
          prev.disabled = at === 0;
          btn(row, 'Next →', 'sc-main', function(){ forward(true); });
        }
      }
      function show(){
        if(!w.alive()){ return; }
        if(at >= deck.length){ finish(); return; }
        var c = deck[at];
        count.textContent = (at + 1) + ' / ' + deck.length + (track ? ' · know ' + know.length + ' · still learning ' + learning.length : '');
        fill.style.width = (100 * at / deck.length) + '%';
        flip.classList.add('sc-instant');
        setFlip(false);
        void flip.offsetWidth;
        flip.classList.remove('sc-instant');
        frontText.textContent = prompt(c, o);
        backText.textContent = answer(c, o);
        starSlot.textContent = ''; starSlot2.textContent = '';
        starBtn = starButton(c, stars, function(){ (starSlot.firstChild === starBtn ? starSlot2.firstChild : starSlot.firstChild).sync(); });
        starSlot.appendChild(starBtn);
        starSlot2.appendChild(starButton(c, stars, function(){ starBtn.sync(); }));
        add(starSlot, speakButton(prompt(c, o)));
        add(starSlot2, speakButton(answer(c, o)));
        scene.hidden = false; hint.hidden = false; tools.hidden = false;
        buttons();
      }
      function forward(knew){
        if(at >= deck.length){ return; }
        var c = deck[at];
        if(track){ rec.mark(c.i, knew); (knew ? know : learning).push(c); }
        at++;
        show();
      }
      function backward(){ if(at > 0){ at--; show(); } }
      function finish(){
        fill.style.width = '100%';
        scene.hidden = true; hint.hidden = true; tools.hidden = true; row.textContent = '';
        count.textContent = track ? 'Done: you know ' + know.length + ', still learning ' + learning.length + '.' : 'That was every card.';
        var end = add(row, el('div', 'sc-end')).lastChild;
        if(track && learning.length){
          add(end, el('p', 'sc-note', 'Go again with just the ' + plural(learning.length, 'card') + ' you are still learning.'));
          btn(end, 'Keep reviewing ' + learning.length, 'sc-main', function(){ deck = o.shuffle ? shuffle(learning) : learning; at = 0; know = []; learning = []; show(); });
        }
        btn(end, 'Learn mode', '', learn);
        btn(end, 'Back to the set', '', function(){ var go = saver; saver = null; if(go){ go(); } home(); });
        rec.flush();
      }
      onKeys(function(e, typing){
        if(typing){ return; }
        if(e.key === ' ' || e.key === 'Enter'){ if(e.target === flip || e.target === document.body || e.key === ' '){ e.preventDefault(); if(at < deck.length){ setFlip(!flipped); } } }
        else if(e.key === 'ArrowRight'){ e.preventDefault(); forward(true); }
        else if(e.key === 'ArrowLeft'){ e.preventDefault(); if(track){ forward(false); } else{ backward(); } }
        else if(e.key === 'ArrowUp' || e.key === 'ArrowDown'){ e.preventDefault(); if(at < deck.length){ setFlip(!flipped); } }
        else if((e.key === 's' || e.key === 'S') && starBtn && at < deck.length){ starBtn.click(); }
      });
      if(!deck.length){ count.textContent = 'No cards to show.'; scene.hidden = true; return; }
      show();
    }


    /* ---------- Learn ---------- */
    function learn(){
      var deck = pool(), rec = Recorder(set, host, 'learn');
      var types = o.learnTypes;
      var mcOk = deck.length > 1 && set.cards.some(function(c){ return distractors(c, set.cards, o, 1).length; });
      var level = {}, missedNow = {};
      deck.forEach(function(c){ level[c.i] = 0; });
      leaving(function(){ rec.flush(); });
      var w = frame('Learn', true);
      var count = add(w, el('div', 'sc-count')).lastChild;
      var meter = add(w, el('div', 'sc-meter sc-meter-two')).lastChild;
      var fillHalf = add(meter, el('span', 'sc-half')).lastChild, fillDone = add(meter, el('span')).lastChild;
      var stageBox = add(w, el('div', 'sc-q')).lastChild;
      var tools = add(w, el('div', 'sc-tools')).lastChild;
      [['both', 'Choices, then typing'], ['mc', 'Choices only'], ['written', 'Typing only']].forEach(function(t){
        var b = btn(tools, t[1], 'sc-chip', function(){ o.learnTypes = t[0]; keepOptions(o); learn(); });
        b.setAttribute('aria-pressed', types === t[0] ? 'true' : 'false');
        if(t[0] !== 'written' && !mcOk){ b.disabled = true; b.title = 'Multiple choice needs at least two different answers'; }
      });
      if(!mcOk){ types = 'written'; }
      var round = [], inRound = 0, results = [];
      function kindFor(c){
        if(types === 'mc'){ return 'mc'; }
        if(types === 'written'){ return 'written'; }
        return level[c.i] === 0 ? 'mc' : 'written';
      }
      function meterNow(){
        var done = 0, half = 0;
        deck.forEach(function(c){ if(level[c.i] >= 2){ done++; } else if(level[c.i] === 1){ half++; } });
        fillDone.style.width = (100 * done / deck.length) + '%';
        fillHalf.style.width = (100 * (done + half) / deck.length) + '%';
        return done;
      }
      function nextRound(){
        var left = deck.filter(function(c){ return level[c.i] < 2; });
        if(!left.length){ allDone(); return; }
        /* cards he missed or is halfway on come first, then new ones */
        left.sort(function(a, b){ return (level[b.i] - level[a.i]) || ((missedNow[b.i] ? 1 : 0) - (missedNow[a.i] ? 1 : 0)); });
        round = (o.shuffle ? shuffle(left.slice(0, ROUND)) : left.slice(0, ROUND));
        inRound = 0; results = [];
        ask();
      }
      function ask(){
        if(!w.alive()){ return; }
        meterNow();
        if(inRound >= round.length){ roundEnd(); return; }
        var c = round[inRound];
        count.textContent = 'Round card ' + (inRound + 1) + ' of ' + round.length + ' · ' + meterNow() + ' of ' + deck.length + ' learned';
        question(stageBox, c, kindFor(c), function(right){
          if(right){ level[c.i] = Math.min(2, level[c.i] + 1); }
          else{ missedNow[c.i] = true; }
          rec.mark(c.i, right);
          results.push({ c: c, right: right });
          inRound++;
          ask();
        }, true);
      }
      function roundEnd(){
        stopKeys();
        var done = meterNow();
        stageBox.textContent = '';
        var right = results.filter(function(x){ return x.right; }).length;
        add(stageBox, el('p', 'sc-big', right === results.length ? 'Nice round.' : right + ' of ' + results.length + ' right this round.'));
        add(stageBox, el('p', 'sc-note', done + ' of ' + deck.length + ' learned.'));
        var list = add(stageBox, el('ul', 'sc-terms')).lastChild;
        results.forEach(function(x){
          var li = add(list, el('li', 'sc-term ' + (x.right ? 'sc-ok' : 'sc-no'))).lastChild;
          add(li, el('div', 'sc-term-q', prompt(x.c, o)), el('div', 'sc-term-a', answer(x.c, o)), el('span', 'sc-mark', x.right ? '✓' : '✗'));
        });
        var row = add(stageBox, el('div', 'sc-row')).lastChild;
        var go = btn(row, 'Continue', 'sc-main', nextRound);
        rec.flush();
        onKeys(function(e, typing){ if(e.key === 'Enter' && !typing){ e.preventDefault(); nextRound(); } });
        go.focus();
      }
      function allDone(){
        stopKeys();
        meterNow();
        count.textContent = 'All ' + plural(deck.length, 'card') + ' learned.';
        tools.hidden = true;
        stageBox.textContent = '';
        var missed = deck.filter(function(c){ return missedNow[c.i]; });
        add(stageBox, el('p', 'sc-big', 'You learned the whole set.'));
        add(stageBox, el('p', 'sc-note', missed.length ? plural(missed.length, 'card') + ' took more than one try.' : 'Every card right the first time.'));
        var row = add(stageBox, el('div', 'sc-row')).lastChild;
        btn(row, 'Learn again', '', learn);
        btn(row, 'Take a test', 'sc-main', testSetup);
        btn(row, 'Back to the set', '', function(){ var g = saver; saver = null; if(g){ g(); } home(); });
        rec.flush();
      }
      if(!deck.length){ count.textContent = 'No cards to learn.'; return; }
      nextRound();
    }

    /* ---------- one question, shared by Learn and Test ---------- */
    /* One question in the box. kind is 'mc', 'written' or 'tf'. learnMode: answer at once and say right or wrong (Learn); otherwise (Test) it just
       records the choice and grading comes later through the returned object. */
    function question(box, c, kind, done, learnMode){
      box.textContent = '';
      var q = add(box, el('div', 'sc-qcard')).lastChild;
      add(q, el('p', 'sc-qkind', kind === 'mc' ? 'Choose the answer' : kind === 'tf' ? 'True or false' : 'Type the answer'));
      add(q, el('div', 'sc-qtext', prompt(c, o)));
      var star = add(q, el('div', 'sc-qstar')).lastChild;
      star.appendChild(starButton(c, stars));
      add(star, speakButton(prompt(c, o)));
      var feedback = el('div', 'sc-feedback');
      var answered = false;
      function say(right, typed){
        answered = true;
        feedback.textContent = '';
        feedback.className = 'sc-feedback ' + (right ? 'sc-ok' : 'sc-no');
        add(feedback, el('p', 'sc-verdict', right ? 'Correct' : 'Not quite'));
        if(!right){
          if(typed !== undefined && typed !== ''){ add(feedback, el('p', 'sc-yours', 'You said: ' + typed)); }
          add(feedback, el('p', 'sc-right', 'Answer: ' + answer(c, o)));
          add(feedback, speakButton(answer(c, o)));
        }
        box.appendChild(feedback);
      }
      function finishWith(right, wait){
        if(!learnMode){ return; }
        if(right){ setTimeout(function(){ if(box.isConnected){ done(true); } }, wait); return; }
        var row = add(feedback, el('div', 'sc-row')).lastChild;
        btn(row, 'Continue', 'sc-main', function(){ done(false); }).focus();
        onKeys(function(e){ if(e.key === 'Enter'){ e.preventDefault(); done(false); } });
      }
      if(kind === 'mc' || kind === 'tf'){
        var choices;
        if(kind === 'mc'){ choices = shuffle([answer(c, o)].concat(distractors(c, set.cards, o, 3))); }
        else{
          var shown = Math.random() < 0.5 ? answer(c, o) : (distractors(c, set.cards, o, 1)[0] || answer(c, o));
          q.dataset.shown = shown;
          add(q, el('div', 'sc-tf-shown', shown));
          choices = ['True', 'False'];
        }
        var truth = kind === 'tf' ? (norm(q.dataset.shown) === norm(answer(c, o)) ? 'True' : 'False') : answer(c, o);
        var grid = add(box, el('div', 'sc-choices' + (kind === 'tf' ? ' sc-two' : ''))).lastChild;
        var picked = null;
        choices.forEach(function(text, n){
          var b = btn(grid, '', 'sc-choice', function(){
            if(answered && learnMode){ return; }
            Array.prototype.forEach.call(grid.children, function(x){ x.classList.remove('sc-picked'); });
            b.classList.add('sc-picked');
            picked = text;
            if(learnMode){
              var right = norm(text) === norm(truth);
              Array.prototype.forEach.call(grid.children, function(x){
                if(norm(x.dataset.text) === norm(truth)){ x.classList.add('sc-was-right'); }
                else if(x === b){ x.classList.add('sc-was-wrong'); }
                x.disabled = true;
              });
              say(right);
              finishWith(right, 800);
            }
          });
          b.dataset.text = text;
          add(b, el('span', 'sc-n', String(n + 1)), el('span', 'sc-choice-text', text));
        });
        if(learnMode){
          onKeys(function(e, typing){
            if(typing || answered){ return; }
            var n = parseInt(e.key, 10);
            if(n >= 1 && n <= grid.children.length){ e.preventDefault(); grid.children[n - 1].click(); }
            if(kind === 'tf' && (e.key === 't' || e.key === 'f')){ grid.children[e.key === 't' ? 0 : 1].click(); }
          });
        }
        return {
          card: c, kind: kind,
          grade: function(){
            var right = picked !== null && norm(picked) === norm(truth);
            Array.prototype.forEach.call(grid.children, function(x){
              x.disabled = true;
              if(norm(x.dataset.text) === norm(truth)){ x.classList.add('sc-was-right'); }
              else if(x.dataset.text === picked){ x.classList.add('sc-was-wrong'); }
            });
            say(right);
            return right;
          },
          answered: function(){ return picked !== null; }
        };
      }
      /* written */
      var long = isLong(answer(c, o));
      var input = el(long ? 'textarea' : 'input', 'sc-input');
      if(!long){ input.type = 'text'; input.autocomplete = 'off'; input.setAttribute('autocapitalize', 'off'); input.spellcheck = false; }
      input.placeholder = long ? 'Write it out, then check it yourself' : 'Type the answer';
      input.setAttribute('aria-label', 'Your answer');
      add(box, input);
      var row = add(box, el('div', 'sc-row')).lastChild;
      var result = null;
      function selfCheck(){
        /* a long answer is not checked by spelling: he compares and says */
        answered = true;
        input.readOnly = true;
        row.textContent = '';
        feedback.className = 'sc-feedback';
        feedback.textContent = '';
        add(feedback, el('p', 'sc-right', 'Answer: ' + answer(c, o)));
        box.appendChild(feedback);
        var r2 = add(feedback, el('div', 'sc-row')).lastChild;
        btn(r2, 'I missed it', 'sc-btn-learning', function(){ feedback.lastChild.remove(); say(false); finishWith(false); });
        btn(r2, 'I got it', 'sc-btn-know', function(){ feedback.lastChild.remove(); say(true); finishWith(true, 400); });
      }
      function check(){
        if(answered){ return; }
        if(long){ selfCheck(); return; }
        var typed = input.value, right = matches(typed, answer(c, o));
        input.readOnly = true;
        row.textContent = '';
        say(right, typed);
        if(!right && typed.trim()){
          var r2 = add(feedback, el('div', 'sc-row')).lastChild;
          btn(r2, 'Override: I was right', 'quiet', function(){ say(true); done(true); });
        }
        finishWith(right, 900);
      }
      if(learnMode){
        btn(row, long ? 'Show answer' : 'Check', 'sc-main', check);
        btn(row, "Don't know", 'quiet', function(){ if(answered){ return; } input.value = ''; input.readOnly = true; row.textContent = ''; say(false, ''); finishWith(false); });
        onKeys(function(e){ if(e.key === 'Enter' && !e.shiftKey && !answered){ e.preventDefault(); check(); } });
        setTimeout(function(){ try{ input.focus({ preventScroll: true }); } catch(x){ input.focus(); } }, 30);
      }
      result = {
        card: c, kind: kind, long: long,
        grade: function(){
          input.readOnly = true;
          if(long){ selfCheck(); return null; }      /* he grades it on the results */
          var right = matches(input.value, answer(c, o));
          say(right, input.value);
          return right;
        },
        answered: function(){ return input.value.trim() !== ''; }
      };
      return result;
    }

    /* ---------- Test ---------- */
    function testSetup(){
      leaving(null);
      var w = frame('Test', true);
      var deck = pool();
      var mcOk = deck.length > 1 && set.cards.some(function(c){ return distractors(c, set.cards, o, 1).length; });
      var box = add(w, el('div', 'sc-q')).lastChild;
      add(box, el('p', 'sc-big', 'Set up your test'));
      add(box, el('label', 'sc-label', 'Questions (max ' + deck.length + ')'));
      var n = add(box, el('input', 'sc-input sc-narrow')).lastChild;
      n.type = 'number'; n.min = 1; n.max = deck.length; n.value = Math.min(20, deck.length);
      add(box, el('p', 'sc-label', 'Question types'));
      var kinds = { written: true, mc: mcOk, tf: mcOk };
      var chips = add(box, el('div', 'sc-tools')).lastChild;
      [['written', 'Written'], ['mc', 'Multiple choice'], ['tf', 'True or false']].forEach(function(k){
        var b = btn(chips, k[1], 'sc-chip', function(){
          kinds[k[0]] = !kinds[k[0]];
          if(!kinds.written && !kinds.mc && !kinds.tf){ kinds[k[0]] = true; }
          b.setAttribute('aria-pressed', kinds[k[0]] ? 'true' : 'false');
        });
        b.setAttribute('aria-pressed', kinds[k[0]] ? 'true' : 'false');
        if(k[0] !== 'written' && !mcOk){ b.disabled = true; b.title = 'Needs at least two different answers'; }
      });
      add(box, el('p', 'sc-note', o.starred ? 'From your starred cards.' : 'From the whole set.') );
      var row = add(box, el('div', 'sc-row')).lastChild;
      btn(row, 'Start the test', 'sc-main', function(){
        var many = Math.max(1, Math.min(deck.length, parseInt(n.value, 10) || deck.length));
        var use = ['tf', 'mc', 'written'].filter(function(k){ return kinds[k]; });
        test(shuffle(deck).slice(0, many), use);
      });
      if(!deck.length){ box.textContent = 'No cards to test.'; }
    }
    function test(picked, use){
      var rec = Recorder(set, host, 'test');
      leaving(function(){ rec.flush(); });
      var w = frame('Test', true);
      var count = add(w, el('div', 'sc-count', plural(picked.length, 'question'))).lastChild;
      /* the types are spread evenly and grouped the way Quizlet groups them */
      var plan = picked.map(function(c, k){ return { c: c, kind: use[k % use.length] }; });
      plan.sort(function(a, b){ return use.indexOf(a.kind) - use.indexOf(b.kind); });
      var qs = [];
      plan.forEach(function(p, k){
        var box = add(w, el('div', 'sc-q sc-test-q')).lastChild;
        var num = el('p', 'sc-qnum', (k + 1) + ' of ' + plan.length);
        var made = question(box, p.c, p.kind, null, false);
        box.insertBefore(num, box.firstChild);
        qs.push({ q: made, box: box });
      });
      var row = add(w, el('div', 'sc-row sc-submit')).lastChild;
      btn(row, 'Submit test', 'sc-main', submit);
      function submit(){
        var blank = qs.filter(function(x){ return !x.q.answered(); }).length;
        if(blank && !row.dataset.sure){
          row.dataset.sure = '1';
          host.say(plural(blank, 'question') + ' left blank. Press Submit again to grade anyway.');
          return;
        }
        row.textContent = '';
        var score = 0, waiting = 0;
        qs.forEach(function(x){
          var right = x.q.grade();
          if(right === null){ waiting++; watchSelf(x); return; }
          rec.mark(x.q.card.i, right);
          if(right){ score++; }
          else if(x.q.kind === 'written' && x.box.querySelector('.sc-yours')){
            var b = btn(null, 'Override: I was right', 'quiet', function(){
              b.remove();
              x.box.querySelector('.sc-feedback').className = 'sc-feedback sc-ok';
              x.box.querySelector('.sc-verdict').textContent = 'Correct (your call)';
              /* results are sent when he leaves them, so the override still counts */
              rec.override(x.q.card.i);
              score++; tell();
            });
            x.box.querySelector('.sc-feedback').appendChild(b);
          }
        });
        function watchSelf(x){
          /* a long written answer: his I got it / I missed it buttons grade it */
          var fb = x.box.querySelector('.sc-feedback');
          fb.addEventListener('click', function(e){
            var t = e.target && e.target.textContent;
            if(t !== 'I got it' && t !== 'I missed it'){ return; }
            rec.mark(x.q.card.i, t === 'I got it');
            if(t === 'I got it'){ score++; }
            waiting--; tell();
          });
        }
        function tell(){
          var pct = Math.round(100 * score / qs.length);
          count.textContent = 'Score: ' + score + ' of ' + qs.length + ' (' + pct + '%)' + (waiting ? ' · ' + waiting + ' to check yourself' : '');
          count.className = 'sc-count sc-score';
        }
        tell();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        var end = add(w, el('div', 'sc-row')).lastChild;
        btn(end, 'New test', 'sc-main', function(){ rec.flush(); testSetup(); });
        btn(end, 'Learn the missed ones', '', function(){ rec.flush(); learn(); });
        btn(end, 'Back to the set', '', function(){ var g = saver; saver = null; if(g){ g(); } home(); });
      }
    }

    /* ---------- Match ---------- */
    function match(){
      leaving(null);
      var w = frame('Match', true);
      var deck = shuffle(pool()).slice(0, MATCH_PAIRS);
      if(deck.length < 2){ deck = shuffle(set.cards).slice(0, MATCH_PAIRS); }
      var count = add(w, el('div', 'sc-count sc-timer', '0.0s')).lastChild;
      add(w, el('p', 'sc-hint', 'Tap a card, then the one that goes with it. A wrong pair adds a second.' + (set.best_match ? ' Your best: ' + clock(set.best_match) + '.' : '')));
      var grid = add(w, el('div', 'sc-match')).lastChild;
      var tiles = [];
      deck.forEach(function(c){ tiles.push({ i: c.i, text: prompt(c, o) }, { i: c.i, text: answer(c, o) }); });
      tiles = shuffle(tiles);
      var started = 0, penalty = 0, tick = null, first = null, left = deck.length;
      function now(){ return Math.round((Date.now() - started) / 100) + penalty; }
      tiles.forEach(function(t){
        var b = btn(grid, '', 'sc-tile-m', function(){
          if(b.classList.contains('sc-gone')){ return; }
          if(!started){ started = Date.now(); tick = setInterval(function(){ if(!w.alive()){ clearInterval(tick); return; } count.textContent = clock(now()); }, 100); }
          if(first === b){ b.classList.remove('sc-picked'); first = null; return; }
          if(!first){ first = b; b.classList.add('sc-picked'); return; }
          var a = first; first = null;
          a.classList.remove('sc-picked');
          if(a.dataset.i === b.dataset.i){
            a.classList.add('sc-gone'); b.classList.add('sc-gone');
            a.disabled = true; b.disabled = true;
            if(--left === 0){ won(); }
          } else{
            penalty += 10;
            a.classList.add('sc-was-wrong'); b.classList.add('sc-was-wrong');
            setTimeout(function(){ a.classList.remove('sc-was-wrong'); b.classList.remove('sc-was-wrong'); }, 450);
          }
        });
        b.dataset.i = t.i;
        add(b, el('span', '', t.text));
      });
      function won(){
        clearInterval(tick);
        var time = Math.max(10, now());
        count.textContent = clock(time);
        var box = add(w, el('div', 'sc-end')).lastChild;
        var said = add(box, el('p', 'sc-big', 'Done in ' + clock(time) + '.')).lastChild;
        host.press('cards_match', { set: set.id, tenths: time }).then(function(r){
          if(r.status === 200 && r.body && r.body.ok){
            set.best_match = r.body.best;
            said.textContent = r.body.record ? 'New best: ' + clock(time) + '!' : 'Done in ' + clock(time) + '. Your best is ' + clock(r.body.best) + '.';
          }
        }).catch(function(){});
        var row = add(box, el('div', 'sc-row')).lastChild;
        btn(row, 'Play again', 'sc-main', match);
        btn(row, 'Back to the set', '', home);
      }
    }

    load(home);
  }

  window.StudyCards = { open: open, matches: matches };
})();
