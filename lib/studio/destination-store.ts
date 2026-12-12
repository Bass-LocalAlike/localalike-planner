import 'server-only';
import {env} from 'cloudflare:workers';
import {CreativeError, studioAssetAccess, studioAssetAccessFor} from './creative-access';
import {loadCreative} from './creative-store';
import {creativeApproved,currentVersion} from './creative-model';
import {value} from './model';
import {destinationUrl, directDestination, plannedDestinations, videoFormat, type Destination} from './destinations';

async function read(content: string, write = false, actor?: string) {
 const access = actor ? await studioAssetAccessFor(content,actor,write) : await studioAssetAccess(content,write);
 const db = env.DB;
 if (!db) throw new CreativeError('Destination storage unavailable.', 503);
 await db.prepare('CREATE TABLE IF NOT EXISTS studio_destinations (content_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, versions TEXT NOT NULL)').run();
 const row = await db.prepare('SELECT revision,versions FROM studio_destinations WHERE content_id=?').bind(content).first<{revision:number;versions:string}>();
 const table = access.data.tables.Planner!;
 const versions = row ? JSON.parse(row.versions) as Destination[] :
  plannedDestinations(value(table,access.record,'Platform'),value(table,access.record,'Caption'),value(table,access.record,'Words on Images/Videos'));
 return {access,db,versions,revision:row?.revision ?? 0};
}

export async function readPublishingDestination(content: string, id: string, actor?: string) {
 const {versions}=await read(content,false,actor);
 return versions.find(version=>version.id===id);
}

export async function destinationOverview(content: string) {
 const {access,versions,revision} = await read(content);
 return {versions,revision,writable:access.writable,canApprove:access.canApprove,creative:await loadCreative(content)};
}

export async function saveDestinations(content: string, revision: number, input: unknown, approve?: string, markPosted?: string) {
 const {access,db,versions,revision:current} = await read(content,true);
 if (revision !== current) throw new CreativeError('Destinations changed. Reload before saving.',409);
 if (!Array.isArray(input) || input.length > 32) throw new CreativeError('Choose up to 32 destinations.');
 if (approve && !access.canApprove) throw new CreativeError('Approval access required.',403);
 const creative = await loadCreative(content);
 const next = input.map((raw): Destination => {
  if (!raw || typeof raw !== 'object') throw new CreativeError('Invalid destination.');
  const field = (key: string, max: number) => {
   const v = raw[key];
   if (typeof v !== 'string' || v.length > max) throw new CreativeError('Invalid destination ' + key + '.');
   return v.trim();
  };
  const item: Destination = {
   id:field('id',80),channel:field('channel',80),account:field('account',120),pageId:field('pageId',64),
   language:field('language',40),format:field('format',40),caption:field('caption',5000),copy:field('copy',8000),
   assets:raw.assets,mediaUrl:field('mediaUrl',2000),liveUrl:field('liveUrl',2000),
  };
  if(raw.autoVideo===true&&item.pageId&&videoFormat(item.format))item.autoVideo=true;
  if(raw.brief!==undefined)item.brief=field('brief',24000);
  if (!item.channel || !/^[\w-]+$/.test(item.id) || (item.pageId && !/^\d+$/.test(item.pageId))) throw new CreativeError('Choose a channel and account.');
  if (!Array.isArray(item.assets) || item.assets.length > 20 || item.assets.some(id=>typeof id !== 'string' || id.length>80) || new Set(item.assets).size !== item.assets.length) throw new CreativeError('Invalid media selection.');
  if ([item.mediaUrl,item.liveUrl].some(url=>url && !destinationUrl(url))) throw new CreativeError('Use a valid HTTP or HTTPS link.');
  if(item.assets.some(id=>creative.state.assets.some(asset=>asset.id===id&&asset.destinationId&&asset.destinationId!==item.id)))throw new CreativeError('Choose images uploaded for this destination.');
  const prior = versions.find(v=>v.id===item.id);
  if (markPosted === item.id && (!item.liveUrl || directDestination(item))) throw new CreativeError('Add the live link for this manual post.');
  item.manualPosted = markPosted === item.id || (!!item.liveUrl && item.liveUrl === prior?.liveUrl && prior.manualPosted !== false);
  item.publishedAt = markPosted === item.id ? (prior?.liveUrl===item.liveUrl?prior?.publishedAt:undefined) || new Date().toISOString() : prior?.publishedAt;
  const fingerprint = ({approvedRevision,liveUrl,manualPosted,...draft}:Destination) => JSON.stringify(draft);
  if (prior && fingerprint(prior) === fingerprint(item) && prior.approvedRevision !== undefined) item.approvedRevision = prior.approvedRevision;
  if (approve === item.id) {
   if(directDestination(item)){
    const video=videoFormat(item.format);
    if(video||item.format==='Photo'){
     if(item.assets.length!==1)throw new CreativeError(video?'Choose one video.':'Choose one image.');
    }else if(item.assets.length<2)throw new CreativeError('Choose at least two images for a carousel.');
    if(creative.state.assets.some(asset=>item.assets.includes(asset.id)&&Boolean(currentVersion(asset).mediaType)!==video))
     throw new CreativeError(video?'Choose a video file.':'Choose image files.');
   }
   if (!item.assets.length && !item.mediaUrl) throw new CreativeError('Add media before approving.');
   if (item.assets.length && (!creativeApproved(creative.state) || item.assets.some(id=>!creative.state.assets.some(asset=>asset.id===id)))) throw new CreativeError('Approve the selected graphics in Creative first.');
   item.approvedRevision = creative.revision;
  }
  return item;
 });
 if (new Set(next.map(v=>v.id)).size!==next.length || ([approve,markPosted].some(id=>id&&!next.some(v=>v.id===id)))) throw new CreativeError('Invalid destination selection.');
 const result = await db.prepare('INSERT INTO studio_destinations(content_id,revision,versions) VALUES (?,1,?) ON CONFLICT(content_id) DO UPDATE SET revision=studio_destinations.revision+1, versions=excluded.versions WHERE studio_destinations.revision=?')
  .bind(content,JSON.stringify(next),revision).run();
 if (result.meta.changes !== 1) throw new CreativeError('Destinations changed. Reload before saving.',409);
 return {versions:next,revision:revision+1,writable:access.writable,canApprove:access.canApprove,creative};
}
