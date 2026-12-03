import fs from 'node:fs';import assert from 'node:assert/strict';import postgres from 'postgres';
import {databaseCall} from '../../lib/sales-master/database-store.mjs';import {executeDatabaseAction} from '../../lib/sales-master/database-engine.mjs';
const c=JSON.parse(fs.readFileSync('migration-private/database-connection.json'));
const sql=postgres({host:c.host,port:c.port,database:'postgres',username:c.role+'.'+c.project,password:c.password,prepare:false,ssl:'require',max:2,connect_timeout:10});
try{
 const state=JSON.parse(fs.readFileSync('migration-private/runtime-state.json'));
 for(const module of ['pipeline','performance','salesItinerary','operationsItinerary','operation','projects','reports','finance','recommendations'])for(const role of ['owner','project_staff']){
  const body={action:'read',module,role,actor:'migration-check@example.com'};
  assert.deepEqual(await databaseCall(sql,'preview',body),executeDatabaseAction(state,body).result);
 }
 await assert.rejects(databaseCall(sql,'preview',{action:'booking.save',module:'pipeline',actor:'migration-check@example.com',role:'owner',requestId:'must-remain-read-only',changes:{Client:'Must not write','Project / Inquiry':'Must not write'}}),/paused/);
 await assert.rejects(sql`select * from sales_private.source_rows limit 1`,e=>e.code==='42501');
 await assert.rejects(sql`update sales_runtime.datasets set writes_enabled=true where id='preview'`,e=>e.code==='42501');
 console.log('PASS all nine database read modules for manager/staff roles, blocked preview writes, archive isolation and protected cutover gates');
}finally{await sql.end({timeout:1});}
