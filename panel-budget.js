/* The Budget section: the money you started the month with against what is left, the month by category with
   every purchase under it, and your budget, which you can change here.
   The budget is the same one the Assistant reads when you text "food 300": every change here is a press of a
   budget button, so the bot saves it to the same file and it lands in the log.
   Like the rest of the panel it holds no data: the month is read from the bot (/panel/budget) after the login,
   and every amount, store and category is put on the page as text, never as HTML. */
(function(){
  var P = window.Panel, el = P.el;
  var SVG = 'http://www.w3.org/2000/svg';
  var st = null;

  function alive(mine){ return st === mine && document.body.contains(mine.root); }
  function money(cents, whole){
    if(cents == null){ return '?'; }
    var n = Math.abs(cents) / 100;
    var text = '$' + n.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
    return (cents < 0 ? '−' : '') + text;
  }
  function told(r, good){
    if(r.status !== 200){ return false; }
    if(r.body.ok === false){ P.say(r.body.why || 'That did not work.', true); return false; }
    P.say(good || r.body.said || 'Saved.');
    return true;
  }
  function dayText(iso){ return P.when(iso).replace(/,.*$/, ''); }
  function dollarsOf(input){
    var v = String(input.value).replace(/[$,\s]/g, '');
    if(!/^\d{1,6}(\.\d{0,2})?$/.test(v)){ return null; }
    return Math.round(parseFloat(v));
  }
  function moneyInput(value){
    var i = el('input', 'p-input p-budget-dollars');
    i.type = 'text';
    i.inputMode = 'decimal';
    i.maxLength = 9;
    i.placeholder = '$';
    i.setAttribute('aria-label', 'Dollars a month');
    if(value != null){ i.value = String(Math.round(value / 100)); }
    return i;
  }
  function meter(parent, part, whole){
    var m = el('progress', 'p-meter' + (whole > 0 && part >= whole ? ' full' : ''));
    m.max = Math.max(whole, 1);
    m.value = Math.min(part, Math.max(whole, 1));
    parent.appendChild(m);
    return m;
  }

  /* ---------- reading ---------- */
  function load(s, month){
    return P.ask('/panel/budget' + (month ? '?month=' + encodeURIComponent(month) : '')).then(function(r){
      if(!alive(s)){ return; }
      if(r.status !== 200){ P.say('Your budget could not be read just now.', true); return; }
      s.data = r.body;
      draw(s);
    }).catch(function(e){ if(e.message !== 'signed out' && alive(s)){ P.say('The bot did not answer. Try again in a minute.', true); } });
  }
  function again(s){ return load(s, s.data && s.data.month); }

  /* ---------- the top: started with, left, the month picker ---------- */
  function topCard(s){
    var d = s.data, c = P.card(s.root, d.label);
    c.classList.add('p-budget-top');
    if(d.months.length > 1){
      var pick = el('select', 'p-input p-budget-month');
      pick.setAttribute('aria-label', 'Month');
      d.months.forEach(function(m){
        var o = el('option', '', new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' }));
        o.value = m;
        if(m === d.month){ o.selected = true; }
        pick.appendChild(o);
      });
      pick.addEventListener('change', function(){ load(s, pick.value); });
      c.appendChild(pick);
    }
    var nums = el('div', 'p-budget-nums');
    function num(label, value, kind){
      var box = el('div', 'p-budget-num' + (kind ? ' ' + kind : ''));
      box.appendChild(el('span', 'p-row-meta', label));
      box.appendChild(el('strong', '', value));
      nums.appendChild(box);
    }
    num('Started with', d.start ? money(d.start.cents) : 'not known');
    num(d.this_month ? 'Left now' : 'Ended with', d.now ? money(d.now.cents) : 'not known', d.now && d.now.cents < 0 ? 'bad' : '');
    num('Spent', money(d.spent));
    c.appendChild(nums);
    var bits = [d.count + (d.count === 1 ? ' purchase' : ' purchases')];
    if(d['in']){ bits.push(money(d['in']) + ' came in'); }
    if(d.saved){ bits.push(money(d.saved) + ' to Robinhood (savings, not spending)'); }
    c.appendChild(el('p', 'p-note', bits.join(' · ') + '.'));
    if(d.orders){
      c.appendChild(el('p', 'p-note', 'Orders placed but not charged yet: ' + money(d.orders) + '. Left minus those is about ' +
        money(d.estimate) + ' (an estimate).'));
    }
    if(d.now){ c.appendChild(el('p', 'p-row-meta', (d.this_month ? 'Left now is ' : 'Ended with is ') + d.now.words + '. Started with is ' + d.start.words + '.')); }
    else { c.appendChild(el('p', 'p-row-meta', 'PNC has not given a balance yet, so only the spending is shown. Once a balance alert or Plaid gives one, the line fills in.')); }
  }

  /* ---------- the chart ---------- */
  function node(tag, attrs, cls){
    var n = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function(k){ n.setAttribute(k, attrs[k]); });
    if(cls){ n.setAttribute('class', cls); }
    return n;
  }
  function chartCard(s){
    var d = s.data, c = P.card(s.root, d.start ? 'Balance this month' : 'Spending this month');
    var W = 640, H = 240, L = 58, R = 12, T = 14, B = 26;
    var days = d.days, n = d.days_in, shown = days.filter(function(x){ return x.d <= d.today; });
    /* the line: the balance at the end of each day, or without one, what has gone out so far */
    var run = 0, pts = shown.map(function(x){
      run += x.out;
      return { d: x.d, v: d.start ? x.bal : run, out: x.out, inn: x['in'] };
    });
    var pace = null;   /* where the monthly budget says you should be by each day */
    if(d.total){
      pace = d.start ? [[0, d.start.cents], [n, d.start.cents - d.total]] : [[0, 0], [n, d.total]];
    }
    var vals = pts.map(function(p){ return p.v; }).concat(d.start ? [d.start.cents] : [0]);
    if(pace){ vals = vals.concat([pace[1][1]]); }
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if(!d.start){ lo = 0; }
    if(hi - lo < 1000){ hi += 500; lo -= d.start ? 500 : 0; }
    var pad = (hi - lo) * 0.08; hi += pad; if(d.start){ lo -= pad; }
    var x = function(day){ return L + (W - L - R) * day / n; };
    var y = function(v){ return T + (H - T - B) * (1 - (v - lo) / (hi - lo)); };

    var svg = node('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label':
      d.start ? 'Balance from ' + money(d.start.cents) + ' at the start of the month to ' + money(d.now.cents)
              : 'Spending so far: ' + money(d.spent) }, 'p-budget-chart');
    for(var g = 0; g <= 4; g++){
      var gv = lo + (hi - lo) * g / 4;
      svg.appendChild(node('line', { x1: L, x2: W - R, y1: y(gv), y2: y(gv) }, 'p-chart-grid'));
      var t = node('text', { x: L - 8, y: y(gv) + 4, 'text-anchor': 'end' }, 'p-chart-label');
      t.textContent = money(Math.round(gv / 100) * 100, true);
      svg.appendChild(t);
    }
    if(lo < 0 && hi > 0){ svg.appendChild(node('line', { x1: L, x2: W - R, y1: y(0), y2: y(0) }, 'p-chart-zero')); }
    [1, 8, 15, 22, n].forEach(function(day){
      var t = node('text', { x: x(day), y: H - 8, 'text-anchor': 'middle' }, 'p-chart-label');
      t.textContent = day;
      svg.appendChild(t);
    });
    if(pace){
      svg.appendChild(node('line', { x1: x(pace[0][0]), y1: y(pace[0][1]), x2: x(pace[1][0]), y2: y(pace[1][1]) }, 'p-chart-pace'));
    }
    var path = 'M' + x(0) + ' ' + y(d.start ? d.start.cents : 0);
    pts.forEach(function(p){ path += ' L' + x(p.d) + ' ' + y(p.v); });
    if(pts.length){
      var area = path + ' L' + x(pts[pts.length - 1].d) + ' ' + (H - B) + ' L' + x(0) + ' ' + (H - B) + ' Z';
      svg.appendChild(node('path', { d: area }, 'p-chart-area'));
      svg.appendChild(node('path', { d: path }, 'p-chart-line'));
      var last = pts[pts.length - 1];
      svg.appendChild(node('circle', { cx: x(last.d), cy: y(last.v), r: 4 }, 'p-chart-dot'));
    }
    var mark = node('line', { x1: 0, x2: 0, y1: T, y2: H - B }, 'p-chart-mark');
    mark.style.display = 'none';
    svg.appendChild(mark);
    var wrap = el('div', 'p-budget-chart-wrap');
    wrap.appendChild(svg);
    c.appendChild(wrap);

    var read = el('p', 'p-row-meta p-budget-read', 'Tap or point at a day.');
    read.setAttribute('aria-live', 'polite');
    c.appendChild(read);
    function at(ev){
      var box = svg.getBoundingClientRect();
      var px = (ev.clientX - box.left) / box.width * W;
      var day = Math.max(1, Math.min(d.today, Math.round((px - L) / (W - L - R) * n)));
      var p = pts.filter(function(q){ return q.d === day; })[0];
      if(!p){ return; }
      mark.setAttribute('x1', x(day));
      mark.setAttribute('x2', x(day));
      mark.style.display = '';
      var date = d.month + '-' + (day < 10 ? '0' : '') + day;
      read.textContent = dayText(date) + ': ' + (d.start ? 'balance ' + money(p.v) + ', ' : 'spent so far ' + money(p.v) + ', ') +
        money(p.out) + ' out' + (p.inn ? ', ' + money(p.inn) + ' in' : '') + ' that day.';
    }
    svg.addEventListener('pointermove', at);
    svg.addEventListener('pointerdown', at);

    var key = el('div', 'p-budget-key');
    key.appendChild(el('span', 'p-key-line', d.start ? 'Your balance' : 'Spent so far'));
    if(pace){ key.appendChild(el('span', 'p-key-pace', d.start ? 'On budget: start minus ' + money(d.total, true) + ' over the month' : 'Your ' + money(d.total, true) + ' budget, spread over the month')); }
    c.appendChild(key);
  }

  /* ---------- the monthly total ---------- */
  function totalCard(s){
    var d = s.data, c = P.card(s.root, 'Monthly budget');
    if(d.total){
      var left = d.total - d.spent;
      c.appendChild(el('p', 'p-big', money(d.spent) + ' of ' + money(d.total, true)));
      meter(c, d.spent, d.total);
      c.appendChild(el('p', 'p-row-meta', left >= 0 ? money(left) + ' left in the budget' + (d.this_month ? ', ' + (d.days_in - d.today + 1) + ' days to go.' : '.') : money(-left) + ' over.'));
    } else {
      c.appendChild(el('p', 'p-note', 'No monthly total yet. Set one and the Assistant texts you at 50%, 80% and 100%.'));
    }
    var a = el('div', 'p-actions');
    P.button(a, d.total ? 'Change' : 'Set a monthly total', d.total ? 'quiet p-link' : 'main', function(){
      a.hidden = true;
      var box = el('div', 'p-edit p-budget-form');
      var i = moneyInput(d.total);
      box.appendChild(el('label', 'p-label', 'Dollars a month'));
      box.appendChild(i);
      var ba = el('div', 'p-actions');
      P.button(ba, 'Save', 'main', function(b){
        var v = dollarsOf(i);
        if(v == null){ P.say('Type a dollar amount, like 1200.', true); return; }
        P.press('budget_total', { dollars: v }, b).then(function(r){ if(told(r)){ again(s); } }).catch(function(){});
      });
      if(d.total){
        P.button(ba, 'Remove the total', 'quiet p-link p-danger-link', function(b){
          P.press('budget_total', { dollars: 0 }, b).then(function(r){ if(told(r)){ again(s); } }).catch(function(){});
        });
      }
      P.button(ba, 'Cancel', 'quiet', function(){ box.remove(); a.hidden = false; });
      box.appendChild(ba);
      c.appendChild(box);
      i.focus();
    });
    c.appendChild(a);
  }

  /* ---------- categories ---------- */
  function editLimit(s, li, cat, a){
    a.hidden = true;
    var box = el('div', 'p-edit p-budget-form');
    box.appendChild(el('label', 'p-label', cat.name + ', dollars a month'));
    var i = moneyInput(cat.limit);
    box.appendChild(i);
    var ba = el('div', 'p-actions');
    P.button(ba, 'Save', 'main', function(b){
      var v = dollarsOf(i);
      if(v == null || v < 1){ P.say('Type a dollar amount, like 300.', true); return; }
      P.press('budget_category', { name: cat.name, dollars: v }, b).then(function(r){ if(told(r)){ again(s); } }).catch(function(){});
    });
    P.button(ba, 'Cancel', 'quiet', function(){ box.remove(); a.hidden = false; });
    box.appendChild(ba);
    li.appendChild(box);
    i.focus();
  }
  function catRow(s, list, cat){
    var side = cat.limit != null ? money(cat.spent) + ' of ' + money(cat.limit, true) : money(cat.spent);
    var li = P.row(list, cat.name, side);
    li.classList.add('p-budget-cat');
    if(cat.limit != null){
      meter(li, cat.spent, cat.limit);
      var left = cat.limit - cat.spent;
      li.appendChild(el('div', 'p-row-meta', (cat.count === 1 ? '1 purchase' : cat.count + ' purchases') + ' · ' +
        (left >= 0 ? money(left) + ' left' : money(-left) + ' over')));
    } else {
      li.appendChild(el('div', 'p-row-meta', (cat.count === 1 ? '1 purchase' : cat.count + ' purchases') + ' · no budget'));
    }
    var a = el('div', 'p-actions');
    if(cat.items.length){
      var open = !!s.open[cat.name], items = null;
      var show = P.button(a, open ? 'Hide purchases' : 'Show purchases', 'quiet p-link', function(){
        s.open[cat.name] = !s.open[cat.name];
        items.hidden = !s.open[cat.name];
        show.textContent = s.open[cat.name] ? 'Hide purchases' : 'Show purchases';
      });
      show.setAttribute('aria-expanded', open ? 'true' : 'false');
      items = el('ul', 'p-rows p-budget-items');
      items.hidden = !open;
      cat.items.forEach(function(it){
        P.row(items, it.desc, money(it.cents), '', dayText(it.day) + (it.pending ? ' · pending' : ''));
      });
      if(cat.count > cat.items.length){ items.appendChild(el('li', 'p-row-meta', (cat.count - cat.items.length) + ' older ones not shown.')); }
      show.addEventListener('click', function(){ show.setAttribute('aria-expanded', s.open[cat.name] ? 'true' : 'false'); });
    }
    P.button(a, cat.limit != null ? 'Change budget' : 'Set a budget', 'quiet p-link', function(){ editLimit(s, li, cat, a); });
    if(cat.limit != null){
      P.twice(a, 'Remove budget', 'Tap again to remove', 'quiet p-link p-danger-link', function(b){
        P.press('budget_category', { name: cat.name, dollars: 0 }, b).then(function(r){ if(told(r)){ again(s); } }).catch(function(){});
      });
    }
    li.appendChild(a);
    if(items){ li.appendChild(items); }
  }
  function namesList(s){
    var dl = el('datalist');
    dl.id = 'p-budget-names';
    var have = {};
    s.data.categories.forEach(function(c){ have[c.name] = 1; });
    s.data.names.concat(Object.keys(have)).forEach(function(n){
      if(have['_' + n]){ return; }
      have['_' + n] = 1;
      var o = el('option');
      o.value = n;
      dl.appendChild(o);
    });
    return dl;
  }
  function catsCard(s){
    var d = s.data, c = P.card(s.root, 'By category');
    c.appendChild(namesList(s));
    if(!d.categories.length){ c.appendChild(el('p', 'p-empty', 'Nothing spent yet this month.')); }
    else {
      var list = P.rows(c);
      d.categories.forEach(function(cat){ catRow(s, list, cat); });
    }
    var limits = d.categories.filter(function(x){ return x.limit != null; }).length;
    if(limits >= d.most_categories){
      c.appendChild(el('p', 'p-row-meta', 'You have ' + d.most_categories + ' category budgets, the most there can be. Remove one to add another.'));
      return;
    }
    var box = el('div', 'p-edit p-add-box p-budget-form');
    box.appendChild(el('label', 'p-label', 'Add a category budget'));
    var row = el('div', 'p-add');
    var name = el('input', 'p-input');
    name.type = 'text';
    name.maxLength = 24;
    name.placeholder = 'food, gas, fun…';
    name.setAttribute('list', 'p-budget-names');
    name.setAttribute('aria-label', 'Category name');
    var i = moneyInput(null);
    row.appendChild(name);
    row.appendChild(i);
    box.appendChild(row);
    var a = el('div', 'p-actions');
    P.button(a, 'Add', 'main', function(b){
      var v = dollarsOf(i), n = name.value.trim().toLowerCase();
      if(!n){ P.say('Name the category first.', true); return; }
      if(v == null || v < 1){ P.say('Type a dollar amount, like 300.', true); return; }
      P.press('budget_category', { name: n, dollars: v }, b).then(function(r){ if(told(r)){ again(s); } }).catch(function(){});
    });
    box.appendChild(a);
    box.appendChild(el('p', 'p-row-meta', 'Use one of the names above to budget what is already sorted there, or a new name and put stores under it below.'));
    c.appendChild(box);
  }

  /* ---------- stores under a category ---------- */
  function wordsCard(s){
    var d = s.data, c = P.card(s.root, 'Stores you sorted');
    c.appendChild(el('p', 'p-note', 'A store or word here always goes in its category, before the Assistant\'s own guesses. ' +
      'Texting "put Sheetz under gas" does the same.'));
    if(d.words.length){
      var list = P.rows(c);
      d.words.forEach(function(w){
        var li = P.row(list, w.word, w.name);
        li.classList.add('p-row-with-btn');
        var a = el('div', 'p-actions');
        P.twice(a, 'Remove', 'Tap again to remove', 'quiet p-link p-danger-link', function(b){
          P.press('budget_unword', { word: w.word }, b).then(function(r){ if(told(r)){ again(s); } }).catch(function(){});
        });
        li.appendChild(a);
      });
    }
    var box = el('div', 'p-edit p-add-box p-budget-form');
    var row = el('div', 'p-add');
    var word = el('input', 'p-input');
    word.type = 'text';
    word.maxLength = 30;
    word.placeholder = 'Store, like sheetz';
    word.setAttribute('aria-label', 'Store or word');
    var name = el('input', 'p-input');
    name.type = 'text';
    name.maxLength = 24;
    name.placeholder = 'Category';
    name.setAttribute('list', 'p-budget-names');
    name.setAttribute('aria-label', 'Category');
    row.appendChild(word);
    row.appendChild(name);
    box.appendChild(row);
    var a = el('div', 'p-actions');
    P.button(a, 'Put it there', 'main', function(b){
      P.press('budget_word', { word: word.value.trim(), name: name.value.trim().toLowerCase() }, b).then(function(r){ if(told(r)){ again(s); } }).catch(function(){});
    });
    box.appendChild(a);
    c.appendChild(box);
    c.appendChild(el('p', 'p-row-meta', d.source + '.' + (d.history_through ? ' Up to ' + dayText(d.history_through) + ' it is your saved PNC history.' : '')));
  }

  function draw(s){
    s.root.textContent = '';
    s.root.classList.add('p-two');   /* two columns on a desk: the month and the chart, the budget and the categories */
    if(!s.data.on){
      var off = P.card(s.root, 'Budget');
      off.appendChild(el('p', 'p-empty', 'The budget needs the data repo. Connect it under System first.'));
      return;
    }
    topCard(s);
    chartCard(s);
    totalCard(s);
    catsCard(s);
    wordsCard(s);
  }

  Panel.section({ id: 'budget', render: function(root){
    st = { root: root, data: null, open: {} };
    root.appendChild(el('p', 'p-empty', 'Loading…'));
    load(st, '');
  }});
})();
