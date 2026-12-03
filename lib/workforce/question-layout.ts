/** Presentation only. Every original word remains in a visible section. */
export function questionLayout(text:string){
 const blocks=text.replace(/\s+(?=Source:\s*https:\/\/)/gi,'\n\n').split(/\n\s*\n/).filter(Boolean);
 let label='';const first=blocks[0]?.match(/^\[(Decision needed|Coordination gap|Review needed)\]\s*/i);
 if(first){label=first[0].trim();blocks[0]=blocks[0].slice(first[0].length);}
 const intro:string[]=[],body:string[]=[],remarks:string[]=[],sources:string[]=[];
 let decisionLabel='',decision='';
 for(const block of blocks){
  if(/^Source:\s*https:\/\//i.test(block)){sources.push(block);continue;}
  const match=block.match(/^(Bass decision needed|Bass decision|Your decision|Decision needed):\s*/i);
  if(match&&!decision){
   decisionLabel=match[1]+':';const content=block.slice(match[0].length),end=content.indexOf('?');
   // Only an explicit question boundary is separated; never guess a decision from prose.
   decision=end>=0?content.slice(0,end+1):content;
   if(end>=0&&content.slice(end+1).trim())body.push(content.slice(end+1).trim());
   continue;
  }
  if(!decision){
   const metadata=block.search(/\b(?:Agenda:|Source Gmail\b|Related existing project\b|Existing Coordinator queue\/history\b)/i);
   if(metadata>=0){if(block.slice(0,metadata).trim())intro.push(block.slice(0,metadata).trim());remarks.push(block.slice(metadata).trim());}
   else intro.push(block);
  }else body.push(block);
 }
 return {label,intro,decisionLabel,decision,body:body.flatMap(part=>part.split(/\s+(?=Coordinator will\b)/)),remarks,sources};
}
