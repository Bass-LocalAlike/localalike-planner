import {requests} from './requests'
import type {MasterTable} from '@/lib/sales-master/model'

// Only annotate rows already returned by the permission-scoped master read.
export async function annotateWebsite(tables?: Record<string, MasterTable>) {
  if (!tables) return
  const rows = Object.entries(tables).flatMap(([sheet,table]) =>
    table.rows.map(row => ({row, key:sheet==='SALES PIPELINE'?row.id:row.values['Booking ID']})).filter(x=>x.key))
  if (!rows.length) return
  const links = new Map<string,boolean>()
  try {
    const db = await requests()
    const result = await db.prepare("SELECT booking, max(CASE WHEN share<>'' THEN 1 ELSE 0 END) AS shared FROM website_requests WHERE booking<>'' GROUP BY booking UNION ALL SELECT booking,0 AS shared FROM website_order_links").all<{booking:string,shared:number}>()
    for (const item of result.results) links.set(item.booking,!!item.shared)
  } catch {
    for (const {row} of rows) row.website='unknown'
    return
  }
  for (const {row,key} of rows) row.website=links.has(key)?links.get(key)?'shared':'inbound':'unlinked'
}
