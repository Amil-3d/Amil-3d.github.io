/* The Local AI lab (Amil, Dec 18): what the home machines are doing, on which machine, and why.
   Three views, all read only, all from the bot after the login (the site never reaches a machine):
     Now      /panel/lab/now      every thread's current step, downloads and copies, builds, services, memory against
                                  each cap, the bot's own jobs, and one feed of every event (filter by machine and thread)
     Live run /panel/lab          the three machines, the Mac to MateBook link, the big-model run going now, and a
                                  "why it's slow right now" line the bot works out from the numbers
     History  /panel/lab/history  every past run as a sortable row; a row opens its log and a chart (/panel/lab/run)
     Chat     /panel/qwen         Chat with Qwen (Amil, Dec 19): the Mac's loaded model through the bot. Sends with
                                  P.press('qwen_send'), and while it answers the page asks /panel/qwen about three times
                                  a second for the words so far. Busy and Mac offline are shown, never a Claude answer.
   Learn mode: every number has a plain-English line on hover, and the Learn switch shows them all on the page.
   Every value from the bot is put on the page as text, never as HTML. Charts are drawn as SVG elements. */
(function(){
  var P = window.Panel;
  var timer = null;
  var LEARN_KEY = 'labLearn';
  var HOSTS = { mac: 'Mac', matebook: 'MateBook', desktop: 'Desktop', laptop: 'Laptop', cloud: 'Cloud' };

  /* One line each, plain English: what the number is and why it changes the speed */
  var LEARN = {
    state: 'What the machine is busy with: idle, a bot job (the bot always goes first), a benchmark run, or holding model layers for another machine (rpc-server).',
    ram: 'Memory in use out of the total. A model runs fast only while all of it that is needed sits in memory.',
    reserved: 'Memory the MateBook keeps back for model layers (rpc-server, MemoryMin). Nothing else may take it, so a pooled model never gets pushed out.',
    swap: 'Memory spilled to the disk because RAM ran out. Any swap during a run makes it much slower.',
    cpu: 'How busy the processor is. The MateBook\'s model layers run on its Iris Xe graphics or on its CPU, depending on the backend the run uses; on the CPU backend, near 100% here means the MateBook is the bottleneck.',
    backend: 'Where the MateBook works on its model layers: the Iris Xe graphics (SYCL or Vulkan backend) or the CPU. Each run tries both and keeps the faster one.',
    gpu: 'How busy the Mac\'s graphics chip is. Near 100% means the run is limited by compute, which is the best case.',
    temp: 'The chip\'s temperature in °C. Hot chips slow themselves down (throttling) to stay safe.',
    throttle: 'The chip is slowing itself down because of heat or power. Every token takes longer until it cools.',
    ssd: 'How fast the disk is being read. With SSD streaming, the parts of the model that do not fit in memory are read from disk for every word.',
    ssd_pct: 'Share of the time the run waits on the SSD (an estimate from the read speed against the fastest seen). High means the disk, not the chip, sets the speed.',
    wired: 'The GPU memory limit on the Mac (iogpu.wired_limit_mb): how much RAM the GPU may lock for the model. Higher fits more, but leaves less for macOS and the bot. "default" means macOS picks it (about two thirds of RAM).',
    control: 'Whether the Mac and the MateBook can start and stop lab runs on each other by themselves, with a key that may only run the lab\'s own scripts, so the desktop does not have to be on.',
    conn: 'How each laptop reaches the internet and the other: Thunderbolt (a cable between them), Ethernet, Wi-Fi or the iPhone over USB.',
    health: 'The bot\'s own speed now against the baseline taken before the lab took more memory. Replies must stay under 10 s, jobs on time and logins working, or the lab gives memory back.',
    link: 'How the Mac and the MateBook talk: a Thunderbolt cable (fast, under 1 ms) or Tailscale over Wi-Fi (slower, a few ms). In a pool every word crosses it.',
    ping: 'Time for one message to reach the other machine and come back. A pooled model pays this on every word, so lower is faster.',
    traffic: 'Data moving between the machines right now. Pooled runs send the in-between results of each layer across the link.',
    rpc: 'The RPC hop: the Mac sends part of each step to another machine\'s rpc-server and waits for the answer. It adds memory, but every word pays the trip.',
    model: 'The model file being tested.',
    quant: 'Quantization: how many bits each weight is squeezed to. Fewer bits means a smaller file that loads and streams faster, with a little less quality.',
    active: 'Active parameters: how many of the model\'s weights are used for each word. A mixture-of-experts model has many weights but uses only a few experts per word, so it runs like a much smaller model.',
    experts: 'Expert count: how many experts the model uses for each word. Fewer experts (quick mode) is faster but can be less accurate.',
    mode: 'Quick mode uses fewer experts, no thinking and a short context, for small sorting jobs. Quality mode uses all experts and thinks, for screening.',
    layers: 'Which machine holds which part of the model. Layers on another machine save memory here but add the RPC hop. The MateBook runs its layers on Iris Xe or the CPU, depending on the backend in use.',
    toks: 'Tokens per second while writing the answer. A token is about three quarters of a word.',
    ttft: 'Time to first word: how long before the answer starts. Mostly the time to read the prompt.',
    prompt: 'Prompt time: reading the whole prompt before writing anything. Longer prompts and slower memory make it longer.',
    wall: 'Total time for one job, start to finish. The goal is under 2 minutes for a screening job.',
    budget: 'The 2-minute budget for one screening job.',
    agree: 'How many answers matched, out of the jobs checked: Sonnet\'s answer for screening, the answer key for inbox and pre-check (6/10 means 6 of 10 matched).',
    set: 'Which test set the run used: screening (real heartbeat runs, long prompts), inbox (sorting mail, short) or pre-check (is a check-in needed, short).',
    engine: 'The program running the model: llama.cpp (the main one), ik_llama.cpp (a fork with smaller trellis quants like IQ2_KT) or mesh-llm (machines sharing a model over a private mesh).',
    when: 'When the run started, in your own time zone.',
    peak: 'The most memory each machine used during the run.',
    round: 'The test round: 0 the runner\'s smoke tests (a few jobs to prove the runner, logs and limits work; not results), 1 in RAM on the Mac, 2 streaming from the Mac\'s SSD, 3 pooled with the MateBook, 4 pooled plus SSD, 5 quick and quality modes, 8 mesh-llm, 9 ik_llama.cpp trellis quants.',
    bot: 'The bot\'s own jobs. They always go first: a run pauses or redoes its job when the bot needs the model.',
    cap: 'A memory limit set on a service. If it reaches the cap, that service is slowed or restarted, not the bot.',
    why: 'Worked out from the numbers above, checked in order: bot job, offline machine, heat, swapping, prompt reading, SSD, the link, the MateBook CPU, the GPU.'
  };

  function learnOn(){ try{ return localStorage.getItem(LEARN_KEY) === '1'; }catch(e){ return false; } }
  function setLearn(on){ try{ localStorage.setItem(LEARN_KEY, on ? '1' : '0'); }catch(e){} }

  /* A label with its explanation on hover, and under it when Learn is on */
  function term(parent, text, key, tag){
    var n = P.el(tag || 'span', 'lab-term', text);
    if(key && LEARN[key]){
      n.title = LEARN[key];
      n.tabIndex = 0;
      n.dataset.learn = key;
    }
    parent.appendChild(n);
    return n;
  }
  function explain(parent, key){
    if(learnOn() && LEARN[key]){ parent.appendChild(P.el('div', 'lab-learn', LEARN[key])); }
  }
  /* One "label: value" line of a card */
  function stat(parent, label, value, key, bad){
    var line = P.el('div', 'lab-stat' + (bad ? ' bad' : ''));
    term(line, label, key);
    line.appendChild(P.el('span', 'lab-val', value == null || value === '' ? '–' : value));
    parent.appendChild(line);
    explain(parent, key);
    return line;
  }
  function gb(x){ return x == null ? null : (+x).toFixed(x >= 10 ? 0 : 1) + ' GB'; }
  function pct(x){ return x == null ? null : Math.round(x) + '%'; }
  function secs(s){
    if(s == null){ return ''; }
    s = Math.max(0, Math.round(s));
    if(s < 90){ return s + ' s'; }
    if(s < 5400){ return Math.round(s / 60) + ' min'; }
    if(s < 172800){ return (s / 3600).toFixed(s < 36000 ? 1 : 0) + ' h'; }
    return Math.round(s / 86400) + ' days';
  }
  /* failed is a real error (red); cancelled was stopped on purpose (grey); done is green (Amil, Dec 18) */
  function tone(state){ return state === 'failed' ? 'bad' : state === 'done' ? 'ok' : ''; }
  function ago(iso){
    var t = Date.parse(iso);
    return isNaN(t) ? '' : secs((Date.now() - t) / 1000) + ' ago';
  }
  function clock(iso){
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  }
  function meter(parent, value, max, full){
    var m = document.createElement('progress');
    m.className = 'p-meter' + (full ? ' full' : '');
    m.max = max || 1;
    m.value = Math.max(0, Math.min(value || 0, max || 1));
    parent.appendChild(m);
    return m;
  }
  function learnSwitch(root, redraw){
    var bar = P.el('div', 'lab-bar');
    var lab = P.el('span', 'lab-learn-label', 'Learn mode');
    bar.appendChild(lab);
    P.toggle(bar, learnOn(), 'Learn mode: show what every number means', function(on){ setLearn(on); redraw(); });
    root.appendChild(bar);
    return bar;
  }

  /* Polls while this view is on screen; stops by itself when he leaves it or the tab is hidden */
  function poll(root, ms, fn){
    clearTimeout(timer);
    function go(){
      if(!document.body.contains(root)){ return; }
      if(document.visibilityState !== 'visible'){ timer = setTimeout(go, 3000); return; }
      fn().then(function(next){ timer = setTimeout(go, next || ms); }, function(){ timer = setTimeout(go, ms * 3); });
    }
    go();
  }

  /* ---------- Now ---------- */
  function renderNow(root){
    var top = P.el('div', 'lab-top');
    root.appendChild(top);
    var body = P.el('div', 'p-stack');
    root.appendChild(body);
    var filter = { host: '', thread: '' };
    var last = null;
    learnSwitch(top, function(){ if(last){ draw(last); } });
    var note = P.el('p', 'p-empty', 'Loading…');
    body.appendChild(note);

    function draw(d){
      last = d;
      body.textContent = '';
      if(!d.on){
        body.appendChild(P.el('p', 'p-empty', 'No numbers from the home machines yet. The lab sampler on the MateBook writes them; on the Render backup there are none.'));
      }
      if(d.stale){ body.appendChild(P.el('p', 'msg bad', 'These numbers are ' + secs(d.age_s) + ' old: the MateBook\'s sampler may be stopped.')); }

      /* needs you, first */
      var needs = d.needs_you || [];
      if(needs.length){
        var nc = P.card(body, 'Needs you');
        nc.classList.add('lab-needs');
        var nl = P.rows(nc);
        needs.forEach(function(n){
          var li = P.row(nl, n.what, ago(n.since), n.title, n.texted ? 'Texted you' : 'The bot texts you once');
          P.pill(li.querySelector('.p-row-top'), 'needs you', 'bad');
        });
      }

      /* threads */
      var threads = d.threads || [];
      var tc = P.card(body, 'Project work');
      if(!threads.length){ tc.appendChild(P.el('p', 'p-empty', 'No thread has written a status yet.')); }
      threads.forEach(function(t){
        var box = P.el('div', 'lab-thread');
        var head = P.el('div', 'p-row-top');
        head.appendChild(P.el('span', 'p-row-main', t.title));
        var kind = t.needs_you.length ? ['needs you', 'bad'] : t.state === 'failed' ? ['failed', 'bad'] :
          t.state === 'cancelled' ? ['cancelled', ''] : t.state === 'done' ? ['done', 'ok'] : t.state === 'idle' ? ['idle', ''] : ['working', 'ok'];
        P.pill(head, kind[0], kind[1]);
        box.appendChild(head);
        if(t.step){ box.appendChild(P.el('div', 'lab-step', t.step)); }
        var meta = [];
        if(t.hosts.length){ meta.push(t.hosts.map(function(h){ return HOSTS[h] || h; }).join(', ')); }
        if(t.updated){ meta.push('updated ' + ago(t.updated)); }
        box.appendChild(P.el('div', 'p-row-meta', meta.join(' · ')));
        if(t.done.length){ box.appendChild(P.el('div', 'lab-list', 'Done: ' + t.done.slice(-4).join('; '))); }
        if(t.next.length){ box.appendChild(P.el('div', 'lab-list', 'Next: ' + t.next.join('; '))); }
        t.needs_you.forEach(function(n){ box.appendChild(P.el('div', 'lab-need', 'Needs you: ' + n.what)); });
        tc.appendChild(box);
      });

      /* downloads, copies, builds, installs */
      var tasks = [];
      threads.forEach(function(t){ (t.tasks || []).forEach(function(x){ tasks.push([t, x]); }); });
      var moving = tasks.filter(function(p){ return p[1].kind === 'download' || p[1].kind === 'copy'; });
      var making = tasks.filter(function(p){ return p[1].kind !== 'download' && p[1].kind !== 'copy'; });
      var dc = P.card(body, 'Downloads and copies');
      if(!moving.length){ dc.appendChild(P.el('p', 'p-empty', 'None right now.')); }
      moving.forEach(function(p){
        var x = p[1], line = P.el('div', 'lab-task');
        var head = P.el('div', 'p-row-top');
        head.appendChild(P.el('span', 'p-row-main', x.name + ' (' + (x.kind === 'copy' ? 'copy' : 'download') + ', ' + (HOSTS[x.host] || x.host || '') + ')'));
        P.pill(head, x.state, tone(x.state));
        line.appendChild(head);
        if(x.bytes_total){ meter(line, x.state === 'done' ? x.bytes_total : x.bytes_done, x.bytes_total); }
        var bits = [];
        if(x.bytes_done != null){ bits.push(gb(x.bytes_done / 1e9) + (x.bytes_total ? ' of ' + gb(x.bytes_total / 1e9) : '')); }
        if(x.pct != null){ bits.push(x.pct + '%'); }
        if(x.speed_mbs != null && x.state === 'running'){ bits.push(x.speed_mbs + ' MB/s'); }
        if(x.eta_s != null && x.state === 'running'){ bits.push(secs(x.eta_s) + ' left'); }
        bits.push(p[0].title);
        line.appendChild(P.el('div', 'p-row-meta', bits.join(' · ')));
        dc.appendChild(line);
      });
      var bc = P.card(body, 'Builds and installs');
      if(!making.length){ bc.appendChild(P.el('p', 'p-empty', 'None right now.')); }
      making.forEach(function(p){
        var x = p[1], line = P.el('div', 'lab-task');
        var head = P.el('div', 'p-row-top');
        head.appendChild(P.el('span', 'p-row-main', x.name));
        P.pill(head, x.state, tone(x.state));
        line.appendChild(head);
        line.appendChild(P.el('div', 'p-row-meta', [HOSTS[x.host] || x.host, x.kind, p[0].title,
          x.ended ? 'ended ' + ago(x.ended) : x.started ? 'started ' + ago(x.started) : ''].filter(Boolean).join(' · ')));
        if((x.log_tail || []).length){ line.appendChild(P.el('pre', 'lab-log', x.log_tail.join('\n'))); }
        bc.appendChild(line);
      });

      /* his Tailscale devices, small (Amil, Dec 18): the whole list is in the phone's More tab */
      var tn = d.tailnet || [];
      if(tn.length){
        var upN = tn.filter(function(x){ return x.online; }).length;
        var off = tn.filter(function(x){ return !x.online; }).map(function(x){ return x.name; });
        body.appendChild(P.el('p', 'p-note', 'Tailscale: ' + upN + ' of ' + tn.length + ' devices online' +
          (off.length ? ' · offline: ' + off.join(', ') : '') + '. The full list is under More on the phone.'));
      }

      /* the lab's links and the bot's health (Amil, Dec 18 morning) */
      var lc = P.card(body, 'Links and bot health');
      var ll = P.rows(lc);
      (d.checks || []).forEach(function(k){
        var li = P.row(ll, k.label, '', k.detail || '', k.at ? 'checked ' + ago(k.at) : '');
        li.querySelector('.p-row-main').title = k.id === 'control' ? LEARN.control : '';
        P.pill(li.querySelector('.p-row-top'), k.ok ? 'ok' : 'failing', k.ok ? 'ok' : 'bad');
      });
      if(!(d.checks || []).some(function(k){ return k.id === 'control'; })){
        P.pill(P.row(ll, 'Mac ↔ MateBook control', '', 'Not set up yet: the desktop is still needed to start lab runs on the Mac.', '').querySelector('.p-row-top'), 'not yet', '');
      }
      var cn = d.connections || {}, lk = d.link || {};
      var conn = ['MateBook: ' + (cn.matebook || 'unknown'), 'Mac: ' + (cn.mac || (cn.mac === null ? 'offline' : 'unknown'))];
      var between = lk.kind ? 'Between them: ' + (lk.kind === 'thunderbolt' ? 'Thunderbolt' : 'Tailscale over Wi-Fi') + (lk.ping_ms != null ? ', ' + lk.ping_ms + ' ms' : '') : '';
      P.row(ll, 'Connections', '', conn.join(' · '), between).querySelector('.p-row-main').title = LEARN.conn;
      /* what each machine is for (Dec 19: pooling is done, the MateBook is the server and the Mac the AI box) */
      var roles = d.roles || {};
      ['matebook', 'mac'].forEach(function(k){ if(roles[k]){ P.row(ll, HOSTS[k], '', roles[k], ''); } });
      var rv = d.reservation;
      if(rv && rv.rpc_up){
        var rli = P.row(ll, 'MateBook reservation', rv.gb ? gb(rv.gb) : 'none', 'for rpc-server' + (rv.used_gb != null ? ', holding ' + gb(rv.used_gb) + ' now' : ''), '');
        rli.querySelector('.p-row-main').title = LEARN.reserved;
      }
      var h = d.bot_health || {}, hb = h.baseline || {}, hn = h.now || {};
      if(hb.at || hn.at){
        var bits = [], slow = false;
        [['reply_s', 'replies'], ['heartbeat_s', 'heartbeat'], ['inbox_s', 'inbox watch']].forEach(function(k){
          if(hn[k[0]] == null && hb[k[0]] == null){ return; }
          bits.push(k[1] + ' ' + (hn[k[0]] != null ? (+hn[k[0]]).toFixed(1) + ' s' : '–') + (hb[k[0]] != null ? ' (baseline ' + (+hb[k[0]]).toFixed(1) + ' s)' : ''));
        });
        if(hn.reply_s != null && hn.reply_s > 10){ slow = true; }
        var login = hn.login_ok != null ? hn.login_ok : hb.login_ok;
        if(login != null){ bits.push(login ? 'logins working' : 'a login failed'); }
        var hli = P.row(ll, 'Bot health vs baseline', '', bits.join(' · '), (hn.at ? 'measured ' + ago(hn.at) : 'baseline only, ' + ago(hb.at)));
        hli.querySelector('.p-row-main').title = LEARN.health;
        P.pill(hli.querySelector('.p-row-top'), slow || login === false ? 'needs a look' : 'ok', slow || login === false ? 'bad' : 'ok');
      } else {
        P.row(ll, 'Bot health vs baseline', '', 'No baseline yet: it is recorded before the lab takes more memory.', '');
      }
      explain(lc, 'control'); explain(lc, 'conn'); explain(lc, 'health');

      /* services */
      var sc = P.card(body, 'Services');
      var sl = P.rows(sc);
      (d.services || []).forEach(function(s){
        if(s.id === 'mac:rpc-server'){ return; }   /* the Mac is the main node and never runs one */
        /* not meant to run right now (the desktop's rpc-server outside a run): grey, so red means something stopped */
        var idle = !s.up && (s.idle || s.id === 'desktop:rpc-server');
        var side = idle ? 'not in use' : s.up == null ? 'unknown' : s.up ? 'up' : (s.installed === false ? 'not installed' : 'down');
        var sub = [];
        if(s.id === 'bot:route'){   /* where the bot's own local-model jobs go now: Mac or Claude, and why */
          side = s.route || 'unknown';
          if(s.why){ sub.push(s.why); }
          if(s.since){ sub.push('since ' + new Date(s.since * 1000).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})); }
        }
        if(s.id === 'lab:switch'){   /* the lab kill switch (Amil, Dec 18): off stops every lab run, jobs go to Claude */
          side = s.state === 'off' ? 'lab off' : 'lab on';
          if(s.since){ sub.push('since ' + new Date(s.since * 1000).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})); }
          if(s.by){ sub.push('by ' + s.by); }
        }
        if(s.id === 'link'){ sub.push(s.kind === 'thunderbolt' ? 'Thunderbolt' : 'Tailscale'); if(s.ping_ms != null){ sub.push(s.ping_ms + ' ms ping'); } }
        if(s.uptime_s != null && s.up){ sub.push('up ' + secs(s.uptime_s)); }
        if(s.mem != null && s.up){ sub.push(gb(s.mem / 1073741824) + (s.cap ? ' of ' + gb(s.cap / 1073741824) + ' cap' : '')); }
        if(s.why && s.id !== 'bot:route' && s.id !== 'lab:switch'){ sub.push(s.why); }   /* the bot's row: "last restart: update to be68ac7" */
        var li = P.row(sl, s.name, '', sub.join(' · '), HOSTS[s.host] || '');
        var kind = s.id === 'bot:route' ? '' : s.up ? 'ok' : !idle && s.up === false && s.installed !== false ? 'bad' : '';
        if(s.id === 'lab:switch'){ kind = s.state === 'off' ? '' : 'ok'; }
        P.pill(li.querySelector('.p-row-top'), side, kind);
        if(s.id === 'lab:switch'){
          var next = s.state === 'off' ? 'on' : 'off';
          /* off stops runs: tap twice (or hold); on just lets the lab run again */
          var go = function(b){
            P.press('lab_switch', { state: next }, b).then(function(r){
              if(r && r.status === 200){ b.textContent = next === 'off' ? 'Turning off…' : 'Turning on…'; b.disabled = true; }
            }).catch(function(){});
          };
          if(next === 'off'){ P.twice(li, 'Turn lab off', 'Tap again to stop every lab run', 'danger', go); }
          else { P.button(li, 'Turn lab on', '', go); }
        }
        if(s.id === 'link'){ li.querySelector('.p-row-main').title = LEARN.link; }
      });
      explain(sc, 'link');

      /* memory against each cap */
      var mc = P.card(body, 'Memory');
      (d.memory || []).forEach(function(m){
        var line = P.el('div', 'lab-task');
        var head = P.el('div', 'p-row-top');
        term(head, m.name, m.reserved ? 'reserved' : m.name.indexOf(' in use') > 0 ? 'ram' : 'cap', 'span').classList.add('p-row-main');
        head.appendChild(P.el('span', 'p-row-side', (m.used_gb == null ? '–' : (+m.used_gb).toFixed(1)) + ' of ' + (m.cap_gb == null ? '–' : (+m.cap_gb).toFixed(1)) + ' GB' +
          (m.reserved && m.up === false ? ' (not running)' : '')));
        line.appendChild(head);
        meter(line, m.used_gb, m.cap_gb, m.pct != null && m.pct >= 90 && !m.reserved);
        if(m.pct != null && m.pct >= 90 && !m.reserved){ line.appendChild(P.el('div', 'msg bad', 'Close to its cap.')); }
        mc.appendChild(line);
      });
      if((d.memory || []).some(function(m){ return m.reserved; })){ explain(mc, 'reserved'); }
      explain(mc, 'cap');

      /* the bot's own jobs */
      var bot = d.bot || { now: [], recent: [] };
      var jc = P.card(body, 'Bot activity');
      explain(jc, 'bot');
      var jl = P.rows(jc);
      bot.now.forEach(function(j){
        var li = P.row(jl, j.job, 'running ' + secs(j.for_s), j.where, '');
        P.pill(li.querySelector('.p-row-top'), 'now', 'ok');
      });
      if(bot.heartbeat){ P.row(jl, 'Heartbeat', bot.heartbeat.run, bot.heartbeat.where + (bot.heartbeat.decision ? ' · ' + bot.heartbeat.decision : ''), 'latest run'); }
      bot.recent.slice(0, 12).forEach(function(j){
        P.row(jl, j.job, j.ms != null ? (j.ms / 1000).toFixed(1) + ' s' : (j.status || ''),
              j.where + (j.model ? ' · ' + j.model : '') + (j.ok === false ? ' · no answer' : ''),
              j.at ? ago(new Date(j.at * 1000).toISOString()) : '');
      });
      if(!bot.now.length && !bot.recent.length && !bot.heartbeat){ jc.appendChild(P.el('p', 'p-empty', 'No bot jobs since it started.')); }

      /* the feed */
      var fc = P.card(body, 'Activity');
      var bar = P.el('div', 'lab-filters');
      var hostSel = select(bar, 'Machine', [['', 'All machines']].concat(Object.keys(HOSTS).map(function(h){ return [h, HOSTS[h]]; })), filter.host, function(v){ filter.host = v; draw(last); });
      var threadOpts = [['', 'All threads'], ['bot', 'Bot']].concat(threads.map(function(t){ return [t.slug, t.title]; }));
      select(bar, 'Thread', threadOpts, filter.thread, function(v){ filter.thread = v; draw(last); });
      fc.appendChild(bar);
      var list = P.el('ul', 'lab-feed');
      var shown = 0;
      (d.feed || []).forEach(function(f){
        if(filter.host && f.host !== filter.host){ return; }
        if(filter.thread && f.thread !== filter.thread){ return; }
        if(shown++ >= 120){ return; }
        var li = P.el('li', 'lab-feed-line' + (f.kind === 'change' ? ' change' : ''));
        li.appendChild(P.el('time', '', clock(f.ts)));
        li.appendChild(P.el('span', 'lab-feed-where', [HOSTS[f.host] || '', f.thread && f.thread !== 'bot' ? f.thread : f.thread === 'bot' ? 'bot' : ''].filter(Boolean).join(' · ')));
        li.appendChild(P.el('span', 'lab-feed-text', f.text));
        list.appendChild(li);
      });
      if(!shown){ fc.appendChild(P.el('p', 'p-empty', 'Nothing yet.')); }
      fc.appendChild(list);
      hostSel = null;
    }
    poll(root, 5000, function(){
      return P.ask('/panel/lab/now').then(function(r){
        if(r.status !== 200){ note.textContent = 'The lab could not be read just now.'; return 15000; }
        draw(r.body);
        var busy = (r.body.threads || []).some(function(t){ return (t.tasks || []).some(function(x){ return x.state === 'running'; }); });
        return busy ? 4000 : 10000;
      });
    });
  }

  function select(parent, label, options, value, onChange){
    var s = document.createElement('select');
    s.className = 'p-input lab-select';
    s.setAttribute('aria-label', label);
    options.forEach(function(o){
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      if(o[0] === value){ op.selected = true; }
      s.appendChild(op);
    });
    s.addEventListener('change', function(){ onChange(s.value); });
    parent.appendChild(s);
    return s;
  }

  /* ---------- Live run ---------- */
  var STATES = { idle: 'Idle', bot_job: 'Bot job', f_run: 'Benchmark run', rpc_server: 'rpc-server' };
  function machineCard(parent, name, h, key){
    var c = P.card(parent, name);
    c.classList.add('lab-machine');
    h = h || {};
    if(h.online === false){ c.appendChild(P.el('p', 'msg bad', 'Offline' + (h.why ? ' (' + h.why + ')' : ''))); return c; }
    if(h.online == null){ c.appendChild(P.el('p', 'p-empty', h.why === 'not set up' ? 'Not set up yet.' : 'Unknown.')); return c; }
    stat(c, 'Doing', STATES[h.state] || h.state || 'Idle', 'state');
    stat(c, 'Memory', h.ram_used_gb != null ? (+h.ram_used_gb).toFixed(1) + ' of ' + gb(h.ram_total_gb) : null, 'ram');
    if(h.ram_total_gb){ meter(c, h.ram_used_gb, h.ram_total_gb, h.ram_used_gb / h.ram_total_gb > .92); }
    if(key === 'matebook' && h.rpc_server){
      stat(c, 'Reserved for models', (h.rpc_used_gb != null ? (+h.rpc_used_gb).toFixed(1) : '–') + ' used of ' + gb(h.reserved_gb), 'reserved');
    }
    stat(c, 'Swap', gb(h.swap_gb), 'swap', h.swap_gb >= 1);
    stat(c, 'CPU', pct(h.cpu_pct), 'cpu', h.cpu_pct >= 90);
    if(key !== 'matebook'){ stat(c, 'GPU', pct(h.gpu_pct), 'gpu'); }
    stat(c, 'Temperature', h.temp_c != null ? Math.round(h.temp_c) + ' °C' : null, 'temp', h.temp_c >= 90);
    stat(c, 'Throttling', h.throttling ? 'yes' : 'no', 'throttle', h.throttling);
    stat(c, 'SSD reads', h.ssd_read_mbs != null ? h.ssd_read_mbs + ' MB/s' : null, 'ssd');
    if(key === 'mac'){
      stat(c, 'GPU memory limit', h.wired_default ? 'default' : h.wired_limit_mb ? h.wired_limit_mb + ' MB' : null, 'wired');
    }
    return c;
  }

  function renderLive(root){
    var top = P.el('div', 'lab-top');
    root.appendChild(top);
    var body = P.el('div', 'p-stack');
    root.appendChild(body);
    var last = null;
    learnSwitch(top, function(){ if(last){ draw(last); } });
    body.appendChild(P.el('p', 'p-empty', 'Loading…'));
    function draw(d){
      last = d;
      body.textContent = '';
      if(!d.on){ body.appendChild(P.el('p', 'p-empty', 'No numbers from the home machines yet.')); return; }
      var why = P.el('section', 'p-card lab-why');
      term(why, 'Why it\'s slow right now', 'why', 'h2');
      why.appendChild(P.el('p', 'lab-why-line', d.why || ''));
      if(d.stale){ why.appendChild(P.el('p', 'msg bad', 'Numbers are ' + secs(d.age_s) + ' old.')); }
      explain(why, 'why');
      body.appendChild(why);

      var r = d.run;
      var rc = P.card(body, r ? 'Current run' : 'No run going');
      if(r){
        var s = r.settings || {};
        stat(rc, 'Model', s.model, 'model');
        stat(rc, 'Round', s.round, 'round');
        stat(rc, 'Quantization', s.quant, 'quant');
        stat(rc, 'Active parameters', s.active_params_b != null ? s.active_params_b + 'B of ' + (s.total_params_b || '?') + 'B' : null, 'active');
        stat(rc, 'Mode', s.mode, 'mode');
        stat(rc, 'Experts used', s.expert_count != null ? s.expert_count + (s.expert_count_default ? ' of default ' + s.expert_count_default : '') : null, 'experts');
        stat(rc, 'GPU memory limit', s.wired_limit_mb ? s.wired_limit_mb + ' MB' : 'default', 'wired');
        var place = s.placement || {};
        var parts = Object.keys(place).map(function(k){ return (HOSTS[k] || k) + ': ' + place[k]; });
        stat(rc, 'Layers', parts.join(' · '), 'layers');
        stat(rc, 'Tokens per second now', r.tok_s_now != null ? r.tok_s_now : null, 'toks');
        var mac = (d.hosts || {}).mac || {};
        stat(rc, 'SSD busy', pct(mac.ssd_busy_pct), 'ssd_pct');
        var job = r.job || {};
        stat(rc, 'Job', job.job_n ? job.job_n + ' of ' + job.job_total + ' (' + job.job_set + ')' : r.jobs_done + ' done', 'wall');
        if(r.job_elapsed_s != null){
          var budget = d.budget_s || 120;
          var line = stat(rc, 'Time on this job', secs(r.job_elapsed_s) + ' of ' + secs(budget), 'budget', r.job_elapsed_s > budget);
          meter(rc, r.job_elapsed_s, budget, r.job_elapsed_s > budget);
          line = null;
        }
        if(r.agree_so_far && r.agree_so_far[1]){ stat(rc, 'Agrees so far', r.agree_so_far[0] + ' of ' + r.agree_so_far[1], 'agree'); }
        (r.notes || []).forEach(function(n){ rc.appendChild(P.el('div', 'p-row-meta', 'Note: ' + n.text)); });
      } else {
        rc.appendChild(P.el('p', 'p-empty', d.bot_busy ? 'The bot is using the local model right now.' : 'Nothing is running. The machines below are idle or serving the bot.'));
      }

      var L = d.link || {};
      var lc = P.card(body, 'Mac to MateBook link');
      stat(lc, 'Link', L.kind === 'thunderbolt' ? 'Thunderbolt' : 'Tailscale', 'link');
      stat(lc, 'Ping', L.ping_ms != null ? L.ping_ms + ' ms' : 'no answer', 'ping', L.ping_ms == null);
      stat(lc, 'Traffic', L.rx_mbs != null ? 'in ' + L.rx_mbs + ' MB/s, out ' + L.tx_mbs + ' MB/s' + (L.shared ? ' (all tailnet traffic)' : '') : null, 'traffic');
      explain(lc, 'rpc');

      var grid = P.el('div', 'lab-grid');
      body.appendChild(grid);
      var hosts = d.hosts || {};
      machineCard(grid, 'Mac (amil-ai)', hosts.mac, 'mac');
      machineCard(grid, 'MateBook', hosts.matebook, 'matebook');
      machineCard(grid, 'Desktop', hosts.desktop, 'desktop');
    }
    poll(root, 3000, function(){
      return P.ask('/panel/lab').then(function(r){
        if(r.status !== 200){ return 15000; }
        draw(r.body);
        return r.body.run ? 3000 : 15000;
      });
    });
  }

  /* ---------- History ---------- */
  var COLUMNS = [
    ['started', 'When', 'when'], ['round', 'Round', 'round'], ['model', 'Model', 'model'], ['quant', 'Quant', 'quant'],
    ['engine', 'Engine', 'engine'], ['job_set', 'Test set', 'set'], ['mode', 'Mode', 'mode'], ['expert_count', 'Experts', 'experts'],
    ['link', 'Link', 'link'], ['wired_limit_mb', 'GPU limit', 'wired'], ['median_wall_ms', 'Median time', 'wall'],
    ['median_tok_s', 'Tok/s', 'toks'], ['agree_rate', 'Agrees', 'agree'], ['status', 'Status', '']
  ];
  /* a run counts for "largest under 2 minutes" only when it finished clean and is not a round 0 smoke test */
  function clean(r){ return (r.status === 'ok' || r.status === 'done') && +r.round !== 0; }
  function under2(r){ return clean(r) && r.median_wall_ms != null && r.median_wall_ms <= 120000; }
  function cell(row, key){
    var v = row[key];
    if(key === 'wired_limit_mb'){ return v == null ? '' : +v === 0 ? 'default' : (v / 1024).toFixed(v % 1024 ? 1 : 0) + ' GB'; }
    if(key === 'agree_rate' && row.agree_of){ return row.agree_n + '/' + row.agree_of; }
    if(key === 'round' && v != null && +v === 0){ return '0 (smoke test)'; }
    if(key === 'job_set' && v){ return String(v).replace('precheck', 'pre-check'); }
    if(key === 'status' && v === 'too_slow'){ return 'too slow'; }
    if(v == null){ return ''; }
    if(key === 'started'){ var d = new Date(v); return isNaN(d) ? v : d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
    if(key === 'median_wall_ms'){ return (v / 1000).toFixed(1) + ' s'; }
    if(key === 'agree_rate'){ return Math.round(v * 100) + '%'; }
    if(key === 'median_tok_s'){ return (+v).toFixed(1); }
    return String(v);
  }
  function renderHistory(root){
    var top = P.el('div', 'lab-top');
    root.appendChild(top);
    var body = P.el('div', 'p-stack');
    root.appendChild(body);
    var sort = { key: 'started', down: true }, rows = [], picked = null;
    learnSwitch(top, function(){ draw(); });
    function draw(){
      body.textContent = '';
      var c = P.card(body, 'Every run');
      if(!rows.length){ c.appendChild(P.el('p', 'p-empty', 'No runs yet.')); return; }
      c.appendChild(P.el('p', 'p-note', 'Under 2 minutes per job is the goal. Tap a row for its log and chart. Full logs are kept 90 days, then only this row.'));
      var wrap = P.el('div', 'lab-table-wrap');
      var table = P.el('table', 'lab-table');
      var head = P.el('tr');
      COLUMNS.forEach(function(col){
        var th = P.el('th');
        var b = P.el('button', 'lab-sort', col[1] + (sort.key === col[0] ? (sort.down ? ' ▾' : ' ▴') : ''));
        b.type = 'button';
        if(LEARN[col[2]]){ b.title = LEARN[col[2]]; }
        b.addEventListener('click', function(){ sort = { key: col[0], down: sort.key === col[0] ? !sort.down : true }; draw(); });
        th.appendChild(b);
        head.appendChild(th);
      });
      var thead = P.el('thead');
      thead.appendChild(head);
      table.appendChild(thead);
      var tb = P.el('tbody');
      rows.slice().sort(function(a, b){
        var x = a[sort.key], y = b[sort.key];
        if(x == null){ return 1; } if(y == null){ return -1; }
        return (x < y ? -1 : x > y ? 1 : 0) * (sort.down ? -1 : 1);
      }).forEach(function(r){
        var tr = P.el('tr', (under2(r) ? 'lab-under' : '') + (+r.round === 0 ? ' lab-smoke' : '') + (picked === r.run_id ? ' picked' : ''));
        COLUMNS.forEach(function(col){ tr.appendChild(P.el('td', '', cell(r, col[0]))); });
        tr.tabIndex = 0;
        tr.addEventListener('click', function(){ open(r); });
        tr.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ open(r); } });
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      wrap.appendChild(table);
      c.appendChild(wrap);
      if(learnOn()){ COLUMNS.forEach(function(col){ if(LEARN[col[2]]){ c.appendChild(P.el('div', 'lab-learn', col[1] + ': ' + LEARN[col[2]])); } }); }
      if(rows.some(function(r){ return +r.round === 0; })){
        c.appendChild(P.el('p', 'p-note', 'Round 0 rows are the runner\'s smoke tests: a few jobs to prove the runner, logging and limits work before round 1. They are not results and never count below.'));
      }
      var under = rows.filter(under2);
      if(under.length){
        var best = under.slice().sort(function(a, b){ return (b.total_params_b || 0) - (a.total_params_b || 0); })[0];
        c.appendChild(P.el('p', 'p-note lab-best', 'Largest setup under 2 minutes (finished runs only): ' + best.model + (best.quant ? ' ' + best.quant : '') + ', round ' + best.round + (best.engine && best.engine !== 'llama.cpp' ? ', ' + best.engine : '') + '.'));
      }
      detail = P.el('div', 'p-stack');
      body.appendChild(detail);
      if(picked){ var r0 = rows.filter(function(r){ return r.run_id === picked; })[0]; if(r0){ open(r0, true); } }
    }
    var detail = null;
    function open(r, again){
      picked = r.run_id;
      if(!again){ draw(); return; }
      detail.textContent = '';
      var c = P.card(detail, r.model + ' · round ' + r.round);
      if(!r.log){ c.appendChild(P.el('p', 'p-empty', 'Only the summary row is kept for runs older than 90 days.')); return; }
      c.appendChild(P.el('p', 'p-empty', 'Loading…'));
      P.ask('/panel/lab/run?id=' + encodeURIComponent(r.run_id)).then(function(x){
        c.lastChild.remove();
        if(x.status !== 200){ c.appendChild(P.el('p', 'p-empty', 'Its log could not be read.')); return; }
        var run = x.body, s = run.settings || {};
        stat(c, 'Flags', s.flags, '');
        stat(c, 'Layers', Object.keys(s.placement || {}).map(function(k){ return (HOSTS[k] || k) + ': ' + s.placement[k]; }).join(' · '), 'layers');
        stat(c, 'Link', s.link, 'link');
        stat(c, 'GPU memory limit', s.wired_limit_mb ? s.wired_limit_mb + ' MB' : 'default', 'wired');
        stat(c, 'Engine', s.engine || r.engine || 'llama.cpp', 'engine');
        if(s.matebook_backend){ stat(c, 'MateBook backend', { cpu: 'CPU', sycl: 'Iris Xe (SYCL)', vulkan: 'Iris Xe (Vulkan)' }[s.matebook_backend] || s.matebook_backend, 'backend'); }
        if(s.expert_count != null){ stat(c, 'Experts', s.expert_count + (s.expert_count_default ? ' of default ' + s.expert_count_default : ''), 'experts'); }
        if(run.end){
          stat(c, 'Peak memory', Object.keys(run.end.peak_ram_gb || {}).map(function(k){ return (HOSTS[k] || k) + ' ' + gb(run.end.peak_ram_gb[k]); }).join(', '), 'peak');
          stat(c, 'Hottest', Object.keys(run.end.max_temp_c || {}).map(function(k){ return (HOSTS[k] || k) + ' ' + Math.round(run.end.max_temp_c[k]) + ' °C'; }).join(', '), 'temp');
          stat(c, 'Throttled', run.end.throttled ? 'yes' : 'no', 'throttle', run.end.throttled);
          stat(c, 'Bot slowed', run.end.bot_slowed ? 'yes' : 'no', 'bot', run.end.bot_slowed);
        }
        chart(c, run.series || [], 'tok_s', 'Tokens per second', 'toks');
        chart(c, run.series || [], 'mac_ssd_mbs', 'Mac SSD reads (MB/s)', 'ssd');
        var jl = P.rows(c);
        (run.jobs || []).forEach(function(j){
          var v = j.verdict && typeof j.verdict === 'object' ? j.verdict.decision + (j.verdict.reason ? ': ' + j.verdict.reason : '') : (j.verdict || '');
          var li = P.row(jl, (j.job_set || 'job') + ' ' + j.job_n, j.wall_ms != null ? (j.wall_ms / 1000).toFixed(1) + ' s' : '',
            v, [j.tok_s != null ? j.tok_s + ' tok/s' : '', j.ttft_ms != null ? 'first word ' + (j.ttft_ms / 1000).toFixed(1) + ' s' : '',
                j.prompt_ms != null ? 'prompt ' + (j.prompt_ms / 1000).toFixed(1) + ' s' : '', j.ssd_read_pct != null ? j.ssd_read_pct + '% from SSD' : '',
                j.bot_preempted ? 'bot went first' : '', j.redo ? 'redone' : ''].filter(Boolean).join(' · '));
          if(j.status === 'too_slow'){ P.pill(li.querySelector('.p-row-top'), 'too slow', ''); }
          else if(j.agree != null){ P.pill(li.querySelector('.p-row-top'), j.agree ? 'agrees' : 'differs', j.agree ? 'ok' : 'bad'); }
        });
        (run.notes || []).forEach(function(n){ c.appendChild(P.el('div', 'p-row-meta', 'Note: ' + n.text)); });
        (run.bot_jobs || []).forEach(function(b){ c.appendChild(P.el('div', 'p-row-meta', 'Bot job: ' + b.what + (b.waited_s != null ? ', run waited ' + b.waited_s + ' s' : ''))); });
      }).catch(function(){});
    }
    function load(){
      return P.ask('/panel/lab/history').then(function(r){
        rows = r.status === 200 ? (r.body.rows || []) : [];
        draw();
      });
    }
    body.appendChild(P.el('p', 'p-empty', 'Loading…'));
    load().catch(function(){ body.textContent = ''; body.appendChild(P.el('p', 'p-empty', 'The bot did not answer.')); });
  }

  /* A small line chart as SVG elements: one series over the run's time */
  function chart(parent, series, key, title, learn){
    var pts = series.filter(function(p){ return p[key] != null; });
    var box = P.el('div', 'lab-chart');
    term(box, title, learn, 'div');
    explain(box, learn);
    parent.appendChild(box);
    if(pts.length < 2){ box.appendChild(P.el('p', 'p-empty', 'Not enough samples.')); return; }
    var ns = 'http://www.w3.org/2000/svg', W = 600, H = 140, pad = 28;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', title);
    var t0 = Date.parse(pts[0].ts), t1 = Date.parse(pts[pts.length - 1].ts) || t0 + 1;
    var max = Math.max.apply(null, pts.map(function(p){ return p[key]; })) || 1;
    var d = pts.map(function(p, i){
      var x = pad + (W - pad - 6) * ((Date.parse(p.ts) - t0) / Math.max(1, t1 - t0));
      var y = H - 18 - (H - 30) * (p[key] / max);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
    var axis = document.createElementNS(ns, 'path');
    axis.setAttribute('d', 'M' + pad + ' 8 V' + (H - 18) + ' H' + (W - 6));
    axis.setAttribute('class', 'lab-axis');
    svg.appendChild(axis);
    var line = document.createElementNS(ns, 'path');
    line.setAttribute('d', d);
    line.setAttribute('class', 'lab-line');
    svg.appendChild(line);
    [[max, 14], [0, H - 18]].forEach(function(l){
      var t = document.createElementNS(ns, 'text');
      t.setAttribute('x', 2); t.setAttribute('y', l[1]);
      t.setAttribute('class', 'lab-tick');
      t.textContent = Math.round(l[0]);
      svg.appendChild(t);
    });
    var end = document.createElementNS(ns, 'text');
    end.setAttribute('x', W - 6); end.setAttribute('y', H - 2);
    end.setAttribute('text-anchor', 'end');
    end.setAttribute('class', 'lab-tick');
    end.textContent = secs((t1 - t0) / 1000);
    svg.appendChild(end);
    box.appendChild(svg);
  }

  /* ---------- Chat with Qwen ---------- */
  var chatTimer = null;
  function renderChat(root){
    clearTimeout(chatTimer);
    var c = P.card(root, 'Chat with Qwen');
    c.classList.add('p-chat-card');
    var about = P.el('p', 'p-muted p-chat-about', 'Qwen 35B on the Mac, the same copy the inbox job keeps loaded. ' +
      'It never loads a model for you and never falls back to Claude: the bot\'s own jobs go first.');
    c.appendChild(about);
    var status = P.el('div', 'qc-status');
    var dot = P.el('span', 'p-pill');
    var why = P.el('span', 'qc-why');
    status.appendChild(dot); status.appendChild(why);
    c.appendChild(status);
    var wrap = P.el('div', 'p-chat-wrap');
    var list = P.el('div', 'p-chat');
    list.setAttribute('aria-live', 'polite');
    wrap.appendChild(list);
    c.appendChild(wrap);

    var box = P.el('form', 'p-chat-box');
    var input = P.el('textarea', 'p-chat-input');
    input.rows = 1;
    input.maxLength = 4000;
    input.placeholder = 'Ask Qwen';
    input.setAttribute('aria-label', 'Message to Qwen');
    box.appendChild(input);
    var bar = P.el('div', 'p-chat-bar');
    var harder = false;
    var hw = P.el('div', 'qc-harder');
    var sw = P.el('button', 'p-switch');
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', 'false');
    sw.setAttribute('aria-label', 'Think harder');
    sw.appendChild(P.el('span', 'p-switch-knob'));
    sw.addEventListener('click', function(){ harder = !harder; sw.setAttribute('aria-checked', harder ? 'true' : 'false'); });
    hw.appendChild(sw);
    hw.appendChild(P.el('span', 'qc-harder-text', 'Think harder'));
    bar.appendChild(hw);
    var stop = P.el('button', 'p-btn qc-stop', 'Stop');
    stop.type = 'button';
    stop.hidden = true;
    bar.appendChild(stop);
    var clear = P.el('button', 'p-btn qc-clear', 'New chat');
    clear.type = 'button';
    bar.appendChild(clear);
    var go = P.el('button', 'p-chat-send', '↑');
    go.type = 'submit';
    go.setAttribute('aria-label', 'Send');
    go.title = 'Send';
    bar.appendChild(go);
    box.appendChild(bar);
    c.appendChild(box);

    var last = null, answering = false, sending = false, thinkTokens = 1024, harderTokens = 4096;
    function alive(){ return document.body.contains(c); }
    function grow(){ input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 220) + 'px'; }
    function canSend(){ go.disabled = sending || answering || !input.value.trim() || !(last && (last.current || (last.ready && last.ready.ok))); }
    function near(){ return list.scrollHeight - list.scrollTop - list.clientHeight < 120; }
    function speed(m){
      var bits = [];
      if(m.tok_s != null){ bits.push((Math.round(m.tok_s * 10) / 10) + ' tok/s'); }
      if(m.seconds != null){ bits.push(secs(m.seconds)); }
      if(m.think_harder){ bits.push('thought harder'); }
      return bits.join(' · ');
    }
    function thinking(parent, text, open){
      if(!text){ return; }
      var d = P.el('details', 'qc-think');
      if(open){ d.open = true; }
      d.appendChild(P.el('summary', '', 'Thinking (' + text.length.toLocaleString() + ' characters)'));
      d.appendChild(P.el('div', 'qc-think-text', text));
      parent.appendChild(d);
    }
    function msg(m){
      var you = m.who === 'you';
      var n = P.el('div', 'p-msg ' + (you ? 'you' : 'bot'));
      if(you){
        n.appendChild(P.el('div', 'p-bubble', m.text));
        if(m.think_harder){ var f = P.el('div', 'p-msg-foot'); f.appendChild(P.el('span', 'p-chat-tag', 'think harder')); n.appendChild(f); }
        return n;
      }
      thinking(n, m.think, false);
      if(m.text){ n.appendChild(P.el('div', 'p-msg-text qc-text', m.text)); }
      if(m.why){ n.appendChild(P.el('div', 'qc-stopped', m.why)); }
      var foot = P.el('div', 'p-msg-foot');
      var tag = P.el('span', 'p-chat-tag', 'Qwen (Mac)');
      foot.appendChild(tag);
      var sp = speed(m);
      if(sp){ foot.appendChild(P.el('span', 'p-msg-at', sp)); }
      n.appendChild(foot);
      return n;
    }
    function live(cur){
      var n = P.el('div', 'p-msg bot qc-live');
      var words = { starting: 'Starting…', thinking: 'Thinking…', writing: 'Writing…', done: 'Done', stopped: 'Stopped' };
      thinking(n, cur.think, cur.state === 'thinking');
      if(cur.text){ n.appendChild(P.el('div', 'p-msg-text qc-text', cur.text)); }
      if(!cur.text && cur.state !== 'stopped'){
        var t = P.el('div', 'p-chat-typing'); t.appendChild(P.el('i')); t.appendChild(P.el('i')); t.appendChild(P.el('i'));
        n.appendChild(t);
      }
      if(cur.why){ n.appendChild(P.el('div', 'qc-stopped', cur.why)); }
      var foot = P.el('div', 'p-msg-foot');
      foot.appendChild(P.el('span', 'p-chat-tag', words[cur.state] || 'Working…'));
      var bits = [];
      if(cur.tok_s != null){ bits.push((Math.round(cur.tok_s * 10) / 10) + ' tok/s'); }
      else if(cur.for_s > 1 && (cur.think || cur.text)){
        /* a rough number while it streams: about 4 characters a token */
        bits.push('about ' + Math.round(((cur.think || '').length + (cur.text || '').length) / 4 / cur.for_s) + ' tok/s');
      }
      if(cur.for_s != null){ bits.push(secs(cur.for_s)); }
      if(cur.think_harder){ bits.push('thinking harder'); }
      if(bits.length){ foot.appendChild(P.el('span', 'p-msg-at', bits.join(' · '))); }
      n.appendChild(foot);
      return n;
    }
    function showStatus(d){
      var r = d.ready, kind = '', word = '', text = '';
      if(d.current){ kind = 'ok'; word = 'Answering'; text = ''; }
      else if(!r){ kind = ''; word = 'Checking'; }
      else if(r.ok){ kind = 'ok'; word = 'Ready'; text = 'Thinking up to ' + thinkTokens.toLocaleString() + ' tokens, ' + harderTokens.toLocaleString() + ' with Think harder.'; }
      else if(r.state === 'busy'){ kind = ''; word = 'Busy'; text = r.why; }
      else if(r.state === 'not_loaded'){ kind = ''; word = 'Not loaded'; text = r.why; }
      else { kind = 'bad'; word = 'Mac offline'; text = r.why; }
      text = String(text || '').replace(/^(Mac offline|Busy):\s*/, '');
      if(text){ text = text.charAt(0).toUpperCase() + text.slice(1); }
      dot.className = 'p-pill ' + kind;
      dot.textContent = word;
      why.textContent = text || '';
    }
    function draw(d){
      var stick = near();
      var openThinks = [];
      list.querySelectorAll('details.qc-think').forEach(function(x, i){ if(x.open){ openThinks.push(i); } });
      list.textContent = '';
      var ms = d.messages || [];
      if(!ms.length && !d.current){
        var e = P.el('div', 'p-chat-empty');
        e.appendChild(P.el('h3', '', 'Ask Qwen anything'));
        e.appendChild(P.el('p', 'p-muted', 'Kept in the bot\'s memory only, until New chat or a restart. No tools, no web.'));
        list.appendChild(e);
      }
      ms.forEach(function(m){ list.appendChild(msg(m)); });
      if(d.current){ list.appendChild(live(d.current)); }
      list.querySelectorAll('details.qc-think').forEach(function(x, i){ if(openThinks.indexOf(i) >= 0){ x.open = true; } });
      if(stick){ list.scrollTop = list.scrollHeight; }
    }
    function poll(){
      if(!alive()){ return; }
      P.ask('/panel/qwen').then(function(r){
        if(!alive()){ return; }
        if(r.status !== 200 || !r.body){ throw new Error('bad'); }
        var d = r.body;
        last = d;
        if(d.think_tokens){ thinkTokens = d.think_tokens; }
        if(d.think_harder_tokens){ harderTokens = d.think_harder_tokens; }
        answering = !!d.current;
        stop.hidden = !answering;
        clear.disabled = answering;
        showStatus(d);
        draw(d);
        canSend();
        chatTimer = setTimeout(poll, answering ? 350 : 5000);
      }).catch(function(e){
        if(!alive() || e.message === 'signed out'){ return; }
        dot.className = 'p-pill bad'; dot.textContent = 'Bot not answering';
        why.textContent = 'The bot did not answer. Trying again.';
        chatTimer = setTimeout(poll, 5000);
      });
    }
    function send(){
      var text = input.value.trim();
      if(!text || sending || answering){ return; }
      sending = true; canSend();
      P.press('qwen_send', { text: text, think_harder: harder }, go).then(function(r){
        sending = false;
        if(r.status === 200 && r.body && r.body.started){
          input.value = ''; grow();
          clearTimeout(chatTimer); poll();
        } else if(r.status === 200 && r.body){
          P.say(r.body.why || 'Qwen could not take that.', true);
          clearTimeout(chatTimer); poll();
        }
        canSend();
      }, function(){ sending = false; canSend(); });
    }
    box.addEventListener('submit', function(e){ e.preventDefault(); send(); });
    input.addEventListener('input', function(){ grow(); canSend(); });
    input.addEventListener('keydown', function(e){
      if(e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); send(); }
    });
    stop.addEventListener('click', function(){
      P.press('qwen_stop', {}, stop).then(function(){ clearTimeout(chatTimer); poll(); }, function(){});
    });
    clear.addEventListener('click', function(){
      P.press('qwen_clear', {}, clear).then(function(r){
        if(r.status === 200 && r.body && r.body.ok === false && r.body.why){ P.say(r.body.why, true); }
        clearTimeout(chatTimer); poll();
      }, function(){});
    });
    canSend();
    poll();
  }

  P.section({ id: 'lab', render: function(root){
    clearTimeout(timer);
    clearTimeout(chatTimer);
    var view = (location.hash.split('/')[1] || 'now');
    if(view === 'live'){ renderLive(root); }
    else if(view === 'history'){ renderHistory(root); }
    else if(view === 'chat'){ renderChat(root); }
    else { renderNow(root); }
  }});
})();
