import type {Metadata} from 'next';
import {LockKeyhole} from 'lucide-react';
import {googleAuthConfigured} from '@/lib/auth/google';
import {safeAuthReturn} from '@/lib/auth/google-policy';
import GoogleSignInButton from './google-button';
import './sign-in.css';

export const metadata:Metadata={title:"Sign in · LA's Dashboard",robots:{index:false,follow:false}};

const ERRORS:Record<string,string>={
 AccessDenied:'This Google account has not been added to the planner. Ask an admin to add it from Roles & Access.',
 Configuration:'Sign-in is temporarily unavailable. Please try again in a few minutes.',
 Verification:'This sign-in link has expired. Please sign in again.',
};

/** Auth.js sends an absolute callbackUrl; keep only the path when it is our own origin. */
function sameOriginPath(value:string|undefined):string|null{
 if(!value)return null;
 if(value.startsWith('/'))return value;
 try{const url=new URL(value),own=process.env.AUTH_URL?new URL(process.env.AUTH_URL).origin:'';return own&&url.origin===own?url.pathname+url.search+url.hash:null;}catch{return null;}
}

export default async function SignInPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams;
 const first=(value:string|string[]|undefined)=>Array.isArray(value)?value[0]:value;
 const callbackUrl=safeAuthReturn(sameOriginPath(first(params.callbackUrl)));
 const errorCode=first(params.error);
 const error=errorCode?(ERRORS[errorCode]??'Sign-in did not complete. Please try again.'):'';
 const ready=googleAuthConfigured();
 return <main className="signin-shell">
  <section className="signin-brand" aria-hidden="true">
   <div className="signin-brand-inner">
    <img className="signin-brand-art" src="/brand/back-office-rounded.svg" alt="" width={168} height={168}/>
    <p className="signin-brand-name">Local Alike</p>
    <p className="signin-brand-line">Plans, content, sales and the team, in one back office.</p>
   </div>
  </section>
  <section className="signin-panel">
   <div className="signin-card">
    <img className="signin-card-mark" src="/brand/back-office-icon.png" alt="Back Office" width={52} height={52}/>
    <h1>{callbackUrl==="/partner-rates"?"Partner sign-in":"Sign in to Back Office"}</h1>
    <p className="signin-lede">{callbackUrl==="/partner-rates"?"Use your approved hotel or travel partner Google account.":"Use the Google account your team added to the planner."}</p>
    {error&&<p className="signin-error" role="alert">{error}</p>}
    {ready?<GoogleSignInButton callbackUrl={callbackUrl}/>:<p className="signin-error" role="status">Google sign-in is being set up. Please try again after setup is complete.</p>}
    <p className="signin-note"><LockKeyhole size={13} aria-hidden="true"/>Only invited Local Alike team accounts can sign in.</p>
   </div>
  </section>
 </main>;
}
