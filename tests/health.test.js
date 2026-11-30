'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const H=require('../public/health.js');

test('sleep duration handles overnight sleep and invalid times',()=>{
  assert.equal(H.sleepDuration('22:00','06:30'),8.5);
  assert.equal(H.sleepDuration('23:30','07:00'),7.5);
  assert.equal(H.sleepDuration('25:00','07:00'),null);
  assert.equal(H.sleepDuration('22:00','22:00'),null);
});

test('readiness sleep takes precedence over duplicate body-measurement sleep',()=>{
  const records=H.collectSleep({
    measurements:[{date:'2026-11-29',sleep:6,updatedAt:'2026-11-29T20:00:00Z'}],
    readinessLogs:[{date:'2026-11-29',sleep:7.5,updatedAt:'2026-11-29T21:00:00Z'}]
  });
  assert.equal(records.length,1);
  assert.equal(records[0].sleep,7.5);
});

test('health summary aggregates only the selected seven-day window',()=>{
  const result=H.analyze({
    readinessLogs:[{date:'2026-11-24',sleep:7},{date:'2026-11-30',sleep:6.5}],
    measurements:[{date:'2026-11-30',weight:54,height:178}],
    meals:[{date:'2026-11-30',calories:1800,protein:90,carbs:220,fat:50}],
    workouts:[{date:'2026-11-30',exercise:'Squat'}],
    timeLogs:[{date:'2026-11-30',category:'ออกกำลังกาย',durationMinutes:35},{date:'2026-11-20',category:'ออกกำลังกาย',durationMinutes:90}],
    targets:{calories:2200,protein:100}
  },'2026-11-30');
  assert.equal(result.sleep.days7,2);
  assert.equal(result.sleep.average7,6.75);
  assert.equal(result.nutrition.today.calories,1800);
  assert.equal(result.nutrition.targets.protein.ratio,0.9);
  assert.equal(result.activity.workoutSessions7,1);
  assert.equal(result.activity.movementMinutes7,35);
  assert.ok(Math.abs(result.body.bmi-(54/(1.78**2)))<1e-10);
});

test('missing health records remain unknown instead of being classified as deficient',()=>{
  const result=H.analyze({},'2026-11-30');
  assert.equal(result.sleep.average7,null);
  assert.equal(result.body.bmi,null);
  assert.equal(result.completeness.nutrition,false);
  assert.equal(result.nutrition.targets.calories,null);
});
