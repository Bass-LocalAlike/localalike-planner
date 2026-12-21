// One QR description, used for the preview, the PNG and the SVG alike. Runs in the browser; nothing is sent to a server or a third party.
import QRCode from 'qrcode';

export type QrInk='black'|'white'|'brand';
export type QrPaper='white'|'dark'|'transparent';
export type QrShape='rounded'|'square';
export type QrOptions={ink:QrInk;paper:QrPaper;logo:boolean;shape:QrShape};
export const QR_DEFAULT:QrOptions={ink:'black',paper:'white',logo:true,shape:'rounded'};
export const QR_INK:Record<QrInk,string>={black:'#000000',white:'#ffffff',brand:'#102f87'};
export const QR_PAPER:Record<Exclude<QrPaper,'transparent'>,string>={white:'#ffffff',dark:'#111315'};
export const QR_LOGO_PATH='/brand/link-qr-logo.png';
/** Empty modules kept clear around the code, as scanners require. */
export const QR_QUIET=4;

const channel=(hex:string,at:number)=>{const v=parseInt(hex.slice(at,at+2),16)/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};
const luminance=(hex:string)=>.2126*channel(hex,1)+.7152*channel(hex,3)+.0722*channel(hex,5);
export function contrast(a:string,b:string){const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (hi+.05)/(lo+.05);}
/** The background a transparent code is meant to sit on: light ink needs a dark surface, dark ink a light one. */
export const assumedPaper=(options:QrOptions)=>options.paper==='transparent'?(options.ink==='white'?QR_PAPER.dark:QR_PAPER.white):QR_PAPER[options.paper];
/** A scanner needs clear contrast between the code and what is behind it. */
export const qrAllowed=(ink:QrInk,paper:QrPaper)=>paper==='transparent'||contrast(QR_INK[ink],QR_PAPER[paper])>=4.5;
/** Keeps the person's choice where possible and moves only the background when the pair cannot be scanned. */
export function validQr(options:QrOptions):QrOptions{if(qrAllowed(options.ink,options.paper))return options;return {...options,paper:options.ink==='white'?'dark':'white'};}

export type QrShape2={d:string;rule:'nonzero'|'evenodd'};
export type QrDrawing={
 /** The filled shapes of the code, in module units, before the quiet zone is added. The canvas and the SVG are both made from these. */ shapes:QrShape2[];
 /** Modules per side, and per side including the quiet zone. */ modules:number;total:number;
 /** Where the logo and its white plate go, in module units. Null when the logo is off. */ plate:{x:number;y:number;w:number;h:number;pad:number;radius:number}|null;
 ink:string;paper:string|null;
};
const round=(x:number,y:number,w:number,r:number)=>r?`M${x+r} ${y}H${x+w-r}Q${x+w} ${y} ${x+w} ${y+r}V${y+w-r}Q${x+w} ${y+w} ${x+w-r} ${y+w}H${x+r}Q${x} ${y+w} ${x} ${y+w-r}V${y+r}Q${x} ${y} ${x+r} ${y}Z`:`M${x} ${y}h${w}v${w}h${-w}Z`;

/** Describes the code for `url`. With a logo the strongest error correction is used, so the covered centre can be rebuilt by the scanner. */
export function drawQr(url:string,options:QrOptions):QrDrawing{
 const qr=QRCode.create(url,{errorCorrectionLevel:options.logo?'H':'M'}),n=qr.modules.size,rounded=options.shape==='rounded';
 const at=(x:number,y:number)=>x>=0&&y>=0&&x<n&&y<n&&!!qr.modules.get(y,x);
 const finder=(x:number,y:number)=>x<7&&y<7||x>=n-7&&y<7||x<7&&y>=n-7;
 let cells='';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  if(!at(x,y)||finder(x,y))continue;
  if(!rounded){cells+=round(x,y,1,0);continue;}
  const r=.42,tl=!at(x-1,y)&&!at(x,y-1)?r:0,tr=!at(x+1,y)&&!at(x,y-1)?r:0,br=!at(x+1,y)&&!at(x,y+1)?r:0,bl=!at(x-1,y)&&!at(x,y+1)?r:0;
  cells+=`M${x+tl} ${y}H${x+1-tr}Q${x+1} ${y} ${x+1} ${y+tr}V${y+1-br}Q${x+1} ${y+1} ${x+1-br} ${y+1}H${x+bl}Q${x} ${y+1} ${x} ${y+1-bl}V${y+tl}Q${x} ${y} ${x+tl} ${y}Z`;
 }
 const shapes:QrShape2[]=[{d:cells,rule:'nonzero'}];
 for(const [x,y] of [[0,0],[n-7,0],[0,n-7]]){shapes.push({d:round(x,y,7,rounded?2:0)+' '+round(x+1,y+1,5,rounded?1.2:0),rule:'evenodd'},{d:round(x+2,y+2,3,rounded?.7:0),rule:'nonzero'});}
 // The plate covers a small, bounded part of the centre; the decode check after drawing guards scanability.
 const w=n*.22,h=w*.72;
 return {shapes,modules:n,total:n+QR_QUIET*2,ink:QR_INK[options.ink],paper:options.paper==='transparent'?null:QR_PAPER[options.paper],plate:options.logo?{x:(n-w)/2,y:(n-h)/2,w,h,pad:.5,radius:rounded?.65:0}:null};
}
/** The same drawing as a printable SVG. `logoHref` is the logo as a data address, so the file needs nothing else to display. */
export function qrSvg(drawing:QrDrawing,logoHref?:string|null,size=1200){
 const p=drawing.plate;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${drawing.total} ${drawing.total}">${drawing.paper?`<rect width="${drawing.total}" height="${drawing.total}" fill="${drawing.paper}"/>`:''}<g transform="translate(${QR_QUIET} ${QR_QUIET})"><g fill="${drawing.ink}">${drawing.shapes.map(shape=>`<path d="${shape.d}"${shape.rule==='evenodd'?' fill-rule="evenodd"':''}/>`).join('')}</g>${p?`<rect x="${p.x-p.pad}" y="${p.y-p.pad}" width="${p.w+p.pad*2}" height="${p.h+p.pad*2}" rx="${p.radius}" fill="#ffffff"/>`+(logoHref?`<image href="${logoHref}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="xMidYMid meet"/>`:''):''}</g></svg>`;
}
export function qrFileName(slug:string,options:QrOptions,extension:string,suffix=''){return [slug,options.ink,options.paper==='white'?'':options.paper,options.logo?'':'plain',suffix].filter(Boolean).join('-')+'.'+extension;}
