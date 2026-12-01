import {timingDefaults,setDuration,restAfter,estimateWorkout} from './timing.js';
export const clone=v=>JSON.parse(JSON.stringify(v));
export function createSession(workout,date,now=Date.now()){
 const queue=workout.exercises.flatMap((exercise,ei)=>exercise.sets.map((set,si)=>({ei,si,name:exercise.name,definition:clone(Object.fromEntries(Object.entries(exercise).filter(([k])=>k!=='sets'))),target:clone(set),libraryTiming:clone(exercise.guidance?.timing??{}),timing:clone(exercise.timing??{}),actual:null,skipped:false,side:set.side==='per_side'?'left':set.side})));
 if(!queue.length)throw Error('Add at least one set before starting.');
 const s={version:2,exerciseFeedback:{},feedback:{},title:workout.title,date,notes:'',queue,index:0,timer:null,phase:'ready',timing:clone(workout.timing??{}),autoAdvance:true,sound:true,keepAwake:true,paced:false,startedAt:new Date(now).toISOString(),operationId:crypto.randomUUID(),pending:null,estimatedDurationSeconds:estimateWorkout(workout).seconds,
  metadata:Object.fromEntries(['reuse','sessionKind','templateId','equipmentContext','supplementalIds'].filter(k=>workout[k]!==undefined).map(k=>[k,clone(workout[k])]))};
 if(workout.id)s.metadata.sourceWorkoutId=workout.id;
 if(s.timing.preparationSeconds>0)startTimer(s,'preparation',s.timing.preparationSeconds,now);
 return s;
}
export const remaining=(timer,now)=>timer?Math.max(0,timer.running?(timer.deadline-now)/1000:timer.remaining):0;
export const currentTiming=session=>{const step=session.queue[session.index];return {...timingDefaults,restSeconds:session.restSeconds??60,timedRestSeconds:session.timedRestSeconds??0,...step?.libraryTiming,...session.timing,...step?.timing,...(step?.entry??step?.target)?.timing};};
export function startTimer(session,kind,seconds,now){session.phase=kind;session.timer={kind,running:true,remaining:seconds,duration:seconds,deadline:now+seconds*1000,lastTick:now};}
export function beginActive(session,now){const step=session.queue[session.index];if(!step)return;const target=step.entry??step.target,seconds=target.seconds>0?target.seconds:session.paced?setDuration(target,currentTiming(session)).active:0;session.phase='active';session.timer=null;if(seconds>0)startTimer(session,'exercise',seconds,now);}
export function pauseTimer(session,now){if(session.timer?.running){session.timer.remaining=remaining(session.timer,now);session.timer.running=false;}}
export function resumeTimer(session,now){const t=session.timer;if(t){t.deadline=now+t.remaining*1000;t.lastTick=now;t.running=true;}}
export function extendTimer(session,seconds,now){const t=session.timer;if(!t)return;t.remaining=remaining(t,now)+seconds;t.duration=(t.duration??0)+seconds;if(t.running)t.deadline=now+t.remaining*1000;session.phase=t.kind;}
export function finishSet(session,actual,now){
 const step=session.queue[session.index];if(!step||step.actual)return;
 if(step.target.side==='per_side'&&step.side!=='right'){
  step.leftActual=clone(actual);step.side='right';const seconds=currentTiming(session).sideTransitionSeconds;
  session.timer=null;session.phase='ready';if(seconds>0)startTimer(session,'side-transition',seconds,now);else if(session.autoAdvance)beginActive(session,now);return;
 }
 const t=currentTiming(session);step.actual=clone(actual);
 if(step.leftActual)step.actual.sideResults=[{side:'left',reps:step.leftActual.reps??null,seconds:step.leftActual.seconds??null,load:step.leftActual.load??null,unit:step.leftActual.unit??null},{side:'right',reps:actual.reps??null,seconds:actual.seconds??null,load:actual.load??null,unit:actual.unit??null}];
 step.actual.prescription=clone(step.target);for(const k of ['repsInReserve','notes','prescription','sideResults'])delete step.actual.prescription[k];delete step.actual.targetRepsInReserve;
 session.index++;session.timer=null;session.phase=session.index>=session.queue.length?'completion':'ready';
 if(session.phase==='completion'){session.endedAt=new Date(now).toISOString();return;}
 const rest=restAfter(step,session.queue[session.index],t);if(rest>0)startTimer(session,'rest',rest,now);else if(session.autoAdvance)beginActive(session,now);
}
export function skipSet(session){const step=session.queue[session.index];if(!step)return;step.skipped=true;step.actual=null;session.index++;session.timer=null;session.phase=session.index>=session.queue.length?'completion':'ready';}
export function afterRest(session,now){session.timer=null;session.phase='ready';if(session.autoAdvance)beginActive(session,now);}
export function tick(session,now,foreground=true){const t=session.timer;if(!t?.running)return null;const observed=foreground&&now-(t.lastTick??now)<=5000;t.lastTick=now;if(now<t.deadline)return null;t.remaining=0;t.running=false;session.phase=t.kind==='exercise'?'confirm':'ready';if(t.kind!=='exercise'&&observed&&session.autoAdvance)afterRest(session,now);return t.kind==='exercise'?'confirmation-required':'phase-ended';}
export function carryLoad(session){const step=session.queue[session.index],entry=step.entry??step.target;for(const next of session.queue.slice(session.index+1)){if(next.ei!==step.ei)continue;next.entry??=clone(next.target);for(const key of ['load','unit','loadMeaning','bandLevel','bandId'])if(entry[key]!==undefined)next.entry[key]=clone(entry[key]);}}
export function completedWorkout(session,now=Date.now()){
 const exercises=[];for(const step of session.queue){if(!step.actual)continue;let e=exercises.find(e=>e.ei===step.ei);if(!e){e={...clone(step.definition??{}),ei:step.ei,name:step.name,...(session.exerciseFeedback?.[step.ei]?{feedback:clone(session.exerciseFeedback[step.ei])}:{}),sets:[]};exercises.push(e);}e.sets.push(clone(step.actual));}
 if(!exercises.length)throw Error('Log at least one set before saving a session.');
 return {...session.metadata,title:session.title,status:'completed',date:session.date,notes:session.notes,...(session.version===2?{startedAt:session.startedAt,actualDurationSeconds:Math.max(0,((session.endedAt?Date.parse(session.endedAt):now)-Date.parse(session.startedAt))/1000),estimatedDurationSeconds:session.estimatedDurationSeconds}:{}),...(session.feedback?{feedback:clone(session.feedback)}:{}),exercises:exercises.map(({ei,...e})=>e)};
}
