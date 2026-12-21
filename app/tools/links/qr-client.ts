'use client';
// Draws the QR in the browser. The preview, the PNG and the copied image all come from one canvas routine, and every result is read back with a QR decoder before it is offered.
import {assumedPaper,drawQr,QR_LOGO_PATH,QR_QUIET,qrSvg,type QrDrawing,type QrOptions} from '@/lib/links/qr';

type Logo={image:HTMLImageElement;dataUrl:string};
let logo:Promise<Logo|null>|null=null;
function imageFrom(src:string){return new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.decoding='async';image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('image'));image.src=src;});}
/** The official logo, from this site's own files. A failure is not remembered, so the next attempt asks again. */
export function loadLogo(){
 if(!logo)logo=(async()=>{try{
  const response=await fetch(QR_LOGO_PATH,{credentials:'same-origin'});if(!response.ok)throw new Error('logo');
  const blob=await response.blob();
  const dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('logo'));reader.readAsDataURL(blob);});
  return {image:await imageFrom(dataUrl),dataUrl};
 }catch{logo=null;return null;}})();
 return logo;
}
export type QrResult={canvas:HTMLCanvasElement;drawing:QrDrawing;logo:Logo|null;/** The logo was wanted but could not be loaded; the code was drawn without it. */logoMissing:boolean;/** The drawn pixels were decoded and gave back exactly the short link. */verified:boolean;options:QrOptions};

function paint(drawing:QrDrawing,size:number,mark:Logo|null){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('This browser cannot draw the QR code.');
 if(drawing.paper){ctx.fillStyle=drawing.paper;ctx.fillRect(0,0,size,size);}
 const unit=size/drawing.total;ctx.setTransform(unit,0,0,unit,QR_QUIET*unit,QR_QUIET*unit);
 ctx.fillStyle=drawing.ink;for(const shape of drawing.shapes)ctx.fill(new Path2D(shape.d),shape.rule);
 const p=drawing.plate;
 if(p){
  ctx.fillStyle='#ffffff';ctx.beginPath();
  if(p.radius&&'roundRect' in ctx)ctx.roundRect(p.x-p.pad,p.y-p.pad,p.w+p.pad*2,p.h+p.pad*2,p.radius);else ctx.rect(p.x-p.pad,p.y-p.pad,p.w+p.pad*2,p.h+p.pad*2);
  ctx.fill();
  if(mark){const ratio=Math.min(p.w/mark.image.naturalWidth,p.h/mark.image.naturalHeight),w=mark.image.naturalWidth*ratio,h=mark.image.naturalHeight*ratio;ctx.imageSmoothingQuality='high';ctx.drawImage(mark.image,p.x+(p.w-w)/2,p.y+(p.h-h)/2,w,h);}
 }
 return canvas;
}
/** Reads the code back from its pixels. A transparent code is checked on the background it is meant for. */
async function decodes(canvas:HTMLCanvasElement,options:QrOptions,url:string){
 const side=Math.min(canvas.width,800),flat=document.createElement('canvas');flat.width=flat.height=side;
 const ctx=flat.getContext('2d',{willReadFrequently:true});if(!ctx)return false;
 ctx.fillStyle=assumedPaper(options);ctx.fillRect(0,0,side,side);ctx.drawImage(canvas,0,0,side,side);
 const jsQR=(await import('jsqr')).default,data=ctx.getImageData(0,0,side,side);
 return jsQR(data.data,side,side,{inversionAttempts:'attemptBoth'})?.data===url;
}
/** Draws the code at `size` pixels. If the logo cannot be loaded, or the logo version does not read back, a plain code is drawn instead, so there is always a working QR. */
export async function renderQr(url:string,options:QrOptions,size:number):Promise<QrResult>{
 const mark=options.logo?await loadLogo():null;
 let used:QrOptions={...options,logo:options.logo&&!!mark},drawing=drawQr(url,used),canvas=paint(drawing,size,mark),verified=await decodes(canvas,used,url);
 if(!verified&&used.logo){used={...used,logo:false};drawing=drawQr(url,used);canvas=paint(drawing,size,null);verified=await decodes(canvas,used,url);}
 return {canvas,drawing,logo:used.logo?mark:null,logoMissing:options.logo&&!used.logo,verified,options:used};
}
export const toPng=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not make the PNG.')),'image/png'));
export function svgFile(result:QrResult){return new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n'+qrSvg(result.drawing,result.logo?.dataUrl)],{type:'image/svg+xml'});}
export function saveBlob(blob:Blob,name:string){const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=name;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),4000);}
export const canCopyImage=()=>typeof window!=='undefined'&&typeof ClipboardItem!=='undefined'&&!!navigator.clipboard?.write;
export async function copyImage(blob:Blob){await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);}
