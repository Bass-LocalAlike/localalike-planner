export type IdeaField={name:string;column:number;editable:boolean;type?:string;multiple?:boolean;options?:string[]};
export type Idea={id:string;row:number;values:string[];rawDates?:Record<string,string>;updatedAt:string};
export type IdeaData={headers:string[];schema:{headers:string[];fields:IdeaField[]};rows:Idea[];total:number;nextOffset:number|null};
export type Group={id:string;name:string;color:string;x:number;y:number;width:number;height:number};
export type Board={id:string;name:string;description:string;owner:string;groups:Group[];version:number};
export type Position={ideaId:string;x:number;y:number;version:number};
export const colors=['#fff0aa','#dcefcf','#d9e8ff','#f9dfec','#e7defa','#ffe0bc'];
export const get=(data:Pick<IdeaData,'headers'>,idea:Idea,key:string)=>idea.values[data.headers.indexOf(key)]||'';
export function validateGroups(input:unknown):Group[]{if(!Array.isArray(input)||!input.length||input.length>12)throw Error('Use 1–12 groups.');const ids=new Set(),names=new Set();return input.map(g=>{if(!g||typeof g!=='object'||typeof g.id!=='string'||!/^[\w-]{1,80}$/.test(g.id)||ids.has(g.id))throw Error('Invalid group ID.');ids.add(g.id);const name=String(g.name||'').trim();if(!name||name.length>100||names.has(name))throw Error('Group names must be unique and under 100 characters.');names.add(name);if(!colors.includes(g.color))throw Error('Select an available group colour.');for(const key of ['x','y','width','height'])if(!Number.isFinite(g[key])||g[key]<0||g[key]>12000)throw Error('Invalid group layout.');if(g.width<280||g.height<250)throw Error('Group is too small.');return {...g,name};});}
export function groupAt(groups:Group[],x:number,y:number){return groups.find(g=>x+110>=g.x&&x+110<=g.x+g.width&&y+60>=g.y&&y+60<=g.y+g.height);}
