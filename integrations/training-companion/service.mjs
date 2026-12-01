import {mediaInputs,imageReferenceJSON,prepareImage,mediaKey} from './media.mjs';
import {preserveUpgrade,preserveExerciseUpgrade} from './preserve-upgrade.mjs';
import {timingJSON,resistanceJSON,exerciseJSON,workoutJSON,upgradeInputs} from './upgrade-schema.mjs';
import {nextWorkout,trainingAnalytics} from './training-analytics.mjs';
import {applyFeedback,preserveFeedback,rirJSON,setFeedbackJSON,exerciseFeedbackJSON,workoutFeedbackJSON,recoveryFeedbackJSON,feedbackPatchJSON} from './feedback.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { schemas, descriptions } from './schemas.mjs';

export const issuer = 'https://dev-vv5cabcc1j2q74v6.us.auth0.com/';
export const audience = 'https://runtimeready.com/api/training/mcp';
export const metadataPath = '/.well-known/oauth-protected-resource/api/training/mcp';
export const scopes = ['read:training', 'write:training'];
export class AppError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new AppError(status, code, message); };
export const identityKey = sub => 'members/' + createHash('sha256').update(JSON.stringify([issuer, sub])).digest('hex');
const normalizeName = value => value.normalize('NFKC').trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ');
const canonical = value => JSON.stringify(value, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);

export function createVerifier({ key = createRemoteJWKSet(new URL('.well-known/jwks.json', issuer)) } = {}) {
  return async authorization => {
    if (!/^Bearer \S+$/i.test(authorization ?? '')) fail(401, 'unauthenticated', 'Sign in to your training space.');
    let claims;
    try { ({ payload: claims } = await jwtVerify(authorization.slice(7), key, {
      issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp', 'iat', 'sub'], clockTolerance: 5,
    })); } catch { fail(401, 'unauthenticated', 'Your sign-in expired. Sign in again; your draft is still on this device.'); }
    if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.endsWith('@clients')) fail(403, 'forbidden', 'A personal account is required.');
    const permissions = new Set(typeof claims.scope === 'string' ? claims.scope.split(' ') : []);
    if (!permissions.has(scopes[0])) fail(403, 'insufficient_scope', 'This connection does not have workout read access.');
    return { sub: claims.sub, permissions };
  };
}
export function createAuthenticator(store, options = {}) {
  const verify = createVerifier(options);
  return async authorization => {
    const { sub, permissions } = await verify(authorization);
    const member = (await store.get(identityKey(sub)))?.data;
    if (member?.active !== true || !/^[a-zA-Z0-9_-]{1,80}$/.test(member.athleteId ?? '')) fail(403, 'not_a_member', 'This account has not been added to the training preview.');
    return { athleteId: member.athleteId, permissions };
  };
}

// Explicit, invited-user activation. No storage changes occur during reads/sign-in.
export function createActivation(store, { verify = createVerifier(), invited = () => [] } = {}) {
  return async authorization => {
    const identity = await verify(authorization);
    if (!identity.permissions.has(scopes[1])) fail(403, 'insufficient_scope', 'Workout write access is required to create your space.');
    if (!invited().includes(identity.sub)) fail(403, 'not_invited', 'This account has not been invited to the RR test.');
    const key = identityKey(identity.sub);
    const existing = await store.get(key);
    if (existing) {
      if (!existing.data.active) fail(403, 'not_a_member', 'Access to this account has been removed.');
      return { activated: true, athleteId: existing.data.athleteId };
    }
    const athleteId = 'athlete-' + key.slice('members/'.length);
    // Account is written first: failure can leave an inaccessible empty object, never a member with missing data.
    await store.put('accounts/' + athleteId, { profile: { name: 'My training space', equipment: [], synthetic: true }, workouts: {}, operations: {} }, null);
    await store.put(key, { athleteId, active: true }, null);
    const member = (await store.get(key))?.data;
    if (member?.active !== true || member.athleteId !== athleteId) fail(403, 'not_a_member', 'Account activation was interrupted.');
    return { activated: true, athleteId };
  };
}

