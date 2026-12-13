import {pageAccess} from '@/lib/access';
import {studioAssetAccessFor,CreativeError} from '../creative-access';
import {destinationUrl,directDestination,type Destination} from '../destinations';
import {value} from '../model';
import {callStudio} from '../server';
import {listPublishingJobs,publishingDb} from './database';
import {livePostUrl,type PublishingJob} from './model';

export function allDelivered(versions:Destination[],jobs:PublishingJob[]){
 if(!versions.length||jobs.some(j=>!['published','cancelled'].includes(j.status)))return false;
 return versions.every(v=>directDestination(v)?jobs.some(j=>
  j.status==='published'&&j.payload.destinationId===v.id&&j.payload.platform===v.channel.toLowerCase()&&
  j.payload.pageId===v.pageId&&!!j.checkpoint.permalink&&livePostUrl(j.payload.platform,j.checkpoint.permalink)
 ):!!v.manualPosted&&destinationUrl(v.liveUrl));
}

// Re-read both stores after the receipt commits, so either destination can finish last.
export async function finishDelivered(content:string,email:string){
 const db=await publishingDb();
 const row=await db.prepare('SELECT revision,versions FROM studio_destinations WHERE content_id=?').bind(content).first<{revision:number;versions:string}>();
 if(!row)return;
 const versions=JSON.parse(row.versions) as Destination[];
 const jobs=await listPublishingJobs(content);
 if(!allDelivered(versions,jobs))return;
 const access=await studioAssetAccessFor(content,email,true);
 const status=value(access.data.tables.Planner!,access.record,'Prior/Status');
 if(/^(posted|published|cancell?ed)$/i.test(status.trim()))return;
 const taskCompletionAllowed=(await pageAccess(email,'marketing.tasks')).edit;
 if(!await db.prepare('SELECT 1 FROM studio_destinations WHERE content_id=? AND revision=?').bind(content,row.revision).first())
  throw new CreativeError('Destinations changed. Refresh to check progress.',409);
 await callStudio({action:'v4.completeWorkflow',sheet:'Planner',id:content,intent:'markPostedWithTasks',
  changes:{'Prior/Status':'Posted'},expectedValues:{'Prior/Status':status},taskCompletionAllowed,
  actorEmail:email,actorName:email,requestId:'posted:'+content+':'+row.revision},1,email);
}
