// Links & QR: the rules that do not need a database or a browser. Shared by the API, the pages and the tests.
import type {PermissionMap} from '@/lib/page-permissions';

/** Something the person typed cannot be used. The message is written for them. */
export class LinkInputError extends Error{}
export const SHORT_HOST='go.localalike.com';
export const UTM_FIELDS=[['utmSource','utm_source','Source'],['utmMedium','utm_medium','Medium'],['utmCampaign','utm_campaign','Campaign'],['utmContent','utm_content','Content'],['utmTerm','utm_term','Term']] as const;
export type UtmKey=(typeof UTM_FIELDS)[number][0];
export type Utm=Record<UtmKey,string>;
export const noUtm=():Utm=>({utmSource:'',utmMedium:'',utmCampaign:'',utmContent:'',utmTerm:''});

/** Words the short address cannot use: they are pages of the site, or would be taken for one. */
export const RESERVED_ALIASES=new Set(['audit-log','go','api','tools','site','site-assets','people','hr-management','sign-in','sign-out','shared','share','proposal','studio','projects','exhibitions','join-tour','tasks','calendar','assign-marketing','assign-work','planner','post-today','link-tracker','website','sales-performance','pipeline','itinerary','operations-itinerary','project-performance','operation','project-reports','marketing-tracks','invoices-payments','performance','kpi','comments','assets','connections','roles','team','privacy','terms','data-deletion','admin','login','logout','www','static','public','brand','favicon','robots','sitemap','llms','index','home','new','edit','null','undefined']);
export function normalizeAlias(value:string){return String(value||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);}
/** Empty when the alias can be used; otherwise the reason, in words for the person typing it. */
export function aliasProblem(alias:string){
 if(!alias)return 'Use letters, numbers and hyphens.';
 if(alias.length<3)return 'Use at least 3 characters.';
 if(RESERVED_ALIASES.has(alias)||/^itinerary-[a-f0-9]{32}$/.test(alias))return 'That address is reserved by the site.';
 return '';
}
/** A readable starting alias from the link name. Names with no Latin letters or digits give nothing, and the caller falls back to a short code. */
export function suggestAlias(name:string){const words=normalizeAlias(name).split('-').filter(Boolean);let out='';for(const word of words){if((out+'-'+word).length>32)break;out=out?out+'-'+word:word;}return aliasProblem(out)?'':out;}
export function shortCode(seed:string){let h=2166136261;for(const c of seed){h^=c.codePointAt(0)!;h=Math.imul(h,16777619)>>>0;}return 'l-'+h.toString(36).padStart(6,'0').slice(0,7);}

/** http and https only, a real host, no sign-in details in the address, and never the short address itself. */
export function cleanDestination(value:unknown){
 const text=String(value||'').trim();
 if(!text)throw new LinkInputError('Add a destination URL.');
 if(text.length>2000)throw new LinkInputError('The destination URL is too long.');
 let url:URL;try{url=new URL(text);}catch{throw new LinkInputError('Enter a full URL starting with https://');}
 if(url.protocol!=='http:'&&url.protocol!=='https:')throw new LinkInputError('Only http and https destinations are allowed.');
 if(url.username||url.password)throw new LinkInputError('Remove the sign-in details from the URL.');
 if(!url.hostname.includes('.'))throw new LinkInputError('Enter a full web address.');
 if(url.hostname.toLowerCase()===SHORT_HOST)throw new LinkInputError('A short link cannot point to another short link.');
 return url.toString();
}
export function cleanUtm(input:Record<string,unknown>|null|undefined):Utm{const out=noUtm();for(const [key,,label] of UTM_FIELDS){const value=String(input?.[key]??'').trim();if(value.length>150)throw new LinkInputError(label+' is too long.');out[key]=value;}return out;}
/** The address the visitor finally reaches. Other query values stay; a UTM value set here replaces one already in the URL, so none appears twice. */
export function finalDestination(destination:string,utm:Partial<Utm>){const url=new URL(destination);for(const [key,param] of UTM_FIELDS){const value=String(utm[key]??'').trim();if(value){url.searchParams.delete(param);url.searchParams.set(param,value);}}return url.toString();}
export function destinationHost(destination:string){try{return new URL(destination).hostname.replace(/^www\./,'');}catch{return '';}}
export function utmSummary(utm:Partial<Utm>){return UTM_FIELDS.map(([key])=>String(utm[key]??'').trim()).filter(Boolean).slice(0,3).join(' · ');}

export const cleanName=(value:unknown)=>{const text=String(value||'').trim().replace(/\s+/g,' ');if(!text)throw new LinkInputError('Add a link name.');if(text.length>160)throw new LinkInputError('Keep the name within 160 characters.');return text;};
export function cleanTags(value:unknown){const list=Array.isArray(value)?value:[];const out:string[]=[];for(const item of list){const tag=String(item||'').trim().replace(/\s+/g,' ').slice(0,30);if(tag&&!out.some(existing=>existing.toLowerCase()===tag.toLowerCase()))out.push(tag);if(out.length===12)break;}return out;}
export const cleanDescription=(value:unknown)=>String(value||'').trim().slice(0,500);

