import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSession,beginActive,finishSet,afterRest,tick,pauseTimer,resumeTimer,extendTimer,carryLoad,skipSet,completedWorkout,currentTiming} from '../ui/session.js';
import {estimateWorkout,estimateRemaining,timingFor,setDuration} from '../ui/timing.js';
import {nextWorkout,trainingAnalytics} from '../training-analytics.mjs';
import {createOperations,scopes,tools} from '../service.mjs';
import {schemas} from '../schemas.mjs';
import {openLocalStore} from '../local-store.mjs';
import {seedSamples} from '../fixtures.mjs';
const set={reps:10,seconds:null,load:15,unit:'lb',loadMeaning:'per_hand',side:'both'};
const plan=(overrides={})=>({title:'Test',date:'2026-11-30',status:'planned',exercises:[{name:'Test squat',activityType:'resistance',muscleGroups:[{id:'glutes',role:'primary'},{id:'hamstrings',role:'secondary'}],sets:[{...set}]}],...overrides});
const identity={athleteId:'sample-alex',permissions:new Set(scopes)};
async function fixture(t){const store=openLocalStore(':memory:');t.after(()=>store.close());await seedSamples(store);return createOperations(store);}
const payload=w=>{const {id,revision,updatedAt,...body}=w;return body;};

test('timing precedence, unilateral estimates, rest boundaries and unknown work',()=>{
 const w=plan({timing:{repSeconds:4,preparationSeconds:10,sideTransitionSeconds:5,restSeconds:20,exerciseRestSeconds:0,exerciseTransitionSeconds:3},exercises:[{name:'A',guidance:{timing:{repSeconds:8}},timing:{repSeconds:2},sets:[{...set,side:'per_side',timing:{repSeconds:1}},{...set,seconds:45,side:'per_side'}]},{name:'B',sets:[{...set,reps:null}]}]});
 const e=estimateWorkout(w);assert.equal(e.seconds,153);assert.equal(e.unknownSets,1);assert.equal(e.exercises[0].seconds,143);
 assert.equal(timingFor(w,w.exercises[0],w.exercises[0].sets[0]).repSeconds,1);
 assert.equal(setDuration({...set,seconds:45},timingFor(w,{},{})).seconds,45);
 const s=createSession(w,w.date,0);assert.equal(currentTiming(s).repSeconds,1);assert.equal(estimateRemaining(s,0).seconds,153);
});

test('per-side timing confirms work, transitions five seconds, and logs one set with side data',()=>{
 const w=plan();w.exercises[0].sets[0]={...set,reps:null,seconds:2,side:'per_side'};const s=createSession(w,w.date,0);
 beginActive(s,0);assert.equal(tick(s,2000),'confirmation-required');assert.equal(s.index,0);assert.equal(s.queue[0].actual,null);
 finishSet(s,{...s.queue[0].target,seconds:1},2000);assert.equal(s.timer.kind,'side-transition');assert.equal(s.timer.remaining,5);assert.equal(s.index,0);
 tick(s,6000);assert.equal(tick(s,7000),'phase-ended');assert.equal(s.timer.kind,'exercise');tick(s,9000);assert.equal(s.queue[0].actual,null);
 finishSet(s,{...s.queue[0].target},9000);const w2=completedWorkout(s,9000);assert.equal(w2.exercises[0].sets.length,1);assert.deepEqual(w2.exercises[0].sets[0].sideResults.map(s=>s.seconds),[1,2]);assert.equal(w2.exercises[0].sets[0].prescription.seconds,2);assert.equal(w2.actualDurationSeconds,9);
 assert.equal(schemas.create_workout.safeParse({operationId:randomUUID(),workout:w2}).success,true);
});

test('background wall time, resume, extension and manual phase advance never fabricate completion',()=>{
 const w=plan();w.exercises[0].sets[0].seconds=30;const s=createSession(w,w.date,0);beginActive(s,0);pauseTimer(s,5000);assert.equal(s.timer.remaining,25);resumeTimer(s,10000);extendTimer(s,15,12000);assert.equal(s.timer.deadline,50000);tick(s,90000,false);assert.equal(s.queue[0].actual,null);assert.equal(s.timer.remaining,0);
 s.timer=null;s.timing.preparationSeconds=5;beginActive(s,100000);skipSet(s);assert.equal(s.timer,null);assert.throws(()=>completedWorkout(s),/at least one/);
 const p=createSession(plan({timing:{preparationSeconds:5}}),w.date,0);tick(p,50000,false);assert.equal(p.phase,'ready');assert.equal(p.timer.kind,'preparation');afterRest(p,50000);assert.equal(p.timer,null);
});

