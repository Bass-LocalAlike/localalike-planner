import 'server-only';
import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { getRole } from '@/lib/access';
import { verifiedGoogleEmail } from './google-policy';
import { staffOrigins } from '@/lib/website/hosts';

export function portableAuthEnabled() {
 return process.env.PLANNER_RUNTIME==='vercel' || process.env.VERCEL==='1';
}
export function googleAuthConfigured() {
 const {AUTH_URL,AUTH_SECRET,AUTH_GOOGLE_ID,AUTH_GOOGLE_SECRET}=process.env;
 if(!portableAuthEnabled() || !AUTH_URL || !AUTH_SECRET || AUTH_SECRET.length<32 || !AUTH_GOOGLE_ID || !AUTH_GOOGLE_SECRET) return false;
 try {const url=new URL(AUTH_URL);return url.origin===AUTH_URL && !url.username && !url.password && (url.protocol==='https:' || (process.env.NODE_ENV!=='production' && url.origin==='http://localhost:3000'));} catch{return false;}
}

// Auth.js handles the OIDC exchange, PKCE, state, nonce, CSRF and encrypted cookies.
// No adapter: never creates/changes the application's members or permission records.
export const {handlers,auth}=NextAuth(()=>({
 secret:process.env.AUTH_SECRET,
 trustHost:true,
 useSecureCookies:process.env.NODE_ENV==='production',
 session:{strategy:'jwt',maxAge:8*60*60},
 pages:{signIn:'/sign-in',error:'/share?auth=denied'},
 providers:googleAuthConfigured()?[Google({
  clientId:process.env.AUTH_GOOGLE_ID!,clientSecret:process.env.AUTH_GOOGLE_SECRET!,
  checks:['pkce','state','nonce'],
  authorization:{params:{scope:'openid email profile',prompt:'select_account'}},
 })]:[],
 callbacks:{
  async signIn({account,profile}) {
   if(!googleAuthConfigured() || account?.provider!=='google' || !profile) return false;
   const email=verifiedGoogleEmail(profile);
   if(!email)return false;
   if(await getRole(email))return true;
   const {invitedGoogleEmail}=await import('@/lib/sharing/google');
   if(await invitedGoogleEmail(email))return true;
   const {membership}=await import('@/lib/promotions/agreements');
   return Boolean(await membership(email).catch(()=>null));
  },
  async jwt({token,account,profile}) {
   if(account) {
    const email=profile && verifiedGoogleEmail(profile);
    if(account.provider!=='google' || !email) return null;
    token.email=email;
    token.verifiedForExternal=true;
   }
   // Deliberately do not cache roles/permissions in the cookie.
   return token;
  },
  async session({session,token}) {
   if(session.user) {session.user.email=typeof token.email==='string'?token.email:'';session.user.id=token.sub||'';(session.user as typeof session.user & {verifiedForExternal:boolean}).verifiedForExternal=token.verifiedForExternal===true;}
   return session;
  },
  async redirect({url,baseUrl}) {
   const origin=staffOrigins().at(-1) || baseUrl;
   // The back office is a second address of the same application; a sign-in that began there returns there.
   try {const target=new URL(url,origin);return target.origin===origin||staffOrigins().includes(target.origin)?target.href:origin;}catch{return origin;}
  },
 },
}));
