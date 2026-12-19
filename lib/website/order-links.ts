import {requests} from './requests'
import {callMaster} from '@/lib/sales-master/server'
import {getRole} from '@/lib/access'
import {ContentError} from './model'
import {listOrders,validOrderId} from './orders'

/** Sales bookings for the given orders only (one page at a time). */
export async function orderLinks(ids:string[]):Promise<Record<string,string>>{
  if(!ids.length) return {}
  const db=await requests(), marks=ids.map((_,i)=>'?'+(i+1)).join(',')
  const {results}=await db.prepare(`SELECT order_id,booking FROM website_requests WHERE order_id IN (${marks}) UNION ALL SELECT order_id,booking FROM website_order_links WHERE order_id IN (${marks})`).bind(...ids).all<{order_id:string,booking:string}>()
  return Object.fromEntries(results.map(x=>[x.order_id,x.booking]))
}
export async function acceptOrder(actor:string,id:string){
  if(!validOrderId(id)) throw new ContentError("Unknown order.",404)
  const db=await requests()
  const source=await db.prepare("SELECT booking FROM website_requests WHERE order_id=?").bind(id).first<{booking:string}>()
  if(source){
    if(!source.booking) throw new ContentError("Add the original website request to Sales first.",409)
    return source.booking
  }
  const prior=await db.prepare("SELECT booking FROM website_order_links WHERE order_id=?").bind(id).first<string>("booking")
  if(prior) return prior
  const row=(await listOrders(1,id))[0]
  if(!row || row.payment!=='paid' || row.handling==='cancelled') throw new ContentError("Check the payment and booking status first.",409)
  const clean=(s:string)=>s.replace(/^[=+@-]/,"'$&")
  const result=await callMaster({action:'booking.save',module:'pipeline',actor,role:await getRole(actor),requestId:'website-order-'+id,changes:{
    'Project / Inquiry':clean(row.tripTitle),Client:clean(row.customerName||row.customerEmail||'Website customer'),Status:'Pipeline: New',
    'Travel Start':row.travelDate,Notes:['Website order '+id,row.optionLabel,row.quantity+' travellers',row.customerEmail,row.customerPhone,row.customerNote].join(' · ')
  }})
  const booking=(result.item as {id?:string})?.id
  if(!booking)throw new ContentError("Check the pipeline before retrying.",409)
  await db.prepare("INSERT OR IGNORE INTO website_order_links(order_id,booking) VALUES(?,?)").bind(id,booking).run()
  return booking
}
