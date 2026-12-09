import assert from 'node:assert/strict';
import {verifiedGoogleEmail,safeAuthReturn} from '../lib/auth/google-policy.ts';
assert.equal(verifiedGoogleEmail({email:'Bass@LocalAlike.com',email_verified:true,hd:'localalike.com'}),'bass@localalike.com');
assert.equal(verifiedGoogleEmail({email:'someone@gmail.com',email_verified:true}),'someone@gmail.com');
for(const profile of [{email:'bass@localalike.com',email_verified:false,hd:'localalike.com'},{email:'bass@localalike.com',email_verified:true},{email:'bass@localalike.com',email_verified:true,hd:'attacker.com'},{email:'bad',email_verified:true},{email:'someone@gmail.com',email_verified:'true'}])assert.equal(verifiedGoogleEmail(profile),null);
for(const path of ['//evil.example','https://evil.example','/\\evil.example','/api/auth/signin','/sign-in','/sign-in?callbackUrl=%2F','/signin-with-chatgpt','/signout-with-chatgpt',null])assert.equal(safeAuthReturn(path),'/');
assert.equal(safeAuthReturn('/studio?item=Planner%3AM193'),'/studio?item=Planner%3AM193');
console.log('Google verified-email and return-path policies passed');