test('rep pacing is optional; dynamic entries and carry-forward preserve prescriptions across JSON recovery',()=>{
 const w=plan();w.exercises[0].sets.push({...set});const s=createSession(w,w.date,0);beginActive(s,0);assert.equal(s.timer,null);s.paced=true;beginActive(s,0);assert.equal(s.timer.duration,30);
 s.queue[0].entry={...set,load:20,reps:8,timing:{repSeconds:2}};carryLoad(s);assert.equal(s.queue[1].entry.load,20);assert.equal(s.queue[1].target.load,15);
 const recovered=JSON.parse(JSON.stringify(s));finishSet(recovered,recovered.queue[0].entry,1000);assert.equal(recovered.queue[0].actual.load,20);assert.equal(recovered.queue[0].actual.prescription.load,15);assert.equal(w.exercises[0].sets[0].load,15);
 assert.equal(estimateRemaining(recovered,1000).seconds,90);
});

test('routines rotate only on relevant primary reusable completion, support overrides and deleted plans',()=>{
 const a={id:'a',...plan()},b={id:'b',...plan()},r={id:'r',workoutIds:['a','b']};const all={a,b};assert.equal(nextWorkout(r,all).workout.id,'a');
 all.done={...plan(),id:'d',status:'completed',sourceWorkoutId:'a'};assert.equal(nextWorkout(r,all).workout.id,'b');
 all.optional={...plan(),id:'o',status:'completed',sourceWorkoutId:'b',sessionKind:'supplemental',date:'2026-12-01'};all.temp={...all.optional,id:'t',sessionKind:'primary',reuse:'temporary'};assert.equal(nextWorkout(r,all).workout.id,'b');assert.equal(nextWorkout(r,all,'a').workout.id,'a');delete all.b;assert.equal(nextWorkout(r,all).workout.id,'a');
});

test('weekly and rolling volume counts actual resistance sets once with transparent unknowns and side data',()=>{
 const w={...plan(),id:'done',status:'completed',actualDurationSeconds:600};w.exercises[0].sets=[{...set,side:'per_side',repsInReserve:2},{...set},{...set}];
 const mobility={...plan(),id:'mob',status:'completed'};mobility.exercises[0].activityType='mobility';
 const old={...plan(),id:'old',status:'completed',date:'2026-11-22'};delete old.exercises[0].activityType;
 const result=trainingAnalytics([w,mobility,old,plan()],{from:'2026-11-01',to:'2026-11-30'});
 assert.deepEqual(result.muscles.glutes,{rawSets:3,setEquivalents:3});assert.equal(result.muscles.hamstrings.setEquivalents,1.5);assert.equal(result.rollingSevenDays.muscles.glutes.rawSets,3);assert.equal(result.unclassifiedSets,1);assert.equal(result.actualDurationSeconds,600);assert.equal(result.durationUnknownSessions,2);assert.equal(result.weeks['2026-11-30'].sessions,2);
});

