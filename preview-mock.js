/* PREVIEW ONLY: stands in for assistant-login.js with made-up data, so the Now view can be looked at
   without the bot. Not part of the site. */
window.AssistantLogin = (function(){
  var now = Date.now(), H = 3600000, M = 60000;
  function iso(ms){ return new Date(ms).toISOString(); }
  function day(off){ var d = new Date(now + off * 24 * H); return d.toISOString().slice(0, 10); }
  var data = {
    '/panel/home': { device: { label: 'Preview' }, paused: false },
    '/panel/pulse': {
      now: iso(now),
      deadlines: { on: true, items: [
        { title: 'Homework 12: Thermochemistry', course: 'CHEM 1035', due: iso(now + 2 * H + 41 * M), all_day: false, lockdown: false, done: false },
        { title: 'Reading quiz 9', course: 'ECON 2005', due: iso(now + 9 * H + 5 * M), all_day: false, lockdown: true, done: false },
        { title: 'Lab report 6', course: 'CHEM 1045', due: iso(now + 4 * H), all_day: false, lockdown: false, done: true },
        { title: 'WebAssign 14.3', course: 'MATH 1226', due: iso(now + 26 * H), all_day: false, lockdown: false, done: false },
        { title: 'Design log 5', course: 'ENGE 1216', due: iso(now + 3 * 24 * H + 2 * H), all_day: false, lockdown: false, done: false },
        { title: 'Final reflection', course: 'ENGE 1216', due: iso(now + 6 * 24 * H), all_day: true, lockdown: false, done: false }
      ]},
      tests: [
        { class: 'ECON 2005', title: 'Final exam', date: day(1), time: '10:05', kind: 'final', final: true },
        { class: 'MATH 1226', title: 'Final exam', date: day(3), time: '13:05', kind: 'final', final: true },
        { class: 'CHEM 1035', title: 'Final exam', date: day(5), time: '10:05', kind: 'final', final: true }
      ],
      doing: {
        paused: false,
        jobs: [{ n: 41, job: 'Sort new course mail', kind: 'mail', status: 'running', since: iso(now - 4 * M).slice(0, 16).replace('T', ' ') }],
        long_jobs: [],
        chat: false,
        heartbeat: { mode: 'on', counts: { texted: 3, quiet: 11, held: 1 }, next: iso(now + 17 * M + 20000), snoozed_until: null,
          latest: { run: '1:30 PM', kind: 'sent', did: 'texted you', why: 'Homework 12 is due in under 3 hours and is not checked off.', text: '' } }
      },
      texts: [
        { from: 'assistant', at: iso(now - 12 * M), text: 'Homework 12 is due at 11:59 tonight. Want me to block 8 to 10 for it?', media: false },
        { from: 'you', at: iso(now - 10 * M), text: 'yeah do that', media: false },
        { from: 'assistant', at: iso(now - 9 * M), text: 'Done. 8 to 10 PM is Chem on your tracker.', media: false },
        { from: 'you', at: iso(now - 50 * M), text: 'what time is my econ final', media: false }
      ].reverse().reverse(),
      snooze_hours: [1, 2, 4]
    },
    '/panel/today': {
      day: day(0), can_fill: true, now_slot: 2,
      key: [{ code: 'S', name: 'Study' }, { code: 'C', name: 'Class' }],
      slots: [{ time: '12:00 PM', value: 'C' }, { time: '12:30 PM', value: '' }, { time: '1:00 PM', value: 'S' }, { time: '1:30 PM', value: '' }],
      todos: [{ text: 'Chem homework 12', open: true }, { text: 'Print Calc formula sheet', open: true }, { text: 'Email TA about lab grade', open: false }]
    },
    '/panel/waiting': { waiting: [] }
  };
  data['/panel/pulse'].texts.sort(function(a, b){ return b.at < a.at ? -1 : 1; });
  function call(path){
    var body = data[path];
    if(path.indexOf('/panel/do/') === 0){ body = { ok: true, said: 'ok', started: true }; }
    return Promise.resolve({ status: body ? 200 : 404, body: body || {} });
  }
  return { api: '', call: call, has: function(){ return true; }, forget: function(){}, signOut: function(){ return Promise.resolve(); },
    wire: function(){ return { say: function(){}, reset: function(){} }; } };
})();
