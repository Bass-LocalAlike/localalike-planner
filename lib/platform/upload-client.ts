'use client';
/** Keep existing multipart behavior on Sites. On Vercel bytes go to private Blob. */
export async function uploadPlannerFile(endpoint:string,form:FormData):Promise<{url:string}>{
 const mode=await fetch('/api/private-uploads',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<{enabled:boolean}>:null);
 async function json(response:Response){const body=await response.json() as {url:string;id:string;key:string;error?:string};if(!response.ok)throw Error(body.error||'Upload failed.');return body;}
 if(!mode?.enabled)return json(await fetch(endpoint,{method:'POST',body:form}));
 const file=form.get('file');if(!(file instanceof File))throw Error('Choose a file.');
 const token=form.get('token'),body={kind:endpoint==='/api/ugc/uploads'?'ugc':'itinerary',recordId:form.get('deliverableId')||form.get('itineraryId'),token,name:file.name,size:file.size,contentType:file.type};
 const reservation=await json(await fetch('/api/private-uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
 const {upload}=await import('@vercel/blob/client');
 await upload(reservation.key,file,{access:'private',handleUploadUrl:'/api/private-uploads/token',clientPayload:JSON.stringify({id:reservation.id,token})});
 return json(await fetch('/api/private-uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete',id:reservation.id,token})}));
}
