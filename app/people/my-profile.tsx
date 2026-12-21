'use client';
import {useEffect,useRef,useState} from 'react';
import {useTheme} from 'next-themes';
import {Lock,Upload,X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {APPEARANCES,LANGUAGES,NOTICE_KEYS,type Profile} from '@/lib/people/model';
import {peopleChanged,PersonAvatar} from './person-avatar';
import {setLanguage,useWords} from './words';
import './people.css';

type Me={profile:Profile;name:string;role:string;external:boolean;projects:string[]};
type Form={displayName:string;nickname:string;language:string;phone:string;workContact:string;intro:string;skills:string;timezone:string;appearance:string;notices:Record<string,boolean>};
const ZONES=['Asia/Bangkok','Asia/Singapore','Asia/Tokyo','Asia/Kolkata','Europe/London','Europe/Paris','America/New_York','America/Los_Angeles','Australia/Sydney','UTC'];
const SIZE=256,VIEW=220;
const formOf=(profile:Profile):Form=>({displayName:profile.displayName,nickname:profile.nickname,language:profile.language||'en',phone:profile.phone,workContact:profile.workContact,intro:profile.intro,skills:profile.skills.join(', '),timezone:profile.timezone||'Asia/Bangkok',appearance:profile.appearance||'system',notices:Object.fromEntries(NOTICE_KEYS.map(([key])=>[key,profile.notices?.[key]!==false]))});

/** Opens from the account menu ("My profile"). A person edits only what is theirs; employment facts are shown locked. */
export default function MyProfile(){
 const t=useWords(),{setTheme}=useTheme();
 const [open,setOpen]=useState(false),[me,setMe]=useState<Me|null>(null),[form,setForm]=useState<Form|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const [source,setSource]=useState<HTMLImageElement|null>(null),[zoom,setZoom]=useState(1),[offset,setOffset]=useState({x:0,y:0});
 const canvas=useRef<HTMLCanvasElement>(null),file=useRef<HTMLInputElement>(null),grab=useRef<{x:number;y:number;ox:number;oy:number}|null>(null);
 useEffect(()=>{const show=()=>setOpen(true);window.addEventListener('people:profile',show);return()=>window.removeEventListener('people:profile',show);},[]);
 useEffect(()=>{if(!open)return;let live=true;setError('');void fetch('/api/people/me',{cache:'no-store'}).then(async response=>{const body=await response.json() as Me&{error?:string};if(!response.ok)throw Error(body.error||'Profile unavailable.');if(live){setMe(body);setForm(formOf(body.profile));}}).catch(reason=>{if(live)setError(reason instanceof Error?reason.message:'Profile unavailable.');});return()=>{live=false;};},[open]);
 // Draws the photo the way it will be saved: a square, covered by the image, moved and zoomed by the person.
 const paint=(target:HTMLCanvasElement,size:number)=>{if(!source)return;const context=target.getContext('2d');if(!context)return;const base=Math.max(size/source.naturalWidth,size/source.naturalHeight)*zoom,w=source.naturalWidth*base,h=source.naturalHeight*base,ratio=size/VIEW;context.fillStyle='#fff';context.fillRect(0,0,size,size);context.imageSmoothingQuality='high';context.drawImage(source,(size-w)/2+offset.x*ratio,(size-h)/2+offset.y*ratio,w,h);};
 useEffect(()=>{if(canvas.current)paint(canvas.current,VIEW);});
 const clamp=(next:{x:number;y:number},scale=zoom)=>{if(!source)return next;const base=Math.max(VIEW/source.naturalWidth,VIEW/source.naturalHeight)*scale,mx=Math.max(0,(source.naturalWidth*base-VIEW)/2),my=Math.max(0,(source.naturalHeight*base-VIEW)/2);return {x:Math.max(-mx,Math.min(mx,next.x)),y:Math.max(-my,Math.min(my,next.y))};};
 function choose(picked?:File){
  if(!picked)return;
  if(!/^image\/(jpeg|png|webp)$/.test(picked.type)){toast.error('Choose a JPEG, PNG or WebP image.');return;}
  if(picked.size>12*1024*1024){toast.error('That image is over 12 MB. Choose a smaller one.');return;}
  const url=URL.createObjectURL(picked),image=new Image();
  image.onload=()=>{URL.revokeObjectURL(url);setZoom(1);setOffset({x:0,y:0});setSource(image);};
  image.onerror=()=>{URL.revokeObjectURL(url);toast.error('That file could not be read as an image.');};
  image.src=url;
 }
 async function send(body:Record<string,unknown>,done:string){
  if(saving)return false;setSaving(true);
  try{const response=await fetch('/api/people/me',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),data=await response.json() as {profile?:Profile;error?:string};if(!response.ok||!data.profile)throw Error(data.error||'Could not save your profile.');setMe(now=>now?{...now,profile:data.profile!}:now);peopleChanged();toast.success(done);return true;}
  catch(reason){toast.error(reason instanceof Error?reason.message:'Could not save your profile.');return false;}finally{setSaving(false);}
 }
 async function usePhoto(){const out=document.createElement('canvas');out.width=out.height=SIZE;paint(out,SIZE);if(await send({photo:out.toDataURL('image/jpeg',.86)},'Photo updated'))setSource(null);}
 async function save(){
  if(!form)return;
  const fields={...form,skills:form.skills.split(',').map(item=>item.trim()).filter(Boolean)};
  if(await send({fields},'Profile saved')){setLanguage(form.language);setTheme(form.appearance);}
 }
 const set=<K extends keyof Form>(key:K,value:Form[K])=>setForm(now=>now?{...now,[key]:value}:now);
 const profile=me?.profile,dirty=!!profile&&!!form&&JSON.stringify(form)!==JSON.stringify(formOf(profile));
 const locked=(label:string,value:string)=><div className="people-field locked"><span><Lock size={12} aria-hidden/>{t(label)}</span><output className="people-value">{value||'—'}</output></div>;
 if(!open)return null;
 return <Dialog open onOpenChange={next=>{if(!next&&(!dirty||window.confirm('Close without saving your changes?')))setOpen(false);}}><DialogContent showCloseButton={false} className="people-dialog people-me" aria-describedby="people-me-sub">
  <header className="people-dialog-head">{profile&&<PersonAvatar person={{...profile,name:me!.name}} size={40}/>}<div><DialogTitle>{t('My profile')}</DialogTitle><DialogDescription id="people-me-sub">{profile?.email||''}</DialogDescription></div><button type="button" className="people-icon" aria-label={t('Close')} onClick={()=>{if(!dirty||window.confirm('Close without saving your changes?'))setOpen(false);}}><X size={18}/></button></header>
  <div className="people-dialog-body">{error?<p className="people-error" role="alert">{error}</p>:!profile||!form?<p className="people-empty" role="status">Loading your profile…</p>:<>
   <section className="people-photo">
    {source?<><canvas ref={canvas} width={VIEW} height={VIEW} className="people-crop" aria-label="Photo preview. Drag to move." onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);grab.current={x:event.clientX,y:event.clientY,ox:offset.x,oy:offset.y};}} onPointerMove={event=>{const start=grab.current;if(start)setOffset(clamp({x:start.ox+event.clientX-start.x,y:start.oy+event.clientY-start.y}));}} onPointerUp={()=>{grab.current=null;}} onPointerCancel={()=>{grab.current=null;}} tabIndex={0} onKeyDown={event=>{const step=event.shiftKey?20:6,move={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];if(move){event.preventDefault();setOffset(now=>clamp({x:now.x+move[0],y:now.y+move[1]}));}}}/>
      <div className="people-photo-tools"><label className="people-field"><span>{t('Zoom')}</span><input type="range" min={1} max={3} step={.02} value={zoom} onChange={event=>{const next=Number(event.target.value);setZoom(next);setOffset(now=>clamp(now,next));}}/></label><small>Drag the photo, or use the arrow keys, to position it.</small><div className="people-row"><Button disabled={saving} onClick={()=>void usePhoto()}>{t('Use this photo')}</Button><Button variant="outline" onClick={()=>setSource(null)}>{t('Cancel')}</Button></div></div></>
    :<><PersonAvatar person={{...profile,name:me!.name}} size={96} label="Your profile photo"/><div className="people-photo-tools"><div className="people-row"><Button variant="outline" onClick={()=>file.current?.click()}><Upload/>{profile.photo?t('Change photo'):t('Upload photo')}</Button>{profile.photo>0&&<Button variant="ghost" disabled={saving} onClick={()=>void send({photo:null},'Photo removed')}>{t('Remove photo')}</Button>}</div><small>JPEG, PNG or WebP. It is cropped to a square and resized to {SIZE}px before it is saved. Without a photo your initials are shown.</small></div></>}
    <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>{choose(event.target.files?.[0]);event.target.value='';}}/>
   </section>
   <section className="people-form">
    <label className="people-field"><span>{t('Display name')}</span><Input value={form.displayName} maxLength={80} placeholder={me!.name} onChange={event=>set('displayName',event.target.value)}/></label>
    <label className="people-field"><span>{t('Nickname')}</span><Input value={form.nickname} maxLength={80} onChange={event=>set('nickname',event.target.value)}/></label>
    <label className="people-field"><span>{t('Contact number')}</span><Input type="tel" inputMode="tel" autoComplete="tel" value={form.phone} maxLength={30} onChange={event=>set('phone',event.target.value)}/></label>
    <label className="people-field"><span>{t('Work contact')}</span><Input value={form.workContact} maxLength={160} placeholder="LINE, extension, desk…" onChange={event=>set('workContact',event.target.value)}/></label>
    <label className="people-field wide"><span>{t('Short introduction')}</span><textarea value={form.intro} maxLength={600} rows={3} onChange={event=>set('intro',event.target.value)}/></label>
    <label className="people-field wide"><span>{t('Skills and expertise')}</span><Input value={form.skills} placeholder="Content, video editing, Japanese…" onChange={event=>set('skills',event.target.value)}/><small>Separate with commas.</small></label>
    <label className="people-field"><span>{t('Preferred language')}</span><select value={form.language} onChange={event=>set('language',event.target.value)}>{LANGUAGES.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label>
    <label className="people-field"><span>{t('Time zone')}</span><select value={form.timezone} onChange={event=>set('timezone',event.target.value)}>{[...new Set([form.timezone,...ZONES])].map(zone=><option key={zone}>{zone}</option>)}</select></label>
    <label className="people-field"><span>{t('Appearance')}</span><select value={form.appearance} onChange={event=>set('appearance',event.target.value)}>{APPEARANCES.map(item=><option key={item} value={item}>{t(item[0].toUpperCase()+item.slice(1))}</option>)}</select></label>
    <fieldset className="people-field wide"><legend>{t('Notifications')}</legend>{NOTICE_KEYS.map(([key,label])=><label key={key} className="people-check"><input type="checkbox" checked={form.notices[key]!==false} onChange={event=>set('notices',{...form.notices,[key]:event.target.checked})}/> {label}</label>)}<small>Saved as your preference. Planner's in-app inbox always shows work assigned to you.</small></fieldset>
   </section>
   {!me!.external&&<section className="people-form people-locked" aria-label={t('Managed by an administrator')}><h3 className="wide">{t('Managed by an administrator')}</h3>
    {locked('Official work email',profile.email)}{locked('Employee ID',profile.employeeId)}{locked('Department',profile.department)}{locked('Position',profile.position)}{locked('Reporting manager',profile.manager)}{locked('Employment type',profile.employmentType)}{locked('Company role',me!.role)}{locked('Projects',me!.projects.join(', '))}
   </section>}
  </>}</div>
  <footer className="people-dialog-foot"><span className="people-foot-msg">{dirty?t('You have unsaved changes.'):''}</span><Button variant="outline" onClick={()=>{if(!dirty||window.confirm('Close without saving your changes?'))setOpen(false);}}>{t('Close')}</Button><Button disabled={!dirty||saving} onClick={()=>void save()}>{saving?t('Saving…'):t('Save profile')}</Button></footer>
 </DialogContent></Dialog>;
}
