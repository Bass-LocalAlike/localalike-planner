/** Explicit email wins over a display-name mapping to avoid claiming another user's task. */
export function isMyTask(assignedEmail:string,assignedTo:string,currentEmail:string,mappedNames:readonly string[]=[]){
 const norm=(text:string)=>text.trim().toLowerCase();
 const split=(text:string)=>text.split(/[,;\n]+/).map(norm).filter(Boolean);
 if(assignedEmail.trim())return !!norm(currentEmail)&&split(assignedEmail).includes(norm(currentEmail));
 const names=new Set(mappedNames.map(norm).filter(Boolean));
 return split(assignedTo).some(name=>names.has(name)||!!norm(currentEmail)&&name===norm(currentEmail));
}
