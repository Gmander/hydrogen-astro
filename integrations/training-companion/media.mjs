import {createHash} from 'node:crypto';
import {imageSize} from 'image-size';
import {z} from 'zod';

export const MAX_IMAGE_BYTES=3_000_000;
export const MAX_THUMBNAIL_BYTES=100_000;
export const MAX_MEDIA_REQUEST=4_200_000;
const dataURL=max=>z.string().max(Math.ceil(max/3)*4+32).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/);
export const mediaSchemas={
 create_exercise_image:z.object({operationId:z.string().uuid(),dataUrl:dataURL(MAX_IMAGE_BYTES),thumbnailDataUrl:dataURL(MAX_THUMBNAIL_BYTES)}).strict(),
 get_exercise_image:z.object({id:z.string().regex(/^[a-f0-9]{64}$/),variant:z.enum(['thumbnail','original']).default('thumbnail')}).strict(),
};
export const mediaDescriptions={
 create_exercise_image:'Upload actual PNG/JPEG/WebP bytes and a matching thumbnail to private immutable image storage. Original max 3,000,000 decoded bytes, 20 megapixels, 8192 px per edge; thumbnail max 100,000 bytes and 480 px per edge. Supply data URLs, never invented URLs or bytes. Generate a thumbnail from the same reference image before upload; no server URL fetching. Returns imageId and dimensions, not image bytes. Attach by adding {imageId,caption,source} to create_exercise/update_exercise images (max four, may mix legacy dataUrl images). To replace an image upload a new asset and update the exercise at expectedRevision; old workout snapshots keep old assets. One operationId per upload intent; retry unchanged. This does not complete or alter a workout.',
 get_exercise_image:'Read one owned reference image (MCP image content plus metadata; browser API data URL). Default thumbnail; request original only when needed. IDs come from owned exercise images. Images remain private; no public URL or credential is returned.',
};
export const mediaInputs={
 create_exercise_image:{operationId:{type:'string',format:'uuid'},dataUrl:{type:'string',maxLength:4_000_032,pattern:'^data:image/(png|jpeg|webp);base64,'},thumbnailDataUrl:{type:'string',maxLength:133368,pattern:'^data:image/(png|jpeg|webp);base64,'}},
 get_exercise_image:{id:{type:'string',pattern:'^[a-f0-9]{64}$'},variant:{type:'string',enum:['thumbnail','original'],default:'thumbnail'}},
};
export const imageReference=z.object({imageId:z.string().regex(/^[a-f0-9]{64}$/),caption:z.string().trim().min(1).max(500),source:z.string().max(500).default('')}).strict();
export const imageReferenceJSON={type:'object',additionalProperties:false,required:['imageId','caption'],properties:{imageId:{type:'string',pattern:'^[a-f0-9]{64}$'},caption:{type:'string',minLength:1,maxLength:500},source:{type:'string',maxLength:500}}};
export const mediaKey=(athlete,id,variant)=>`media/${athlete}/${id}/${variant}`;
export function validateImage(value,thumbnail=false){
 const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!match)throw Error('Use PNG, JPEG or WebP image data.');
 const bytes=Buffer.from(match[2],'base64');
 if(bytes.toString('base64')!==match[2]||bytes.length>(thumbnail?MAX_THUMBNAIL_BYTES:MAX_IMAGE_BYTES))throw Error('Image encoding or byte limit is invalid.');
 let dimensions;try{dimensions=imageSize(bytes);}catch{throw Error('Image header could not be read.');}
 const format=dimensions.type==='jpg'?'jpeg':dimensions.type;
 if(format!==match[1])throw Error('Image type does not match its data URL.');
 const {width,height}=dimensions,edge=thumbnail?480:8192;
 if(!width||!height||width>edge||height>edge||width*height>20_000_000)throw Error('Image dimensions exceed the reference-image limit.');
 return {bytes,mimeType:`image/${format}`,width,height,size:bytes.length};
}
export function prepareImage(args){
 const original=validateImage(args.dataUrl),thumbnail=validateImage(args.thumbnailDataUrl,true);
 const id=createHash('sha256').update(original.bytes).update('\0').update(thumbnail.bytes).digest('hex');
 const info=({mimeType,width,height,size})=>({mimeType,width,height,size});
 return {id,original,thumbnail,metadata:{id,original:info(original),thumbnail:info(thumbnail)}};
}
