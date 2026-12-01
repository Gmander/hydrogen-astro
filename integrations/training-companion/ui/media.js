const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function imageFigure(image){return `<figure class="reference-image"><button type="button" class="image-expand secondary" data-media-open="${image.imageId??'inline'}" aria-label="Expand reference: ${escape(image.caption||'Image')}"><img ${image.imageId?`data-image-id="${image.imageId}"`:`src="${escape(image.dataUrl)}"`} alt="${escape(image.caption)}" loading="lazy"><span>Expand image ↗</span></button><figcaption>${escape(image.caption)}${image.source?`<small>${escape(image.source)}</small>`:''}</figcaption></figure>`;}
export function createMedia({app,rpc,toast}){
 const cache=new Map();let generation=0;
 const dialog=document.createElement('dialog');dialog.className='image-viewer';dialog.setAttribute('aria-label','Exercise reference image');document.body.append(dialog);
 const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);load(e.target);}});
 function visible(el){return el.getClientRects().length>0;}
 async function load(el){const epoch=generation,id=el.dataset.imageId;if(!id||el.src)return;try{let promise=cache.get(id);if(!promise){promise=rpc('get_exercise_image',{id,variant:'thumbnail'});cache.set(id,promise);if(cache.size>16)cache.delete(cache.keys().next().value);}const image=await promise;if(epoch===generation&&el.isConnected)el.src=image.dataUrl;}catch{cache.delete(id);if(epoch===generation&&el.isConnected){el.alt='Image unavailable. Tap to retry full image.';}}}
 function hydrate(){observer.disconnect();for(const el of app.querySelectorAll('img[data-image-id]'))if(visible(el))observer.observe(el);}
 app.addEventListener('toggle',hydrate,true);
 dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.closest('[data-close-image]'))dialog.close();});
 dialog.addEventListener('close',()=>dialog.replaceChildren());
 app.addEventListener('click',async event=>{const button=event.target.closest('[data-media-open]');if(!button)return;const epoch=generation;try{
  dialog.innerHTML='<button type="button" data-close-image>Close image</button><p role="status">Loading full-size reference…</p>';dialog.showModal();
  const thumbnail=button.querySelector('img'),dataUrl=button.dataset.mediaOpen==='inline'?thumbnail.src:(await rpc('get_exercise_image',{id:button.dataset.mediaOpen,variant:'original'})).dataUrl;
  if(epoch!==generation||!dialog.open)return;
  dialog.innerHTML=`<button type="button" data-close-image>Close image</button><p>${escape(thumbnail.alt)}</p><div class="image-original"><img src="${escape(dataUrl)}" alt="${escape(thumbnail.alt)}"></div><p class="help">Full-size reference. Use your browser zoom to inspect details.</p>`;
 }catch(e){if(epoch===generation){dialog.close();toast(e.message);}}});
 return {hydrate,clear(){generation++;observer.disconnect();cache.clear();dialog.close();dialog.replaceChildren();}};
}
export async function prepareUpload(file){
 if(file.size>3_000_000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP up to 3 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  if(bitmap.width>8192||bitmap.height>8192||bitmap.width*bitmap.height>20_000_000)throw Error('Use an image up to 20 megapixels and 8192 pixels per edge.');
  const canvas=document.createElement('canvas'),scale=Math.min(1,480/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  let thumbnailDataUrl;for(const quality of [.8,.6,.4,.2]){thumbnailDataUrl=canvas.toDataURL('image/webp',quality);if(thumbnailDataUrl.length<133_360)break;}
  if(thumbnailDataUrl.length>=133_360)throw Error('Could not make a small thumbnail. Choose a simpler reference image.');
  const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Could not read image.'));r.readAsDataURL(file);});
  return {operationId:crypto.randomUUID(),dataUrl,thumbnailDataUrl};
 }finally{bitmap.close();}
}
