export type UploadKind='ugc'|'itinerary'|'studio'|'task'|'kpi'|'request';
export const LIMITS={request:20*1024*1024,kpi:20*1024*1024,task:20*1024*1024,ugc:5*1024*1024,itinerary:20*1024*1024,studio:20*1024*1024};
export const TYPES={request:['application/pdf','image/jpeg','image/png','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation'],kpi:['application/pdf','image/jpeg','image/png','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation'],task:['application/pdf','image/jpeg','image/png','image/webp'],ugc:['image/jpeg','image/png','image/webp','application/pdf'],itinerary:['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','image/jpeg','image/png'],studio:['image/jpeg','image/png','image/webp','video/mp4','video/webm']};
export function uploadInput(input:Record<string,unknown>){
 const kind=input.kind;if(kind!=='ugc'&&kind!=='itinerary'&&kind!=='studio'&&kind!=='task'&&kind!=='kpi'&&kind!=='request')throw Error('Invalid upload type.');
 const size=input.size,type=input.contentType,id=input.recordId,name=input.name;
 if(typeof size!=='number'||!Number.isInteger(size)||size<1||size>LIMITS[kind])throw Error('File exceeds the upload limit.');
 if(typeof type!=='string'||!TYPES[kind].includes(type))throw Error('Unsupported file type.');
 if(typeof id!=='string'||!id||id.length>200||typeof name!=='string'||!name||name.length>255)throw Error('Invalid file details.');
 return {kind,size,contentType:type,recordId:id,name};
}
export function uploadSignature(bytes:Uint8Array,type:string){
 if(type==='image/jpeg')return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(type==='image/png')return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 const text=new TextDecoder().decode(bytes.slice(0,12));
 if(type==='image/webp')return text.startsWith('RIFF')&&text.slice(8)==='WEBP';
 if(type==='video/mp4')return text.slice(4,8)==='ftyp';
 if(type==='video/webm')return [0x1a,0x45,0xdf,0xa3].every((value,index)=>bytes[index]===value);
 if(type==='application/pdf')return text.startsWith('%PDF-');
 return type.startsWith('application/vnd.openxmlformats-officedocument.')&&bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4;
}
export async function readBoundedStream(stream:ReadableStream<Uint8Array>,size:number){
 const reader=stream.getReader(),parts:Uint8Array[]=[];let count=0;
 for(;;){const part=await reader.read();if(part.done)break;count+=part.value.length;if(count>size){await reader.cancel();throw Error('Uploaded size does not match.');}parts.push(part.value);}
 if(count!==size)throw Error('Uploaded size does not match.');
 const bytes=new Uint8Array(count);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return bytes;
}
