import {workoutFields,exerciseFields,resistanceFields} from './upgrade-schema.mjs';
const carry=(old,next,keys)=>{for(const key of keys)if(Object.hasOwn(old,key)&&!Object.hasOwn(next,key))next[key]=structuredClone(old[key]);};
export function preserveUpgrade(old,next){
 carry(old,next,Object.keys(workoutFields));
 const ekeys=Object.keys(exerciseFields),skeys=['timing','sideResults',...Object.keys(resistanceFields)];
 const details=old.exercises.some(e=>ekeys.some(k=>k in e)||e.sets.some(s=>skeys.some(k=>k in s)));
 if(!details)return next;
 if(old.exercises.length!==next.exercises.length||old.exercises.some((e,i)=>e.name!==next.exercises[i].name||e.exerciseId!==next.exercises[i].exerciseId||e.sets.length!==next.exercises[i].sets.length))throw Error('Preserve upgraded exercise/set order or create a new plan.');
 old.exercises.forEach((e,i)=>{carry(e,next.exercises[i],ekeys);e.sets.forEach((s,j)=>carry(s,next.exercises[i].sets[j],skeys));});return next;
}
export function preserveExerciseUpgrade(old,next){carry(old,next,Object.keys(exerciseFields));return next;}
