import {Button} from '@/components/ui/button';
export function CollaborationLoadState({loading,error,onRetry}:{loading:boolean;error:string;onRetry:()=>void}){return error?<div role="alert" className="ugc-error"><p>{error}</p><Button variant="outline" onClick={onRetry} disabled={loading}>Try again</Button></div>:<p role="status">Loading collaboration…</p>;}
