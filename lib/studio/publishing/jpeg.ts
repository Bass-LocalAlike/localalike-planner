// Publishing JPEGs without a native image library. Cloudflare Workers cannot load sharp, and every scheduled
// Facebook and Instagram image went through it: Meta's fetch received a 404 and rejected the post (codes 324 / 9004).
// This converts an approved PNG or JPEG into the same output sharp produced: oriented, transparency flattened to
// white, sRGB, inside 1080×1350 without cropping or enlarging, JPEG quality 92.
import {decode as decodePng} from 'fast-png';
import jpeg from 'jpeg-js';

export const MAX_WIDTH=1080,MAX_HEIGHT=1350,QUALITY=92;
/** The largest original converted inside one Worker request: 3000×3000 keeps decoding under ~70 MB and ~0.5 s of CPU. */
export const MAX_PIXELS=9_000_000;
export class PublishingImageError extends Error {}

export function imageFormat(bytes:Uint8Array):'png'|'jpeg'|'webp'|'' {
 if(bytes.length>8&&bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47)return 'png';
 if(bytes.length>3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'jpeg';
 if(bytes.length>12&&String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP')return 'webp';
 return '';
}

/** Width and height read from the file header, without decoding the picture. */
export function imageDimensions(bytes:Uint8Array):{width:number;height:number}|null {
 const format=imageFormat(bytes);
 if(format==='png'){const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);return {width:v.getUint32(16),height:v.getUint32(20)};}
 if(format==='jpeg'){
  for(let i=2;i+9<bytes.length;){
   if(bytes[i]!==0xff){i++;continue;}
   const marker=bytes[i+1],length=(bytes[i+2]<<8)|bytes[i+3];
   if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker))return {height:(bytes[i+5]<<8)|bytes[i+6],width:(bytes[i+7]<<8)|bytes[i+8]};
   i+=2+length;
  }
 }
 return null;
}

/** EXIF orientation (1–8) of a JPEG, 1 when absent or unreadable. */
export function jpegOrientation(bytes:Uint8Array):number {
 for(let i=2;i+4<bytes.length;){
  if(bytes[i]!==0xff)return 1;
  const marker=bytes[i+1],length=(bytes[i+2]<<8)|bytes[i+3];
  if(marker===0xda)return 1;
  if(marker===0xe1&&length>14&&String.fromCharCode(...bytes.subarray(i+4,i+8))==='Exif'){
   const t=i+10,little=bytes[t]===0x49,u16=(o:number)=>little?bytes[o]|(bytes[o+1]<<8):(bytes[o]<<8)|bytes[o+1];
   const u32=(o:number)=>little?(bytes[o]|(bytes[o+1]<<8)|(bytes[o+2]<<16)|(bytes[o+3]<<24))>>>0:((bytes[o]<<24)|(bytes[o+1]<<16)|(bytes[o+2]<<8)|bytes[o+3])>>>0;
   const ifd=t+u32(t+4);if(ifd+2>bytes.length)return 1;
   for(let n=u16(ifd),e=ifd+2;n-->0&&e+12<=bytes.length;e+=12)if(u16(e)===0x0112){const o=u16(e+8);return o>=1&&o<=8?o:1;}
   return 1;
  }
  i+=2+length;
 }
 return 1;
}

type Rgb={width:number;height:number;data:Uint8Array}; // 3 bytes a pixel, already on white

function pngToRgb(bytes:Uint8Array):Rgb {
 const png=decodePng(bytes) as unknown as {width:number;height:number;data:Uint8Array|Uint16Array;channels:number;depth:number;palette?:number[][]};
 const {width,height,channels,palette}=png,src=png.data,shift=png.depth===16?8:0,out=new Uint8Array(width*height*3);
 // The common exports (8-bit RGB / RGBA) take a tight loop: this runs inside a Worker's CPU limit.
 if(!palette&&!shift&&(channels===3||channels===4)){
  const s=src as Uint8Array;
  if(channels===3)out.set(s.subarray(0,width*height*3));
  else for(let p=0,i=0,o=0,n=width*height;p<n;p++,i+=4,o+=3){
   const a=s[i+3];
   if(a===255){out[o]=s[i];out[o+1]=s[i+1];out[o+2]=s[i+2];}
   else{const w=255-a;out[o]=(s[i]*a+255*w+127)/255;out[o+1]=(s[i+1]*a+255*w+127)/255;out[o+2]=(s[i+2]*a+255*w+127)/255;}
  }
  return {width,height,data:out};
 }
 const at=(i:number)=>shift?(src[i]>>shift):src[i];
 for(let p=0,o=0;p<width*height;p++,o+=3){
  let r:number,g:number,b:number,a=255;
  if(palette){const c=palette[at(p)]||[0,0,0];[r,g,b]=c;a=c.length>3?c[3]:255;}
  else if(channels===1){r=g=b=at(p);}
  else if(channels===2){r=g=b=at(p*2);a=at(p*2+1);}
  else if(channels===3){r=at(p*3);g=at(p*3+1);b=at(p*3+2);}
  else{r=at(p*4);g=at(p*4+1);b=at(p*4+2);a=at(p*4+3);}
  if(a<255){const k=a/255,w=255*(1-k);r=r*k+w;g=g*k+w;b=b*k+w;}
  out[o]=r;out[o+1]=g;out[o+2]=b;
 }
 return {width,height,data:out};
}

