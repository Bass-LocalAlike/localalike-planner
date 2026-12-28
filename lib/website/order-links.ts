import {requests} from './requests'
import {ContentError} from './model'
import {listOrders,validOrderId} from './orders'

// Who in Sales took each website booking. The old Sales pipeline is retired, so taking a booking records the
// person here (D1) and nothing else; older rows may still hold a former pipeline booking ID.

/** The owner (or former pipeline booking) for the given orders only (one page at a time). */
export async function orderLinks(ids:string[]):Promise<Record<string,string>>{
  if(!ids.length) return {}
  const db=await requests(), marks=ids.map((_,i)=>'?'+(i+1)).join(',')
  const {results}=await db.prepare(`SELECT order_id,booking FROM website_requests WHERE order_id IN (${marks}) UNION ALL SELECT order_id,booking FROM website_order_links WHERE order_id IN (${marks})`).bind(...ids).all<{order_id:string,booking:string}>()
  return Object.fromEntries(results.map(x=>[x.order_id,x.booking]))
}
/** Sales takes a paid or partner-contract booking: records who owns it. Safe to repeat; the first owner stays. */
export async function acceptOrder(actor:string,id:string){
  if(!validOrderId(id)) throw new ContentError("Unknown order.",404)
  const db=await requests()
  const source=await db.prepare("SELECT booking FROM website_requests WHERE order_id=?").bind(id).first<{booking:string}>()
  if(source){
    if(source.booking) return source.booking
    // A booking paid from a request nobody took yet (a join-tour interest, say): taking the booking takes the
    // request it came from, so there is one owner for both. The first owner stays.
    await db.prepare("UPDATE website_requests SET booking=?,revision=revision+1 WHERE order_id=? AND booking=''").bind(actor,id).run()
    return await db.prepare("SELECT booking FROM website_requests WHERE order_id=?").bind(id).first<string>("booking") || actor
  }
  const prior=await db.prepare("SELECT booking FROM website_order_links WHERE order_id=?").bind(id).first<string>("booking")
  if(prior) return prior
  const row=(await listOrders(1,id))[0]
  if(!row || !['paid','contract'].includes(row.payment) || row.handling==='cancelled') throw new ContentError("Check the payment and booking status first.",409)
  await db.prepare("INSERT OR IGNORE INTO website_order_links(order_id,booking) VALUES(?,?)").bind(id,actor).run()
  return await db.prepare("SELECT booking FROM website_order_links WHERE order_id=?").bind(id).first<string>("booking") || actor
}