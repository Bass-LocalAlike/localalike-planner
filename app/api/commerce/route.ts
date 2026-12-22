import {NextResponse} from 'next/server';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {capabilities,type Capabilities} from '@/lib/commerce/access';
import {CommerceError,BRANDS,missingInfo,bangkokDate,type Product,type BrandId} from '@/lib/commerce/model';
import {overview} from '@/lib/commerce/overview';
import {listProducts,readProduct,saveProduct,availableMap,balances,moveStock,moveHistory,listOrders,setFulfilment,cancelOrder,recordRefund,recordExternalSale,readCost,saveCost,preparation,releaseExpired,type Order} from '@/lib/commerce/store';
const headers={'Cache-Control':'no-store'};
const failure=(e:unknown)=>NextResponse.json({error:e instanceof CommerceError?e.message:'Products are unavailable right now. Try again.'},{status:e instanceof CommerceError?e.status:502,headers});
async function who(){const user=await getChatGPTUser();if(!user)throw new CommerceError('Sign in required.',401);const email=user.email.trim().toLowerCase(),can=await capabilities(email);if(!can.view)throw new CommerceError('Products & Commerce is not available for your account.',403);return {email,can};}
/** Order data is trimmed to what each role needs: Operations sees handover details, not payment data. */
function shapeOrder(o:Order,can:Capabilities){return {...o,customer:can.viewCustomers?{name:o.customer.name,phone:o.customer.phone,...(can.manageProducts?{email:o.customer.email,address:o.customer.address}:{address:o.items.some(i=>i.fulfilment==='delivery')?o.customer.address:undefined})}:{name:o.customer.name?o.customer.name.split(' ')[0]:''},external:o.external&&{...o.external,fees:can.viewPayments?o.external.fees:undefined}};}
export async function GET(request:Request){try{const {email,can}=await who(),p=new URL(request.url).searchParams,view=p.get('view')||'products',brandId=p.get('brand')||'';
 if(brandId&&!BRANDS.some(b=>b.id===brandId))throw new CommerceError('Choose a brand.');
 if(view==='products'){const products=await listProducts({brand:brandId,includeArchived:p.get('archived')==='1'}),available=await availableMap(products),rows=await balances(products.flatMap(x=>x.variants.map(v=>v.id)));return NextResponse.json({products:products.map(x=>({...x,missing:missingInfo(x)})),available,balances:can.manageStock||can.manageProducts?rows:[],can,brands:BRANDS,today:bangkokDate(),actor:email},{headers});}
 if(view==='product'){const product=await readProduct(p.get('id')||'');if(!product)throw new CommerceError('Product not found.',404);const available=await availableMap([product]);return NextResponse.json({product:{...product,missing:missingInfo(product)},available,cost:can.viewCosts?await readCost(product.id):undefined,can},{headers});}
 if(view==='programs'){const {programs}=await import('@/lib/website/programs');const list=await programs(true).catch(()=>[]);return NextResponse.json({programs:list.map(x=>({slug:x.slug,title:x.title,place:x.place}))},{headers});}
 if(view==='moves'){if(!can.manageStock&&!can.manageProducts)throw new CommerceError('Stock history is not available for your account.',403);return NextResponse.json({moves:await moveHistory(p.get('variant')||'')},{headers});}
 if(view==='overview'){const o=await overview(brandId as ''|BrandId,p.get('from')||undefined);return NextResponse.json({...o,recent:o.recent.map(x=>shapeOrder(x,can)),can},{headers});}
 if(view==='orders'||view==='preparation'){await releaseExpired().catch(()=>0);const orders=await listOrders({limit:500});
  if(view==='preparation')return NextResponse.json({groups:preparation(orders),can},{headers});
  return NextResponse.json({orders:orders.map(o=>shapeOrder(o,can)),can},{headers});}
 throw new CommerceError('Unknown view.',404);}catch(e){return failure(e);}}
export async function POST(request:Request){try{if(request.headers.get('origin')!==new URL(request.url).origin)throw new CommerceError('Open this action from the Back Office.',403);const {email,can}=await who();const body=await request.json().catch(()=>null) as Record<string,unknown>|null;if(!body||typeof body.action!=='string')throw new CommerceError('Refresh and try again.');
 switch(body.action){
  case 'save-product':{const input=(body.product||{}) as Record<string,unknown>;
   if(!can.manageProducts){if(!can.editWebsite||!input.id)throw new CommerceError('Only Sales product managers can change product details.',403);
    // Website editors change wording, media and publishing; Sales keeps prices, stock settings and tours.
    const current=await readProduct(String(input.id));if(!current)throw new CommerceError('Product not found.',404);const pick=(k:keyof Product)=>k in input?input[k]:current[k];
    return NextResponse.json({product:await saveProduct(email,{mutationId:String(body.mutationId),expectedRevision:Number(body.expectedRevision),product:{...current,summary:pick('summary'),summaryTh:pick('summaryTh'),description:pick('description'),descriptionTh:pick('descriptionTh'),media:pick('media'),website:pick('website')}})},{headers});}
   return NextResponse.json({product:await saveProduct(email,{mutationId:String(body.mutationId),expectedRevision:Number(body.expectedRevision),product:input})},{headers});}
  case 'move-stock':if(!can.manageStock)throw new CommerceError('Stock changes are not available for your account.',403);return NextResponse.json(await moveStock(email,body as never),{headers});
  case 'record-sale':if(!can.manageProducts)throw new CommerceError('Only Sales can record marketplace sales.',403);return NextResponse.json({order:shapeOrder(await recordExternalSale(email,body as never),can)},{headers});
  case 'fulfilment':if(!can.fulfil)throw new CommerceError('Fulfilment is not available for your account.',403);return NextResponse.json({order:shapeOrder((await setFulfilment(email,String(body.id),body.state as Order['fulfilment'],Number(body.expectedRevision),String(body.note||'')))!,can)},{headers});
  case 'cancel':if(!can.manageProducts)throw new CommerceError('Only Sales can cancel orders.',403);return NextResponse.json({order:shapeOrder((await cancelOrder(email,String(body.id)))!,can)},{headers});
  case 'refund':if(!can.editCosts)throw new CommerceError('Refunds are recorded by Finance.',403);return NextResponse.json({order:shapeOrder((await recordRefund(email,String(body.id),String(body.evidence||'')))!,can)},{headers});
  case 'save-cost':if(!can.editCosts)throw new CommerceError('Costs are managed by Finance.',403);return NextResponse.json({cost:await saveCost(email,body as never)},{headers});
  default:throw new CommerceError('Unknown action.');
 }}catch(e){return failure(e);}}