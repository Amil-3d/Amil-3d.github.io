/* Internships (the "internships" section, under Productivity): Amil's whole summer 2027 internship tracker.
   Every company or program he is looking at, with its odds, role, place, when to apply, status, dates, contact and
   notes, the count toward his goal of 50, the follow-ups that have come due, and the daily picks the Assistant
   texts him over a break. It was copied once from his Google Sheet tracker; from now on it lives here.
   Like the rest of the panel it holds no data: everything is read from the bot (/panel/internships), every change
   is a press of an internships button, so it lands in the log, and every name and note is put on the page as text. */
(function(){
  var P = window.Panel, el = P.el;
  var EDITABLE = [['company', 'Company', 60], ['role', 'Role or program', 90], ['field', 'Field', 60],
                  ['place', 'Location', 60], ['freshman', 'Freshman friendly?', 80], ['when', 'When to apply', 60],
                  ['where', 'Where to apply', 30], ['contact', 'Contact or referral', 120]];
  var st = null;

  function alive(mine){ return st === mine && document.body.contains(mine.root); }
  function told(r, good){
    if(r.status !== 200){ return false; }
    if(r.body.ok === false){ P.say(r.body.why || 'That did not work.', true); return false; }
    if(good){ P.say(good); }
    return true;
  }
  function day(text){ return text ? P.when(text) : ''; }
  function kind(status){
    return status === 'Offer' ? 'ok' : status === 'Not moving forward' || status === 'Withdrawn' ? 'bad' : '';
  }

  /* ---------- reading ---------- */
  function load(s){
    return P.ask('/panel/internships').then(function(r){
      if(!alive(s)){ return; }
      if(r.status !== 200){ P.say('Internships could not be read just now.', true); return; }
      s.data = r.body;
      draw(s);
    }).catch(function(e){ if(e.message !== 'signed out' && alive(s)){ P.say('The bot did not answer. Try again in a minute.', true); } });
  }
  function change(s, name, args, btn, good){
    return P.press(name, args, btn).then(function(r){
      if(told(r, good)){ s.open = name === 'internships_add' ? r.body.id : name === 'internships_pick_applied' ? s.open : null; return load(s); }
    }).catch(function(){});
  }

  /* ---------- the count ---------- */
  function countCard(s){
    var d = s.data, c = P.card(s.root, 'Applications');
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
        var li = P.row(list, r.company, 'follow up ' + day(r.follow_up), r.role || '', 'Applied ' + day(r.applied) + (r.contact ? ' · ' + r.contact : ''));
        var a = el('div', 'p-actions');
        P.button(a, 'Open', 'quiet', function(){ s.open = r.id; s.filter = 'All'; draw(s); });
        li.appendChild(a);
      });
    } else if(d.next_follow_up){
      c.appendChild(el('p', 'p-row-meta', 'Next follow-up: ' + d.next_follow_up.company + ' on ' + day(d.next_follow_up.day)));
    }
  }

  /* ---------- the daily picks ---------- */
  function picksCard(s){
    var d = s.data, c = P.card(s.root, 'Daily picks');
    var hours = d.pick_hours, t = function(h, m){ return (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM'); };
    c.appendChild(el('p', 'p-note', d.break_on ?
      'On break weekdays, one internship is texted to you between ' + t(hours[0], hours[1]) + ' and ' + t(hours[2], hours[3]) +
      ', from your Handshake round-ups first and then from the rows below you haven\'t started.' :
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

  /* ---------- the tracker ---------- */
  function editBox(s, r, li){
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
      options.forEach(function(o){ var op = el('option', '', o); op.value = o; sel.appendChild(op); });
      if(options.indexOf(r[name]) < 0 && r[name]){ var op = el('option', '', r[name]); op.value = r[name]; sel.appendChild(op); }
      sel.value = r[name] || options[0];
      box.appendChild(sel);
      inputs[name] = sel;
    }
    choose('status', 'Status', s.data.statuses);
    field('applied', 'Date applied', 10, 'date');
    field('follow_up', 'Follow-up date', 10, 'date');
    choose('odds', 'Odds', [''].concat(s.data.odds));
    EDITABLE.forEach(function(f){ field(f[0], f[1], f[2]); });
    field('link', 'Link (https)', 300, 'url');
    box.appendChild(el('label', 'p-label', 'Notes'));
    var notes = el('textarea', 'p-input');
    notes.rows = 3; notes.maxLength = 600; notes.value = r.notes || '';
    box.appendChild(notes);
    inputs.notes = notes;
    var check = el('label', 'p-label'), cb = el('input');
    cb.type = 'checkbox'; cb.checked = !!r.interviewed;
    check.appendChild(cb); check.appendChild(document.createTextNode(' Had an interview'));
    box.appendChild(check);
    var a = el('div', 'p-actions');
    P.button(a, 'Save', 'main', function(b){
      var args = { id: r.id, interviewed: cb.checked };
      Object.keys(inputs).forEach(function(k){ args[k] = inputs[k].value; });
      change(s, 'internships_edit', args, b, 'Saved.');
    });
    P.button(a, 'Close', 'quiet', function(){ s.open = null; draw(s); });
    P.twice(a, 'Remove', 'Tap again to remove', 'quiet p-link p-danger-link', function(b){
      change(s, 'internships_remove', { id: r.id }, b, 'Removed ' + r.company + '.');
    });
    box.appendChild(a);
    li.appendChild(box);
  }

  function trackerCard(s){
    var d = s.data, c = P.card(s.root, 'Tracker');
    var chips = el('div', 'p-chips');
    ['All'].concat(d.statuses).forEach(function(name){
      var n = name === 'All' ? d.rows.length : d.rows.filter(function(r){ return r.status === name; }).length;
      if(!n && name !== 'All'){ return; }
      var b = P.button(chips, name + ' ' + n, 'p-seg-btn', function(){ s.filter = name; draw(s); });
      b.setAttribute('aria-pressed', s.filter === name ? 'true' : 'false');
    });
    c.appendChild(chips);
    var search = el('input', 'p-input');
    search.type = 'search'; search.placeholder = 'Find a company, field or place'; search.value = s.find;
    search.setAttribute('aria-label', 'Find in the tracker');
    c.appendChild(search);
    var list = P.rows(c);
    function fill(){
      list.textContent = '';
      var q = s.find.trim().toLowerCase();
      var shown = d.rows.filter(function(r){
        if(s.filter !== 'All' && r.status !== s.filter){ return false; }
        return !q || [r.company, r.role, r.field, r.place, r.notes].join(' ').toLowerCase().indexOf(q) >= 0;
      });
      if(!shown.length){ list.appendChild(el('li', 'p-empty', 'Nothing here.')); return; }
      shown.forEach(function(r){
        var sub = [r.role, r.place, r.odds].filter(Boolean).join(' · ');
        var meta = [r.applied ? 'Applied ' + day(r.applied) : r.when, r.follow_up ? 'follow up ' + day(r.follow_up) : '',
                    r.contact].filter(Boolean).join(' · ');
        var li = P.row(list, r.company, '', sub, meta);
        var top = li.querySelector('.p-row-top');
        P.pill(top, r.status, kind(r.status));
        if(r.due){ P.pill(top, 'Follow-up due', 'bad'); }
        if(r.notes && s.open !== r.id){ li.appendChild(el('div', 'p-row-sub', r.notes)); }
        var a = el('div', 'p-actions');
        if(s.open !== r.id){ P.button(a, 'Edit', 'quiet', function(){ s.open = r.id; draw(s); }); }
        if(r.link){
          var link = el('a', 'p-btn quiet', (r.where || 'Open') + ' ↗');
          link.href = r.link; link.target = '_blank'; link.rel = 'noopener noreferrer';
          a.appendChild(link);
        }
        li.appendChild(a);
        if(s.open === r.id){ editBox(s, r, li); }
      });
    }
    search.addEventListener('input', function(){ s.find = search.value; fill(); });
    fill();
  }

  function addCard(s){
    var c = P.card(s.root, 'Add an internship'), box = el('div', 'p-add-box'), inputs = {};
    [['company', 'Company', 60], ['role', 'Role or program', 90], ['notes', 'Notes', 600]].forEach(function(f){
      box.appendChild(el('label', 'p-label', f[1]));
      var i = el('input', 'p-input');
      i.type = 'text'; i.maxLength = f[2];
      box.appendChild(i);
      inputs[f[0]] = i;
    });
    box.appendChild(el('label', 'p-label', 'Status'));
    var sel = el('select', 'p-input');
    s.data.statuses.forEach(function(o){ var op = el('option', '', o); op.value = o; sel.appendChild(op); });
    box.appendChild(sel);
    var a = el('div', 'p-actions');
    P.button(a, 'Add', 'main', function(b){
      var args = { status: sel.value };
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
    countCard(s);
    trackerCard(s);
    picksCard(s);
    addCard(s);
  }

  P.section({ id: 'internships', render: function(root){
    var s = { root: root, data: null, filter: 'All', find: '', open: null };
    st = s;
    root.appendChild(el('p', 'p-empty', 'Loading…'));
    load(s);
  }});
})();
