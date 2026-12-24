import {getChatGPTUser} from '@/app/chatgpt-auth';
import {pageAccess} from '@/lib/access';
import {publishingAccounts} from '@/lib/studio/publishing/meta';

const headers={'Cache-Control':'private, no-store'};
/** Connected Facebook Pages and Instagram accounts, by name only, for choosing a destination when planning. */
export async function GET(){
 const user=await getChatGPTUser();if(!user)return Response.json({error:'Sign in required.'},{status:401,headers});
 const access=await pageAccess(user.email,'marketing.content_studio');if(!access.view)return Response.json({error:'Content Studio access required.'},{status:403,headers});
 try{
  const accounts=(await publishingAccounts()).map(a=>({pageId:a.pageId,name:a.name,instagramName:a.instagramName,facebook:a.facebook&&!a.issue,instagram:a.instagram&&!a.issue}));
  return Response.json({accounts},{headers});
 }catch{return Response.json({error:'Connected accounts are unavailable.'},{status:502,headers});}
}
