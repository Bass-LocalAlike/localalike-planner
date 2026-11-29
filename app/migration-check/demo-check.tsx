'use client';
import {useState} from 'react';
import {masterWrite} from '@/app/sales-master/use-master';
import {uploadPlannerFile} from '@/lib/platform/upload-client';
import type {MasterRow,MasterTable} from '@/lib/sales-master/model';

const id='ITIN-DEMO-0001',moduleName='operationsItinerary';
async function demoRow(){
 const response=await fetch('/api/sales-master?module='+moduleName,{cache:'no-store'});
 const data=await response.json() as {error?:string;tables?:Record<string,MasterTable>};
 if(!response.ok)throw Error(data.error||'Cannot read demo');
 const row=data.tables?.['ITINERARY BOARD']?.rows.find(r=>r.id===id);
 if(!row||row.values['Booking ID']!=='DEMO-2026-0001'||row.values['Itinerary Title']!=='[DEMO] Khlong Toei Half-Day Tour')throw Error('Approved demo identity does not match.');
 return row;
}
function testPdf(size:number){
 const chunks=['%PDF-1.4\n'],offsets=[0];
 const add=(number:number,body:string)=>{offsets[number]=chunks.join('').length;chunks.push(`${number} 0 obj\n${body}\nendobj\n`);};
 add(1,'<< /Type /Catalog /Pages 2 0 R >>');add(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
 add(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>');
 add(4,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
 const text='BT /F1 18 Tf 50 720 Td (Migration upload test - demo only) Tj ET\n';
 add(5,`<< /Length ${text.length} >>\nstream\n${text}endstream`);
 const base=chunks.join('');
 const footer=(xref:number)=>'xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
 let padding=size-base.length-footer(base.length).length;
 for(let i=0;i<3;i++)padding=size-base.length-footer(base.length+padding).length;
 // A comment before the xref pads the fixture without moving PDF objects or EOF.
 const pdf=base+'%'+' '.repeat(padding-2)+'\n'+footer(base.length+padding);
 if(pdf.length!==size)throw Error('Test PDF has the wrong size.');
 return new File([pdf],'migration-demo-20mb.pdf',{type:'application/pdf'});
}
export default function DemoCheck(){
 const [busy,setBusy]=useState(false),[messages,setMessages]=useState<string[]>([]),[fileUrl,setFileUrl]=useState(''),[snapshot,setSnapshot]=useState('');
 const log=(message:string)=>setMessages(v=>[...v,message]);
 async function run(action:()=>Promise<void>){setBusy(true);try{await action();}catch(e){log('FAILED: '+(e instanceof Error?e.message:'Unknown error'));}finally{setBusy(false);}}
 async function save(row:MasterRow,notes:string){await masterWrite(moduleName,{action:'itinerary.save',id,expectedVersion:row.version,changes:{Notes:notes}});return demoRow();}
 async function notes(){
  const original=await demoRow();if(original.values.Notes!=='TEST RECORD')throw Error('Demo notes changed; automatic test stopped.');
  const marker='TEST RECORD\nMigration save verification '+new Date().toISOString();
  const saved=await save(original,marker);if(saved.values.Notes!==marker)throw Error('Saved note readback mismatch; inspect demo before retrying.');
  log('PASS: demo note saved and read back.');
  const restored=await save(saved,original.values.Notes);if(restored.values.Notes!==original.values.Notes)throw Error('Original note restoration not confirmed.');
  log('PASS: original demo note restored and read back.');
 }
 async function recover(){
  const stored=sessionStorage.getItem('sales-master-write:'+moduleName+':'+id);
  if(!stored)throw Error('No original demo request is saved in this browser.');
  const pending=JSON.parse(stored),payload=JSON.parse(pending.canonical);
  if(payload.id!==id||payload.action!=='itinerary.save'||Object.keys(payload.changes||{}).join()!=='Notes'||!String(payload.changes.Notes).startsWith('TEST RECORD\nMigration save verification '))throw Error('Pending request is not the approved demo note test.');
  await demoRow();await masterWrite(moduleName,payload);
  const row=await demoRow();if(row.values.Notes!==payload.changes.Notes)throw Error('Recovered request readback differs.');
  log('PASS: original pending request recovered without a new request ID.');
  const restored=await save(row,'TEST RECORD');if(restored.values.Notes!=='TEST RECORD')throw Error('Restoration readback differs.');
  log('PASS: original demo note restored and read back.');
 }
 async function upload(){
  await demoRow();const file=testPdf(20*1024*1024),form=new FormData();form.set('itineraryId',id);form.set('module',moduleName);form.set('file',file);
  log('Uploading generated 20 MB PDF through the normal private uploader…');
  const result=await uploadPlannerFile('/api/sales-master/files',form);
  const response=await fetch(result.url,{cache:'no-store'});if(!response.ok)throw Error('Private file read failed: '+response.status);
  const bytes=await response.arrayBuffer(),expected=await crypto.subtle.digest('SHA-256',await file.arrayBuffer()),actual=await crypto.subtle.digest('SHA-256',bytes);
  if(bytes.byteLength!==file.size||new Uint8Array(expected).some((v,i)=>v!==new Uint8Array(actual)[i]))throw Error('Uploaded file size or checksum differs.');
  setFileUrl(result.url);log('PASS: 20 MB private upload downloaded with matching SHA-256.');
  const row=await demoRow();await masterWrite(moduleName,{action:'itinerary.save',id,expectedVersion:row.version,changes:{},version:{itineraryLink:new URL(result.url,location.origin).href,quotationLink:row.values['Quotation Link']||'',comment:'Approved migration verification: generated demo PDF only.'}});
  const saved=await demoRow();if(saved.values['Itinerary Link']!==new URL(result.url,location.origin).href)throw Error('Demo document link save not confirmed.');
  log('PASS: private document attached to demo itinerary and read back.');
 }
 async function attachRetained(){
  const url='/api/sales-master/files?key='+encodeURIComponent('sales-itinerary/ITIN-DEMO-0001/2baa82ac-6b5b-4965-a233-a8d96dc7dccd');
  const row=await demoRow();
  if(row.values['Itinerary Link']===new URL(url,location.origin).href){setFileUrl(url);log('PASS: retained PDF is already attached; no duplicate document version.');return;}
  const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('Retained test PDF read failed: '+response.status);
  const bytes=await response.arrayBuffer();if(bytes.byteLength!==20*1024*1024)throw Error('Retained test file size differs');
  await masterWrite(moduleName,{action:'itinerary.save',id,expectedVersion:row.version,changes:{},version:{itineraryLink:new URL(url,location.origin).href,quotationLink:row.values['Quotation Link']||'',comment:'Approved migration verification: retained generated demo PDF only.'}});
  const saved=await demoRow();if(saved.values['Itinerary Link']!==new URL(url,location.origin).href)throw Error('Attachment readback differs');
  setFileUrl(url);log('PASS: retained 20 MB PDF attached to demo itinerary and read back; no duplicate upload.');
 }
 async function restoreMeta(){
  const response=await fetch('/api/internal/migration-meta',{method:'POST',headers:{'Content-Type':'application/json'},body:snapshot});
  const result=await response.json() as {error?:string;restored:number;excludedPendingOrUnapproved:number};if(!response.ok)throw Error(result.error||'Snapshot restore failed');
  log('PASS: '+result.restored+' existing approved Meta bindings restored; '+result.excludedPendingOrUnapproved+' excluded. Sheet values unchanged.');
 }
 return <section><p>Record: {id}</p><div style={{display:'flex',gap:16,marginBlock:24,flexWrap:'wrap'}}><button disabled={busy} onClick={()=>void run(notes)}>Test demo save and restore</button><button disabled={busy} onClick={()=>void run(recover)}>Recover original demo request</button><button disabled={busy} onClick={()=>void run(upload)}>Test 20 MB private upload</button><button disabled={busy} onClick={()=>void run(attachRetained)}>Attach retained test PDF</button></div><label>Original approved Meta snapshot<textarea aria-label="Original approved Meta snapshot" value={snapshot} onChange={e=>setSnapshot(e.target.value)}/></label><button disabled={busy||!snapshot} onClick={()=>void run(restoreMeta)}>Restore existing approved bindings</button><div role="status" aria-live="polite">{messages.map((m,i)=><p key={i}>{m}</p>)}</div>{fileUrl&&<a href={fileUrl} target="_blank" rel="noreferrer">Open private test PDF</a>}</section>;
}
