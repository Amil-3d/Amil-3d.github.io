/* Internships (the "internships" section, under Productivity): Amil's whole summer 2027 internship tracker.
   Every company or program he is looking at, in tiers (Target first, then Reach, then Safety: Amil, Dec 17), each one
   a workspace card you swipe or step through: its portal link, what it pays and needs, its deadline, quick actions
   (started, applied, a follow-up), his materials from Misc, ready answers to copy and a button that asks for answers
   tailored to that posting. Under the cards: the ready answers, his materials, the daily picks the Assistant texts him
   over a break, and a box to add one.
   Career sites don't allow being shown inside another page (and this page's own rules only allow the bot in a
   frame), so a portal opens beside the panel in its own window, or in a new tab.
   Like the rest of the panel it holds no data: everything is read from the bot (/panel/internships), every change
   is a press of an internships button, so it lands in the log, and every name and note is put on the page as text.
   Everything here is copy only: nothing fills in, submits or sends an application.
   Sorting (Amil, Dec 17: "Make it sort by due date too, and sort it by how much I'd like it"): by a best-bet score (the default since Dec 17: his stars 40, how soon it is due 35, his odds by tier 25), by due date,
   by how much he'd like it (stars he can set, or the bot's guess from the field) or by tier. The bot keeps
   one internship on his to-do list, the top one (Amil, Dec 17); the To-do card shows which and lets him switch it. */
