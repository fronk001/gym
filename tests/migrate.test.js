// Upgrading a log written by older code: the efficient plan of 27 Oct 2026.

import { test, eq } from './harness.js';
import { migrate, VERSION, PUSH_DEC, PUSH_DEC8, SKI, SKI_UNTIL } from '../src/core/migrate.js';
import * as W from '../src/core/workout.js';

// Enough of Fred's log to be recognised as his.
function fredsLog() {
  const s = W.emptyState();
  s.exercises = { 'incline-db-chest-press': { name: 'Incline DB Chest Press' }, 'db-side-delt-raises': { name: 'DB Side Delt Raises' } };
  return s;
}

test('the efficient plan reaches Fred’s log once: two new exercises, a plan on each day', () => {
  const s = migrate(fredsLog());
  eq(s.version, VERSION);
  eq(s.exercises['standing-calf-raises'], { name: 'Standing Calf Raises' });
  eq(s.exercises['romanian-deadlift'], { name: 'Romanian Deadlift' });
  eq(s.types.map((t) => [t.id, t.plan.since, t.plan.items.length]), [['legs', '2026-10-27', 6], ['push', '2026-12-08', 9], ['pull', '2026-10-27', 7], ['ski', '2026-12-08', 6]]);
  eq(s.types[1].plan.items.filter((p) => p.isNew).map((p) => p.ex), []);
  eq(s.types.some((t) => t.plan.items.some((p) => p.group)), false, 'no pairs: Fred makes his own supersets');
  eq(migrate(s), s, 'run again: nothing changes');
  eq(migrate(fredsLog()), s, 'two devices agree');
});

test('the paired plan of a day already started from keeps its pairs; the others lose them', () => {
  const s = migrate({ ...fredsLog(), version: 1 });
  const v2 = JSON.parse(JSON.stringify(s));
  // As Fred's log stood at version 2: the paired plans, and a legs workout open from one.
  v2.version = 2;
  const paired = (items) => items.map((p, k) => ({ ...p, group: `p${(k >> 1) + 1}` }));
  for (const t of v2.types) t.plan.items = paired(t.plan.items);
  v2.sessions['2026-10-27~a'] = { day: '2026-10-27', type: 'legs', open: true, fromPlan: '2026-10-27', items: [] };
  const m = migrate(v2);
  eq(m.types.slice(0, 3).map((t) => [t.id, t.plan.items.some((p) => p.group)]), [['legs', true], ['push', false], ['pull', false]]);
  eq(m.sessions, v2.sessions, 'workouts are never touched');
});

test('a plan already there, an exercise he changed and other logs are left alone', () => {
  const s = fredsLog();
  s.exercises['romanian-deadlift'] = { name: 'RDL', note: 'mine' };
  s.types[0].plan = { since: '2026-11-01', items: [] };
  const m = migrate(s);
  eq(m.exercises['romanian-deadlift'], { name: 'RDL', note: 'mine' });
  eq(m.types[0].plan, { since: '2026-11-01', items: [] });
  eq(m.types[1].plan.since, '2026-12-08');
  const other = migrate(W.emptyState());
  eq([other.version, other.types.some((t) => t.plan), Object.keys(other.exercises)], [VERSION, false, []], 'not Fred’s log: no plan');
});

test('6 Dec: the DB shoulder press replaces the military press on push day, a set of triceps less', () => {
  const v3 = migrate(fredsLog());
  v3.version = 3;
  v3.types[1].plan = { since: '2026-10-27', items: [{ ex: 'military-press', sets: 3 }] };
  delete v3.exercises['db-shoulder-press'];
  const m = migrate(v3);
  eq(m.version, VERSION);
  eq(m.types[1].plan, PUSH_DEC8, 'step 6 follows straight on');
  eq(m.exercises['db-shoulder-press'], { name: 'DB Shoulder Press' });
  eq(PUSH_DEC.items.reduce((n, p) => n + p.sets, 0), 24, 'as many sets as the plan before');
  eq(m.types.filter((t) => t.id !== 'push'), v3.types.filter((t) => t.id !== 'push'), 'legs and pull untouched');
  eq(W.pendingPlan(m, 'push'), m.types[1].plan, 'the next push is laid out from it');
  const kept = { ...v3, exercises: { ...v3.exercises, 'db-shoulder-press': { name: 'DB shoulder press', rest: 120 } } };
  eq(migrate(kept).exercises['db-shoulder-press'], { name: 'DB shoulder press', rest: 120 }, 'his own exercise kept as it is');
});

test('8 Dec: ski legs join the rotation after back day until 3 Jan, once', () => {
  const v4 = migrate(fredsLog());
  v4.version = 4;
  v4.types = v4.types.filter((t) => t.id !== 'ski');
  delete v4.exercises['wall-sit'];
  const m = migrate(v4);
  eq(m.types.map((t) => t.id), ['legs', 'push', 'pull', 'ski']);
  eq(m.types[3], { ...SKI, until: SKI_UNTIL }, 'until Mon 4 Jan (he leaves Fri 8 Jan)');
  eq(m.exercises['wall-sit'], { name: 'Wall Sit', rest: 60 });
  eq(migrate({ ...m, version: 4 }).types.length, 4, 'never a second one');
  // The rotation: after back day the ski legs, then legs; after 3 Jan straight back to legs.
  m.sessions['2026-12-09~a'] = { day: '2026-12-09', type: 'pull', items: [{ ex: 'abs', sets: [{ r: 10 }] }] };
  eq(W.nextType(m, '2026-12-10'), 'ski');
  eq(W.activeTypes(m, '2027-01-04').length, 4);
  eq(W.nextType(m, '2027-01-05'), 'legs');
  eq(W.activeTypes(m, '2027-01-05').map((t) => t.id), ['legs', 'push', 'pull']);
  m.sessions['2026-12-11~a'] = { day: '2026-12-11', type: 'ski', items: [{ ex: 'abs', sets: [{ r: 10 }] }] };
  eq(W.nextType(m, '2026-12-12'), 'legs');
  eq(W.nextType(m, '2027-01-05'), 'legs', 'a ski workout after the trip: skipped, back day before it counts');
});

test('8 Dec: weighted dips and DB flys join push day, in Fred’s order of 7 Dec', () => {
  const v5 = migrate(fredsLog());
  v5.version = 5;
  v5.types[1].plan = JSON.parse(JSON.stringify(PUSH_DEC));
  v5.exercises.dips = { name: 'Weighted Dips', rest: 120 };
  const m = migrate(v5);
  eq(m.types[1].plan, PUSH_DEC8);
  eq(m.exercises.dips, { name: 'Weighted Dips', rest: 120 }, 'his own exercise kept as it is');
  eq(m.types[1].plan.items.reduce((n, p) => n + p.sets, 0), 27);
  eq(m.types.filter((t) => t.id !== 'push'), v5.types.filter((t) => t.id !== 'push'), 'the other days untouched');
  eq(migrate({ ...m, version: 5 }).types[1].plan, PUSH_DEC8, 'run again: the same');
});
