import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import ts from 'typescript';
let mode='views';const calls=[];
const metricScope={exports:{}};vm.runInNewContext(ts.transpile(fs.readFileSync('lib/kpi/meta-support.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),metricScope);
const scope={exports:{},URL,Date,AbortSignal,fetch:async(url,options)=>{assert.equal(options.method,'HEAD');assert.equal(options.redirect,'manual');assert.equal(options.headers.Authorization,undefined);assert.equal(options.headers.Cookie,undefined);return {headers:new Headers({location:'https://www.facebook.com/cpot/posts/7'})}},require:(name)=>name.endsWith('meta-support')?metricScope.exports:({connectedPages:async()=>[{id:'42',name:'CPOT',access_token:'secret',instagram_business_account:{id:'ig42'}}],graph:async(path,token,params)=>{calls.push({path,params});assert.equal(token,'secret');if(path==='ig42')return {id:'ig42',username:'localalike',name:'Local Alike',followers_count:70000};if(path==='ig42/media')return {data:[{id:'igpost',permalink:'https://www.instagram.com/reel/ABC/',timestamp:'2026-11-01',like_count:2,comments_count:1}]};if(path.endsWith('/published_posts'))return {data:[]};if(path.endsWith('/insights')){if(mode==='missing')throw Error('unsupported');return {data:[{name:params.metric,values:[{value:0}]}]};}return {id:mode==='wrong'?'99_7':'42_7',from:{id:mode==='wrong'?'99':'42'},permalink_url:'https://www.facebook.com/cpot/posts/7',reactions:{summary:{total_count:3}},comments:{summary:{total_count:2}},...(mode==='sharesMissing'?{}:{shares:{count:4}})};}})};
vm.runInNewContext(ts.transpile(fs.readFileSync('lib/meta/kpi-post.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),scope);
const {socialLink,metricKind,linkedPost,canonical,resolveSocialLink}=scope.exports;
assert.equal(socialLink('https://facebook.com.evil.test/posts/7'),null);assert.equal(socialLink('javascript:alert(1)'),null);assert.equal(socialLink('https://example.com'),null);assert.equal(metricKind('Views'),'views');assert.equal(metricKind('THB'),null);assert.equal(canonical('https://m.facebook.com/story.php?story_fbid=7&id=42'),'facebook:7');
assert.equal(canonical('https://instagram.com/p/ABC/'),'instagram:/p/ABC');assert.notEqual(canonical('https://instagram.com/p/ABC/'),canonical('https://instagram.com/p/abc/'));assert.equal(canonical('https://facebook.com/Page/posts/7'),canonical('https://facebook.com/42/posts/7'));assert.equal(socialLink('https://facebook.com:8000/x'),null);assert.equal((await resolveSocialLink('https://facebook.com/share/p/xyz/')).url.pathname,'/cpot/posts/7');
let result=await linkedPost('https://facebook.com/cpot/posts/7','views');assert.equal(result.actual,0);assert.equal(result.pageId,'42');assert.ok(!JSON.stringify(result).includes('secret'));
result=await linkedPost('https://facebook.com/cpot/posts/7','interactions');assert.equal(result.actual,9);
mode='sharesMissing';await assert.rejects(()=>linkedPost('https://facebook.com/cpot/posts/7','interactions'),/did not return/);
mode='missing';await assert.rejects(()=>linkedPost('https://facebook.com/cpot/posts/7','views'),/did not return/);
mode='views';result=await linkedPost('https://instagram.com/reel/ABC/?igsh=tracking','views');assert.equal(result.postId,'igpost');assert.equal(result.actual,0);
mode='wrong';await assert.rejects(()=>linkedPost('https://facebook.com/cpot/posts/7','views'),/not matched/);
console.log('PASS exact authorized post matching, URL host validation, genuine zero, missing metrics, interaction semantics and token redaction');

result=await linkedPost('https://instagram.com/localalike/','followers');assert.equal(result.actual,70000);assert.equal(result.kind,'page');await assert.rejects(()=>linkedPost('https://instagram.com/unconnected/','followers'),/not an authorized/);console.log('PASS authorized Instagram follower totals and unmatched account rejection');

const reel='https://www.facebook.com/reel/12345/';
const story={id:'42_987',permalink_url:'https://www.facebook.com/Test/posts/pfbidXYZ',attachments:{data:[{media_type:'video',target:{id:'12345'}}]}};
const contextFor=items=>({pages:[{id:'42',access_token:'test'}],links:new Map(),graph:async(path,token,params)=>{
 if(path==='42/published_posts')return {data:params.fields.includes('attachments')?items:[]};
 if(path==='42_987/insights'&&params.metric==='post_media_view')return {data:[{name:'post_media_view',values:[{value:321}]}]};
 throw Error('not a story');
}});
const attached=await linkedPost(reel,'views',contextFor([story]));
assert.equal(attached.postId,'42_987');
assert.equal(attached.actual,321);
assert.equal(attached.url,story.permalink_url);
for(const invalid of [{...story,id:'77_987'},{...story,attachments:{data:[{media_type:'video',target:{id:'999'}}]}},{...story,attachments:{data:[{media_type:'photo',target:{id:'12345'}}]}}]){
 await assert.rejects(()=>linkedPost(reel,'views',contextFor([invalid])),/not matched/);
}
await assert.rejects(()=>linkedPost(reel,'views',contextFor([story,{...story,id:'42_988'}])),/Multiple published/);
console.log('PASS authorized Page story lookup by exact Reel attachment');