(function(){
  var P = window.Panel, el = P.el;
  var EDITABLE = [['company', 'Company', 60], ['role', 'Role or program', 90], ['field', 'Field', 60],
                  ['place', 'Location', 60], ['freshman', 'Freshman friendly?', 80], ['when', 'When to apply', 60],
                  ['where', 'Where to apply', 30], ['pay', 'Pay', 40], ['needs', 'What it needs', 160],
                  ['contact', 'Contact or referral', 120]];
  var st = null;

  function alive(mine){ return st === mine && document.body.contains(mine.root); }
  function told(r, good){
    if(r.status !== 200){ return false; }
    if(r.body.ok === false){ P.say(r.body.why || 'That did not work.', true); return false; }
    if(good){ P.say(good); }
    return true;
  }
  function day(text){ return text ? P.when(text) : ''; }
  var SORT_NAMES = { best: 'Best bet', due: 'Due date', like: "I'd like it", tier: 'Tier' };
  function dueText(r){ return r.deadline ? 'due ' + day(r.deadline) : ''; }
  function stars(s, r, parent){
    /* 1 to 5 stars: a tap sets his own, a tap on his own number puts the bot's guess back */
    var box = el('div', 'p-stars');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'How much you would like it: ' + r.interest + ' of 5' + (r.interest_mine ? ', set by you' : ', a guess from the field'));
    for(var n = 1; n <= 5; n++){
      (function(n){
        var b = P.button(box, n <= r.interest ? '★' : '☆', 'quiet p-star' + (n <= r.interest ? ' on' : ''), function(btn){
          var back = r.interest_mine && n === r.interest;
          change(s, 'internships_edit', { id: r.id, interest: back ? 0 : n }, btn, back ? 'Back to the bot\'s guess.' : n + ' of 5 for ' + r.company + '.');
        });
        b.setAttribute('aria-label', n + ' of 5');
        b.setAttribute('aria-pressed', n <= r.interest ? 'true' : 'false');
      })(n);
    }
    box.appendChild(el('span', 'p-row-meta p-stars-note', r.interest_mine ? 'yours' : 'guess'));
    parent.appendChild(box);
  }
  function kind(status){
    return status === 'Offer' ? 'ok' : status === 'Not moving forward' || status === 'Withdrawn' ? 'bad' : '';
  }
  function later(days){
    var d = new Date(); d.setDate(d.getDate() + days);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function copy(text, what){
    function fallback(){
      var t = el('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); P.say((what || 'It') + ' is copied.'); } catch(e){ P.say('Select the text and copy it.', true); }
      t.remove();
    }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){ P.say((what || 'It') + ' is copied.'); }).catch(fallback);
    } else { fallback(); }
  }
  function openBeside(link){
    /* its own window on the right half of the screen, so the workspace stays in view beside it */
    var sw = screen.availWidth || 1280, w = Math.max(480, Math.round(sw / 2)), h = screen.availHeight || 800;
    var left = (screen.availLeft || 0) + sw - w;
    window.open(link, '_blank', 'noopener,noreferrer,popup,width=' + w + ',height=' + h + ',left=' + left + ',top=0');
    P.say('The portal opened in its own window. If nothing opened, allow pop-ups for this page or use New tab.');
  }

  /* ---------- the internship machine (apply.js) ---------- */
  function machine(s){
    return { ask: P.ask, press: P.press, told: told, say: P.say, button: P.button, twice: P.twice, input: 'p-input', linkClass: 'p-btn main',
      card: function(parent, title){ var c = P.card(parent, title); if(!title){ c.firstChild.remove(); } return c; },
      alive: function(){ return alive(s); }, again: function(){ load(s); },
      open: function(id){ s.review = id; draw(s); window.scrollTo(0, 0); },
      close: function(fresh){ s.at = s.review || s.at; s.review = null; if(fresh){ load(s); } else { draw(s); } window.scrollTo(0, 0); } };
  }
  function reviewPage(s){
    var o = machine(s), a = el('div', 'p-actions');
    a.style.marginTop = '0';
    P.button(a, 'Back to internships', 'quiet', function(){ o.close(); });
    s.root.appendChild(a);
    window.Apply.review(s.root, o, s.review);
  }

  /* ---------- reading ---------- */
  function load(s){
    return Promise.all([P.ask('/panel/internships'), P.ask('/panel/apply').catch(function(){ return { status: 0 }; })]).then(function(both){
      var r = both[0];
      if(!alive(s)){ return; }
      s.apply = both[1].status === 200 ? both[1].body : null;
      if(r.status !== 200){ failed('Your internships could not be read just now.'); return; }
      s.data = r.body;
      if(s.want){ var id = s.want; s.want = null; draw(s); show(s, id); return; }
      draw(s);
    }).catch(function(e){ if(e.message !== 'signed out' && alive(s)){ failed('The bot did not answer.'); } });
    function failed(text){
      if(s.data){ P.say(text + ' This is what was read before.', true); return; }
      P.failed(s.root, 'Internships', text, function(){ load(s); });
    }
  }
  /* A new status in one press, with the way back: the follow-up and the interview mark as they were */
  function setStatus(s, r, to, btn, good){
    P.press('internships_edit', { id: r.id, status: to }, btn).then(function(x){
      if(!told(x)){ return; }
      s.at = r.id;
      load(s);
      P.say(good, false, function(){
        P.press('internships_edit', { id: r.id, status: r.status, follow_up: r.follow_up || '', interviewed: !!r.interviewed }).then(function(u){
          if(told(u, r.company + ' is back to ' + r.status + '.')){ load(s); }
        }).catch(function(){});
      });
    }).catch(function(){});
  }
  /* what usually comes next for one, as one or two buttons */
  function quick(s, r, parent, kind){
    if(r.status === 'Applied'){ P.button(parent, 'Interview', kind, function(b){ setStatus(s, r, 'Interviewing', b, r.company + ': interviewing.'); }).setAttribute('aria-label', r.company + ' gave you an interview'); }
    if(r.status === 'Interviewing'){ P.button(parent, 'Offer', kind, function(b){ setStatus(s, r, 'Offer', b, 'An offer from ' + r.company + '.'); }).setAttribute('aria-label', r.company + ' made an offer'); }
    if(r.status === 'Applied' || r.status === 'Interviewing'){
      var no = P.button(parent, 'Said no', kind, function(b){ setStatus(s, r, 'Not moving forward', b, r.company + ' is closed.'); }); no.setAttribute('aria-label', r.company + ' said no'); no.classList.add('p-said-no');
    }
  }
  function late(s, r){
    var n = Math.round((new Date((s.data.today || later(0)) + 'T12:00:00') - new Date(r.follow_up + 'T12:00:00')) / 86400000);
    return n > 0 ? n + (n === 1 ? ' day late' : ' days late') : 'due today';
  }
  function change(s, name, args, btn, good){
    return P.press(name, args, btn).then(function(r){
      if(told(r, good)){
        if(name === 'internships_add'){ s.at = s.openRow = r.body.id; s.filter = 'All'; s.tier = 'All'; s.find = ''; }
        else if(args.id){ s.at = args.id; }
        s.open = null;
        return load(s);
      }
    }).catch(function(){});
  }

  /* ---------- the count ---------- */
  function countCard(s, root){
    var d = s.data, c = P.card(root, 'Applications');
    c.appendChild(el('p', 'p-big', d.count + ' of ' + d.goal));
    var m = el('progress', 'p-meter');
    m.max = d.goal; m.value = Math.min(d.count, d.goal);
    c.appendChild(m);
    c.appendChild(el('p', 'p-note', 'This week: ' + d.this_week + ' · Interviews: ' + d.interviews + ' · Offers: ' + d.offers));
    var due = d.rows.filter(function(r){ return r.due; });
    if(due.length){
      c.appendChild(el('p', 'p-sum', due.length === 1 ? 'A follow-up is due' : due.length + ' follow-ups are due'));
      var list = P.rows(c);
      due.forEach(function(r){
        var li = P.row(list, r.company, late(s, r), r.role || '', 'Applied ' + day(r.applied) + (r.contact ? ' · ' + r.contact : ''));
        var a = el('div', 'p-actions');
        li.querySelector('.p-row-side').classList.add('p-over');
        P.button(a, 'In 1 week', 'quiet p-link', function(b){ change(s, 'internships_edit', { id: r.id, follow_up: later(7) }, b, r.company + ': follow up in a week.'); });
        P.button(a, '2 weeks', 'quiet p-link', function(b){ change(s, 'internships_edit', { id: r.id, follow_up: later(14) }, b, r.company + ': follow up in two weeks.'); });
        quick(s, r, a, 'quiet p-link');
        var b = el('button', 'p-study-open');   /* the row itself opens it */
        b.type = 'button';
        while(li.firstChild){ b.appendChild(li.firstChild); }
        b.addEventListener('click', function(){ show(s, r.id); });
        li.appendChild(b);
        li.appendChild(a);
      });
    } else if(d.next_follow_up){
      c.appendChild(el('p', 'p-row-meta', 'Next follow-up: ' + d.next_follow_up.company + ' on ' + day(d.next_follow_up.day)));
    }
  }

  /* ---------- the one on his to-do list ---------- */
  function todoCard(s, root){
    var d = s.data, t = d.todo || {};
    if(!d.sorts){ return; }
    var c = P.card(root, 'On your to-do list');
    var top = d.rows.filter(function(r){ return r.id === d.top; })[0];
    if(!t.on){ c.appendChild(el('p', 'p-note', 'Off. No internship is put on your to-do list.')); }
    else if(!top){ c.appendChild(el('p', 'p-empty', 'Nothing left to apply to, so nothing is on your list.')); }
    else {
      var line = el('p', 'p-big p-todo-line', t.wanted || top.company);
      c.appendChild(line);
      c.appendChild(el('p', 'p-row-meta', t.problem ? 'It could not be written to your to-do list: ' + t.problem :
        t.text === t.wanted && t.checked ? 'On today\'s list (checked ' + P.when(t.checked) + '). Check it off there when you apply and the next one takes its place.' :
        'It goes on today\'s list within 10 minutes.'));
      var a0 = el('div', 'p-actions');
      P.button(a0, 'Open card', 'quiet', function(){ show(s, top.id); });
      c.appendChild(a0);
    }
    var picks = el('div', 'p-chips');
    picks.appendChild(el('span', 'p-label', 'Which one'));
    [['target', 'Soonest-due target'], ['sort', 'Top of my sort']].forEach(function(o){
      var b = P.button(picks, o[1], 'p-chip', function(btn){
        if(t.pick === o[0] && t.on){ return; }
        P.press('internships_todo', { pick: o[0], on: true }, btn).then(function(r){ if(told(r, 'Changed.')){ load(s); } }).catch(function(){});
      });
      b.setAttribute('aria-pressed', t.on && t.pick === o[0] ? 'true' : 'false');
    });
    c.appendChild(picks);
    var a = el('div', 'p-actions');
    P.button(a, t.on ? 'Turn off' : 'Turn on', 'quiet', function(btn){
      P.press('internships_todo', { on: !t.on }, btn).then(function(r){ if(told(r, t.on ? 'Off. The item comes off your list.' : 'On.')){ load(s); } }).catch(function(){});
    });
    c.appendChild(a);
  }

  /* ---------- the workspaces ---------- */
  function over(status){ return status === 'Not moving forward' || status === 'Withdrawn'; }
  function shownRows(s){
    var q = s.find.trim().toLowerCase();
    return s.data.rows.filter(function(r){
      if(s.tier !== 'All' && (r.tier || 'Reach') !== s.tier){ return false; }
      if(s.filter === 'Closed' ? !over(r.status) : s.filter !== 'All' && r.status !== s.filter){ return false; }
      return !q || [r.company, r.role, r.field, r.place, r.notes, r.needs].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function show(s, id){
    /* his filters stay unless they hide the one asked for */
    if(!shownRows(s).some(function(r){ return r.id === id; })){ s.tier = 'All'; s.filter = 'All'; s.find = ''; }
    if(!roomy(s)){ s.view = 'cards'; }
    s.at = s.openRow = id;
    draw(s);
    var at = s.root.querySelector(s.view === 'list' ? '[data-row="' + id + '"]' : '[data-job="' + id + '"]');
    if(!at){ return; }
    at.scrollIntoView({ block: 'start' });
    var b = at.querySelector('.p-ti-head');
    if(b){ b.focus({ preventScroll: true }); }
  }
  function fact(box, label, value){
    if(!value){ return; }
    box.appendChild(el('dt', '', label));
    box.appendChild(el('dd', '', value));
  }
  function textBlock(parent, title, text, what){
    var b = el('div', 'p-copy');
    var top = el('div', 'p-copy-top');
    top.appendChild(el('span', 'p-label', title));
    P.button(top, 'Copy', 'quiet p-link', function(){ copy(text, what); });
    b.appendChild(top);
    b.appendChild(el('p', 'p-copy-text', text));
    parent.appendChild(b);
  }

  function download(f, b){
    b.disabled = true;
    P.ask('/panel/misc/file?id=' + encodeURIComponent(f.id)).then(function(r){
      b.disabled = false;
      if(r.status !== 200 || !r.body.data){ P.say('That file could not be fetched.', true); return; }
      var raw = atob(r.body.data), bytes = new Uint8Array(raw.length);
      for(var i = 0; i < raw.length; i++){ bytes[i] = raw.charCodeAt(i); }
      var url = URL.createObjectURL(new Blob([bytes], { type: r.body.type || 'application/octet-stream' }));
      var link = el('a');
      link.href = url; link.download = r.body.name || f.name;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 10000);
    }).catch(function(){ b.disabled = false; });
  }
  function materialsLine(s, parent){
    var m = s.data.materials || {};
    var line = el('div', 'p-job-files');
    line.appendChild(el('span', 'p-label', 'Your materials'));
    if(!m.on){ line.appendChild(el('span', 'p-row-meta', 'Files is not on, so there are none yet.')); }
    else if(!m.files.length){ line.appendChild(el('span', 'p-row-meta', 'Add your resume under Ideas & files, Files and it shows here.')); }
    (m.files || []).forEach(function(f){ P.button(line, f.name + ' ↓', 'quiet p-link', function(b){ download(f, b); }); });
    parent.appendChild(line);
  }

  function helpPart(s, r, card){
    var box = el('div', 'p-job-help');
    var h = r.help || {};
    if(h.job){
      // The answers show right here on the card once they're back (Amil, Dec 17: "i want them to show in the
      // internship page"), with no Read button to press first.
      var line = el('p', 'p-row-meta', 'Tailored answers asked for ' + day(h.at) + '. Checking…');
      box.appendChild(line);
      var a = el('div', 'p-actions');
      if(s.data.help_ready){ P.twice(a, 'Ask again', 'Tap again to ask again', 'quiet', function(b){ askHelp(s, r, b); }); }
      box.appendChild(a);
      P.ask('/panel/jobs?id=' + encodeURIComponent(h.job)).then(function(res){
        if(res.status !== 200){ line.textContent = 'Tailored answers asked for ' + day(h.at) + '. They could not be read right now.'; return; }
        var j = res.body;
        if(j.status === 'done' && j.text){
          line.textContent = 'Tailored answers, back ' + day(j.done_at) + '. Drafts to copy: check them against the real form.';
          textBlock(box, 'Tailored answers (drafts)', j.text, 'The tailored answers');
          box.appendChild(a);
        } else if(j.status === 'late'){
          line.textContent = 'Tailored answers asked for ' + day(h.at) + '. Taking longer than usual; they show here when they\'re back.';
        } else {
          line.textContent = 'Tailored answers asked for ' + day(h.at) + '. They show here when they\'re back, and you get a text.';
        }
      }).catch(function(){ line.textContent = 'Tailored answers asked for ' + day(h.at) + '. They could not be read right now.'; });
    } else if(s.data.help_ready){
      var a2 = el('div', 'p-actions');
      P.button(a2, 'Get tailored answers', '', function(b){ askHelp(s, r, b); });
      box.appendChild(a2);
      box.appendChild(el('p', 'p-row-meta', 'Reads the posting and drafts answers to its questions, resume tweaks and a short cover letter in your voice. They show right here. Nothing is sent or filled in anywhere.'));
    }
    card.appendChild(box);
  }
  function askHelp(s, r, b){
    P.press('internships_help', { id: r.id }, b).then(function(res){
      if(told(res, 'Asked. The answers show on this card when they\'re back.')){ s.at = r.id; load(s); }
    }).catch(function(){});
  }

  function jobCard(s, deck, r, at, total){
    var card = el('article', 'p-job');
    card.setAttribute('data-job', r.id);
    card.setAttribute('aria-label', r.company + (total ? ', ' + (at + 1) + ' of ' + total : ''));
    var top = el('div', 'p-job-top');
    top.appendChild(el('span', 'p-job-tier ' + (r.tier || 'reach').toLowerCase(), r.tier || 'No tier'));
    if(total){ top.appendChild(el('span', 'p-row-meta', (at + 1) + ' of ' + total)); }
    card.appendChild(top);
    card.appendChild(el('h3', 'p-job-name', r.company));
    var sub = [r.role, r.place].filter(Boolean).join(' · ');
    if(sub){ card.appendChild(el('p', 'p-job-sub', sub)); }
    var pills = el('div', 'p-job-pills');
    P.pill(pills, r.status, kind(r.status));
    if(r.open === 'open'){ P.pill(pills, 'Open now', 'ok'); }
    if(r.open === 'closed'){ P.pill(pills, 'Closed', 'bad'); }
    if(r.due){ P.pill(pills, 'Follow-up ' + late(s, r), 'bad'); }
    if(r.summer_words){ P.pill(pills, r.summer_words, r.summer === 'yes' ? 'ok' : r.summer === 'no' || r.summer === 'ineligible' ? 'bad' : ''); }
    if(r.on_todo){ P.pill(pills, 'On your to-do list', 'ok'); }
    card.appendChild(pills);
    stars(s, r, card);

    var facts = el('dl', 'p-job-facts');
    fact(facts, 'Score', typeof r.score === 'number' ? r.score + ' of 100: ' + (r.score_why || '') : '');
    fact(facts, 'Due', r.deadline ? day(r.deadline) : '');
    fact(facts, 'When', r.when);
    fact(facts, 'Freshmen', r.freshman);
    fact(facts, 'Pay', r.pay);
    fact(facts, 'Needs', r.needs);
    fact(facts, 'Field', r.field);
    fact(facts, 'Contact', r.contact);
    fact(facts, 'Applied', r.applied ? day(r.applied) : '');
    fact(facts, 'Follow up', r.follow_up ? day(r.follow_up) : '');
    card.appendChild(facts);

    var a = el('div', 'p-actions p-job-actions');
    if(r.link){
      /* an application that waits for his look is the next thing to do, so its button is the green one */
      var ready = s.apply && (s.apply.items || []).some(function(x){ return x.id === r.id && x.state === 'ready'; });
      P.button(a, 'Open portal beside ↗', ready || r.status !== 'Not started' && r.status !== 'Started' ? '' : 'main', function(){ openBeside(r.link); });
      var tab = el('a', 'p-btn quiet', 'New tab ↗');
      tab.href = r.link; tab.target = '_blank'; tab.rel = 'noopener noreferrer';
      a.appendChild(tab);
    }
    if(r.status === 'Not started'){ P.button(a, 'Mark started', '', function(b){ change(s, 'internships_edit', { id: r.id, status: 'Started' }, b, r.company + ': started.'); }); }
    if(r.status === 'Not started' || r.status === 'Started'){
      P.button(a, 'I applied', '', function(b){ change(s, 'internships_edit', { id: r.id, status: 'Applied' }, b, 'Counted ' + r.company + '.'); });
    }
    quick(s, r, a, '');
    if(r.status === 'Applied' || r.status === 'Interviewing'){
      P.button(a, 'Follow up in 1 week', '', function(b){ change(s, 'internships_edit', { id: r.id, follow_up: later(7) }, b, 'Follow-up set.'); });
      P.button(a, '2 weeks', 'quiet', function(b){ change(s, 'internships_edit', { id: r.id, follow_up: later(14) }, b, 'Follow-up set.'); });
    }
    P.button(a, s.open === r.id ? 'Close edit' : 'Edit', 'quiet', function(){ s.open = s.open === r.id ? null : r.id; s.at = r.id; draw(s); });
    card.appendChild(a);
    if(s.open === r.id){ editBox(s, r, card); }

    materialsLine(s, card);
    if(r.why){ textBlock(card, 'Why this company (draft)', r.why, 'The answer'); }
    if(!window.Apply.line(card, machine(s), s.apply, r.id, r.status)){ helpPart(s, r, card); }
    var answers = s.data.answers || [];
    if(answers.length){
      var more = el('details', 'p-job-more');
      more.appendChild(el('summary', '', 'Ready answers (' + answers.length + ')'));
      more.addEventListener('toggle', function(){
        if(!more.open || more.getAttribute('data-filled')){ return; }
        more.setAttribute('data-filled', '1');
        answers.forEach(function(x){ textBlock(more, x.q, x.a, 'The answer'); });
      });
      card.appendChild(more);
    }
    if(r.notes){ card.appendChild(el('p', 'p-job-notes', r.notes)); }
    deck.appendChild(card);
  }

  function editBox(s, r, parent){
    var box = el('div', 'p-edit'), inputs = {};
    function field(name, label, most, type){
      box.appendChild(el('label', 'p-label', label));
      var i = el('input', 'p-input');
      i.type = type || 'text';
      if(most){ i.maxLength = most; }
      i.value = r[name] || '';
      box.appendChild(i);
      inputs[name] = i;
    }
    function choose(name, label, options){
      box.appendChild(el('label', 'p-label', label));
      var sel = el('select', 'p-input');
      options.forEach(function(o){ var op = el('option', '', o || 'None'); op.value = o; sel.appendChild(op); });
      sel.value = r[name] || options[0];
      box.appendChild(sel);
      inputs[name] = sel;
    }
    function area(name, label, most, rows){
      box.appendChild(el('label', 'p-label', label));
      var t = el('textarea', 'p-input');
      t.rows = rows; t.maxLength = most; t.value = r[name] || '';
      box.appendChild(t);
      inputs[name] = t;
    }
    choose('status', 'Status', s.data.statuses);
    choose('tier', 'Tier', s.data.tiers);
    field('deadline', 'Due date', 10, 'date');
    box.appendChild(el('label', 'p-label', 'Summer 2027'));
    var summer = el('select', 'p-input');
    Object.keys(s.data.summers || {}).forEach(function(k){ var op = el('option', '', s.data.summers[k]); op.value = k; summer.appendChild(op); });
    summer.value = r.summer || '';
    box.appendChild(summer);
    field('applied', 'Date applied', 10, 'date');
    field('follow_up', 'Follow-up date', 10, 'date');
    EDITABLE.forEach(function(f){ field(f[0], f[1], f[2]); });
    field('link', 'Portal link (https)', 300, 'url');
    area('why', 'Why this company (your draft)', 900, 4);
    area('notes', 'Notes', 600, 3);
    var check = el('label', 'p-label'), cb = el('input');
    cb.type = 'checkbox'; cb.checked = !!r.interviewed;
    check.appendChild(cb); check.appendChild(document.createTextNode(' Had an interview'));
    box.appendChild(check);
    var a = el('div', 'p-actions');
    P.button(a, 'Save', 'main', function(b){
      var args = { id: r.id, interviewed: cb.checked };
      Object.keys(inputs).forEach(function(k){ args[k] = inputs[k].value; });
      /* a due date or Summer 2027 mark is sent only when he changed it, so the bot's own stays the bot's */
      if(args.deadline === (r.deadline || '')){ delete args.deadline; }
      if(summer.value !== (r.summer || '')){ args.summer = summer.value; }
      change(s, 'internships_edit', args, b, 'Saved.');
    });
    P.button(a, 'Close', 'quiet', function(){ s.open = null; draw(s); });
    P.twice(a, 'Remove', 'Tap again to remove', 'quiet p-link p-danger-link', function(b){
      change(s, 'internships_remove', { id: r.id }, b, 'Removed ' + r.company + '.');
    });
    box.appendChild(a);
    parent.appendChild(box);
  }

  /* ---------- the list: a table on a desk, plain rows where there is no room for one ---------- */
  function roomy(s){ return s.root.clientWidth >= 760; }
  function num(v, none){ return typeof v === 'number' ? v : none; }
  /* what a heading sorts by; the ones where more is better start with the most */
  var HEADS = [['company', 'Company', function(r){ return r.company.toLowerCase(); }],
    ['role', 'Role', function(r){ return (r.role || '~').toLowerCase(); }],
    ['status', 'Status', function(r, d){ return d.statuses.indexOf(r.status); }],
    ['score', 'Score', function(r){ return -num(r.score, -1); }],
    ['like', 'Stars', function(r){ return -(r.interest || 0); }],
    ['due', 'Due', function(r){ return r.deadline || '9999'; }],
    ['follow', 'Follow up', function(r){ return r.follow_up || '9999'; }]];
  function tableView(s, holder, shown){
    var d = s.data, order = s.order && HEADS.filter(function(h){ return h[0] === s.order.key; })[0];
    if(order){
      shown = shown.slice().sort(function(a, b){
        var x = order[2](a, d), y = order[2](b, d);
        return (x < y ? -1 : x > y ? 1 : 0) * (s.order.back ? -1 : 1);
      });
    }
    var table = el('table', 'p-ti'), head = el('tr'), bodyRows = el('tbody');
    HEADS.forEach(function(h){
      var th = el('th', 'p-ti-' + h[0]), on = order === h;
      th.scope = 'col';
      if(on){ th.setAttribute('aria-sort', s.order.back ? 'descending' : 'ascending'); }
      P.button(th, h[1] + (on ? (s.order.back ? ' ↑' : ' ↓') : ''), 'quiet p-link', function(){
        /* once, the other way round, then back to the order picked above */
        s.order = !on ? { key: h[0] } : !s.order.back ? { key: h[0], back: true } : null;
        s.refill();
        var b = s.root.querySelector('.p-ti-' + h[0] + ' button');
        if(b){ b.focus({ preventScroll: true }); }
      });
      head.appendChild(th);
    });
    var last = el('th', 'p-ti-do');
    last.appendChild(el('span', 'p-sr', 'Actions'));
    head.appendChild(last);
    var thead = el('thead');
    thead.appendChild(head);
    table.appendChild(thead);
    table.appendChild(bodyRows);
    holder.appendChild(table);
    shown.forEach(function(r){
      var tr = el('tr', 'p-ti-row' + (s.openRow === r.id ? ' open' : '')), inside = null;
      tr.setAttribute('data-row', r.id);
      function cell(name, text, small, bad){
        var td = el('td', 'p-ti-' + name + (bad ? ' bad' : ''), text || '');
        if(small){ td.appendChild(el('small', '', small)); }
        tr.appendChild(td);
        return td;
      }
      var first = el('button', 'p-ti-head', r.company);
      first.type = 'button';
      first.setAttribute('aria-expanded', s.openRow === r.id ? 'true' : 'false');
      cell('company').appendChild(first);
      if(r.tier){ tr.firstChild.appendChild(el('small', '', r.tier + (r.on_todo ? ' · on your to-do list' : ''))); }
      cell('role', r.role, r.place);
      P.pill(cell('status'), r.status, kind(r.status));
      cell('score', typeof r.score === 'number' ? String(r.score) : '').title = r.score_why || '';
      cell('like', '★'.repeat(r.interest || 0)).setAttribute('aria-label', (r.interest || 0) + ' of 5 stars');
      var missed = r.deadline && d.today && r.deadline < d.today && (r.status === 'Not started' || r.status === 'Started');
      cell('due', r.deadline ? day(r.deadline) : '', missed ? 'passed' : !r.deadline && r.open === 'open' ? 'open, no date' : '', missed);
      cell('follow', r.follow_up ? day(r.follow_up) : '', r.due ? late(s, r) : '', r.due);
      var acts = cell('do');
      quick(s, r, acts, 'quiet p-link');
      bodyRows.appendChild(tr);
      function open(on){
        if(inside){ inside.remove(); inside = null; }
        tr.classList.toggle('open', on);
        first.setAttribute('aria-expanded', on ? 'true' : 'false');
        if(!on){ return; }
        inside = el('tr', 'p-ti-in');
        var td = el('td');
        td.colSpan = HEADS.length + 1;
        inside.appendChild(td);
        jobCard(s, td, r, 0, 0);
        tr.insertAdjacentElement('afterend', inside);
      }
      tr.addEventListener('click', function(e){
        if(e.target.closest('.p-btn') || String(window.getSelection())){ return; }
        var on = s.openRow !== r.id, was = on && s.openRow && s.root.querySelector('[data-row="' + s.openRow + '"] .p-ti-head');
        if(was){ was.click(); }   /* one at a time */
        s.openRow = on ? r.id : null; s.at = r.id;
        open(on);
      });
      if(s.openRow === r.id){ open(true); }
    });
  }
  function listView(s, holder, shown){
    if(roomy(s)){ tableView(s, holder, shown); return; }
    var list = P.rows(holder);
    shown.forEach(function(r){
      var sub = [r.role, r.place].filter(Boolean).join(' · ');
      var meta = [s.data.sort === 'best' && typeof r.score === 'number' ? 'Score ' + r.score : '', r.tier, '★'.repeat(r.interest || 0), r.applied ? 'Applied ' + day(r.applied) : dueText(r) || r.when, r.follow_up ? 'follow up ' + day(r.follow_up) : ''].filter(Boolean).join(' · ');
      var li = P.row(list, r.company, '', sub, meta);
      var top = li.querySelector('.p-row-top');
      P.pill(top, r.status, kind(r.status));
      if(r.due){ P.pill(top, late(s, r), 'bad'); }
      if(r.on_todo){ P.pill(top, 'To-do', 'ok'); }
      var a = el('div', 'p-actions');
      P.button(a, 'Open card', 'quiet', function(){ show(s, r.id); });
      quick(s, r, a, 'quiet');
      li.appendChild(a);
    });
  }

  function trackerCard(s){
    var d = s.data, c = P.card(s.root, 'Internships');
    c.classList.add('p-full');
    c.appendChild(el('p', 'p-note', s.view === 'list' && roomy(s) ? 'Click a row to open it, or a heading to sort by it.' :
      s.view === 'list' ? 'Every one, in the order below.' : 'Swipe or use the arrows. A portal opens in its own window beside the panel, or in a new tab.'));
    var sorts = el('div', 'p-chips p-job-sorts');
    sorts.setAttribute('aria-label', 'Sort');
    sorts.appendChild(el('span', 'p-label', 'Sort'));
    (d.sorts || []).forEach(function(how){
      var b = P.button(sorts, SORT_NAMES[how] || how, 'p-chip', function(btn){
        if(d.sort === how){ return; }
        P.press('internships_sort', { sort: how }, btn).then(function(r){ if(told(r)){ s.at = null; load(s); } }).catch(function(){});
      });
      b.setAttribute('aria-pressed', d.sort === how ? 'true' : 'false');
    });
    c.appendChild(sorts);
    c.appendChild(el('p', 'p-row-meta', d.sort === 'best' ? 'A score out of 100: how much you\'d like it counts 40, how soon it\'s due 35 (open with no date is medium), your odds 25 (Safety, then Target, then Reach). Applied and finished ones go last.' :
      d.sort === 'like' ? 'The ones you\'d like most first, then the soonest due.' :
      d.sort === 'tier' ? 'Target first, then Reach, then Safety.' :
      'Soonest due first, then the ones open with no date, then the rest. Applied and finished ones go last.'));
    /* where they all stand, each a filter; the two ways one ends count as one */
    var chips = el('div', 'p-chips p-job-status');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Status');
    ['All'].concat(d.statuses.filter(function(x){ return !over(x); }), 'Closed').forEach(function(name){
      var n = name === 'All' ? d.rows.length : d.rows.filter(function(r){ return name === 'Closed' ? over(r.status) : r.status === name; }).length;
      var b = P.button(chips, name + ' ' + n, 'p-chip', function(){ s.filter = name; s.at = null; draw(s); });
      b.setAttribute('aria-pressed', s.filter === name ? 'true' : 'false');
      b.disabled = !n && s.filter !== name;
    });
    c.appendChild(chips);
    var bar = el('div', 'p-job-bar');
    var search = el('input', 'p-input');
    search.type = 'search'; search.placeholder = 'Find a company, field or place'; search.value = s.find;
    search.setAttribute('aria-label', 'Find in the tracker');
    bar.appendChild(search);
    var tiers = el('select', 'p-input p-job-tiers');
    tiers.setAttribute('aria-label', 'Tier');
    ['All'].concat(d.tiers).forEach(function(name){
      var n = name === 'All' ? d.rows.length : d.rows.filter(function(r){ return (r.tier || 'Reach') === name; }).length;
      var o = el('option', '', name === 'All' ? 'Every tier' : name + ' (' + n + ')');
      o.value = name;
      tiers.appendChild(o);
    });
    tiers.value = s.tier;
    tiers.addEventListener('change', function(){ s.tier = tiers.value; s.at = null; fill(); });
    bar.appendChild(tiers);
    var views = el('div', 'p-job-views');
    [['cards', 'Cards'], ['list', 'List']].forEach(function(v){
      var b = P.button(views, v[1], 'p-chip', function(){ s.view = v[0]; try{ localStorage.setItem('internships-view', v[0]); }catch(e){} draw(s); });
      b.setAttribute('aria-pressed', s.view === v[0] ? 'true' : 'false');
    });
    bar.appendChild(views);
    c.appendChild(bar);
    var holder = el('div');
    c.appendChild(holder);
    function fill(){
      holder.textContent = '';
      var shown = shownRows(s);
      if(!shown.length){ holder.appendChild(el('p', 'p-empty', s.find.trim() ? 'No internship matches that.' : 'None with this status and tier.')); return; }
      if(s.view === 'list'){ listView(s, holder, shown); return; }
      var nav = el('div', 'p-deck-nav');
      var deck = el('div', 'p-deck');
      deck.tabIndex = 0;
      deck.setAttribute('aria-label', 'Internships, one card each. Swipe or use the arrow keys.');
      P.button(nav, '‹', 'quiet p-deck-arrow', function(){ step(-1); }).setAttribute('aria-label', 'Previous internship');
      var where = el('span', 'p-row-meta p-deck-where', '');
      nav.appendChild(where);
      P.button(nav, '›', 'quiet p-deck-arrow', function(){ step(1); }).setAttribute('aria-label', 'Next internship');
      holder.appendChild(nav);
      holder.appendChild(deck);
      shown.forEach(function(r, i){ jobCard(s, deck, r, i, shown.length); });
      function current(){
        var first = deck.firstChild, w = first ? first.getBoundingClientRect().width + 12 : 0;
        if(!w){ return 0; }
        return Math.max(0, Math.min(shown.length - 1, Math.round(deck.scrollLeft / w)));
      }
      function mark(){ var i = current(); where.textContent = shown[i].company + ' · ' + (i + 1) + ' of ' + shown.length; s.at = shown[i].id; }
      function go(i){ deck.scrollTo({ left: deck.children[i].offsetLeft - deck.firstChild.offsetLeft, behavior: 'smooth' }); }
      function step(by){ go(Math.max(0, Math.min(shown.length - 1, current() + by))); }
      deck.addEventListener('scroll', function(){ clearTimeout(deck.t); deck.t = setTimeout(mark, 80); });
      deck.addEventListener('keydown', function(e){
        if(e.target !== deck){ return; }
        if(e.key === 'ArrowRight'){ step(1); e.preventDefault(); }
        if(e.key === 'ArrowLeft'){ step(-1); e.preventDefault(); }
      });
      var start = Math.max(0, shown.map(function(r){ return r.id; }).indexOf(s.at));
      where.textContent = shown[start].company + ' · ' + (start + 1) + ' of ' + shown.length;
      if(start > 0){ setTimeout(function(){ deck.scrollLeft = deck.children[start].offsetLeft - deck.firstChild.offsetLeft; }, 0); }
    }
    s.refill = fill;
    search.addEventListener('input', function(){ s.find = search.value; s.at = null; fill(); });
    fill();
  }

  /* ---------- ready answers ---------- */
  function answerForm(s, li, x){
    var box = el('div', 'p-edit');
    box.appendChild(el('label', 'p-label', 'Question'));
    var q = el('input', 'p-input'); q.maxLength = 120; q.value = x.q; box.appendChild(q);
    box.appendChild(el('label', 'p-label', 'Your answer'));
    var t = el('textarea', 'p-input'); t.rows = 6; t.maxLength = 2000; t.value = x.a; box.appendChild(t);
    var a = el('div', 'p-actions');
    P.button(a, 'Save', 'main', function(b){
      var args = { q: q.value, a: t.value };
      if(x.id){ args.id = x.id; }
      P.press('internships_answer', args, b).then(function(r){ if(told(r, 'Saved.')){ s.editAnswer = null; load(s); } }).catch(function(){});
    });
    P.button(a, 'Cancel', 'quiet', function(){ s.editAnswer = null; draw(s); });
    box.appendChild(a);
    li.appendChild(box);
  }
  function answersCard(s, root){
    var c = P.card(root, 'Ready answers');
    c.appendChild(el('p', 'p-note', 'Answers to the questions most applications ask, drafted in your voice from your resume. Copy one into a form and change what fits. Every card also has its own "why this company" draft.'));
    var list = P.rows(c);
    (s.data.answers || []).forEach(function(x){
      var li = el('li', 'p-row');
      if(s.editAnswer === x.id){ answerForm(s, li, x); }
      else {
        /* folded: the question is enough to find it by */
        var fold = el('details', 'p-answer'), a = el('div', 'p-actions');
        fold.appendChild(el('summary', '', x.q));
        fold.appendChild(el('p', 'p-copy-text', x.a));
        P.button(a, 'Copy', '', function(){ copy(x.a, 'The answer'); });
        P.button(a, 'Edit', 'quiet', function(){ s.editAnswer = x.id; draw(s); });
        P.twice(a, 'Remove', 'Tap again to remove', 'quiet p-link p-danger-link', function(b){
          P.press('internships_answer', { id: x.id, remove: true }, b).then(function(r){ if(told(r, 'Removed.')){ load(s); } }).catch(function(){});
        });
        fold.appendChild(a);
        li.appendChild(fold);
      }
      list.appendChild(li);
    });
    if(s.editAnswer === 'new'){ var li = el('li', 'p-row'); answerForm(s, li, { id: '', q: '', a: '' }); list.appendChild(li); }
    else {
      var a = el('div', 'p-actions');
      P.button(a, 'Add an answer', '', function(){ s.editAnswer = 'new'; draw(s); });
      c.appendChild(a);
    }
  }

  /* ---------- materials ---------- */
  function materialsCard(s, root){
    var m = s.data.materials || {}, c = P.card(root, 'Your materials');
    if(!m.on){ c.appendChild(el('p', 'p-empty', 'Files is not on, so nothing can be kept yet.')); return; }
    c.appendChild(el('p', 'p-note', m.picked ? 'The ones you picked from Files. They show on every internship card.' :
      'Anything in Files named like a resume, CV, cover letter or transcript show on every card. You can pick others. Add it under Ideas & files first.'));
    var list = P.rows(c);
    if(!m.files.length){ list.appendChild(el('li', 'p-empty', 'None yet.')); }
    m.files.forEach(function(f){
      var li = P.row(list, f.name, f.size_text, '', 'Added ' + day(f.added));
      var a = el('div', 'p-actions');
      P.button(a, 'Download', 'quiet', function(b){ download(f, b); });
      li.appendChild(a);
    });
    if(!m.all.length){ return; }
    if(!s.pickFiles){
      var a = el('div', 'p-actions');
      P.button(a, 'Choose files', 'quiet', function(){ s.pickFiles = true; draw(s); });
      c.appendChild(a);
      return;
    }
    var box = el('div', 'p-edit'), boxes = [];
    var mine = m.files.map(function(f){ return f.id; });
    m.all.forEach(function(f){
      var lab = el('label', 'p-label'), cb = el('input');
      cb.type = 'checkbox'; cb.checked = mine.indexOf(f.id) >= 0; cb.value = f.id;
      lab.appendChild(cb); lab.appendChild(document.createTextNode(' ' + f.name));
      box.appendChild(lab); boxes.push(cb);
    });
    var a2 = el('div', 'p-actions');
    P.button(a2, 'Save', 'main', function(b){
      var ids = boxes.filter(function(x){ return x.checked; }).map(function(x){ return x.value; });
      P.press('internships_materials', { ids: ids }, b).then(function(r){ if(told(r, 'Saved.')){ s.pickFiles = false; load(s); } }).catch(function(){});
    });
    P.button(a2, 'Cancel', 'quiet', function(){ s.pickFiles = false; draw(s); });
    box.appendChild(a2);
    c.appendChild(box);
  }

  /* ---------- the daily picks ---------- */
  function picksCard(s, root){
    var d = s.data, c = P.card(root, 'Daily picks');
    var hours = d.pick_hours, t = function(h, m){ return (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM'); };
    c.appendChild(el('p', 'p-note', d.break_on ?
      'On break weekdays, one internship is texted to you between ' + t(hours[0], hours[1]) + ' and ' + t(hours[2], hours[3]) +
      ', from your Handshake round-ups first and then from your targets and reaches you haven\'t started.' :
      'The daily pick only runs over a break. Applications still count here all year.'));
    if(!d.picks.length){ c.appendChild(el('p', 'p-empty', 'No picks yet.')); return; }
    var list = P.rows(c);
    d.picks.slice(0, 8).forEach(function(p){
      var bits = [p.pay, p.place].filter(Boolean).join(' · ');
      var li = P.row(list, (p.role ? p.role + ' at ' : '') + p.company, day(p.day), bits,
        (p.source === 'tracker' ? 'From your tracker' : 'From Handshake') + (p.sent ? '' : ' · not texted'));
      if(p.answer === 'applied'){ P.pill(li.querySelector('.p-row-top'), 'Applied', 'ok'); }
      else {
        var a = el('div', 'p-actions');
        P.button(a, 'I applied', 'quiet', function(b){ change(s, 'internships_pick_applied', { id: p.id }, b, 'Counted.'); });
        li.appendChild(a);
      }
    });
  }

  function addCard(s, root){
    var c = P.card(root, 'Add an internship'), box = el('div', 'p-add-box'), inputs = {};
    [['company', 'Company', 60], ['role', 'Role or program', 90], ['link', 'Portal link (https)', 300], ['notes', 'Notes', 600]].forEach(function(f){
      box.appendChild(el('label', 'p-label', f[1]));
      var i = el('input', 'p-input');
      i.type = f[0] === 'link' ? 'url' : 'text'; i.maxLength = f[2];
      box.appendChild(i);
      inputs[f[0]] = i;
    });
    [['tier', 'Tier', s.data.tiers], ['status', 'Status', s.data.statuses]].forEach(function(f){
      box.appendChild(el('label', 'p-label', f[1]));
      var sel = el('select', 'p-input');
      f[2].forEach(function(o){ var op = el('option', '', o); op.value = o; sel.appendChild(op); });
      if(f[0] === 'tier'){ sel.value = 'Reach'; }
      box.appendChild(sel);
      inputs[f[0]] = sel;
    });
    var a = el('div', 'p-actions');
    P.button(a, 'Add', 'main', function(b){
      var args = {};
      Object.keys(inputs).forEach(function(k){ args[k] = inputs[k].value; });
      if(!args.company.trim()){ P.say('Type the company first.', true); return; }
      change(s, 'internships_add', args, b, 'Added ' + args.company.trim() + '.');
    });
    box.appendChild(a);
    c.appendChild(box);
    var mail = s.data.mail || {};
    c.appendChild(el('p', 'p-row-meta', 'You can also text the Assistant "applied to …". ' +
      (mail.problem ? 'Your email could not be read last time.' :
       mail.checked ? 'Applications from hiring-site emails count by themselves (last looked ' + P.when(mail.checked) + ')' +
       (mail.skipped ? ', ' + mail.skipped + ' email' + (mail.skipped === 1 ? '' : 's') + ' left out because the sender could not be checked' : '') + '.' :
       'Applications from hiring-site emails will count by themselves.')));
  }

  function draw(s){
    s.root.textContent = '';
    if(!s.data.on){ s.root.appendChild(el('p', 'p-empty', 'Internships are switched off on the bot.')); return; }
    if(!s.data.tiers){ s.root.appendChild(el('p', 'p-empty', 'The bot hasn\'t been updated for tiers yet.')); return; }
    if(s.review){ reviewPage(s); return; }
    var y = window.pageYOffset, top = P.columns(s.root, 3);
    window.Apply.queue(top[0], machine(s), s.apply);
    countCard(s, top[1]);
    todoCard(s, top[2]);
    trackerCard(s);
    var rest = P.columns(s.root, 3);
    answersCard(s, rest[0]);
    materialsCard(s, rest[1]);
    picksCard(s, rest[1]);
    addCard(s, rest[2]);
    if(y){ window.scrollTo(0, y); }   /* emptying the page moved it to the top */
  }

  /* Cards or List: what he picked last on this device; before that the table where it fits */
  function savedView(root){
    var v = '';
    try{ v = localStorage.getItem('internships-view') || ''; }catch(e){}
    return v === 'cards' || v === 'list' ? v : root.clientWidth >= 760 ? 'list' : 'cards';
  }
  var wanted = null;
  /* one internship from anywhere else in the panel (the search box) */
  window.PanelInternships = { open: function(id){
    if(st && alive(st) && st.data && !st.review){ show(st, id); return; }
    wanted = id;
    P.go('internships');
  } };
  P.section({ id: 'internships', render: function(root){
    var s = { root: root, data: null, filter: 'All', tier: 'All', find: '', open: null, view: savedView(root), at: null, openRow: null, order: null, want: wanted,
              editAnswer: null, pickFiles: false, apply: null, review: null };
    st = s; wanted = null;
    root.appendChild(el('p', 'p-empty', 'Loading…'));
    load(s);
  }});
})();
