import test from 'node:test';
import assert from 'node:assert/strict';
import { getHydrationGuidance, getWeeklyCheckInGuidance } from '../src/lib/coaching.ts';
import { buildCoachReply, movePlannedWorkout } from '../src/lib/coach.ts';
const early = new Date(2026, 11, 15, 10, 0);
const late = new Date(2026, 11, 15, 14, 0);
test('hydration distinguishes no log, reminder not due, and met goal', () => {
  assert.match(getHydrationGuidance(0, 80, '13:00', late), /No water is logged/);
  assert.doesNotMatch(getHydrationGuidance(8, 80, '13:00', early), /half|passed|behind/i);
  assert.match(getHydrationGuidance(8, 80, '13:00', late), /passed/);
  assert.match(getHydrationGuidance(80, 80, '13:00', late), /reached/);
  assert.doesNotMatch(getHydrationGuidance(8, 80, '99:00', late), /passed/);
});
test('weaker check-in does not infer recovery from missing device data', () => {
  assert.match(getWeeklyCheckInGuidance('weaker', undefined, {}), /no device recovery data/);
});
const press = { id: 'bench', exerciseName: 'Bench press', sets: 3, reps: '5', weightLb: 95 };
const curl = { id: 'curl', exerciseName: 'Curl', sets: 2, reps: '8', weightLb: 25 };
const weeklyPlan = [
  { id: 'mon', dayLabel: 'Monday', focus: 'Push', exercises: [press] },
  { id: 'tue', dayLabel: 'Tuesday', focus: 'Arms', exercises: [curl] }
];
test('preview is nonmutating, apply preserves target and original details, stale replay refuses', () => {
  const reply = buildCoachReply({ message: 'Move Monday’s workout to Tuesday', weeklyPlan });
  assert.match(reply.text, /Bench press.*Monday.*Tuesday.*current exercises stay/);
  assert.deepEqual(weeklyPlan[0].exercises, [press]);
  const { sourceId, targetLabel, expected } = reply.pendingAction.payload;
  const next = movePlannedWorkout(weeklyPlan, sourceId, targetLabel, expected);
  assert.deepEqual(next[1].exercises, [curl, press]);
  assert.deepEqual(next[0].exercises, []);
  assert.equal(movePlannedWorkout(next, sourceId, targetLabel, expected), undefined);
});
test('move can add a weekday absent from the plan using its canonical id', () => {
  const reply = buildCoachReply({ message: 'Move my workout from Monday to Thursday', weeklyPlan });
  const { sourceId, targetLabel, expected } = reply.pendingAction.payload;
  assert.equal(movePlannedWorkout(weeklyPlan, sourceId, targetLabel, expected)[2].id, 'thu');
});
