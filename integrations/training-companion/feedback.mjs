import {z} from 'zod';

// Optional means unknown; null explicitly clears a response. Five is the 5+ RIR bucket.
const rating=(min,max)=>z.number().int().min(min).max(max).nullable().optional();
const note=max=>z.string().max(max).nullable().optional();
export const rir=rating(0,5);
export const setFeedbackFields={repsInReserve:rir,notes:note(3000)};
export const exerciseFeedback=z.object({difficulty:rating(1,5),discomfort:rating(0,10),discomfortLocation:note(160),feedback:note(3000),bandResistance:note(160)}).strict();
export const workoutFeedback=z.object({overallDifficulty:rating(1,10),energyBefore:rating(1,5),fatigueAfter:rating(1,5),enjoyment:rating(1,5)}).strict();
export const recoveryFeedback=z.object({muscleSoreness:rating(0,10),location:note(160),notes:note(3000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>!isNaN(new Date(v))&&new Date(v).toISOString().slice(0,10)===v).nullable().optional()}).strict();
const index=z.number().int().min(0);
export const feedbackPatch=z.object({
 notes:note(3000),feedback:workoutFeedback.optional(),recoveryFeedback:recoveryFeedback.optional(),
 exercises:z.array(z.object({exerciseIndex:index,feedback:exerciseFeedback.optional(),sets:z.array(z.object({setIndex:index,...setFeedbackFields}).strict()).max(100).optional()}).strict()).max(50).optional(),
}).strict();
const number=(min,max)=>({type:['integer','null'],minimum:min,maximum:max});
const text=maxLength=>({type:['string','null'],maxLength});
const object=properties=>({type:'object',additionalProperties:false,properties});
export const rirJSON={...number(0,5),description:'Optional RIR. 0 = muscular failure; 5 = five or more reps remaining. Never infer actual RIR from a target.'};
export const setFeedbackJSON={repsInReserve:rirJSON,notes:text(3000)};
export const exerciseFeedbackJSON=object({difficulty:number(1,5),discomfort:number(0,10),discomfortLocation:text(160),feedback:text(3000),bandResistance:text(160)});
export const workoutFeedbackJSON=object({overallDifficulty:number(1,10),energyBefore:number(1,5),fatigueAfter:number(1,5),enjoyment:number(1,5)});
export const recoveryFeedbackJSON=object({muscleSoreness:number(0,10),location:text(160),notes:text(3000),date:{type:['string','null'],format:'date'}});
export const feedbackPatchJSON=object({notes:text(3000),feedback:workoutFeedbackJSON,recoveryFeedback:recoveryFeedbackJSON,exercises:{type:'array',maxItems:50,items:{...object({exerciseIndex:{type:'integer',minimum:0},feedback:exerciseFeedbackJSON,sets:{type:'array',maxItems:100,items:{...object({setIndex:{type:'integer',minimum:0},...setFeedbackJSON}),required:['setIndex']}}}),required:['exerciseIndex']}}});

export function applyFeedback(workout,patch){
 if(workout.status!=='completed')throw Error('Feedback belongs to a completed session.');
 if(Object.hasOwn(patch,'notes'))workout.notes=patch.notes??'';
 for(const key of ['feedback','recoveryFeedback'])if(patch[key])workout[key]={...workout[key],...patch[key]};
 const seen=new Set();
 for(const change of patch.exercises??[]){
  if(seen.has(change.exerciseIndex))throw Error('Duplicate exercise index.');seen.add(change.exerciseIndex);
  const exercise=workout.exercises[change.exerciseIndex];if(!exercise)throw Error('Exercise index not found.');
  if(change.feedback)exercise.feedback={...exercise.feedback,...change.feedback};
  const sets=new Set();
  for(const changeSet of change.sets??[]){
   if(sets.has(changeSet.setIndex))throw Error('Duplicate set index.');sets.add(changeSet.setIndex);
   const set=exercise.sets[changeSet.setIndex];if(!set)throw Error('Set index not found.');
   const {setIndex,...fields}=changeSet;Object.assign(set,fields);
  }
 }
 return workout;
}

// Old replacement clients omit new fields. Carry them forward only with unambiguous ordering.
export function preserveFeedback(old,next){
 const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 const carry=(a,b,keys)=>{for(const key of keys)if(Object.hasOwn(a,key)&&!Object.hasOwn(b,key))b[key]=structuredClone(a[key]);};
 const hasDetails=old.feedback||old.recoveryFeedback||old.exercises.some(e=>e.feedback||e.sets.some(s=>['repsInReserve','notes','prescription','targetRepsInReserve'].some(k=>Object.hasOwn(s,k))));
 if(!hasDetails)return next;
 if(old.status!==next.status)throw Error('Keep plans and completed sessions separate. Create a new plan instead.');
 if(old.exercises.length!==next.exercises.length||old.exercises.some((e,i)=>e.name!==next.exercises[i].name||e.exerciseId!==next.exercises[i].exerciseId||e.sets.length!==next.exercises[i].sets.length))throw Error('Feedback-bearing records require stable exercise/set order. Use feedback updates or create a new plan.');
 carry(old,next,['feedback','recoveryFeedback']);
 old.exercises.forEach((e,i)=>{carry(e,next.exercises[i],['feedback']);e.sets.forEach((s,j)=>{
  const target=next.exercises[i].sets[j];carry(s,target,['repsInReserve','notes','prescription','targetRepsInReserve']);
  if(s.prescription&&canonical(s.prescription)!==canonical(target.prescription))throw Error('The original prescription snapshot cannot be changed.');
 });});
 return next;
}
