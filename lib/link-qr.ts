import QRCode from 'qrcode';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
// Loaded on first use: the native image library is unavailable on Cloudflare Workers and must not break unrelated routes.
const loadSharp=async()=>(await import('sharp')).default;
export type QrOptions={color:'black'|'white';background:'solid'|'transparent'};
/** Rounded connected modules and three soft finder rings. The encoded value is always the tracked URL. */
export async function linkQrPng(url:string,options:QrOptions){
 const qr=QRCode.create(url,{errorCorrectionLevel:'H'}),n=qr.modules.size,margin=4,total=n+margin*2;
 const ink=options.color==='white'?'#ffffff':'#000000',paper=options.color==='white'?'#111315':'#ffffff';
 const logo=await readFile(path.join(process.cwd(),'public/brand/link-qr-logo.png'));
 const at=(x:number,y:number)=>x>=0&&y>=0&&x<n&&y<n&&!!qr.modules.get(y,x);
 const finder=(x:number,y:number)=>x<7&&y<7||x>=n-7&&y<7||x<7&&y>=n-7;
 const cells:string[]=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){if(!at(x,y)||finder(x,y))continue;
 const r=.42,tl=!at(x-1,y)&&!at(x,y-1)?r:0,tr=!at(x+1,y)&&!at(x,y-1)?r:0,br=!at(x+1,y)&&!at(x,y+1)?r:0,bl=!at(x-1,y)&&!at(x,y+1)?r:0;
 cells.push(`<path d="M${x+tl} ${y}H${x+1-tr}Q${x+1} ${y} ${x+1} ${y+tr}V${y+1-br}Q${x+1} ${y+1} ${x+1-br} ${y+1}H${x+bl}Q${x} ${y+1} ${x} ${y+1-bl}V${y+tl}Q${x} ${y} ${x+tl} ${y}Z"/>`);
 }
 const round=(x:number,y:number,w:number,r:number)=>`M${x+r} ${y}H${x+w-r}Q${x+w} ${y} ${x+w} ${y+r}V${y+w-r}Q${x+w} ${y+w} ${x+w-r} ${y+w}H${x+r}Q${x} ${y+w} ${x} ${y+w-r}V${y+r}Q${x} ${y} ${x+r} ${y}Z`;
 const rings=[[0,0],[n-7,0],[0,n-7]].map(([x,y])=>`<path d="${round(x,y,7,2)} ${round(x+1,y+1,5,1.2)}" fill="${ink}" fill-rule="evenodd"/><rect x="${x+2}" y="${y+2}" width="3" height="3" rx=".7" fill="${ink}"/>`).join('');
 // A small white logo plate hides a bounded area; H correction and decode regressions guard scanability.
 const w=n*.22,h=w*.72,x=(n-w)/2,y=(n-h)/2;
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 ${total} ${total}">${options.background==='solid'?`<rect width="${total}" height="${total}" fill="${paper}"/>`:''}<g transform="translate(${margin} ${margin})"><g fill="${ink}">${cells.join('')}</g>${rings}<rect x="${x-.5}" y="${y-.5}" width="${w+1}" height="${h+1}" rx=".65" fill="#ffffff"/><image href="data:image/png;base64,${logo.toString('base64')}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/></g></svg>`;
 return (await loadSharp())(Buffer.from(svg)).png().toBuffer();
}
