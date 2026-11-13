'use client';

import {useEffect,useState} from 'react';
import type {PlanningPdfOptions} from './studio-print';

export default function PrintPreview({data,items,dates,start,end,types,detail,grouping,focusId}:PlanningPdfOptions){
 const [preview,setPreview]=useState<{url?:string;error?:string}>({});
 // The export dialog recreates arrays on unrelated renders. Compare stable selection keys.
 const selection=JSON.stringify([types,dates,items.map(item=>item.key)]);
 useEffect(()=>{
  let active=true;
  let url:string|undefined;
  setPreview({});
  void import('./studio-print')
   .then(({createPlanningPdf})=>active?createPlanningPdf({data,items,dates,start,end,types,detail,grouping,focusId}):undefined)
   .then(pdf=>{
    if(!active||!pdf)return;
    url=URL.createObjectURL(pdf.output('blob'));
    setPreview({url});
   })
   .catch(error=>{if(active)setPreview({error:error instanceof Error?error.message:'Preview unavailable'});});
  return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  // Selection captures the array inputs. Data changes are tracked independently.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[data,start,end,detail,grouping,focusId,selection]);
 if(preview.error)return <p role="alert">{preview.error}</p>;
 if(!preview.url)return <p role="status">Preparing PDF preview…</p>;
 return <iframe className="w-full min-h-[50vh] rounded border" title="Studio planning PDF preview" src={preview.url}/>;
}
