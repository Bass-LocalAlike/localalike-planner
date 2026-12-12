import {destinationOverview,saveDestinations} from '@/lib/studio/destination-store';
import {CreativeError} from '@/lib/studio/creative-access';

const headers = {'Cache-Control':'private, no-store'};
const failure = (error:unknown) => Response.json({error:error instanceof CreativeError ? error.message : 'Destinations are unavailable.'},{status:error instanceof CreativeError ? error.status : 502,headers});

export async function GET(request:Request) {
 try { return Response.json(await destinationOverview(new URL(request.url).searchParams.get('content') || ''),{headers}); }
 catch(error) { return failure(error); }
}

export async function POST(request:Request) {
 if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({error:'Open destinations from Planner.'},{status:403,headers});
 try {
  const reader = request.body?.getReader();
  if (!reader) throw new CreativeError('Request missing.');
  const decoder = new TextDecoder();
  let size = 0, body = '';
  for (;;) {
   const {done,value} = await reader.read();
   if (done) break;
   size += value.byteLength;
   if (size > 2 * 1024 * 1024) { await reader.cancel(); throw new CreativeError('Request too large.',413); }
   body += decoder.decode(value,{stream:true});
  }
  const {content,revision,versions,approve,markPosted} = JSON.parse(body + decoder.decode());
  return Response.json(await saveDestinations(content,revision,versions,approve,markPosted),{headers});
 } catch(error) { return failure(error); }
}
