import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createOperations,scopes,tools} from '../service.mjs';
import {openLocalStore} from '../local-store.mjs';
import {seedSamples} from '../fixtures.mjs';
import {validateImage,mediaKey} from '../media.mjs';
import {createHandler} from '../http.mjs';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const identity={athleteId:'sample-alex',permissions:new Set(scopes)},other={athleteId:'sample-sam',permissions:new Set(scopes)};
const args=()=>({operationId:randomUUID(),dataUrl:png,thumbnailDataUrl:png});
const payload=({id,revision,updatedAt,...body})=>body;
async function fixture(t){const store=openLocalStore(':memory:');t.after(()=>store.close());await seedSamples(store);return {store,run:createOperations(store)};}

test('private image upload, read, deduplication and retries never copy bytes into account or receipts',async t=>{
 const {run,store}=await fixture(t);const intent=args(),receipt=await run(identity,'create_exercise_image',intent);
 assert.equal(receipt.image.original.width,1);assert.equal((await run(identity,'create_exercise_image',intent)).replayed,true);
 assert.equal((await run(identity,'create_exercise_image',args())).imageId,receipt.imageId);
 assert.equal((await run(identity,'get_exercise_image',{id:receipt.imageId})).dataUrl,png);
 assert.equal((await run(identity,'get_exercise_image',{id:receipt.imageId,variant:'original'})).dataUrl,png);
 const account=(await store.get('accounts/sample-alex')).data;assert.equal(JSON.stringify(account).includes(png),false);assert.equal(Object.keys(account.media).length,1);
 await assert.rejects(run(other,'get_exercise_image',{id:receipt.imageId}),e=>e.status===404);
 await assert.rejects(run({...identity,permissions:new Set(['read:training'])},'create_exercise_image',args()),e=>e.status===403);
 await assert.rejects(run(identity,'create_exercise_image',{...intent,dataUrl:png.replace('image/png','image/jpeg')}),e=>e.code==='operation_id_conflict');
});

test('mixed inline and stored images round trip; replacements preserve historical references and ownership',async t=>{
 const {run}=await fixture(t);const uploaded=await run(identity,'create_exercise_image',args());
 const ref={imageId:uploaded.imageId,caption:'Test reference',source:'Synthetic fixture'};
 const created=await run(identity,'create_exercise',{operationId:randomUUID(),exercise:{name:'Media test',images:[ref,{dataUrl:png,caption:'Legacy'}]}});
 const exercise=created.exercise;
 const plan=await run(identity,'create_workout',{operationId:randomUUID(),workout:{title:'Snapshot',status:'planned',date:'2026-11-30',exercises:[{name:exercise.name,exerciseId:exercise.id,exerciseRevision:exercise.revision,sets:[{reps:10}]}]}});
 await run(identity,'update_exercise',{operationId:randomUUID(),id:exercise.id,expectedRevision:1,exercise:{...payload(exercise),images:[{dataUrl:png,caption:'Replacement'}]}});
 assert.deepEqual((await run(identity,'get_workout',{id:plan.id})).exercises[0].guidance.images[0],ref);
 assert.equal((await run(identity,'get_exercise_image',{id:uploaded.imageId})).dataUrl,png);
 await assert.rejects(run(other,'create_exercise',{operationId:randomUUID(),exercise:{name:'Foreign reference',images:[ref]}}),e=>e.status===404);
 await assert.rejects(run(identity,'create_exercise',{operationId:randomUUID(),exercise:{name:'Too many',images:Array(5).fill(ref)}}),e=>e.status===400);
});

test('image validation rejects type spoofing, invalid base64, large pixels, unsupported formats and over-size thumbnails',()=>{
 assert.equal(validateImage(png).width,1);
 for(const value of [png.replace('image/png','image/jpeg'),'data:image/svg+xml;base64,PHN2Zz4=','data:image/png;base64,YWJj',png+'A'])assert.throws(()=>validateImage(value));
 const bytes=Buffer.from(png.split(',')[1],'base64');bytes.writeUInt32BE(9000,16);assert.throws(()=>validateImage('data:image/png;base64,'+bytes.toString('base64')),/dimensions/);
 bytes.writeUInt32BE(481,16);assert.throws(()=>validateImage('data:image/png;base64,'+bytes.toString('base64'),true),/dimensions/);
 assert.throws(()=>validateImage('data:image/png;base64,'+Buffer.alloc(100001).toString('base64'),true),/byte limit/);
});

test('large media requests use bounded authenticated API and MCP while ordinary requests retain original limit',async t=>{
 const {run}=await fixture(t);const handler=createHandler({run,authenticate:async()=>identity,origin:'https://sample.test'});
 const call=async(name,arguments_,mcp=false)=>handler(new Request('https://sample.test/api/training/'+(mcp?'mcp':'operation'),{method:'POST',headers:{'content-type':'application/json',origin:'https://sample.test','x-training-athlete':'sample-alex'},body:JSON.stringify(mcp?{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:arguments_}}:{name,arguments:arguments_})}));
 const bytes=Buffer.concat([Buffer.from(png.split(',')[1],'base64'),Buffer.alloc(130000)]);const intent={...args(),dataUrl:'data:image/png;base64,'+bytes.toString('base64')};
 const result=await call('create_exercise_image',intent,true);assert.equal(result.status,200);const body=await result.json();assert.equal(body.result.isError,false);assert.ok(body.result.structuredContent.imageId);
 const read=await (await call('get_exercise_image',{id:body.result.structuredContent.imageId,variant:'original'},true)).json();assert.equal(read.result.content[0].type,'image');assert.equal(read.result.content[0].mimeType,'image/png');assert.equal(read.result.structuredContent.dataUrl,undefined);assert.ok(read.result.content[0].data.length>150000);
 assert.equal((await call('get_profile',{padding:'a'.repeat(150001)})).status,413);
 assert.equal((await call('create_exercise_image',{...args(),dataUrl:'a'.repeat(4200001)})).status,413);
 const advertised=tools.find(t=>t.name==='get_exercise_image');assert.deepEqual(advertised.inputSchema.required,['id']);assert.equal(advertised.annotations.readOnlyHint,true);
});

test('partial asset write failure never exposes an image; same upload safely resumes and survives restart',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'training-media-'));const path=join(dir,'state.sqlite');let store=openLocalStore(path);t.after(async()=>{store.close();await rm(dir,{recursive:true,force:true});});await seedSamples(store);
 let fail=true;const mediaStore={get:async key=>{const r=await store.get(key);return r?Buffer.from(r.data.base64,'base64'):null;},put:async(key,bytes)=>{if(key.endsWith('/thumbnail')&&fail){fail=false;throw Error('Simulated storage outage');}return store.put(key,{base64:bytes.toString('base64')},null);}};
 let run=createOperations(store,{mediaStore});const intent=args();await assert.rejects(run(identity,'create_exercise_image',intent),/outage/);assert.equal((await store.get('accounts/sample-alex')).data.media,undefined);
 const receipt=await run(identity,'create_exercise_image',intent);store.close();store=openLocalStore(path);run=createOperations(store,{mediaStore});assert.equal((await run(identity,'create_exercise_image',intent)).replayed,true);assert.equal((await run(identity,'get_exercise_image',{id:receipt.imageId,variant:'original'})).dataUrl,png);
 assert.ok(await store.get(mediaKey(identity.athleteId,receipt.imageId,'thumbnail')));
});
