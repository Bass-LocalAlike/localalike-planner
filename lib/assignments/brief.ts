/** Preparation only: no identity inference, persistence, acceptance or execution. */
export type RequestBrief={requesterEmail?:string;work?:import('./followup-policy').AssignmentOptions;outcome:string;deliverables:string;context:string;requestedDate:string;
 /** Optional, added with the My Requests workspace. Older briefs have none of these. */
 requestType?:string;details?:Record<string,string>;confidential?:boolean};
export const EMPTY_BRIEF:RequestBrief={outcome:'',deliverables:'',context:'',requestedDate:''};
export function validRequestDate(date:string){return /^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+'T12:00:00Z'))&&new Date(date+'T12:00:00Z').toISOString().slice(0,10)===date;}
export function briefQuestions(brief:RequestBrief){return [...(!brief.outcome.trim()?['What outcome do you need?']:[]),...(!brief.deliverables.trim()?['What should the receiving team deliver?']:[]),...(brief.requestedDate&&!validRequestDate(brief.requestedDate)?['What is the correct requested date?']:[])];}