function jpegToRgb(bytes:Uint8Array):Rgb {
 const img=jpeg.decode(bytes,{useTArray:true,formatAsRGBA:false,maxResolutionInMP:MAX_PIXELS/1e6+1,maxMemoryUsageInMB:512,tolerantDecoding:true});
 const rgb={width:img.width,height:img.height,data:img.data as Uint8Array};
 return orient(rgb,jpegOrientation(bytes));
}

/** Applies an EXIF orientation so the picture is stored upright. */
export function orient(img:Rgb,o:number):Rgb {
 if(o===1)return img;
 const {width:w,height:h,data}=img,swap=o>=5,W=swap?h:w,H=swap?w:h,out=new Uint8Array(w*h*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let X:number,Y:number;
  switch(o){case 2:X=w-1-x;Y=y;break;case 3:X=w-1-x;Y=h-1-y;break;case 4:X=x;Y=h-1-y;break;case 5:X=y;Y=x;break;case 6:X=h-1-y;Y=x;break;case 7:X=h-1-y;Y=w-1-x;break;default:X=y;Y=w-1-x;}
  const s=(y*w+x)*3,d=(Y*W+X)*3;out[d]=data[s];out[d+1]=data[s+1];out[d+2]=data[s+2];
 }
 return {width:W,height:H,data:out};
}

/** Area-average downscale (no enlarging): each output pixel is the mean of the source pixels it covers. */
export function fitInside(img:Rgb,maxW=MAX_WIDTH,maxH=MAX_HEIGHT):Rgb {
 const scale=Math.min(1,maxW/img.width,maxH/img.height);
 if(scale===1)return img;
 const W=Math.max(1,Math.round(img.width*scale)),H=Math.max(1,Math.round(img.height*scale)),src=img.data,sw=img.width;
 const out=new Uint8Array(W*H*3),xs=new Int32Array(W+1),ys=new Int32Array(H+1);
 for(let x=0;x<=W;x++)xs[x]=Math.min(img.width,Math.round(x*img.width/W));
 for(let y=0;y<=H;y++)ys[y]=Math.min(img.height,Math.round(y*img.height/H));
 const acc=new Float64Array(W*3),count=new Float64Array(W);
 for(let Y=0;Y<H;Y++){
  acc.fill(0);count.fill(0);
  for(let y=ys[Y];y<Math.max(ys[Y+1],ys[Y]+1);y++){
   const row=y*sw*3;
   for(let X=0;X<W;X++){
    let r=0,g=0,b=0;const x1=Math.max(xs[X+1],xs[X]+1);
    for(let x=xs[X],s=row+x*3;x<x1;x++,s+=3){r+=src[s];g+=src[s+1];b+=src[s+2];}
    acc[X*3]+=r;acc[X*3+1]+=g;acc[X*3+2]+=b;count[X]+=x1-xs[X];
   }
  }
  for(let X=0,o=Y*W*3;X<W;X++,o+=3){const n=count[X];out[o]=acc[X*3]/n+0.5;out[o+1]=acc[X*3+1]/n+0.5;out[o+2]=acc[X*3+2]/n+0.5;}
 }
 return {width:W,height:H,data:out};
}

function encode(img:Rgb):Uint8Array {
 const rgba=new Uint8Array(img.width*img.height*4);
 for(let p=0,s=0,d=0;p<img.width*img.height;p++,s+=3,d+=4){rgba[d]=img.data[s];rgba[d+1]=img.data[s+1];rgba[d+2]=img.data[s+2];rgba[d+3]=255;}
 return new Uint8Array(jpeg.encode({data:rgba,width:img.width,height:img.height},QUALITY).data);
}

/** The approved original as Meta receives it. Throws PublishingImageError with a reason a person can act on. */
export function publishingJpegFrom(bytes:Uint8Array):Uint8Array {
 const format=imageFormat(bytes),size=imageDimensions(bytes);
 if(format==='webp')throw new PublishingImageError('WebP originals cannot be converted for publishing. Upload this image as PNG or JPEG.');
 if(!format||!size)throw new PublishingImageError('This file is not a PNG or JPEG image.');
 if(!size.width||!size.height||size.width*size.height>MAX_PIXELS)throw new PublishingImageError(`This image is ${size.width}×${size.height}. Export it at 3000×3000 or smaller for publishing.`);
 return encode(fitInside(format==='png'?pngToRgb(bytes):jpegToRgb(bytes)));
}