export function createOperations(store, {profileFor=()=>null,mediaStore={get:async key=>{const row=await store.get(key);return row?Buffer.from(row.data.base64,'base64'):null;},put:async (key,bytes)=>store.put(key,{base64:bytes.toString('base64')},null)}} = {}) {
  return async (identity, name, input) => {
    if (!Object.hasOwn(schemas, name)) fail(404, 'unknown_operation', 'Unknown workout operation.');
    const write = /^(create|update|delete)_/.test(name);
    if (!identity.permissions.has(scopes[0]) || write && !identity.permissions.has(scopes[1])) fail(403, 'insufficient_scope', 'This connection does not have permission for that operation.');
    const parsed = schemas[name].safeParse(input);
    if (!parsed.success) fail(400, 'invalid_arguments', 'Check workout fields, dates, units and revision before saving.');
    const args = parsed.data, request = name==='create_exercise_image'?'sha256:'+createHash('sha256').update(canonical({name,args})).digest('hex'):canonical({ name, args }), key = 'accounts/' + identity.athleteId;
    for (let attempt = 0; attempt < 8; attempt++) {
      const current = await store.get(key);
      if (!current) fail(403, 'account_not_ready', 'Your training account is awaiting setup.');
      const state = current.data;
      const library = state.exercises ?? {};
      const libraryOperation = name.endsWith('_exercise') || name === 'search_exercises';
      const routineOperation = name.endsWith('_routine');
      const records = routineOperation ? (state.routines??={}) : libraryOperation ? library : state.workouts;
      const get = id => {
        if (!Object.hasOwn(records, id)) fail(404, 'not_found', 'Record not found.');
        return records[id];
      };
      if(name==='get_exercise_image'){
        const asset=state.media?.[args.id];if(!asset)fail(404,'not_found','Image not found.');
        const bytes=await mediaStore.get(mediaKey(identity.athleteId,args.id,args.variant));if(!bytes)fail(503,'image_unavailable','Image unavailable. Retry later.');
        return {id:args.id,variant:args.variant,...asset[args.variant],dataUrl:`data:${asset[args.variant].mimeType};base64,${Buffer.from(bytes).toString('base64')}`};
      }
      if(name==='list_routines')return {routines:Object.values(state.routines??{})};
      if(name==='get_next_workout'){const r=state.routines?.[args.id];if(!r)fail(404,'not_found','Routine not found.');if(args.overrideWorkoutId&&!r.workoutIds.includes(args.overrideWorkoutId))fail(400,'invalid_override','Choose a workout in this routine.');return nextWorkout(r,state.workouts,args.overrideWorkoutId);}
      if(name==='get_training_analytics')return trainingAnalytics(Object.values(state.workouts),args);
      if (name === 'get_profile') return { ...state.profile, ...(profileFor(identity)??{}), athleteId: identity.athleteId };
      if (name === 'list_workouts') {
        const rows = Object.values(state.workouts).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
        return { workouts: rows.slice(args.offset,args.offset+args.limit), total: rows.length, truncated: args.offset+args.limit < rows.length, nextOffset:args.offset+args.limit < rows.length ? args.offset+args.limit : null };
      }
      if (name === 'search_exercises') {
        const terms = normalizeName(args.query).split(' ').filter(Boolean);
        const rows = Object.values(library).filter(e => terms.every(term => normalizeName([e.name,...e.aliases,...e.equipment,...e.muscles].join(' ')).includes(term)))
          .sort((a,b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
        return { exercises: rows.slice(args.offset,args.offset+args.limit).map(({images,instructions,...e})=>({...e,imageCount:images.length})), total:rows.length,
          nextOffset: args.offset+args.limit < rows.length ? args.offset+args.limit : null };
      }
      if (name === 'get_workout' || name === 'get_exercise') return get(args.id);
      const prior = state.operations[args.operationId];
      if (prior) {
        if (prior.request !== request) fail(409, 'operation_id_conflict', 'This save ID was already used for a different change.');
        return { ...prior.receipt, replayed: true };
      }
      let prepared;
      if(name==='create_exercise_image'){try{prepared=prepareImage(args);}catch(e){fail(400,'invalid_image',e.message);}}
      const id = prepared?.id ?? args.id ?? randomUUID();
      let revision = 1;
      if (!name.startsWith('create_')) {
        const existing = get(id);
        if (existing.revision !== args.expectedRevision) fail(409, 'revision_conflict', 'This workout changed elsewhere. Reload it before editing.');
        revision = existing.revision + 1;
      }
      const savedAt = new Date().toISOString();
      if(name==='create_exercise_image'){
        state.media??={};
        if(!state.media[id]&&(Object.keys(state.media).length>=200||Object.values(state.media).reduce((n,m)=>n+m.original.size+m.thumbnail.size,0)+prepared.original.size+prepared.thumbnail.size>300_000_000))fail(413,'media_limit','Reference-image storage limit reached. Existing images are preserved.');
        await mediaStore.put(mediaKey(identity.athleteId,id,'original'),prepared.original.bytes);
        await mediaStore.put(mediaKey(identity.athleteId,id,'thumbnail'),prepared.thumbnail.bytes);
        state.media[id]=prepared.metadata;
      }
      else if (name === 'delete_workout') delete state.workouts[id];
      else if (name === 'update_workout_feedback') {
        try {state.workouts[id]={...applyFeedback(structuredClone(get(id)),args.patch),revision,updatedAt:savedAt};}
        catch(e){fail(400,'invalid_feedback',e.message);}
      } else if(routineOperation){
        for(const wid of args.routine.workoutIds){const w=state.workouts[wid];if(!w||w.status!=='planned'||w.reuse==='temporary'||w.sessionKind==='supplemental')fail(400,'invalid_routine','Routines require owned reusable primary plans.');}
        state.routines[id]={id,revision,...args.routine,updatedAt:savedAt};
      } else if (libraryOperation) {
        for(const image of args.exercise.images)if(image.imageId&&!state.media?.[image.imageId])fail(404,'not_found','Owned image not found. Upload it first.');
        const proposedNames = [args.exercise.name,...args.exercise.aliases].map(normalizeName);
        if (new Set(proposedNames).size !== proposedNames.length) fail(400,'duplicate_alias','Use distinct names and aliases.');
        const duplicate = Object.values(library).find(e => e.id !== id && [e.name,...e.aliases].some(n => proposedNames.includes(normalizeName(n))));
        if (duplicate) fail(409,'exercise_exists','An exercise already uses that name or alias. Search and reuse it.');
        state.exercises = library;
        library[id] = {id,revision,...(name==='update_exercise'?preserveExerciseUpgrade(get(id),args.exercise):args.exercise),updatedAt:savedAt};
      } else {
        let workout = structuredClone(args.workout);
        for(const field of ['templateId','sourceWorkoutId','parentWorkoutId'])if(workout[field]&&!state.workouts[workout[field]])fail(404,'not_found','Linked workout not found.');
        if(workout.parentWorkoutId&&(workout.sessionKind!=='supplemental'||state.workouts[workout.parentWorkoutId].status!=='completed'))fail(400,'invalid_parent','Supplemental sessions may link to a completed primary session.');
        for(const wid of workout.supplementalIds??[])if(state.workouts[wid]?.status!=='planned'||state.workouts[wid]?.sessionKind!=='supplemental')fail(400,'invalid_supplement','Select owned supplemental plans.');
        if(name==='update_workout'){if(get(id).status!==workout.status)fail(409,'status_conflict','Create a separate plan or completed session; do not change record status.');try{workout=preserveUpgrade(get(id),preserveFeedback(get(id),workout));}catch(e){fail(409,'feedback_conflict',e.message);}}
        for (const e of workout.exercises) {
          if (!e.exerciseId) continue;
          const definition = library[e.exerciseId];
          if (!definition) fail(404,'not_found','Library exercise not found.');
          if (e.guidance) {
            const known = canonical(e.guidance) === canonical(definition) || Object.values(state.workouts).some(w => w.exercises.some(old => old.guidance && canonical(old.guidance) === canonical(e.guidance)));
            if (!known) fail(409,'guidance_conflict','Guidance changed or is not a saved snapshot. Read the exercise before linking.');
          } else {
            if (definition.revision !== e.exerciseRevision) fail(409,'revision_conflict','Library exercise changed. Fetch its latest revision.');
            e.guidance = structuredClone(definition);
          }
          e.name = e.guidance.name;
        }
        state.workouts[id] = { id, revision, ...workout, updatedAt: savedAt };
      }
      const receipt = { operationId: args.operationId, action: name, id, revision, savedAt,
        ...(name==='create_exercise_image'?{imageId:id,image:state.media[id]}:name === 'delete_workout' ? { deleted: true } : routineOperation ? {routine:state.routines[id]} : libraryOperation ? {exercise:library[id]} : { workout: state.workouts[id] }) };
      state.operations[args.operationId] = { request, receipt };
      if (Buffer.byteLength(JSON.stringify(state)) > 1_000_000) fail(413, 'account_limit', 'This preview account is full. Existing records are safe; export before adding more.');
      if (await store.put(key, state, current.etag)) return receipt;
    }
    fail(409, 'concurrent_write', 'Another change is being saved. Retry this same save request.');
  };
}

// These match the strict shared schemas; no athlete or ownership arguments are exposed.
const setSchema = { type: 'object', additionalProperties: false, properties: {
  timing:timingJSON,...resistanceJSON,targetRepsInReserve:rirJSON, ...setFeedbackJSON,
  reps: { type: ['integer', 'null'], minimum: 0, maximum: 10000 },
  seconds: { type: ['number', 'null'], minimum: 0, maximum: 86400 },
  load: { type: ['number', 'null'], minimum: 0, maximum: 10000 },
  unit: { type: ['string', 'null'], enum: ['lb', 'kg', null] },
  loadMeaning: { type: 'string', enum: ['per_hand', 'total', 'bodyweight', 'assistance', 'band', 'unspecified'] },
  side: { type: 'string', enum: ['both', 'left', 'right', 'per_side', 'unspecified'] },
} };
const {repsInReserve: _rir,notes: _notes,...prescriptionProperties}=setSchema.properties;
setSchema.properties.sideResults={type:'array',minItems:2,maxItems:2,items:{type:'object',additionalProperties:false,required:['side','reps','seconds','load','unit'],properties:{side:{type:'string',enum:['left','right']},...Object.fromEntries(['reps','seconds','load','unit'].map(k=>[k,setSchema.properties[k]]))}}};
setSchema.properties.prescription={type:'object',additionalProperties:false,properties:prescriptionProperties};
const text = maxLength => ({type:'string',maxLength});
const names = {type:'array',maxItems:30,items:{type:'string',minLength:1,maxLength:160}};
const exerciseSchema = {type:'object',additionalProperties:false,required:['name'],properties:{
 ...exerciseJSON,name:{type:'string',minLength:1,maxLength:160},aliases:names,equipment:names,muscles:names,variations:names,instructions:text(6000),
 images:{type:'array',maxItems:4,items:{oneOf:[imageReferenceJSON,{type:'object',additionalProperties:false,required:['dataUrl','caption'],properties:{dataUrl:{...text(24000),pattern:'^data:image/(png|jpeg|webp);base64,'},caption:{...text(500),minLength:1},source:text(500)}}]}},
}};
const guidanceSchema = {...exerciseSchema,required:['id','revision','updatedAt','name'],properties:{...exerciseSchema.properties,id:{type:'string',format:'uuid'},revision:{type:'integer',minimum:1},updatedAt:{type:'string',format:'date-time'}}};
const workoutSchema = { type: 'object', additionalProperties: false, required: ['title', 'date', 'status', 'exercises'], properties: {
  ...workoutJSON,feedback:{...workoutFeedbackJSON,type:['object','null']},recoveryFeedback:{...recoveryFeedbackJSON,type:['object','null']},
  title: { type: 'string', minLength: 1, maxLength: 160 }, date: { type: 'string', format: 'date' },
  status: { type: 'string', enum: ['planned', 'completed'] }, notes: { type: 'string', maxLength: 3000 },
  exercises: { type: 'array', minItems: 1, maxItems: 50, items: { type: 'object', additionalProperties: false, required: ['name', 'sets'], properties: {
    ...exerciseJSON,feedback:{...exerciseFeedbackJSON,type:['object','null']},exerciseId:{type:'string',format:'uuid'},exerciseRevision:{type:'integer',minimum:1},notes:text(3000),guidance:guidanceSchema,
    name: { type: 'string', minLength: 1, maxLength: 160 }, sets: { type: 'array', maxItems: 100, items: setSchema },
  } } },
} };
export const tools = Object.keys(schemas).map(name => {
  const write = /^(create|update|delete)_/.test(name);
  const properties = {...upgradeInputs[name],...mediaInputs[name]};
  if (['get_workout', 'update_workout', 'update_workout_feedback', 'delete_workout','get_exercise','update_exercise'].includes(name)) properties.id = { type: 'string', format: 'uuid' };
  if (write) properties.operationId = { type: 'string', format: 'uuid' };
  if (['update_workout', 'update_workout_feedback', 'delete_workout','update_exercise'].includes(name)) properties.expectedRevision = { type: 'integer', minimum: 1 };
  if(name==='update_workout_feedback')properties.patch=feedbackPatchJSON;
  if (['create_workout', 'update_workout'].includes(name)) properties.workout = workoutSchema;
  if (['create_exercise','update_exercise'].includes(name)) properties.exercise = exerciseSchema;
  if(name==='list_workouts')Object.assign(properties,{offset:{type:'integer',minimum:0},limit:{type:'integer',minimum:1,maximum:100}});
  if (name === 'search_exercises') Object.assign(properties,{query:text(160),offset:{type:'integer',minimum:0},limit:{type:'integer',minimum:1,maximum:50}});
  return { name, description: descriptions[name], inputSchema: { type: 'object', additionalProperties: false, properties, required: ['search_exercises','list_workouts'].includes(name) ? [] : Object.keys(properties).filter(k=>k!=='overrideWorkoutId'&&!(name==='get_exercise_image'&&k==='variant')) },
    annotations: { readOnlyHint: !write, destructiveHint: name === 'delete_workout', idempotentHint: true, openWorldHint: false },
    securitySchemes: [{ type: 'oauth2', scopes: write ? scopes : scopes.slice(0, 1) }] };
});
