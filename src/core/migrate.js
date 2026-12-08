// Brings a log written by older code up to the shape this code expects, as in
// Life Hub (its core/migrate.js): a change to Fred's training reaches his live
// log through here.
//
// Every device runs this on whatever it loads (engine.js), so each step must
// be pure and idempotent: two devices doing it must agree, and a step only
// touches what is still in its old shape. Bump VERSION with each step.

export const VERSION = 7;

const clone = (x) => JSON.parse(JSON.stringify(x));

// 27 Oct 2026, Fred: the efficient plan from his routine review (the "Gym
// Routine Upgrade" report). Same three days and about the same time; small
// exercises go in the rests of big ones (a shared `group` = a superset).
const PLANS = {
  push: [
    { ex: 'incline-db-chest-press', sets: 4, group: 'p1' },
    { ex: 'standing-calf-raises', sets: 4, group: 'p1', isNew: true, note: 'Knees straight, between incline sets' },
    { ex: 'db-bench-press', sets: 4, group: 'p2', isNew: true, note: 'Replaces the chest flys' },
    { ex: 'bent-over-fly-s', sets: 3, group: 'p2' },
    { ex: 'db-side-delt-raises', sets: 4, group: 'p3', isNew: true, note: 'Lateral raises: what makes shoulders look wide' },
    { ex: 'triceps-overhead-extension', sets: 3, group: 'p3' },
    { ex: 'rope-cable-pulls-triceps', sets: 2 },
  ],
  pull: [
    { ex: 'assisted-pull-ups', sets: 3, group: 'p1' },
    { ex: 'db-side-delt-raises', sets: 4, group: 'p1', isNew: true, note: 'Between pull-up sets' },
    { ex: 'lat-pulldown', sets: 3, group: 'p2', isNew: true, note: 'For the lats' },
    { ex: 'cable-face-pulls', sets: 3, group: 'p2', note: 'Moved here from push day' },
    { ex: 'cable-rows-v-bar', sets: 3 },
    { ex: 'barbell-bicep-curls-bent', sets: 3, group: 'p3' },
    { ex: 'db-shrugs', sets: 3, group: 'p3' },
  ],
  legs: [
    { ex: 'squats', sets: 4, group: 'p1' },
    { ex: 'abs', sets: 3, group: 'p1' },
    { ex: 'romanian-deadlift', sets: 4, group: 'p2', isNew: true, note: 'Start light: learn the movement first' },
    { ex: 'standing-calf-raises', sets: 4, group: 'p2', isNew: true, note: 'Replaces the seated calf machine: knees straight' },
    { ex: 'prone-hamstring-curl', sets: 4, group: 'p3' },
    { ex: 'leg-extension', sets: 4, group: 'p3' },
  ],
};

// 27 Oct 2026, later, Fred: no pairs in the plan, whether two exercises can be
// done as a superset depends on the gym (he pairs them himself in the app).
// The same exercises and sets, in the order to do them one after another.
const UNPAIRED = {
  push: [
    { ex: 'incline-db-chest-press', sets: 4 },
    { ex: 'db-bench-press', sets: 4, isNew: true, note: 'Replaces the chest flys' },
    { ex: 'db-side-delt-raises', sets: 4, isNew: true, note: 'Lateral raises: what makes shoulders look wide' },
    { ex: 'bent-over-fly-s', sets: 3 },
    { ex: 'triceps-overhead-extension', sets: 3 },
    { ex: 'rope-cable-pulls-triceps', sets: 2 },
    { ex: 'standing-calf-raises', sets: 4, isNew: true, note: 'Knees straight: a second calf day in the rotation' },
  ],
  pull: [
    { ex: 'assisted-pull-ups', sets: 3 },
    { ex: 'lat-pulldown', sets: 3, isNew: true, note: 'For the lats' },
    { ex: 'cable-rows-v-bar', sets: 3 },
    { ex: 'cable-face-pulls', sets: 3, note: 'Moved here from push day' },
    { ex: 'db-side-delt-raises', sets: 4, isNew: true, note: 'Second side-delt day in the rotation' },
    { ex: 'barbell-bicep-curls-bent', sets: 3 },
    { ex: 'db-shrugs', sets: 3 },
  ],
  legs: [
    { ex: 'squats', sets: 4 },
    { ex: 'romanian-deadlift', sets: 4, isNew: true, note: 'Start light: learn the movement first' },
    { ex: 'prone-hamstring-curl', sets: 4 },
    { ex: 'leg-extension', sets: 4 },
    { ex: 'standing-calf-raises', sets: 4, isNew: true, note: 'Replaces the seated calf machine: knees straight' },
    { ex: 'abs', sets: 3 },
  ],
};

// 6 Dec 2026, Fred: the military press had been stuck at 25 kg x 8 since
// 6 Oct, so the DB shoulder press takes its place (each arm on its own), 8-12
// reps. To keep the visit as long as before, the rope pushdowns go and the
// overhead extension drops to 2 sets: the triceps work in all three presses.
export const PUSH_DEC = {
  since: '2026-12-06',
  items: [
    { ex: 'incline-db-chest-press', sets: 4 },
    { ex: 'db-bench-press', sets: 4 },
    { ex: 'db-shoulder-press', sets: 3, isNew: true, note: 'Replaces the military press: 8-12 reps, heavier at 12' },
    { ex: 'db-side-delt-raises', sets: 4 },
    { ex: 'bent-over-fly-s', sets: 3 },
    { ex: 'triceps-overhead-extension', sets: 2 },
    { ex: 'standing-calf-raises', sets: 4 },
  ],
};

