import {NextResponse} from 'next/server';
import {GET as studio} from '@/app/api/studio/route';
import {projectSettingsIndex} from '@/lib/projects/store';
import {value,type Dataset} from '@/lib/studio/model';
export async function GET(request:Request){
 const response=await studio(new Request(new URL('/api/studio',request.url),{headers:request.headers}));if(!response.ok)return response;
 try{const data=await response.json() as Dataset;const table=data.tables.Project;if(!table)return NextResponse.json({error:'Project access is not assigned.'},{status:403});
 const configuration=await projectSettingsIndex(table.rows.map(row=>({id:row.id,type:value(table,row,'Project Type')})));
 return NextResponse.json({data,...configuration},{headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch{return NextResponse.json({error:'Projects are temporarily unavailable. Your records are retained.'},{status:503,headers:{'Cache-Control':'private, no-store'}});}
}
