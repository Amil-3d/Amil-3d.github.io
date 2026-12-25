/* The motor math behind motor.html. No page code in here, so it also runs in node (motor-check.mjs).
     analyse(design)      everything about one design at its battery voltage, load and cooling
     curve(design, a)     torque, current, efficiency and what it can hold all day, against speed
     warm(design, a)      winding temperature against time at the load
     REAL                 motors with published numbers; compare(motor) runs the model on one
   Lengths in a design are mm. Inside, everything is SI.

   How it works, in order:
   1. Field in the air gap: the exact 2D solution for magnets on a round rotor (Laplace's equation in rings), one harmonic
      at a time. Slot openings are added as a slightly longer gap (Carter).
   2. Flux through one tooth, then through a phase: turns x teeth x winding factor.
   3. Steel: how much of the magnets' push is spent on teeth, yoke and rotor ring, from a measured B-H curve.
   4. Kv, torque per amp, resistance and inductance follow from 2, the wire and the slots.
   5. Heat: I squared R in the copper, hysteresis and eddy currents in the steel, and two lumps (copper, then the rest)
      that pass it to the air. */

const PI = Math.PI, MU0 = 4e-7 * PI, MUR = 1.05;
const RHO = 1.72e-8, CU_TC = .00393, CU_DENSITY = 8960;

/* Br is the middle of the range K&J Magnetics lists; hot is the most the grade is sold for */
export const MAGNETS = {
  N35: { br: 1.19, hot: 80 }, N42: { br: 1.31, hot: 80 }, N45: { br: 1.35, hot: 80 }, N48: { br: 1.40, hot: 80 },
  N52: { br: 1.465, hot: 80 }, N42SH: { br: 1.315, hot: 150 }
};
/* W/kg = kh f B^2 + ke f^2 B^2. The 0.2 and 0.35 mm rows are fitted to Tata NO20 and AK M-19 datasheets, 0.5 mm is M-19
   scaled by thickness squared, and plain steel is worked out from its resistivity. */
export const STEELS = {
  s20: { name: 'Electrical steel, 0.2 mm', kh: .0184, ke: 2.4e-5, rho: 7600, stack: .94 },
  s35: { name: 'Electrical steel, 0.35 mm', kh: .0191, ke: 7.6e-5, rho: 7650, stack: .96 },
  s50: { name: 'Electrical steel, 0.5 mm', kh: .021, ke: 1.5e-4, rho: 7700, stack: .97 },
  mild: { name: 'Laser-cut plain steel, 0.76 mm', kh: .05, ke: 8.6e-4, rho: 7850, stack: .96 },
  none: { name: 'Printed plastic, no steel', kh: 0, ke: 0, rho: 1240, stack: 1 }
};
/* still air covers a motor on a bench; the others are typical, not measured on yours */
export const COOLING = { still: { name: 'Still air', h: 14 }, mount: { name: 'Bolted to metal', h: 40 }, prop: { name: 'Air from a propeller', h: 85 } };
export const COMBOS = [[9, 6], [9, 8], [9, 12], [12, 8], [12, 10], [12, 14], [12, 16], [18, 16], [18, 20], [18, 24], [24, 22], [24, 28], [36, 40], [36, 42]];

const BH = [[0, 0], [20, .076], [50, .59], [70, .84], [100, 1.04], [150, 1.19], [200, 1.26], [400, 1.36], [800, 1.43], [1500, 1.49],
  [2500, 1.55], [5000, 1.64], [7500, 1.71], [10000, 1.76], [20000, 1.88], [60000, 2.03]];
