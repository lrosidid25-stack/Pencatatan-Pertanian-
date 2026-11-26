import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{seal,unseal,readStore,writeStore} from '../server/google.js';
import {EMPTY_DB,validateDb,sheetData,parseState,cell} from '../server/sheets-data.js';
const env={GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'not-a-real-secret',GOOGLE_REDIRECT_URI:'https://farm.example/api/google?action=callback',TANINOTE_SESSION_SECRET:'test-only-session-secret-32-characters',TANINOTE_OWNER_EMAIL:'owner@example.com',GOOGLE_SPREADSHEET_ID:'test-only-sheet'};
Object.assign(process.env,env);
const crop={id:'c-test',name:'=IMPORTXML("untrusted")',type:'Cabai',location:'Timur',status:'Tumbuh',buyDate:'2026-09-01',plantDate:'2026-09-03',harvestDate:'2026-12-01',seedCost:100000,area:null,purchasedQty:100,plantedQty:80};
const db={crops:[crop],expenses:[{id:'e-test',cropId:crop.id,name:'Macul',category:'Jasa',serviceType:'Macul',date:'2026-09-02',amount:50000,note:''}],harvests:[{id:'h2',cropId:crop.id,date:'2026-11-20',kg:20,price:30000,note:''},{id:'h1',cropId:crop.id,date:'2026-11-10',kg:10,price:25000,note:''}]};
const goodCookie=()=>`__Host-taninote=${seal({email:env.TANINOTE_OWNER_EMAIL,refreshToken:'test-refresh',exp:Date.now()+60000})}`;
async function call(action,options={}){const req={url:'/api/google?action='+action,method:'GET',headers:{},...options},headers={};let value;const res={setHeader(k,v){headers[k]=v},getHeader(k){return headers[k]},end(body){value=body},statusCode:200};await handler(req,res);return {status:res.statusCode,headers,value,json:()=>JSON.parse(value)}}
const originalFetch=global.fetch;
const ok=value=>new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
const tabs=['Tanaman','Pengeluaran','Panen','Ringkasan','_TaniNote'];
function meta(db=EMPTY_DB(),guard=null){const data=sheetData(db,guard?'state-uuid':'',null)._TaniNote;return {namedRanges:guard?[{name:'TaniNoteRevision',namedRangeId:guard}]:[],sheets:tabs.map((title,i)=>({properties:{sheetId:i+1,title,gridProperties:{rowCount:1000}},...(title==='_TaniNote'?{data:[{rowData:data.map(row=>({values:row.map(v=>({effectiveValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v??'')}}))}))}]}:{})}))}}
test.after(()=>{global.fetch=originalFetch});
test('data validation, state round-trip, repeated harvest totals and literal cells',()=>{
  validateDb(db);const data=sheetData(db,'r1','now');assert.deepEqual(parseState(data._TaniNote).db,db);assert.deepEqual(data.Panen.slice(1).map(r=>r[4]),[1,2]);assert.equal(data.Ringkasan[1][3],100000);assert.equal(data.Ringkasan[1][6],30);assert.equal(data.Ringkasan[1][8],700000);assert.equal(cell(crop.name).userEnteredValue.stringValue,crop.name);assert.equal(cell(crop.name).userEnteredValue.formulaValue,undefined);
  assert.throws(()=>validateDb({...db,crops:[{...crop,plantedQty:0.5}]}));assert.throws(()=>validateDb({...db,harvests:[{...db.harvests[0],cropId:'unknown'}]}));assert.throws(()=>validateDb({...db,crops:[crop,crop]}));assert.throws(()=>validateDb({...db,crops:[{...crop,plantDate:'2026-02-30'}]}));assert.throws(()=>parseState([['unexpected',1]]));
});
test('session encryption rejects tampering and expired sessions',()=>{const token=seal({exp:Date.now()+10000,refreshToken:'never-visible'});assert.ok(!token.includes('never-visible'));assert.ok(unseal(token));assert.equal(unseal('X'+token),null);assert.equal(unseal(seal({exp:1})),null)});
test('unconfigured status is honest and callback does not crash',async()=>{delete process.env.GOOGLE_CLIENT_ID;try{assert.deepEqual((await call('status')).json(),{configured:false,connected:false});assert.equal((await call('data')).status,503);assert.equal((await call('callback')).status,503)}finally{Object.assign(process.env,env)}});
test('private data and status never disclose credentials to unauthenticated users',async()=>{assert.equal((await call('data')).status,401);const status=(await call('status')).json();assert.equal(status.connected,false);assert.ok(!JSON.stringify(status).includes('test-refresh'));const wrong=seal({email:'other@example.com',refreshToken:'x',exp:Date.now()+10000});assert.equal((await call('data',{headers:{cookie:`__Host-taninote=${wrong}`}})).status,401)});
test('write origin, JSON and payload validation run before any Google calls',async()=>{global.fetch=()=>{throw Error('must not fetch')};assert.equal((await call('data',{method:'PUT',headers:{cookie:goodCookie(),origin:'https://evil.example'}})).status,403);assert.equal((await call('data',{method:'PUT',headers:{cookie:goodCookie(),origin:'https://farm.example','content-type':'text/plain'}})).status,415);assert.equal((await call('data',{method:'PUT',headers:{cookie:goodCookie(),origin:'https://farm.example','content-type':'application/json'},body:{db:{bad:[]},revision:''}})).status,400)});
test('OAuth uses state, PKCE, secure cookies and rejects wrong owner',async()=>{
  const login=await call('login');const auth=new URL(login.headers.Location);assert.equal(auth.searchParams.get('code_challenge_method'),'S256');assert.ok(login.headers['Set-Cookie'][0].includes('Secure; HttpOnly; SameSite=Lax'));
  assert.equal((await call('callback&code=test&state=bad')).status,303);
  const flowCookie=login.headers['Set-Cookie'][0].split(';')[0];let calls=0;
  global.fetch=async()=>ok(++calls===1?{access_token:'test-access',refresh_token:'test-refresh'}:{email:'other@example.com',email_verified:true});
  const result=await call('callback&code=test&state='+auth.searchParams.get('state'),{headers:{cookie:flowCookie}});
  assert.ok(result.headers.Location.includes('google=error'));assert.ok(!result.headers['Set-Cookie'].some(c=>c.startsWith('__Host-taninote=')));
});
test('successful OAuth sets encrypted session; logout is protected',async()=>{
  const login=await call('login'),auth=new URL(login.headers.Location);let calls=0;global.fetch=async()=>ok(++calls===1?{access_token:'test-access',refresh_token:'test-refresh'}:{email:env.TANINOTE_OWNER_EMAIL,email_verified:true});
  const result=await call('callback&code=test&state='+auth.searchParams.get('state'),{headers:{cookie:login.headers['Set-Cookie'][0].split(';')[0]}});assert.equal(result.headers.Location,'https://farm.example/?google=connected');assert.ok(!result.headers['Set-Cookie'].join('').includes('test-refresh'));
  const logout=await call('logout',{method:'POST',headers:{cookie:goodCookie(),origin:'https://farm.example'}});assert.equal(logout.status,200);assert.ok(logout.headers['Set-Cookie'][0].includes('Max-Age=0'));
});
test('read loads canonical data, write batches all tabs atomically with revision guard',async()=>{
  let batch;global.fetch=async(url,options)=>{if(url.includes(':batchUpdate')){batch=JSON.parse(options.body);return ok({replies:batch.requests.map(r=>r.addNamedRange?{addNamedRange:{namedRange:{namedRangeId:'next-guard'}}}:{})})}return ok(meta(db,'guard-1'))};
  assert.deepEqual((await readStore('test')).db,db);const result=await writeStore('test',db,'guard-1');assert.equal(result.revision,'next-guard');assert.equal(batch.requests[0].deleteNamedRange.namedRangeId,'guard-1');assert.equal(batch.requests.filter(r=>r.updateCells).length,5);assert.ok(batch.requests.every(r=>!r.updateCells||r.updateCells.fields==='userEnteredValue'));
  await assert.rejects(()=>writeStore('test',db,'stale'),e=>e.status===409);
});
test('first write initializes a unique guard; rejected batch never reports success',async()=>{
  global.fetch=async(url,options)=>url.includes(':batchUpdate')?new Response('{}',{status:400}):ok(meta());await assert.rejects(()=>writeStore('test',db,''),e=>e.status===409);
});