test('API routine ownership, optimistic revisions, idempotent creation and analytics share MCP contracts',async t=>{
 const run=await fixture(t);const made=await run(identity,'create_workout',{operationId:randomUUID(),workout:plan()});const args={operationId:randomUUID(),routine:{name:'Rotation',workoutIds:[made.id]}};const r=await run(identity,'create_routine',args);assert.equal(r.routine.name,'Rotation');assert.equal((await run(identity,'create_routine',args)).replayed,true);
 assert.equal((await run(identity,'get_next_workout',{id:r.id})).workout.id,made.id);
 await assert.rejects(run({...identity,athleteId:'sample-sam'},'get_next_workout',{id:r.id}),e=>e.status===404);
 await assert.rejects(run({...identity,permissions:new Set(['read:training'])},'create_routine',{...args,operationId:randomUUID()}),e=>e.status===403);
 await assert.rejects(run(identity,'update_routine',{...args,id:r.id,expectedRevision:2,operationId:randomUUID()}),e=>e.code==='revision_conflict');
 const s=createSession(made.workout,made.workout.date,0);finishSet(s,set,30000);const save={operationId:s.operationId,workout:completedWorkout(s,30000)};const actual=await run(identity,'create_workout',save);assert.equal((await run(identity,'create_workout',save)).id,actual.id);
 assert.equal((await run(identity,'get_training_analytics',{from:'2026-11-30',to:'2026-11-30'})).muscles.glutes.rawSets,1);
 assert.ok(tools.find(t=>t.name==='create_workout').inputSchema.properties.workout.properties.timing);assert.equal(tools.find(t=>t.name==='get_training_analytics').annotations.readOnlyHint,true);
});

test('supplemental association, temporary equipment and promotion never overwrite profile or primary record',async t=>{
 const run=await fixture(t),profile=await run(identity,'get_profile',{});const primary=await run(identity,'create_workout',{operationId:randomUUID(),workout:{...plan(),status:'completed'}});
 const temporary=await run(identity,'create_workout',{operationId:randomUUID(),workout:plan({reuse:'temporary',sessionKind:'supplemental',equipmentContext:{name:'Travel',equipment:['band']}})});
 await assert.rejects(run(identity,'create_routine',{operationId:randomUUID(),routine:{name:'Wrong',workoutIds:[temporary.id]}}),e=>e.code==='invalid_routine');
 const s=createSession(temporary.workout,temporary.workout.date,0);s.metadata.parentWorkoutId=primary.id;finishSet(s,set,30000);const saved=await run(identity,'create_workout',{operationId:s.operationId,workout:completedWorkout(s,30000)});assert.equal(saved.workout.parentWorkoutId,primary.id);
 await run(identity,'update_workout',{id:temporary.id,expectedRevision:1,operationId:randomUUID(),workout:{...payload(temporary.workout),reuse:'reusable'}});
 assert.deepEqual(await run(identity,'get_profile',{}),profile);assert.deepEqual(await run(identity,'get_workout',{id:primary.id}),primary.workout);assert.equal((await run(identity,'get_workout',{id:saved.id})).reuse,'temporary');
});

test('legacy replacements preserve new timing, classification, resistance and provenance',async t=>{
 const run=await fixture(t);const w=plan({reuse:'temporary',timing:{sideTransitionSeconds:8},equipmentContext:{name:'Gym',equipment:['cable']}});w.exercises[0].sets[0].bandLevel=3;w.exercises[0].sets[0].bandId='Blue loop';
 const first=await run(identity,'create_workout',{operationId:randomUUID(),workout:w});const legacy=payload(first.workout);delete legacy.reuse;delete legacy.timing;delete legacy.equipmentContext;delete legacy.exercises[0].activityType;delete legacy.exercises[0].muscleGroups;delete legacy.exercises[0].sets[0].bandLevel;delete legacy.exercises[0].sets[0].bandId;
 const second=await run(identity,'update_workout',{id:first.id,expectedRevision:1,operationId:randomUUID(),workout:legacy});assert.equal(second.workout.reuse,'temporary');assert.equal(second.workout.exercises[0].sets[0].bandLevel,3);assert.equal(second.workout.exercises[0].activityType,'resistance');
});

test('invalid timing, resistance, muscle IDs and actual-on-plan fail validation',()=>{
 for(const changes of [{timing:{repSeconds:0}},{timing:{sideTransitionSeconds:-1}},{actualDurationSeconds:20}])assert.equal(schemas.create_workout.safeParse({operationId:randomUUID(),workout:plan(changes)}).success,false);
 for(const changes of [{bandLevel:6},{bandLevel:1.5}]){const w=plan();Object.assign(w.exercises[0].sets[0],changes);assert.equal(schemas.create_workout.safeParse({operationId:randomUUID(),workout:w}).success,false);}
 const w=plan();w.exercises[0].muscleGroups=[{id:'made-up',role:'primary'}];assert.equal(schemas.create_workout.safeParse({operationId:randomUUID(),workout:w}).success,false);
});