function hOf(b){
  b = Math.abs(b);
  for(let i = 1; i < BH.length; i++){
    if(b <= BH[i][1]){ const [h0, b0] = BH[i - 1], [h1, b1] = BH[i]; return h0 + (h1 - h0) * (b - b0) / (b1 - b0); }
  }
  return 60000 + (b - 2.03) / MU0;                 /* fully saturated: no better than air from here */
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* Which phase each tooth belongs to and which way it is wound, for one coil on every tooth */
export function winding(S, P){
  const p = P / 2, coils = [];
  for(let i = 0; i < S; i++){
    const a = ((i * p * 360 / S) % 360 + 360) % 360, k = Math.round(a / 60) % 6;
    coils.push([[0, 1], [2, -1], [1, 1], [0, -1], [2, 1], [1, -1]][k]);
  }
  /* angles that fall exactly between two sectors would be split unevenly; nudge them all by the same amount */
  const count = [0, 1, 2].map(f => coils.filter(c => c[0] === f).length);
  if(count.some(n => n !== S / 3)){
    for(let i = 0; i < S; i++){
      const a = ((i * p * 360 / S + 30 - 1e-6) % 360 + 360) % 360;
      coils[i] = [[0, 1], [2, -1], [1, 1], [0, -1], [2, 1], [1, -1]][Math.floor(a / 60) % 6];
    }
  }
  const vec = [0, 1, 2].map(f => {
    let x = 0, y = 0, n = 0;
    coils.forEach(([ph, s], i) => { if(ph === f){ const a = i * p * 2 * PI / S; x += s * Math.cos(a); y += s * Math.sin(a); n++; } });
    return { mag: Math.hypot(x, y) / (n || 1), n };
  });
  const kd = vec[0].mag, ok = vec.every(v => v.n === S / 3 && Math.abs(v.mag - kd) < 1e-6 && kd > .4);
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  return { coils, kd, kp: Math.abs(Math.sin(p * PI / S)), kw: kd * Math.abs(Math.sin(p * PI / S)), ok,
    cogs: S * P / gcd(S, P),                        /* cogging steps per turn: more is smoother */
    pull: gcd(S, P) < 2 };                          /* true: the magnets pull the rotor to one side */
}

/* Peak radial field of harmonic nu at radius Rs, for radially magnetized arcs between Rm and Rr. m is the magnetization's
   amplitude (A/m). steel: is there a steel stator inside; iron: a steel ring outside. */
function ringField(nu, m, Rs, Rm, Rr, steel, iron){
  const c = m / (MUR * (1 - nu * nu));
  /* lengths over Rm keeps the powers sane. air: A(x^nu - k x^-nu), k = Rs^2nu with steel, 0 without */
  const s = Rs / Rm, q = Rr / Rm, k = steel ? Math.pow(s, 2 * nu) : 0;
  /* magnet: phi = a x^nu + b x^-nu + c x (times Rm) */
  const qn = Math.pow(q, nu), qi = 1 / qn;
  /* at Rr: iron -> phi = 0. No iron -> phi and B continuous with C x^-nu outside: -MUR phi' + m = nu phi / q */
  let r1, r2, r3;                                   /* r1 a + r2 b = r3 */
  if(iron){ r1 = qn; r2 = qi; r3 = -c * q; }
  else{ r1 = qn * (MUR + 1) * nu / q; r2 = qi * (1 - MUR) * nu / q; r3 = m - MUR * c - nu * c; }
  /* at 1: A(1-k) = a + b + c   and   nu A (1+k) = MUR nu (a - b) + MUR c - m */
  /* A from the first, put in the second: a (T - MUR nu) + b (T + MUR nu) = MUR c - m - T c,  T = nu (1+k)/(1-k) */
  const t = nu * (1 + k) / (1 - k), m1 = t - MUR * nu, m2 = t + MUR * nu, m3 = MUR * c - m - t * c;
  const det = r1 * m2 - r2 * m1, a = (r3 * m2 - r2 * m3) / det, b = (r1 * m3 - r3 * m1) / det;
  const A = (a + b + c) / (1 - k);
  return x => -MU0 * nu * A * (Math.pow(x / Rm, nu - 1) + k * Math.pow(x / Rm, -nu - 1));
}

/* Three numbers the maths cannot give. Each was picked once, for all the motors in REAL together, never per motor.
   FLUX: field leaks past the ends and between the teeth, and gaps are never perfect (Speiser's finite-element run was also 12%
   high). WIRE: loose turns, joins and leads. STRIP: cut, stacked steel in a real field wastes more than its datasheet strip. */
export const FLUX = .88, WIRE = 1.18, STRIP = 2.8;
/* a hobby speed controller switches in six steps, which spins a motor 3/pi faster than its peak voltage says */
export const SIX = PI / 3;

export const FIRST = { slots: 12, poles: 14, stator: 50, stack: 15, gap: .8, magnet: 3, cover: .85, flat: true, grade: 'N42', ring: 3, iron: true,
  tooth: 5.2, yoke: 4, tip: 1.2, opening: 3, turns: 24, wire: .6, strands: 1, join: 'wye', parallel: 1, steel: 's35',
  volts: 12, load: .15, amps: 20, cooling: 'still', air: 25, limit: 110 };

export function shape(d){                           /* the round numbers everything else is drawn and worked out from, mm */
  /* a flat magnet cannot follow the ring, so its corners stand off and the space behind it is glue. sag is that extra air */
  const Rs = d.stator / 2, Rm = Rs + d.gap, w = 2 * PI * Rm / d.poles * d.cover, sag = d.flat ? w * w / (8 * Rm) : 0;
  const Rr = Rm + d.magnet + sag, Ro = Rr + d.ring;
  const Ry = Rs - d.tip - slotDepth(d), Ri = Math.max(1, Ry - d.yoke);
  return { Rs, Rm, Rr, Ro, Ry, Ri, sag, magW: w, hs: slotDepth(d) };
}
function slotDepth(d){                              /* as deep as the teeth allow before they run into each other, or as asked */
  const Rs = d.stator / 2, meet = d.tooth / 2 / Math.tan(PI / d.slots) + .8;
  const free = Rs - d.tip - Math.max(meet, d.yoke + (d.bore || 0));
  return Math.max(1, d.depth ? Math.min(d.depth, free) : Math.min(free, d.stator * .18));
}

const slotArea = (d, g) => PI / d.slots * ((g.Rs - d.tip) ** 2 - g.Ry ** 2) - d.tooth * g.hs;   /* mm2, one whole slot */
/* false: the teeth and the yoke have run into each other, so there is no real shape and none of the numbers mean anything */
export function fits(d){ const g = shape(d); return g.hs >= 2 && slotArea(d, g) >= 1; }

/* a motor that cannot turn its load is worked out with the winding warm, the same 80 C as the burst line on the chart */
const WARM = 80;
export function analyse(d, opt = {}){
  const g = shape(d), S = d.slots, P = d.poles, p = P / 2, w = winding(S, P), st = STEELS[d.steel], steel = d.steel !== 'none';
  const mm = 1e-3, L = d.stack * mm, Rs = g.Rs * mm, Rm = (g.Rm + g.sag) * mm, Rr = g.Rr * mm, bt = d.tooth * mm, hs = g.hs * mm;
  const mag = MAGNETS[d.grade], magT = opt.magT ?? 40, Br = mag.br * (1 - .0012 * (magT - 20));
  const gm = (d.gap + g.sag + d.magnet / MUR) * mm, pitch = 2 * PI * Rs / S, bo = Math.min(d.opening * mm, pitch * .9);

  /* 1. field */
  let carter = 1;
  if(steel){ const u = bo / 2 / gm, y = 4 / PI * (u * Math.atan(u) - Math.log(Math.sqrt(1 + u * u))); carter = pitch / (pitch - y * gm); }
  const Re = Rs - (carter - 1) * gm, waves = [];
  for(let n = 1; n <= 13; n += 2){
    const m = 4 * Br / (PI * MU0 * n) * Math.sin(n * PI * d.cover / 2), f = ringField(n * p, m, Re, Rm, Rr, steel, d.iron);
    waves.push({ n, b: f(Rs), at: f });
  }
  /* 2. flux through one tooth, magnet dead ahead */
  const through = (wv, r) => 2 * wv.at(r) * r * L / (wv.n * p) * Math.sin(wv.n * p * PI / S);
  let phi1, phiPk;
  if(steel){ phi1 = through(waves[0], Rs); phiPk = waves.reduce((s, v) => s + through(v, Rs), 0); }
  else{                                             /* no steel: turns deeper in the slot see less, so average over the depth */
    phi1 = 0; phiPk = 0;
    for(let i = 0; i < 12; i++){ const r = Rs - (d.tip * mm) - hs * (i + .5) / 12; phi1 += through(waves[0], r) / 12; waves.forEach(v => { phiPk += through(v, r) / 12; }); }
  }
  phi1 = Math.abs(phi1) * FLUX; phiPk = Math.abs(phiPk) * FLUX;

  /* 3. steel. Per pole: one tooth, half the yoke's path and half the ring's */
  const At = bt * L * st.stack, Ay = d.yoke * mm * L * st.stack, Ar = d.ring * mm * L * 1.15;
  const polePhi = FLUX * waves.reduce((s, v) => s + 2 * v.b * Rs * L / (v.n * p), 0);
  const push = Br * d.magnet * mm / (MU0 * MUR);
  const steelDrop = (f, extra) => {
    const bT = steel ? Math.hypot(f * phiPk, extra) / At : 0, bY = steel ? Math.hypot(f * phiPk, extra) / 2 / Ay : 0;
    const bR = d.iron ? Math.abs(f * polePhi) / 2 / Ar : 0;
    const drop = hOf(bT) * (hs + d.tip * mm) * (steel ? 1 : 0) + hOf(bY) * PI * (g.Ry - d.yoke / 2) * mm / P * (steel ? 1 : 0) + hOf(bR) * PI * (g.Rr + d.ring / 2) * mm / P * (d.iron ? 1 : 0);
    return { bT, bY, bR, left: 1 - drop / push };
  };
  const settle = extra => {                         /* flux as a share of what perfect steel would give */
    let lo = 0, hi = 1;
    for(let i = 0; i < 40; i++){ const f = (lo + hi) / 2; if(steelDrop(f, extra).left > f){ lo = f; } else { hi = f; } }
    return lo;
  };
  const share0 = settle(0), iron = steelDrop(share0, 0);

  /* 4. electrical */
  const series = d.turns * S / 3 / d.parallel, lambda = share0 * series * w.kd * phi1;       /* Wb-turns, peak, one phase */
  const root = d.join === 'wye' ? Math.sqrt(3) : 1;
  const Ke = root * p * lambda, kv = 60 / (2 * PI * Ke);                                       /* V per rad/s between two leads */
  const area = d.strands * PI / 4 * (d.wire * mm) ** 2;
  const slotA = slotArea(d, g);
  const fill = 2 * d.turns * area * 1e6 / slotA;
  const coilW = clamp(slotA / g.hs / 2 * clamp(fill / .45, .3, 1), .3, 60) * mm;               /* how thick the winding gets */
  const turnL = 2 * (L + bt) + PI * (coilW + .6e-3);
  const wireL = d.turns * S * turnL * d.strands, copper = d.turns * S * turnL * area * CU_DENSITY;
  const Rph = WIRE * RHO * d.turns * S / 3 * turnL / area / d.parallel ** 2;
  const Rll20 = d.join === 'wye' ? 2 * Rph : 2 / 3 * Rph;
  /* inductance of a tooth: across the gap, plus across the slot */
  const Pgap = MU0 * (pitch - bo) * L / (carter * gm), slotW = slotA / g.hs * mm;
  const Pslot = steel ? 2 * MU0 * L * (hs / (3 * slotW) + d.tip * mm / bo) : MU0 * L * .6;
  const Ltooth = (steel ? Pgap + Pslot : Pslot * 2), Lph = d.turns ** 2 * S / 3 / d.parallel ** 2 * Ltooth * 1.05;
  const Lll = d.join === 'wye' ? 2 * Lph : 2 / 3 * Lph;

  /* torque per amp drops when the coils' own flux adds to the teeth */
  const amps2tooth = (d.join === 'wye' ? 2 / Math.sqrt(3) : 2 / 3) / d.parallel;               /* amps in at the leads -> peak in a coil */
  const known = [1], keptAt = j => known[j] ??= settle(.1 * 1.25 ** j * amps2tooth * d.turns * Ltooth) / share0;
  const kept = I => {                               /* asked for thousands of times, so worked out at steps and joined up */
    if(!steel || I <= .1){ return 1; }
    const x = Math.log(I / .1) / Math.log(1.25), j = Math.floor(x), lo = .1 * 1.25 ** j;
    return keptAt(j) + (keptAt(j + 1) - keptAt(j)) * (I - lo) / (lo * .25);
  };
  const torqueAt = I => Ke * kept(I) * I;

  /* 5. losses */
  const mTeeth = S * bt * (hs + d.tip * mm) * L * st.stack * st.rho, mYoke = PI * ((g.Ry * mm) ** 2 - (g.Ri * mm) ** 2) * L * st.stack * st.rho;
  const ironLoss = rpm => {
    const f = rpm / 60 * p, k = st.kh * f + st.ke * f * f;
    return STRIP * k * (mTeeth * iron.bT ** 2 + mYoke * iron.bY ** 2);
  };
  const rub = 6e-4 * (g.Ro / 25) ** 2;                                                         /* two small ball bearings, N m */
  const drag = rpm => { const om = rpm * PI / 30; return ironLoss(rpm) + (om ? rub * om : 0) + 1.2e-9 * (g.Ro / 25) ** 4 * (om ** 2.8) * 1e-1; };
  const dragT = rpm => rpm < 1 ? rub + ironLoss(60) / (2 * PI) : drag(rpm) / (rpm * PI / 30);

  /* heat path */
  const cool = COOLING[d.cooling], Ro = g.Ro * mm, Lcase = L + .012;
  const caseA = 2 * PI * Ro * Lcase + 2 * PI * Ro * Ro;
  const wallA = S * 2 * (hs + bt / 2) * L, Rwind = .0062 / wallA;   /* 62 cm2 K/W for the wire bundle and slot liner, set by Speiser's stall test */
  const spinH = rpm => cool.h + 5 * Math.sqrt(rpm * PI / 30 * Ro);
  const Rair = rpm => 1 / (spinH(rpm) * caseA);
  const mMag = PI * (Rr * Rr - Rm * Rm) * d.cover * L * 7500, mRing = PI * (Ro * Ro - Rr * Rr) * L * (d.iron ? 7850 : 1270);
  const mStator = mTeeth + mYoke, mass = copper + mMag + mRing + mStator;
  const Ccu = copper * 385 + .15 * mStator * 480, Cst = .85 * mStator * 480 + (mMag + mRing) * 460 * .5 + 5;
  const Rhot = T => Rll20 * (1 + CU_TC * (T - 20));
  /* where the winding ends up if this never stops. volts: a stalled motor's current drops as the wire heats, so follow it */
  const heat = (I, rpm, volts) => {
    let T = d.air + 20, runaway = false;
    const pf = drag(rpm);
    for(let i = 0; i < 60; i++){ const R = Rhot(T), pc = (volts ? Math.min(I, volts / R) : I) ** 2 * R, n = d.air + pc * (Rwind + Rair(rpm)) + pf * Rair(rpm); if(n > 600 && (!volts || i > 8)){ runaway = true; T = 600; break; } if(Math.abs(n - T) < .05){ T = n; break; } T = n; }
    const Iend = volts ? Math.min(I, volts / Rhot(T)) : I;
    return { T, runaway, body: d.air + (Iend * Iend * Rhot(T) + pf) * Rair(rpm) };
  };
  /* the most current it can hold all day at a speed, before the winding or the magnets get too hot */
  const magHot = mag.hot;
  const holdAmps = rpm => {
    let lo = 0, hi = 2000;
    for(let i = 0; i < 44; i++){ const I = (lo + hi) / 2, h = heat(I, rpm); if(!h.runaway && h.T <= d.limit && h.body <= magHot){ lo = I; } else { hi = I; } }
    return lo;
  };

  /* full throttle: battery = back-EMF + I R + the reactance of the coils */
  const wantV = (rpm, I, T) => { const om = rpm * PI / 30; return Math.hypot(Ke * kept(I) * om + I * Rhot(T), I * Lll * p * om * 1); };
  const maxAmps = (rpm, T) => {                     /* current the battery can push at this speed */
    let lo = 0, hi = d.volts / Rhot(T);
    if(wantV(rpm, 0, T) >= d.volts){ return 0; }
    for(let i = 0; i < 30; i++){ const I = (lo + hi) / 2; if(wantV(rpm, I, T) < d.volts){ lo = I; } else { hi = I; } }
    return lo;
  };
  const ampsFor = Tq => {                           /* amps for a torque; Infinity when the steel gives up first */
    let hi = 1; while(torqueAt(hi) < Tq && hi < 4000){ hi *= 1.6; }
    if(hi >= 4000){ return Infinity; }
    let lo = 0; for(let i = 0; i < 30; i++){ const I = (lo + hi) / 2; if(torqueAt(I) < Tq){ lo = I; } else { hi = I; } }
    return hi;
  };
  const settleAt = (Tq, T) => {                     /* the speed where the motor pushes just as hard as the load */
    const gives = rpm => { const I = Math.min(d.amps, maxAmps(rpm, T)); return torqueAt(I) - dragT(rpm) - Tq; };
    if(gives(0) <= 0){ return null; }
    let lo = 0, hi = kv * d.volts * 1.02;
    for(let i = 0; i < 34; i++){ const n = (lo + hi) / 2; if(gives(n) > 0){ lo = n; } else { hi = n; } }
    return lo;
  };
  const at = (Tq) => {
    let T = 60, r = null;
    for(let i = 0; i < 5; i++){
      const rpm = settleAt(Tq, Math.min(T, 200));
      if(rpm === null){ const I = Math.min(d.amps, maxAmps(0, WARM)), h = heat(d.amps, 0, d.volts), pc = I * I * Rhot(WARM); return { stalled: true, rpm: 0, amps: I, T: h.T, runaway: h.runaway, body: h.body, copper: pc, iron: 0, out: 0, into: pc, eff: 0, max: Math.max(0, torqueAt(I) - dragT(0)) }; }
      const I = ampsFor(Tq + dragT(rpm)), h = heat(I, rpm), om = rpm * PI / 30, pc = I * I * Rhot(Math.min(h.T, 200)), out = Tq * om;
      r = { stalled: false, rpm, amps: I, T: h.T, runaway: h.runaway, body: h.body, copper: pc, iron: ironLoss(rpm), rub: drag(rpm) - ironLoss(rpm), out, into: out + pc + drag(rpm) };
      r.eff = r.into ? r.out / r.into : 0;
      if(Math.abs(h.T - T) < 1){ break; } T = h.T;
    }
    return r;
  };

  const free = at(0), run = at(d.load), hold0 = holdAmps(0), Km = Ke / Math.sqrt(Rll20);
  const holdRun = holdAmps(run.rpm);
  return { room: fits(d), g, w, waves, carter, share0, bT: iron.bT, bY: iron.bY, bR: iron.bR, bGap: Math.abs(waves[0].b) * FLUX * share0, lambda, Ke, kv, Km, Rph, Rll: Rll20, Lph, Lll, slotA, fill, turnL, wireL, copper, coilW: coilW * 1e3,
    mass, mMag, mRing, mStator, kept, torqueAt, ampsFor, ironLoss, drag, dragT, heat, holdAmps, maxAmps, at, free, run, Rwind, Rair, Ccu, Cst, Rhot,
    hold: { amps: hold0, torque: Math.max(0, torqueAt(hold0) - rub) }, holdRun: { amps: holdRun, torque: Math.max(0, torqueAt(holdRun) - dragT(run.rpm)) }, magHot };
}

/* against speed, for the chart: the most it can give in a burst, the most it can hold all day, and how much becomes motion */
export function curve(d, a, n = 40){
  const top = a.free.stalled ? 1 : a.free.rpm, out = [];
  for(let i = 0; i <= n; i++){
    const rpm = top * i / n, I = Math.min(d.amps, a.maxAmps(rpm, 80)), burst = Math.max(0, a.torqueAt(I) - a.dragT(rpm));
    const hI = Math.min(I, a.holdAmps(rpm)), hold = Math.max(0, a.torqueAt(hI) - a.dragT(rpm)), om = rpm * PI / 30;
    const pOut = hold * om, pIn = pOut + hI * hI * a.Rhot(80) + a.drag(rpm);
    out.push({ rpm, burst, hold, amps: I, eff: pIn ? pOut / pIn : 0 });
  }
  return out;
}
export function warm(d, a, minutes = 20, n = 80){
  const r = a.run, pf = r.stalled ? 0 : a.drag(r.rpm), Ra = a.Rair(r.rpm), dt = .25, out = [];
  let Tw = d.air, Tb = d.air, next = 0;
  out.over = null;                                  /* minutes until the winding passes the limit, if it does */
  for(let t = 0; t <= minutes * 60 + .01; t += dt){
    if(t >= next){ out.push({ t: t / 60, T: Tw, body: Tb }); next += minutes * 60 / n; }
    if(out.over === null && Tw > d.limit){ out.over = t / 60; }
    const R = a.Rhot(Math.min(Tw, 400)), pc = (r.stalled ? Math.min(d.amps, d.volts / R) : r.amps) ** 2 * R, q = (Tw - Tb) / a.Rwind;
    Tw += dt * (pc - q) / a.Ccu; Tb += dt * (q + pf - (Tb - d.air) / Ra) / a.Cst;
    if(Tw > 400){ break; }
  }
  return out;
}

/* ---- motors with published numbers ----
   known: what the source gives. guess: what it does not, so the model filled it in by one rule for all of them:
   gap 0.25 mm, magnet 55% of what is left between stator and outside, teeth 42% of the slot pitch. */
function rule(D, OD, S, P, L, more){
  const gap = .25, left = (OD - D) / 2 - gap, pitch = PI * D / S;
  return { ...FIRST, stator: D, slots: S, poles: P, stack: L, gap, magnet: +(left * .55).toFixed(2), ring: +(left * .45).toFixed(2), cover: .9, grade: 'N45', tooth: +(pitch * .42).toFixed(2),
    yoke: +(pitch * .3).toFixed(2), tip: +Math.max(.5, D * .022).toFixed(2), opening: +(pitch * .25).toFixed(2), steel: 's20', cooling: 'prop', ...more };
}
const SC = 'https://www.scorpionsystem.com/catalog/';
export const REAL = [
  { id: 'scooter60', name: 'MIT scooter hub motor, front', kind: 'Hand-built', url: 'https://scolton-www.s3.amazonaws.com/docs/SMMA_paper.pdf', kv: 47, r: .221, io: [33, 1.5],
    d: { ...FIRST, stator: 85.8, slots: 12, poles: 14, stack: 25.4, gap: 1.6, magnet: 6.4, cover: .85, grade: 'N42', ring: 6, tooth: 10, yoke: 7, tip: 2, opening: 4, turns: 15, wire: 1.024, steel: 's35', join: 'wye', volts: 33 },
    guess: 'tooth width, magnet width and ring' },
  { id: 'scooter90', name: 'MIT scooter hub motor, rear', kind: 'Hand-built', url: 'https://scolton-www.s3.amazonaws.com/docs/SMMA_paper.pdf', kv: 60 / (2 * PI * .30), r: .333, io: [33, .85],
    d: { ...FIRST, stator: 85.8, slots: 12, poles: 14, stack: 25.4, gap: 1.6, magnet: 6.4, cover: .85, grade: 'N42', ring: 6, tooth: 10, yoke: 7, tip: 2, opening: 4, turns: 22.5, wire: 1.024, steel: 's35', join: 'wye', volts: 33 },
    guess: 'tooth width, magnet width and ring' },
  { id: 'speiser', name: "Henry Speiser's actuator motor", kind: 'Hand-built', url: 'https://www.henryspeiser.com/projects/custom-motor', kv: 57.3, r: .512, drag: [1000, 14], foc: true,
    d: { ...FIRST, stator: 66.4, slots: 12, poles: 14, stack: 22.9, gap: 1.2, magnet: 3.2, cover: .82, grade: 'N42SH', ring: 3.4, tooth: 5.8, yoke: 3.2, tip: 1.5, opening: 3, turns: 20, wire: .723, steel: 'mild', join: 'wye', volts: 24 },
    guess: 'stator diameter (from the 82 mm outside)' },
  { id: 'mii2204', name: 'Scorpion MII-2204, 2300 Kv', kind: 'Drone', url: SC + 'fpv_racer/motors_6/mii_2204_2300/', kv: 2300, r: .07, io: [10, .7], d: rule(22, 27.9, 12, 14, 4.5, { turns: 11.5, strands: 4, wire: .21, join: 'delta' }) },
  { id: 's3014', name: 'Scorpion SII-3014, 1040 Kv', kind: 'Plane', url: SC + 'aeroplane/motors_1/s-30_v2/SII-3014-1040KV/', kv: 1040, r: .026, io: [10, 1.35], d: rule(30, 37.5, 12, 14, 14, { turns: 6.5, strands: 11, wire: .25, join: 'delta' }) },
  { id: 's3020a', name: 'Scorpion SII-3020, 1110 Kv', kind: 'Plane', url: SC + 'aeroplane/motors_1/s-30_v2/SII-3020-1110KV/', kv: 1110, r: .016, io: [10, 2.08], d: rule(30, 37.5, 12, 14, 20, { turns: 4, strands: 17, wire: .25, join: 'delta' }) },
  { id: 's3020b', name: 'Scorpion SII-3020, 780 Kv', kind: 'Plane', url: SC + 'aeroplane/motors_1/s-30_v2/SII-3020-780KV/', kv: 780, r: .0322, io: [10, 1.21], d: rule(30, 37.5, 12, 14, 20, { turns: 6, strands: 12, wire: .25, join: 'delta' }) },
  { id: 's4020', name: 'Scorpion SII-4020, 420 Kv', kind: 'Plane', url: SC + 'aeroplane/motors_1/sii-40/SII_4020-420/', kv: 420, r: .032, io: [10, .91], d: rule(40, 48.9, 12, 14, 20, { turns: 8.5, strands: 17, wire: .25, join: 'delta' }) },
  { id: 's4035', name: 'Scorpion SII-4035, 250 Kv', kind: 'Plane', url: SC + 'aeroplane/motors_1/sii-40/SII-4035-250/', kv: 250, r: .037, io: [10, .69], d: rule(40, 48.8, 12, 14, 35, { turns: 7.5, strands: 19, wire: .25, join: 'delta' }) },
  { id: 'hk4025', name: 'Scorpion HKIII-4025, 550 Kv', kind: 'Helicopter', url: SC + 'discontinued/motor/HKIII-40/HKIII_4025_550/', kv: 550, r: .023, io: [10, 1.65], d: rule(40, 49.98, 12, 10, 25, { turns: 6.5, strands: 22, wire: .25, join: 'delta' }) }
];
export function compare(m){
  const a = analyse({ ...m.d, load: 0 }), kv = a.kv * (m.foc ? 1 : SIX), out = { kv, r: a.Rll, kvOff: kv / m.kv - 1, rOff: a.Rll / m.r - 1, a };
  if(m.io){ out.spin = m.io[0] * m.io[1]; const n = m.io[0] * m.kv; out.spinModel = a.drag(n); }
  if(m.drag){ out.spin = m.drag[1]; out.spinModel = a.drag(m.drag[0]); }
  return out;
}