// 8 Dec 2026, Fred: winter sports in about four weeks, so until then a second
// legs day joins the rotation (legs → push → pull → ski legs: each once a week
// at 4 visits). Not heavy like legs day: quads that hold out (higher reps,
// slow on the way down), one leg at a time for balance, a held squat like the
// ski stance, hamstrings to protect the knees, and abs.
export const SKI = {
  id: 'ski',
  name: 'Ski Legs',
  short: 'Ski legs',
  until: '2027-01-03',
  plan: {
    since: '2026-12-08',
    items: [
      { ex: 'leg-press', sets: 4, note: 'Ski: 15-20 reps, 3 s on the way down' },
      { ex: 'bulgarian-split-squats', sets: 3, isNew: true, note: 'Back foot on a bench, 10 each leg' },
      { ex: 'wall-sit', sets: 3, isNew: true, note: 'Reps = seconds: 45-60 s, thighs level' },
      { ex: 'leg-extension', sets: 3, note: 'Ski: 15-20 reps' },
      { ex: 'prone-hamstring-curl', sets: 3, note: 'Protects the knees' },
      { ex: 'abs', sets: 3 },
    ],
  },
};

// 8 Dec 2026, Fred: his push of 7 Dec added weighted dips and DB flys, and
// he wants them in the plan. Chest got the most sets of all, so to keep the
// visit near an hour the incline and flat presses go to 3 sets each: 27 sets,
// in his own order of 7 Dec. Nothing is New: he has done all of them.
export const PUSH_DEC8 = {
  since: '2026-12-08',
  items: [
    { ex: 'db-bench-press', sets: 3 },
    { ex: 'db-shoulder-press', sets: 3, note: '8-12 reps, heavier at 12' },
    { ex: 'dips', sets: 3 },
    { ex: 'incline-db-chest-press', sets: 3 },
    { ex: 'db-chest-fly-s', sets: 2 },
    { ex: 'db-side-delt-raises', sets: 4 },
    { ex: 'bent-over-fly-s', sets: 3 },
    { ex: 'triceps-overhead-extension', sets: 2 },
    { ex: 'standing-calf-raises', sets: 4 },
  ],
};

// 8 Dec 2026, Fred: he leaves on Fri 8 Jan (3 days of skiing). The last ski
// legs may be Mon 4 Jan, so his legs are fresh on the slopes.
export const SKI_UNTIL = '2027-01-04';

const STEPS = {
  2(s) {
    // Fred's own log only (the demo and an empty log have other exercises).
    if (!s.exercises || !s.exercises['incline-db-chest-press'] || !Array.isArray(s.types)) return;
    if (!s.exercises['standing-calf-raises']) s.exercises['standing-calf-raises'] = { name: 'Standing Calf Raises' };
    if (!s.exercises['romanian-deadlift']) s.exercises['romanian-deadlift'] = { name: 'Romanian Deadlift' };
    for (const t of s.types) {
      if (PLANS[t.id] && !t.plan) t.plan = { since: '2026-10-27', items: clone(PLANS[t.id]) };
    }
  },
  3(s) {
    // Only a paired plan nobody has started from: a workout already laid out
    // from it keeps its pairs (Fred leaves a superset in the app if he likes).
    for (const t of Array.isArray(s.types) ? s.types : []) {
      const plan = t.plan;
      if (!plan || !UNPAIRED[t.id] || !plan.items.some((p) => p.group)) continue;
      const started = Object.values(s.sessions || {}).some((x) => x.type === t.id && x.fromPlan === plan.since);
      if (!started) plan.items = clone(UNPAIRED[t.id]);
    }
  },
  4(s) {
    // Fred's own log only, and only a push plan older than this one.
    if (!s.exercises || !s.exercises['incline-db-chest-press'] || !Array.isArray(s.types)) return;
    const push = s.types.find((t) => t.id === 'push');
    if (!push || (push.plan && push.plan.since >= PUSH_DEC.since)) return;
    if (!s.exercises['db-shoulder-press']) s.exercises['db-shoulder-press'] = { name: 'DB Shoulder Press' };
    push.plan = clone(PUSH_DEC);
  },
  5(s) {
    if (!s.exercises || !s.exercises['incline-db-chest-press'] || !Array.isArray(s.types)) return;
    if (s.types.some((t) => t.id === SKI.id)) return;
    if (!s.exercises['bulgarian-split-squats']) s.exercises['bulgarian-split-squats'] = { name: 'Bulgarian Split Squats' };
    if (!s.exercises['wall-sit']) s.exercises['wall-sit'] = { name: 'Wall Sit', rest: 60 };
    s.types.push(clone(SKI));
  },
  6(s) {
    if (!s.exercises || !s.exercises['incline-db-chest-press'] || !Array.isArray(s.types)) return;
    const push = s.types.find((t) => t.id === 'push');
    if (!push || (push.plan && push.plan.since >= PUSH_DEC8.since)) return;
    if (!s.exercises.dips) s.exercises.dips = { name: 'Weighted Dips' };
    if (!s.exercises['db-chest-fly-s']) s.exercises['db-chest-fly-s'] = { name: 'DB Chest Fly’s' };
    push.plan = clone(PUSH_DEC8);
  },
  7(s) {
    const ski = Array.isArray(s.types) && s.types.find((t) => t.id === SKI.id);
    if (ski && ski.until === SKI.until) ski.until = SKI_UNTIL;
  },
};

export function migrate(state) {
  if (!state || (state.version || 1) >= VERSION) return state;
  const s = clone(state);
  for (let v = (s.version || 1) + 1; v <= VERSION; v += 1) STEPS[v](s);
  s.version = VERSION;
  return s;
}
