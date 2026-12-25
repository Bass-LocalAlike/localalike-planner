export type CreativeVersion={id:string;original:string;preview:string;thumbnail:string;name:string;width:number;height:number;size:number;by:string;at:string;digest:string;mediaType?:'video'};
export type CreativeAsset={id:string;destinationId?:string;versions:CreativeVersion[]};
export type CreativeComment={id:string;asset:string;version:string;x:number;y:number;text:string;by:string;at:string;resolved:boolean};
export type CreativeApproval={manifest:string;by:string;at:string;invalidatedAt?:string};
export type CreativeState={mediaDeletedAt?:string;assets:CreativeAsset[];archived?:CreativeAsset[];comments:CreativeComment[];approvals:CreativeApproval[]};
/** finalApproval: set when a final approval (Approve & schedule) still covers all of this media at its current versions. */
export type CreativeSnapshot={revision:number;state:CreativeState;writable:boolean;canApprove:boolean;uploadsEnabled:boolean;finalApproval?:{by:string;at:string}|null};
export type CreativeCommand={action:'attach'|'reorder'|'comment'|'resolve'|'approve'|'remove'|'restore';revision:number;destinationId?:string;asset?:string;version?:string;upload?:string;order?:string[];x?:number;y?:number;text?:string;comment?:string;resolved?:boolean};
export const emptyCreative=():CreativeState=>({assets:[],comments:[],approvals:[]});
export const currentVersion=(asset:CreativeAsset)=>asset.versions[asset.versions.length-1];
export function creativeManifest(state:CreativeState){return JSON.stringify(state.assets.map(asset=>({id:asset.id,version:currentVersion(asset).id,digest:currentVersion(asset).digest})));}
export function openCreativeComments(state:CreativeState){return state.comments.filter(comment=>!comment.resolved&&state.assets.some(asset=>asset.id===comment.asset&&currentVersion(asset).id===comment.version));}
export function creativeApproved(state:CreativeState){return state.assets.length>0&&!openCreativeComments(state).length&&state.approvals.some(approval=>!approval.invalidatedAt&&approval.manifest===creativeManifest(state));}
export function applyCreativeCommand(before:CreativeState,command:CreativeCommand,actor:string,canApprove:boolean,version?:CreativeVersion):CreativeState{
 const state=structuredClone(before),at=new Date().toISOString();
 const invalidate=()=>{for(const approval of state.approvals)approval.invalidatedAt??=at;};
 if(command.action==='attach'){
  if(!version)throw Error('Uploaded image is not ready.');
  if(command.destinationId&&!/^[\w-]{1,80}$/.test(command.destinationId))throw Error('Choose a saved destination.');
  if(state.assets.some(asset=>asset.versions.some(v=>v.id===version.id)))return state;
  invalidate();
  if(command.asset){const asset=state.assets.find(a=>a.id===command.asset);if(!asset)throw Error('Image not found.');if(asset.destinationId!==command.destinationId)throw Error('This image belongs to a different destination.');if(currentVersion(asset).mediaType!==version.mediaType)throw Error('Upload the same media type for a replacement.');if(asset.versions.length>=10)throw Error('Version limit reached. Keep this history and create a new content record.');asset.versions.push(version);}
  else{if(state.assets.length>=20||(state.archived?.length||0)+state.assets.length>=40)throw Error('Image limit reached. Restore or replace an existing image.');state.assets.push({id:version.id,versions:[version],...(command.destinationId?{destinationId:command.destinationId}:{})});}
 }else if(command.action==='remove'){
  const asset=state.assets.find(a=>a.id===command.asset);if(!asset)throw Error('Image not found.');
  invalidate();state.archived??=[];state.archived.push(asset);state.assets=state.assets.filter(a=>a.id!==asset.id);
 }else if(command.action==='restore'){
  const asset=state.archived?.find(a=>a.id===command.asset);if(!asset)throw Error('Image not found.');if(state.assets.length>=20)throw Error('This review supports up to 20 images.');
  invalidate();state.assets.push(asset);state.archived=state.archived!.filter(a=>a.id!==asset.id);
 }else if(command.action==='reorder'){
  const order=command.order;if(!Array.isArray(order)||order.length!==state.assets.length||new Set(order).size!==order.length||order.some(id=>!state.assets.some(a=>a.id===id)))throw Error('Image order changed. Refresh and try again.');
  if(order.some((id,i)=>state.assets[i].id!==id))invalidate();
  state.assets=order.map(id=>state.assets.find(a=>a.id===id)!);
 }else if(command.action==='comment'){
  const asset=state.assets.find(a=>a.id===command.asset);
  if(!asset?.versions.some(v=>v.id===command.version))throw Error('Choose an image version.');
  if(typeof command.x!=='number'||typeof command.y!=='number'||!Number.isFinite(command.x)||!Number.isFinite(command.y)||command.x<0||command.x>1||command.y<0||command.y>1)throw Error('Choose a point on the image.');
  const text=command.text?.trim();if(!text||text.length>2000)throw Error('Write a comment up to 2,000 characters.');
  if(state.comments.length>=500)throw Error('Review comment limit reached.');
  if(currentVersion(asset).id===command.version)invalidate();
  state.comments.push({id:crypto.randomUUID(),asset:asset.id,version:command.version!,x:command.x,y:command.y,text,by:actor,at,resolved:false});
 }else if(command.action==='resolve'){
  const comment=state.comments.find(c=>c.id===command.comment);if(!comment||typeof command.resolved!=='boolean')throw Error('Comment not found.');
  if(!command.resolved&&state.assets.some(a=>a.id===comment.asset&&currentVersion(a).id===comment.version))invalidate();
  comment.resolved=command.resolved;
 }else if(command.action==='approve'){
  if(!canApprove)throw Error('Graphic approval requires a marketing head or administrator.');
  if(!state.assets.length||openCreativeComments(state).length)throw Error('Resolve feedback on current images before approving.');
  if(state.approvals.length>=100)throw Error('Approval history limit reached.');
  state.approvals.push({manifest:creativeManifest(state),by:actor,at});
 }else throw Error('Unknown review action.');
 return state;
}
