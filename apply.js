/* The internship machine (Amil, Dec 25: "the internship thing should be built into my panels"): applications the bot has
   prepared, waiting for him to review and submit. Shared by the phone app (Internships, and its Review page) and the full
   panel (Productivity, Internships), like homelab.js. The tracker itself stays in panel-internships.js and phone.js.
   - Apply.queue(root, opts, data)   what is ready, being prepared or set aside, and the resume it all comes from
   - Apply.review(root, opts, id)    one application: who can apply, what changed in the resume, answers, letter
   - Apply.line(root, opts, data, id)  the one line and button an internship card shows about it
   - Apply.last()                      the application he left open in the last 12 hours, or ''
   - Reads GET /panel/apply, /panel/apply/one and /panel/apply/file. A bot without them (404) shows nothing here.
   - It never fills in a form or submits: he opens the posting, adds the PDF, and says when it is in.
   - Every value from the bot goes on the page as text, never as HTML. A posting link has to be https.
   opts: ask(path), press(name, args, btn), told(r, good), say(text, bad), card(parent, title) giving the card's inside,
   button(parent, text, kind, fn), twice(parent, text, again, kind, fn), input (class of a text box), alive(),
   open(id) to a review, close() back to the list, again() to read it all once more, share (true on the phone) */
window.Apply = (function(){
  'use strict';
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  function el(tag, cls, text){
    var n = document.createElement(tag);
    if(cls){ n.className = cls; }
    if(text != null && text !== ''){ n.textContent = String(text); }
    return n;
  }
  function add(parent){ for(var i = 1; i < arguments.length; i++){ if(arguments[i]){ parent.appendChild(arguments[i]); } } return parent; }
  function put(parent, node){ parent.appendChild(node); return node; }
  function day(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) : ''; }
  /* "Due Jan 4, 3 days left"; late or within a week is in the warning color */
  function due(parent, iso, cls){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if(!m){ return; }
    var now = new Date(), n = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    put(parent, el('p', cls + (n <= 7 ? ' is-soon' : ''), n < 0 ? 'Was due ' + day(iso) + '. Check that it\'s still open.' :
      'Due ' + day(iso) + ', ' + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n + ' days left')));
  }
  /* The application he has open, so the app comes back to it when the phone dropped it while he was on their form */
  var OPEN = 'apply-open';
  function opened(id){ try{ if(id){ localStorage.setItem(OPEN, JSON.stringify({ id: id, at: Date.now() })); } else { localStorage.removeItem(OPEN); } }catch(e){} }
  function lastOpen(){
    try{ var x = JSON.parse(localStorage.getItem(OPEN) || 'null'); return x && Date.now() - x.at < 12 * 3600000 ? x.id : ''; }catch(e){ return ''; }
  }
  function count(n, one, many){ return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function https(url){ return /^https:\/\//.test(url || ''); }
  function some(d, state){ return (d.items || []).filter(function(x){ return x.state === state; }); }
  function tag(parent, text, kind){ return put(parent, el('span', 'ap-tag' + (kind ? ' is-' + kind : ''), text)); }
  function fold(parent, title){ var f = put(parent, el('details', 'ap-fold')); put(f, el('summary', '', title)); return f; }

  function copy(opts, text, what){
    function byHand(){
      var t = el('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = false; try{ ok = document.execCommand('copy'); }catch(e){}
      t.remove();
      opts.say(ok ? what + ' is copied.' : 'Select the text and copy it.', !ok);
    }
    if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(text).then(function(){ opts.say(what + ' is copied.'); }, byHand); }
    else { byHand(); }
  }

  /* ---------- the PDFs ---------- */
  function save(file){
    var url = URL.createObjectURL(file), link = el('a');
    link.href = url; link.download = file.name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 10000);
  }
  /* On the phone the share sheet opens (Files, AirDrop...). iOS only allows that right after a tap, so when the file took
     too long to come the button asks for one more tap. */
  function fileButton(parent, opts, label, kind, id, what){
    var got = null;
    function give(b){
      if(!opts.share || !navigator.canShare || !navigator.canShare({ files: [got] })){ save(got); return; }
      navigator.share({ files: [got] }).catch(function(e){ if(e.name !== 'AbortError'){ b.textContent = 'Ready, tap to save'; } });
    }
    return opts.button(parent, label, kind, function(b){
      if(got){ b.textContent = label; give(b); return; }
      b.disabled = true;
      opts.ask('/panel/apply/file?what=' + what + '&id=' + encodeURIComponent(id)).then(function(r){
        b.disabled = false;
        if(r.status !== 200 || !r.body.data){ opts.say('That PDF could not be made just now.', true); return; }
        var raw = atob(r.body.data), bytes = new Uint8Array(raw.length);
        for(var i = 0; i < raw.length; i++){ bytes[i] = raw.charCodeAt(i); }
        got = new File([bytes], r.body.name || 'Resume.pdf', { type: 'application/pdf' });
        if(r.body.pages > 1){ opts.say('It runs to ' + r.body.pages + ' pages. Shorten something to get back to one.', true); }
        give(b);
      }).catch(function(e){ b.disabled = false; if(e.message !== 'signed out'){ opts.say('The bot did not answer. Try again in a minute.', true); } });
    });
  }

  function act(opts, name, args, b, good, then){
    return opts.press(name, args, b).then(function(r){
      if(!opts.told(r, '')){ return; }
      (then || opts.again)(r);
      setTimeout(function(){ opts.say(good); }, 250);   /* after the page has been drawn again, which clears the line */
    }).catch(function(){});
  }
  /* a text box in place of a text; Save sends it, Cancel puts the text back */
  function editor(opts, holder, text, most, key, onSave, redraw){
    holder.textContent = '';
    var t = put(holder, el('textarea', opts.input + ' ap-text'));
    t.maxLength = most; t.value = text; t.setAttribute('aria-label', 'Your words');
    if(window.Steady){ window.Steady.draft(t, 'apply:' + key); }
    function grow(){ t.style.height = 'auto'; t.style.height = Math.min(520, t.scrollHeight + 4) + 'px'; }
    t.addEventListener('input', grow);
    function done(){ if(window.Steady){ window.Steady.sent('apply:' + key); } }
    var a = put(holder, el('div', 'ap-acts'));
    opts.button(a, 'Save', 'main', function(b){ onSave(t.value, b, done); });
    opts.button(a, 'Cancel', 'quiet', function(){ done(); redraw(); });
    grow(); t.focus();
  }

  /* ---------- the list ---------- */
  function item(list, opts, x, sub, kind){
    var li = put(list, el('li', 'ap-row')), main = put(li, el('div', 'ap-main'));
    put(main, el('div', 'ap-name', x.company));
    if(sub){ put(main, el('div', 'ap-sub', sub)); }
    if(x.why && kind !== 'ready'){ put(main, el('div', 'ap-why', x.why)); }
    return li;
  }
  function soonest(a, b){ return (a.deadline || '9999') < (b.deadline || '9999') ? -1 : 1; }

  function queue(root, opts, d){
    if(!d || !d.on){ return; }
    var ready = some(d, 'ready').sort(soonest), out = some(d, 'queued').concat(some(d, 'out')), stuck = some(d, 'failed');
    var aside = some(d, 'skipped').concat(some(d, 'closed'));
    var c = opts.card(root, 'Ready for you'), box = put(c, el('div', 'ap'));
    put(box, el('p', 'ap-big', ready.length ? count(ready.length, 'application') + ' to review' : 'Nothing to review yet'));
    if(ready.length){
      put(box, el('p', 'ap-say', 'Check it, add the resume to their form and submit. You\'re at ' + d.count + ' of ' + d.goal + '.'));
      var list = put(box, el('ul', 'ap-rows'));
      ready.forEach(function(x){
        var li = item(list, opts, x, [x.role, x.place].filter(Boolean).join(' · '), 'ready');
        due(li.firstChild, x.deadline, 'ap-why');
        opts.button(li, 'Review', 'main', function(){ opts.open(x.id); }).setAttribute('aria-label', 'Review ' + x.company);
      });
    }
    /* what it is doing, in one sentence */
    var doing = !d.resume.on ? 'It needs your resume first. Add it below.' :
      d.paused ? 'Everything is paused, so nothing new is being prepared.' :
      out.length ? 'Preparing ' + out.map(function(x){ return x.company; }).join(', ') + '.' :
      !d.auto ? 'It\'s off. You can still prepare one from its card.' :
      !d.left ? 'Every open role on your tracker has been handled.' :
      ready.length >= d.ready_most ? 'It waits while ' + d.ready_most + ' are ready for you.' :
      d.sent_today >= d.jobs_a_day ? 'Done for today. Next up tomorrow: ' + d.next.join(', ') + '.' :
      'Next up: ' + d.next.join(', ') + '.';
    put(box, el('p', 'ap-say ap-doing', doing));
    if(d.problem && d.resume.on && !d.paused){ put(box, el('p', 'ap-why is-bad', 'It can\'t go on just now: ' + d.problem + '.')); }
    var waiting = out.filter(function(x){ return x.why; }).concat(stuck);
    if(waiting.length){
      var wl = put(box, el('ul', 'ap-rows'));
      waiting.forEach(function(x){
        var li = item(wl, opts, x, x.role);
        if(x.state === 'failed'){ opts.button(li, 'Try again', '', function(b){ act(opts, 'apply_prepare', { id: x.id }, b, 'It goes next.'); }); }
      });
    }
    var no = d.known_no || [];
    if(aside.length || no.length){
      var f = fold(box, 'Not for you (' + (aside.length + no.length) + ')');
      if(aside.length){
        var al = put(f, el('ul', 'ap-rows'));
        aside.forEach(function(x){
          var li = item(al, opts, x, x.role);
          opts.button(li, 'Put back', 'quiet', function(b){ act(opts, 'apply_restore', { id: x.id }, b, x.company + ' is back.'); });
        });
      }
      if(no.length){ put(f, el('p', 'ap-why', 'Your tracker already says these don\'t take freshmen: ' + no.join(', ') + '. You can still prepare one from its card.')); }
    }
    resumePart(box, opts, d);
    var a = put(box, el('div', 'ap-acts'));
    function auto(b){ act(opts, 'apply_auto', { on: !d.auto }, b, d.auto ? 'Off. Nothing new is prepared by itself.' : 'On.'); }
    if(d.auto){ opts.twice(a, 'Turn the machine off', 'Tap again to turn it off', 'quiet', auto); }
    else { opts.button(a, 'Turn the machine on', 'main', auto); }
    put(box, el('p', 'ap-foot', 'At most ' + d.jobs_a_day * d.roles_a_job + ' a day. It never submits, and nothing about you goes to a company until you send it.'));
  }

  function resumePart(box, opts, d){
    var f = fold(box, 'Your resume'), inside = put(f, el('div', ''));
    if(!d.resume.on){ f.open = true; }
    function show(){
      inside.textContent = '';
      put(inside, el('p', 'ap-why', d.resume.on ? 'Every application starts from this one. Changes count for the ones prepared after.' :
        'Type it in this form: "# Name", a contact line, "## Section", "### Place | dates", "- bullet".'));
      if(d.resume.on){ put(inside, el('p', 'ap-paper', d.resume.text)); }
      var a = put(inside, el('div', 'ap-acts'));
      if(d.resume.on){ fileButton(a, opts, 'Get the PDF', '', '', 'base'); }
      opts.button(a, d.resume.on ? 'Edit' : 'Add it', d.resume.on ? 'quiet' : 'main', function(){
        editor(opts, inside, d.resume.text || '', 12000, 'resume', function(text, b, done){
          opts.press('apply_resume', { text: text }, b).then(function(r){
            if(opts.told(r, '')){ done(); opts.again(); setTimeout(function(){ opts.say(r.body.pages > 1 ? 'Saved, but it runs to ' + r.body.pages + ' pages.' : 'Saved. It fits one page.', r.body.pages > 1); }, 250); }
          }).catch(function(){});
        }, show);
      });
    }
    show();
  }

  /* ---------- what an internship card says about it ---------- */
  function line(root, opts, d, id, status){
    var x = d && d.on ? (d.items || []).filter(function(i){ return i.id === id; })[0] : null;
    if(!d || !d.on || (status !== 'Not started' && status !== 'Started')){
      /* already in: what he sent, to read again before a call. The card goes on with the rest of its own. */
      if(x && x.state === 'sent'){ opts.button(put(root, el('div', 'ap ap-line')), 'See what you sent', '', function(){ opts.open(id); }); }
      return false;
    }
    var box = put(root, el('div', 'ap ap-line'));
    var state = x ? x.state : '';
    if(state === 'ready'){ opts.button(box, 'Review your application', 'main', function(){ opts.open(id); }); return true; }
    if(state === 'out' || state === 'queued'){ put(box, el('p', 'ap-say', 'Your application is being prepared. ' + (state === 'queued' ? x.why : 'It shows up here when it\'s done.'))); return true; }
    if(x && x.why){ put(box, el('p', 'ap-why', x.why)); }
    opts.button(box, state === 'skipped' || state === 'closed' ? 'Prepare it anyway' : state ? 'Try again' : 'Prepare this one', '', function(b){
      act(opts, state === 'skipped' || state === 'closed' ? 'apply_restore' : 'apply_prepare', { id: id }, b, 'It goes next. It shows up here when it\'s done.');
    });
    if(!x){ put(box, el('p', 'ap-why', 'Reads the posting, tailors your resume and drafts the answers for you to review.')); }
    return true;
  }

  /* ---------- one application ---------- */
  function review(root, opts, id){
    var wait = put(root, el('p', 'ap-say', 'Loading…'));
    opts.ask('/panel/apply/one?id=' + encodeURIComponent(id)).then(function(r){
      if(!opts.alive()){ return; }
      wait.remove();
      if(r.status !== 200){ if(r.status === 404){ opened(''); } put(root, el('p', 'ap-say', r.status === 404 ? 'There is no prepared application for this one.' : 'That could not be read just now.')); return; }
      opened(id);
      page(put(root, el('div', 'ap ap-page')), opts, id, r.body);
    }).catch(function(e){ if(opts.alive() && e.message !== 'signed out'){ wait.textContent = 'The bot did not answer. Try again in a minute.'; } });
  }

  function check(parent, name, c, read){
    var li = put(parent, el('li', 'ap-check')), top = put(li, el('div', 'ap-check-top'));
    put(top, el('b', '', name));
    tag(top, c.ok === 'yes' ? 'Yes' : c.ok === 'no' ? 'No' : 'Not listed', c.ok === 'yes' && c.seen ? 'ok' : c.ok === 'no' ? 'bad' : 'warn');
    if(c.quote){
      put(li, el('blockquote', '', c.quote));
      put(li, el('p', c.seen ? 'ap-why' : 'ap-why is-bad', c.seen ? 'Found word for word in the posting.' : 'I couldn\'t find these words in the posting. Check it yourself.'));
    } else { put(li, el('p', 'ap-why', c.why || (read ? 'The posting doesn\'t say.' : ''))); }
  }

  /* the new words of a bullet stand out, so he sees at a glance what is not his own */
  function marked(parent, b){
    var news = (b['new'] || []).map(function(w){ return w.toLowerCase(); }), p = put(parent, el('p', 'ap-now'));
    b.text.split(/([A-Za-z0-9][A-Za-z0-9+#'\u2019-]*)/).forEach(function(w){
      if(news.indexOf(w.toLowerCase()) >= 0){ put(p, el('mark', '', w)); } else if(w){ p.appendChild(document.createTextNode(w)); }
    });
    return p;
  }

  function page(box, opts, id, d){
    var top = put(box, el('div', 'ap-slot ap-top')), side = put(box, el('div', 'ap-slot ap-side')), main = put(box, el('div', 'ap-slot ap-wide'));

    /* the job, and what to do with it */
    var c = opts.card(top, '');
    var name = put(c, el('p', 'ap-title', d.company)); name.setAttribute('role', 'heading'); name.setAttribute('aria-level', '2');
    put(c, el('p', 'ap-say', [d.title || d.role, d.place].filter(Boolean).join(' · ')));
    if(d.state === 'sent'){ if(d.deadline){ put(c, el('p', 'ap-say', 'Due ' + day(d.deadline))); } } else { due(c, d.deadline, 'ap-say'); }
    if(d.summary){ put(c, el('p', 'ap-body', d.summary)); }
    if(d.state !== 'ready'){ put(c, el('p', 'ap-why', d.state === 'sent' ? 'You submitted this one' + (d.applied ? ' on ' + day(d.applied) : '') + '.' : d.why || 'This one is set aside.')); }
    /* on top, and once more under the letter: by then he has read it all and the first row is far away */
    function actions(into){
      var a = put(into, el('div', 'ap-acts'));
      if(https(d.url)){
        var go = put(a, el('a', opts.linkClass, 'Open the posting'));
        go.href = d.url; go.target = '_blank'; go.rel = 'noopener noreferrer';
      }
      fileButton(a, opts, opts.share ? 'Save the resume' : 'Download the resume', '', id, 'resume');
      if(d.state === 'sent'){ return; }
      opts.twice(a, 'I submitted it', 'Tap again to count it', '', function(b){
        act(opts, 'apply_sent', { id: id }, b, 'Counted ' + d.company + '.', function(){ opened(''); onward(); });
      });
      if(d.state === 'ready'){ opts.button(a, 'Set aside', 'quiet', function(b){ act(opts, 'apply_skip', { id: id }, b, d.company + ' is set aside.', function(){ opened(''); opts.close(true); }); }); }
      else { opts.button(a, 'Put back', 'quiet', function(b){ act(opts, 'apply_restore', { id: id }, b, d.company + ' is back.'); }); }
    }
    /* sent one: the next that is ready opens, the soonest due first; with none left, back to the list */
    function onward(){
      opts.ask('/panel/apply').then(function(r){
        if(!opts.alive()){ return; }
        var next = r.status === 200 && r.body.on ? some(r.body, 'ready').filter(function(x){ return x.id !== id; }).sort(soonest)[0] : null;
        if(!next){ opts.close(true); return; }
        window.scrollTo(0, 0);   /* it starts at its top, not where he left this one */
        opts.open(next.id);
        setTimeout(function(){ opts.say('Counted ' + d.company + '. Next: ' + next.company + '.'); }, 300);
      }, function(){ if(opts.alive()){ opts.close(true); } });
    }
    actions(c);

    /* can he apply */
    var e = opts.card(side, 'Can you apply?');
    if(!d.read){ put(e, el('p', 'ap-why is-bad', 'I couldn\'t read this posting myself, so check these on their page.')); }
    var cl = put(e, el('ul', 'ap-checks'));
    check(cl, 'Freshmen', d.year, d.read);
    check(cl, 'Permanent residents', d.status, d.read);
    if(d.other.length){
      put(e, el('p', 'ap-label', 'They also want (check these yourself)'));
      var ol = put(e, el('ul', 'ap-dots'));
      d.other.forEach(function(x){ put(ol, el('li', '', x)); });
    }
    if(d.fit){ put(e, el('p', 'ap-label', 'How you fit')); put(e, el('p', 'ap-body', d.fit)); }

    if(d.fill.length){
      var o = opts.card(side, 'Only you can answer');
      put(o, el('p', 'ap-why', 'The form asks for these. I left them for you.'));
      var fl = put(o, el('ul', 'ap-dots'));
      d.fill.forEach(function(x){ put(fl, el('li', '', x)); });
      /* the answers he keeps for every form, read when he opens them */
      var kept = fold(o, 'Your ready answers'), got = false;
      kept.addEventListener('toggle', function(){
        if(!kept.open || got){ return; }
        got = true;
        var note = put(kept, el('p', 'ap-why', 'Loading\u2026'));
        opts.ask('/panel/internships').then(function(r){
          if(r.status !== 200){ throw new Error('unread'); }
          var all = r.body.answers || [];
          if(!all.length){ note.textContent = 'None saved yet.'; return; }
          note.remove();
          all.forEach(function(x){
            var one = put(kept, el('div', 'ap-draft'));
            put(one, el('p', 'ap-q', x.q)); put(one, el('p', 'ap-text-out', x.a));
            opts.button(put(one, el('div', 'ap-acts')), 'Copy', '', function(){ copy(opts, x.a, 'The answer'); });
          });
        }).catch(function(e){ got = false; if(e.message !== 'signed out'){ note.textContent = 'They could not be read just now. Close this and open it again.'; } });
      });
    }

    /* the resume: only what changed, next to his own words */
    var rc = opts.card(main, 'Resume');
    put(rc, el('p', 'ap-say', d.changed ? count(d.changed, 'bullet') + ' reworded for this role. New words are marked.' : 'Your own words, with the best projects first.'));
    if(d.old_resume){ put(rc, el('p', 'ap-why', 'You changed your resume after this was made, so it uses the older one.')); }
    var same = [], shown = put(rc, el('ul', 'ap-bullets'));
    d.sections.forEach(function(s){ s.entries.forEach(function(en){ en.bullets.forEach(function(b){
      if(!b.changed){ same.push([en.head, b]); return; }
      bullet(shown, en.head, b);
    }); }); });
    function bullet(list, head, b){
      var li = put(list, el('li')), inside = put(li, el('div'));
      function show(){
        inside.textContent = '';
        put(inside, el('p', 'ap-label', head));
        if(b.changed){ marked(inside, b); put(inside, el('p', 'ap-was', 'Yours: ' + b.was)); } else { put(inside, el('p', 'ap-now', b.text)); }
        if(b.kept){ put(inside, el('p', 'ap-why', 'A rewrite was thrown away because ' + b.kept + '.')); }
        var x = put(inside, el('div', 'ap-acts'));
        opts.button(x, 'Edit', 'quiet', function(){
          editor(opts, inside, b.text, 600, id + ':' + b.id, function(text, btn, done){
            act(opts, 'apply_edit', { id: id, what: 'bullet', n: b.id, text: text }, btn, 'Saved.', function(){ done(); opts.again(); });
          }, show);
        });
        if(b.changed){ opts.button(x, 'Use mine', 'quiet', function(btn){ act(opts, 'apply_edit', { id: id, what: 'bullet', n: b.id, text: '' }, btn, 'Back to your words.'); }); }
      }
      show();
    }
    if(same.length){
      var sf = fold(rc, count(same.length, 'bullet') + ' unchanged'), sl = put(sf, el('ul', 'ap-bullets'));
      same.forEach(function(x){ bullet(sl, x[0], x[1]); });
    }
    if(d.dropped.length){
      var df = fold(rc, count(d.dropped.length, 'bullet') + ' left out'), dl = put(df, el('ul', 'ap-dots'));
      d.dropped.forEach(function(x){ put(dl, el('li', '', x.text)); });
    }

    /* the answers and the letter */
    var ac = opts.card(main, 'Answers');
    if(d.ai_rule && d.ai_rule.quote){
      var rule = put(ac, el('div', 'ap-rule'));
      put(rule, el('b', '', 'This employer has a rule about AI'));
      put(rule, el('blockquote', '', d.ai_rule.quote));
      put(rule, el('p', 'ap-why', (d.ai_rule.seen ? '' : 'I couldn\'t find these words in the posting, so check. ') + 'If it says no AI, write these yourself and use the drafts only to see which facts fit.'));
    }
    if(!d.answers.length){ put(ac, el('p', 'ap-say', 'No written questions for this one.')); }
    d.answers.forEach(function(x, n){ draft(ac, x.q, x, 'answer', n, 2000); });
    if(d.letter && d.letter.a){
      var lc = opts.card(main, 'Cover letter');
      var la = draft(lc, '', d.letter, 'letter', 0, 2600);
      fileButton(la, opts, 'PDF', 'quiet', id, 'letter');
    }
    if(d.state === 'ready'){
      var last = opts.card(main, 'Read it all?');
      put(last, el('p', 'ap-say', 'Save the resume, fill in their form, submit it there, then count it here.'));
      actions(last);
    }
    function draft(parent, title, x, what, n, most){
      var one = put(parent, el('div', 'ap-draft')), inside = put(one, el('div')), acts;
      function show(){
        inside.textContent = '';
        if(title){ put(inside, el('p', 'ap-q', title)); }
        put(inside, el('p', 'ap-text-out', x.a));
        if(x.look && x.look.length){ put(inside, el('p', 'ap-why is-bad', 'Check this: ' + x.look.join(', ') + (x.look.length === 1 ? ' isn\'t' : ' aren\'t') + ' on your resume or in the posting.')); }
        acts = put(inside, el('div', 'ap-acts'));
        opts.button(acts, 'Copy', '', function(){ copy(opts, x.a, what === 'letter' ? 'The letter' : 'The answer'); });
        opts.button(acts, 'Edit', 'quiet', function(){
          editor(opts, inside, x.a, most, id + ':' + what + n, function(text, b, done){
            act(opts, 'apply_edit', { id: id, what: what, n: n, text: text }, b, 'Saved.', function(){ done(); opts.again(); });
          }, show);
        });
      }
      show();
      return acts;
    }
  }

  function ready(d){ return d && d.on ? some(d, 'ready').length : 0; }
  return { queue: queue, review: review, line: line, ready: ready, last: lastOpen };
})();
