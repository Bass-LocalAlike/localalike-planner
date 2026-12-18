import {Globe} from 'lucide-react'
import './source.css'

export function origin(row:object) {
  return 'website' in row ? row.website : undefined
}
// A record with no website link shows nothing: it is the usual case, and the Website source filter still finds it.
export function WebsiteSource({row,label}:{row?:object,label?:string}) {
  const state=row && origin(row)
  const text=label || (state==='shared'?'Website · Proposal shared':state==='inbound'?'Website · No shared proposal':state==='unknown'?'Website status unavailable':'')
  return text?<span className="la-web-source" data-muted={state==='unlinked'||state==='unknown'}><Globe size={15} aria-hidden/>{text}</span>:null
}