export const CATEGORY_COLORS=['#64748b','#2563eb','#0891b2','#059669','#ca8a04','#ea580c','#dc2626','#db2777','#7c3aed','#475569'] as const;
export const DEFAULT_CATEGORIES=['General','Campaign','Social Media','Survey','Event','Booking','Partner','Website','Internal','Other'] as const;
export type Category={id:string;name:string;color:string;sort:number};
export function cleanCategory(input:{name?:unknown;color?:unknown}){const name=String(input.name||'').trim().replace(/\s+/g,' ');if(!name)throw new LinkInputError('Name the category.');if(name.length>40)throw new LinkInputError('Keep the category name within 40 characters.');const color=String(input.color||'');return {name,color:(CATEGORY_COLORS as readonly string[]).includes(color)?color:CATEGORY_COLORS[0]};}

/** Anyone with a staff page may use the tool, whatever their department. An account with no page at all (an outside project editor) may not. */
export function mayUseLinks(permissions:PermissionMap|Record<string,unknown>|null|undefined){return !!permissions&&Object.entries(permissions).some(([key,level])=>!key.startsWith('__')&&(level==='read'||level==='edit'));}

export type ManagedLink={id:number;slug:string;shortUrl:string;name:string;destinationUrl:string;finalUrl:string;host:string;description:string;categoryId:string;tags:string[];favorite:boolean;archived:boolean;active:boolean;revision:number;createdAt:string;updatedAt:string;totalClicks:number;lastClicked:string|null;linkedTo:string}&Utm;
export type LinkFilters={q:string;category:string;view:'all'|'favorites'|'archived';date:''|'7'|'30'|'90';sort:'created'|'activity'|'name'|'clicks'};
export const noLinkFilters:LinkFilters={q:'',category:'',view:'all',date:'',sort:'created'};
export function filterLinks(links:ManagedLink[],filters:LinkFilters,now=Date.now()){
 const q=filters.q.trim().toLowerCase(),since=filters.date?now-Number(filters.date)*864e5:0;
 const rows=links.filter(link=>(filters.view==='archived'?link.archived:!link.archived&&(filters.view!=='favorites'||link.favorite))
  &&(!filters.category||(filters.category==='none'?!link.categoryId:link.categoryId===filters.category))
  &&(!since||Date.parse(link.createdAt)>=since)
  &&(!q||[link.name,link.slug,link.destinationUrl,link.description,link.tags.join(' '),link.utmCampaign,link.utmSource].join(' ').toLowerCase().includes(q)));
 const by={created:(a:ManagedLink,b:ManagedLink)=>b.createdAt.localeCompare(a.createdAt),activity:(a:ManagedLink,b:ManagedLink)=>(b.lastClicked||'').localeCompare(a.lastClicked||''),name:(a:ManagedLink,b:ManagedLink)=>a.name.localeCompare(b.name,['th','en']),clicks:(a:ManagedLink,b:ManagedLink)=>b.totalClicks-a.totalClicks}[filters.sort];
 return rows.sort((a,b)=>by(a,b)||b.id-a.id);
}

/** What changed between two saved states, in the words shown in the history. Only fields that affect where the link goes or how it is tracked. */
export const TRACKED_FIELDS=[['name','Name'],['destinationUrl','Destination'],...UTM_FIELDS.map(([key,,label])=>[key,'UTM '+label.toLowerCase()] as const),['active','Public redirect']] as const;
export function redirectChanges(before:Record<string,unknown>,after:Record<string,unknown>){return TRACKED_FIELDS.filter(([key])=>String(before[key]??'')!==String(after[key]??'')).map(([key,label])=>({key,label,before:String(before[key]??''),after:String(after[key]??'')}));}

// ---- analytics ----
export function deviceOf(userAgent:string|null|undefined){const ua=String(userAgent||'').toLowerCase();if(!ua)return 'unknown';if(/bot|crawl|spider|preview|facebookexternalhit|slurp|monitor|curl|wget|python|headless/.test(ua))return 'bot';if(/ipad|tablet|kindle|silk|(android(?!.*mobile))/.test(ua))return 'tablet';if(/mobi|iphone|ipod|android/.test(ua))return 'mobile';return 'desktop';}
export function sourceOf(referrer:string|null|undefined){if(!referrer)return 'Direct or unknown';try{return new URL(referrer).hostname.replace(/^www\./,'')||'Direct or unknown';}catch{return 'Direct or unknown';}}
/** Days are counted in Bangkok time. `to` is inclusive. */
export function rangeOf(input:{range?:string|null;from?:string|null;to?:string|null},now=new Date()){
 const day=(date:Date)=>new Date(date.getTime()+7*36e5).toISOString().slice(0,10),today=day(now),valid=(value?:string|null)=>!!value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value));
 if(input.range==='custom'&&valid(input.from)&&valid(input.to)&&input.from!<=input.to!)return {range:'custom',from:input.from!,to:input.to!>today?today:input.to!};
 const days=input.range==='today'?1:input.range==='7'?7:30;
 return {range:days===1?'today':String(days),from:day(new Date(now.getTime()-(days-1)*864e5)),to:today};
}
export function fillDays(from:string,to:string,rows:{date:string;clicks:number}[]){const map=new Map(rows.map(row=>[row.date,Number(row.clicks)||0])),out:{date:string;clicks:number}[]=[];for(let t=Date.parse(from+'T00:00:00Z');t<=Date.parse(to+'T00:00:00Z')&&out.length<400;t+=864e5){const date=new Date(t).toISOString().slice(0,10);out.push({date,clicks:map.get(date)||0});}return out;}
