const primary=w=>w&&w.status==='planned'&&w.reuse!=='temporary'&&w.sessionKind!=='supplemental';
export function nextWorkout(routine,workouts,override){
 const ids=routine.workoutIds.filter(id=>primary(workouts[id]));
 const history=Object.values(workouts).filter(w=>w.status==='completed'&&w.sessionKind!=='supplemental'&&w.reuse!=='temporary'&&ids.includes(w.templateId??w.sourceWorkoutId)).sort((a,b)=>b.date.localeCompare(a.date)||(b.startedAt??'').localeCompare(a.startedAt??'')||(b.id??'').localeCompare(a.id??''));
 const previous=history[0],last=previous?.templateId??previous?.sourceWorkoutId;
 const id=override&&ids.includes(override)?override:ids[(ids.indexOf(last)+1)%ids.length];
 return {routineId:routine.id,workout:id?workouts[id]:null,previousCompletedId:previous?.id??null,manualOverride:!!override,unavailableIds:routine.workoutIds.filter(id=>!ids.includes(id))};
}
const monday=date=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
export function trainingAnalytics(workouts,{from,to}){
 const rows=workouts.filter(w=>w.status==='completed'&&w.date>=from&&w.date<=to).sort((a,b)=>a.date.localeCompare(b.date));
 const weeks={},muscles={},progression={},activitySets={};let unclassifiedSets=0,actualDurationSeconds=0,durationKnownSessions=0;
 const end=new Date(to+'T00:00:00Z');end.setUTCDate(end.getUTCDate()-6);const rollingFrom=end.toISOString().slice(0,10),rolling={};
 function add(target,id,weight){const v=target[id]??={rawSets:0,setEquivalents:0};v.rawSets++;v.setEquivalents+=weight;}
 for(const w of rows){if(w.actualDurationSeconds!=null){actualDurationSeconds+=w.actualDurationSeconds;durationKnownSessions++;}const week=weeks[monday(w.date)]??={sessions:0,muscles:{}};week.sessions++;
  for(const e of w.exercises){const kind=e.activityType??e.guidance?.activityType??'unknown',groups=e.muscleGroups??e.guidance?.muscleGroups??[];activitySets[kind]=(activitySets[kind]??0)+e.sets.length;
   const key=e.exerciseId??e.name.trim().toLowerCase(),p=progression[key]??={name:e.name,sessionIds:[],sets:[]};if(!p.sessionIds.includes(w.id))p.sessionIds.push(w.id);
   for(const s of e.sets){p.sets.push({date:w.date,workoutId:w.id,...s});if(kind==='unknown'||kind==='resistance'&&!groups.length)unclassifiedSets++;
    if(kind!=='resistance')continue;for(const m of groups){const weight=m.weight??(m.role==='primary'?1:.5);add(muscles,m.id,weight);add(week.muscles,m.id,weight);if(w.date>=rollingFrom)add(rolling,m.id,weight);}
   }
  }
 }
 return {from,to,completedSessions:rows.length,trainingDays:new Set(rows.map(w=>w.date)).size,actualDurationSeconds,durationKnownSessions,durationUnknownSessions:rows.length-durationKnownSessions,activitySets,unclassifiedSets,muscles,weeks,rollingSevenDays:{from:rollingFrom,to,clippedByRequestedRange:from>rollingFrom,muscles:rolling},progression:Object.values(progression).map(p=>({...p,frequency:p.sessionIds.length,meanRepsInReserve:(()=>{const a=p.sets.filter(s=>s.repsInReserve!=null);return a.length?a.reduce((n,s)=>n+s.repsInReserve,0)/a.length:null;})()})),methodology:'Completed set rows only; one per-side row counts once. Resistance only for muscle volume. Primary=1 and secondary=0.5 unless explicit weight. Raw sets count associations; never sum across muscles. Missing classification/duration remains unknown. RIR 5 means 5+. Band levels are subjective, not dumbbell weight. Weekly buckets start Monday.'};
}
