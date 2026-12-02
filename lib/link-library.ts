import type {LinkAssociation} from './link-associations';
export type LinkKind=LinkAssociation['type'];
export type LibraryLink={id:number;slug:string;title?:string|null;destinationUrl:string;trackingUrl:string;utmSource:string;utmMedium:string;utmCampaign:string;utmContent:string;utmTerm:string|null;associationType?:string|null;associationId?:string|null;associationTitle?:string|null;plannerRow:number|null;campaign:string|null;content:string|null;channel:string|null;active:boolean;totalClicks:number;uniqueClicks:number;createdAt:string;lastClicked:string|null};
export const kindLabels:Record<LinkKind|'none',string>={content:'Content',project:'Projects','join-tour':'Join tours',exhibition:'Exhibitions',none:'Unlinked'};
export const linkTitle=(link:LibraryLink)=>link.title||link.content||link.campaign||link.slug;
export type LinkFolder={key:string;name:string;kind:string;reference:string;links:LibraryLink[];clicks:number};
export function linkFolders(links:LibraryLink[]){
 const map=new Map<string,LinkFolder>();
 for(const link of links){const linked=!!link.associationId,legacy=!linked&&!!link.plannerRow;const kind=linked?link.associationType||'project':legacy?'content':'none';
 const reference=link.associationId||(legacy?`row-${link.plannerRow}`:'');const key=linked||legacy?`${kind}:${reference}`:'none';
 let folder=map.get(key);if(!folder){folder={key,name:linked?(link.associationTitle||link.content||link.campaign||reference):legacy?(link.content||link.campaign||reference):'Unlinked',kind,reference,links:[],clicks:0};map.set(key,folder);}
 folder.links.push(link);folder.clicks+=Number(link.totalClicks)||0;
 }
 return [...map.values()].sort((a,b)=>a.kind==='none'&&b.kind!=='none'?1:b.kind==='none'&&a.kind!=='none'?-1:a.name.localeCompare(b.name));
}
