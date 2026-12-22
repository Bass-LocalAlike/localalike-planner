export type IdeaField={name:string;column:number;editable:boolean;type?:string;multiple?:boolean;options?:string[]};
export type Idea={id:string;row:number;values:string[];rawDates?:Record<string,string>;updatedAt:string};
export type IdeaData={headers:string[];schema:{headers:string[];fields:IdeaField[]};rows:Idea[];total:number;nextOffset:number|null};
export type Group={id:string;name:string;color:string;x:number;y:number;width:number;height:number;hidden?:boolean};
export type Board={id:string;name:string;description:string;owner:string;groups:Group[];version:number;team?:boolean};
export type Position={ideaId:string;x:number;y:number;version:number};
/** Soft sticky-note colours. Each stays readable with dark ink in light and dark themes. */
export const colors=['#fff0aa','#dcefcf','#d9e8ff','#f9dfec','#e7defa','#ffe0bc','#d5f1ee','#ececec'];
export const get=(data:Pick<IdeaData,'headers'>,idea:Idea,key:string)=>idea.values[data.headers.indexOf(key)]||'';
export function validateGroups(input:unknown):Group[]{if(!Array.isArray(input)||!input.length||input.length>12)throw Error('Use 1–12 categories.');const ids=new Set(),names=new Set();return input.map(g=>{if(!g||typeof g!=='object'||typeof g.id!=='string'||!/^[\w-]{1,80}$/.test(g.id)||ids.has(g.id))throw Error('Invalid category ID.');ids.add(g.id);const name=String(g.name||'').trim();if(!name||name.length>100||names.has(name))throw Error('Category names must be unique and under 100 characters.');names.add(name);if(typeof g.color!=='string'||!/^#[0-9a-f]{6}$/i.test(g.color))throw Error('Enter a valid HEX colour.');for(const key of ['x','y','width','height'])if(!Number.isFinite(g[key])||g[key]<0||g[key]>12000)throw Error('Invalid category layout.');if(g.width<280||g.height<250)throw Error('Category area is too small.');return {id:g.id,name,color:g.color,x:g.x,y:g.y,width:g.width,height:g.height,...(g.hidden===true?{hidden:true}:{})};});}
export function groupAt(groups:Group[],x:number,y:number){return groups.find(g=>x+110>=g.x&&x+110<=g.x+g.width&&y+60>=g.y&&y+60<=g.y+g.height);}
/** Categories laid out the way the board has always stored them; the layout itself is no longer drawn. */
export function makeGroups(names:readonly string[],palette:readonly string[]=colors):Group[]{return names.map((name,i)=>({id:'GRP'+Math.random().toString(36).slice(2,10)+i,name,color:palette[i%palette.length],x:24+(i%3)*588,y:24+Math.floor(i/3)*668,width:560,height:640}));}

export const WORLD=12000;
export const ITEM_KINDS=['text','arrow','line','rectangle','circle','icon','note','frame','image','link','pen'] as const;
/**
 * Everything on a board that is not an idea itself. A `note` entry holds the look of one idea (size, lock, group);
 * the idea's words live in the Ideas table and its place in idea_positions, as before.
 */
export type BoardItem={id:string;kind:(typeof ITEM_KINDS)[number];x:number;y:number;width:number;height:number;text:string;color:string;from?:string;to?:string;locked?:boolean;group?:string;points?:number[];file?:string;url?:string;title?:string};
const SAFE_URL=/^https?:\/\/[^\s<>"']{3,1900}$/i;
export const safeUrl=(value:unknown)=>typeof value==='string'&&SAFE_URL.test(value.trim())?value.trim():'';
export function validateScene(input:unknown):BoardItem[]{
 if(!Array.isArray(input)||input.length>800)throw Error('A board supports up to 800 visual elements.');const ids=new Set<string>();
 return input.map(item=>{if(!item||typeof item.id!=='string'||!/^[\w-]{1,100}$/.test(item.id)||ids.has(item.id))throw Error('Invalid element ID.');ids.add(item.id);
 if(!(ITEM_KINDS as readonly string[]).includes(item.kind))throw Error('Invalid board tool.');
 for(const key of ['x','y','width','height'])if(!Number.isFinite(item[key])||item[key]<0||item[key]>WORLD)throw Error('Invalid element position.');
 if(item.width<20||item.height<20||typeof item.text!=='string'||item.text.length>4000||!/^#[0-9a-f]{6}$/i.test(item.color))throw Error('Invalid element content.');
 for(const key of ['from','to','group'])if(item[key]!==undefined&&(typeof item[key]!=='string'||item[key].length>100))throw Error('Invalid connection.');
 const extra:Partial<BoardItem>={};
 if(item.locked===true)extra.locked=true;
 if(item.group)extra.group=item.group;
 if(item.kind==='pen'){if(!Array.isArray(item.points)||item.points.length<4||item.points.length>1200||item.points.length%2||item.points.some((n:unknown)=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>1))throw Error('Invalid drawing.');extra.points=item.points.map((n:number)=>Math.round(n*1000)/1000);}
 if(item.kind==='image'){if(typeof item.file!=='string'||!/^[a-f0-9-]{36}$/.test(item.file))throw Error('Invalid image.');extra.file=item.file;}
 if(item.kind==='link'){const url=safeUrl(item.url);if(!url)throw Error('Links must start with http or https.');extra.url=url;if(item.title!==undefined){if(typeof item.title!=='string'||item.title.length>300)throw Error('Invalid link title.');extra.title=item.title;}}
 return {id:item.id,kind:item.kind,x:item.x,y:item.y,width:item.width,height:item.height,text:item.text,color:item.color,...(item.from?{from:item.from}:{}),...(item.to?{to:item.to}:{}),...extra};});
}

/** What the My Boards page needs for one board. `preview` is a handful of rectangles, never any text. */
export type BoardSummary=Board&{favorite:boolean;archived:boolean;folder:string;cover:string;ideas:number;edited:string;created:string;preview:{x:number;y:number;w:number;h:number;c:string}[]};
export type BoardTemplate={id:string;name:string;about:string;groups:Group[];items:BoardItem[];own?:boolean};
export type IdeaLink={ideaId:string;kind:string;recordId:string;title:string;at:string};
export const CONVERT_KINDS=[['content','Studio content','Planner'],['task','Task','Tracker'],['project','Project or campaign','Project']] as const;

const frame=(id:string,text:string,x:number,y:number,width:number,height:number,color='#8a94a6'):BoardItem=>({id,kind:'frame',x,y,width,height,text,color});
const label=(id:string,text:string,x:number,y:number,width=320,color='#526b96'):BoardItem=>({id,kind:'text',x,y,width,height:60,text,color});
const row=(prefix:string,names:string[],width=520,height=640,top=120)=>names.map((name,i)=>frame(prefix+i,name,120+i*(width+40),top,width,height));
const grid=(prefix:string,names:string[],columns:number,width=620,height=460)=>names.map((name,i)=>frame(prefix+i,name,120+(i%columns)*(width+40),120+Math.floor(i/columns)*(height+40),width,height));
/** Starter layouts. Applying one always makes a new board; nothing is ever laid over an existing one. */
export function starterTemplates():BoardTemplate[]{
 const make=(id:string,name:string,about:string,categories:string[],items:BoardItem[]):BoardTemplate=>({id,name,about,groups:makeGroups(categories),items});
 return [
  make('blank','Blank whiteboard','An empty canvas with general colours.',['Idea','Question','Reference','Decision'],[]),
  make('brainstorm','Brainstorming','Collect freely, then shortlist.',['Idea','Question','Risk','Shortlist'],row('f',['Ideas','Questions','Shortlist'])),
  make('mindmap','Mind map','One topic in the middle, branches around it.',['Topic','Branch','Detail','Example'],[{id:'c0',kind:'circle',x:900,y:520,width:300,height:180,text:'Main topic',color:'#526b96'},label('b0','Branch',520,300,200),label('b1','Branch',1380,300,200),label('b2','Branch',520,860,200),label('b3','Branch',1380,860,200)]),
  make('content','Content planning','From audience needs to a shortlist.',['Audience needs','Topics','Hooks','Formats','References','Shortlist'],grid('f',['Audience needs','Topics','Hooks','Formats','References','Shortlist'],3)),
  make('campaign','Campaign strategy','Objective, audience, message, channels.',['Objective','Audience','Key message','Channels','Activities','Measures'],grid('f',['Objective','Audience','Key message','Channels','Activities','Measures'],3)),
  make('journey','Customer journey','What a guest does, thinks and needs at each stage.',['Action','Thought','Pain point','Opportunity'],row('f',['Discover','Consider','Book','Travel','Share'],440,700)),
  make('product','Product and tour development','Shape a new tour with the community.',['Community','Experience','Logistics','Price','Risk','Next step'],grid('f',['Community and hosts','Experience','Logistics','Pricing','Risks','Next steps'],3)),
  make('swot','SWOT analysis','Strengths, weaknesses, opportunities, threats.',['Strength','Weakness','Opportunity','Threat'],grid('f',['Strengths','Weaknesses','Opportunities','Threats'],2,760,520)),
  make('moodboard','Moodboard','Images, links and colour references.',['Look','Tone','Reference','Avoid'],[frame('f0','References',120,120,1500,900),label('t0','Paste screenshots and links here',160,190,420)]),
  make('project','Project planning','Goals, scope, people and timeline.',['Goal','Scope','People','Milestone','Risk','Decision'],row('f',['Goals','Scope','People','Timeline','Risks'],440,700)),
  make('meeting','Meeting notes','Agenda, notes, decisions and actions.',['Agenda','Note','Decision','Action'],row('f',['Agenda','Notes','Decisions','Actions'])),
  make('bizdev','Business development','Leads, partners and what to offer.',['Lead','Partner','Offer','Follow-up'],row('f',['Leads','Partners','Offers','Follow-ups'])),
 ];
}
