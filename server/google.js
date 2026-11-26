import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {parseState,validateDb,sheetData,cell} from './sheets-data.js';
const SESSION='__Host-taninote', FLOW='__Host-taninote-flow';
const required=['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REDIRECT_URI','TANINOTE_SESSION_SECRET','TANINOTE_OWNER_EMAIL','GOOGLE_SPREADSHEET_ID'];
const tabs=['Tanaman','Pengeluaran','Panen','Ringkasan','_TaniNote'];
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function configured(env=process.env){return required.every(k=>env[k])&&env.TANINOTE_SESSION_SECRET.length>=32}
function key(){return createHash('sha256').update(process.env.TANINOTE_SESSION_SECRET).digest()}
export function seal(value){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv),body=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64url')}
export function unseal(value){try{const b=Buffer.from(value||'','base64url'),cipher=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12));cipher.setAuthTag(b.subarray(12,28));const data=JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString());return data.exp>Date.now()?data:null}catch{return null}}
function cookie(req,name){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)}
function setCookie(res,name,value,maxAge){const item=`${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;const old=res.getHeader('Set-Cookie')||[];res.setHeader('Set-Cookie',[...(Array.isArray(old)?old:[old]),item])}
function session(req){const s=unseal(cookie(req,SESSION));return s?.email===process.env.TANINOTE_OWNER_EMAIL.toLowerCase()&&s.refreshToken?s:null}
function same(a,b){return typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))}
function origin(){return new URL(process.env.GOOGLE_REDIRECT_URI).origin}
function json(res,status,value){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value))}
function redirect(res,url){res.statusCode=303;res.setHeader('Location',url);res.end()}
async function request(url,options){const response=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});const body=await response.json().catch(()=>({}));if(!response.ok)throw fail(response.status===401?401:502,'Google tidak dapat diakses. Periksa izin akun dan coba lagi.');return body}
async function token(params){return request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,...params})})}
async function access(s){const t=await token({grant_type:'refresh_token',refresh_token:s.refreshToken});if(!t.access_token)throw fail(401,'Silakan hubungkan ulang akun Google.');return t.access_token}
const sheetBase=()=>`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(process.env.GOOGLE_SPREADSHEET_ID)}`;
export async function readStore(accessToken){
  // One response contains both the data and the revision guard, avoiding torn reads.
  const query=new URLSearchParams({includeGridData:'true',fields:'namedRanges,sheets(properties,data(rowData(values(effectiveValue))))'});
  for(const tab of tabs)query.append('ranges',`'${tab}'!${tab==='_TaniNote'?'A:C':'A1'}`);
  const meta=await request(`${sheetBase()}?${query}`,{headers:{Authorization:`Bearer ${accessToken}`}});
  const store=meta.sheets?.find(s=>s.properties.title==='_TaniNote');
  const rows=(store?.data?.[0]?.rowData||[]).map(row=>(row.values||[]).map(c=>c.effectiveValue?.stringValue??c.effectiveValue?.numberValue??''));
  const state=parseState(rows),guard=meta.namedRanges?.find(n=>n.name==='TaniNoteRevision');
  if(state.revision&&!guard)throw fail(409,'Penanda versi Sheets hilang. Pulihkan tab _TaniNote dan named range TaniNoteRevision.');
  return {...state,revision:guard?.namedRangeId||'',sheets:meta.sheets,guard};
}
export async function writeStore(accessToken,db,expected){
  const state=await readStore(accessToken);
  if(expected!==state.revision)throw fail(409,'Data telah berubah di perangkat lain. Unduh cadangan lalu muat ulang dari Sheets.');
  const savedAt=new Date().toISOString(),data=sheetData(db,randomUUID(),savedAt),requests=[];
  // Atomic compare-and-swap: deleting a stale named-range ID makes the entire
  // batch fail. A fixed unique name also protects concurrent first-time writes.
  if(state.guard)requests.push({deleteNamedRange:{namedRangeId:state.guard.namedRangeId}});
  const storeId=state.sheets.find(s=>s.properties.title==='_TaniNote')?.properties.sheetId;
  if(storeId==null)throw fail(409,'Tab _TaniNote tidak ditemukan.');
  const guardIndex=requests.length;
  requests.push({addNamedRange:{namedRange:{name:'TaniNoteRevision',range:{sheetId:storeId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}});
  for(const name of tabs){const props=state.sheets.find(s=>s.properties.title===name)?.properties;if(!props)throw fail(409,`Tab ${name} tidak ditemukan.`);
    if((props.gridProperties?.rowCount||0)<data[name].length)requests.push({updateSheetProperties:{properties:{sheetId:props.sheetId,gridProperties:{rowCount:data[name].length}},fields:'gridProperties.rowCount'}});
    requests.push({updateCells:{range:{sheetId:props.sheetId,startRowIndex:0,startColumnIndex:0,endColumnIndex:name==='_TaniNote'?3:data[name][0].length},rows:data[name].map(row=>({values:row.map(cell)})),fields:'userEnteredValue'}});
  }
  const response=await fetch(`${sheetBase()}:batchUpdate`,{method:'POST',headers:{Authorization:`Bearer ${accessToken}`,'Content-Type':'application/json'},body:JSON.stringify({requests}),signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw fail(response.status===400?409:502,response.status===400?'Versi Sheets berubah atau struktur tab tidak sesuai. Muat ulang dari Sheets sebelum menyimpan lagi.':'Gagal menyimpan ke Google Sheets. Data lokal tetap tersedia; coba lagi.');
  const result=await response.json();return {revision:result.replies[guardIndex].addNamedRange.namedRange.namedRangeId,savedAt};
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  const url=new URL(req.url,'https://taninote.invalid'),action=url.searchParams.get('action')||'status';
  try{
    if(action==='status'&&req.method==='GET'){
      const ready=configured(),s=ready?session(req):null;
      return json(res,200,{configured:ready,connected:!!s,...(s?{email:s.email,spreadsheetUrl:`https://docs.google.com/spreadsheets/d/${encodeURIComponent(process.env.GOOGLE_SPREADSHEET_ID)}/edit`}:{})});
    }
    if(!configured())throw fail(503,'Integrasi belum diaktifkan. Ikuti panduan Pengaturan Google Sheets; data masih di browser.');
    if(action==='login'&&req.method==='GET'){
      const state=randomBytes(32).toString('base64url'),verifier=randomBytes(48).toString('base64url');
      setCookie(res,FLOW,seal({state,verifier,exp:Date.now()+600000}),600);
      const q=new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID,redirect_uri:process.env.GOOGLE_REDIRECT_URI,response_type:'code',scope:'openid email https://www.googleapis.com/auth/spreadsheets',access_type:'offline',prompt:'consent',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
      return redirect(res,`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
    }
    if(action==='callback'&&req.method==='GET'){
      const flow=unseal(cookie(req,FLOW));setCookie(res,FLOW,'',0);
      if(!flow||!same(flow.state,url.searchParams.get('state'))||!url.searchParams.get('code'))throw fail(401,'Izin Google dibatalkan atau sesi masuk kedaluwarsa. Coba hubungkan kembali.');
      const t=await token({grant_type:'authorization_code',code:url.searchParams.get('code'),redirect_uri:process.env.GOOGLE_REDIRECT_URI,code_verifier:flow.verifier});
      const user=await request('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:`Bearer ${t.access_token}`}});
      if(user.email_verified!==true||user.email?.toLowerCase()!==process.env.TANINOTE_OWNER_EMAIL.toLowerCase())throw fail(403,'Akun ini tidak diizinkan. Gunakan akun pemilik TaniNote.');
      if(!t.refresh_token)throw fail(401,'Izin penyimpanan belum lengkap. Cabut izin TaniNote di akun Google, lalu hubungkan ulang.');
      const s={email:user.email.toLowerCase(),refreshToken:t.refresh_token,exp:Date.now()+7*86400000};
      setCookie(res,SESSION,seal(s),7*86400);return redirect(res,origin()+'/?google=connected');
    }
    const s=session(req);if(!s)throw fail(401,'Silakan masuk dengan akun Google pemilik.');
    if(['POST','PUT','DELETE'].includes(req.method)&&req.headers.origin!==origin())throw fail(403,'Asal permintaan tidak diizinkan.');
    if(action==='logout'&&req.method==='POST'){setCookie(res,SESSION,'',0);return json(res,200,{ok:true})}
    if(action==='data'&&req.method==='GET'){const state=await readStore(await access(s));return json(res,200,{db:state.db,revision:state.revision,savedAt:state.savedAt})}
    if(action==='data'&&req.method==='PUT'){
      if(!req.headers['content-type']?.startsWith('application/json'))throw fail(415,'Gunakan JSON.');
      const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
      if(JSON.stringify(body||{}).length>2000000)throw fail(413,'Data terlalu besar.');
      let db;try{db=validateDb(body?.db)}catch(e){throw fail(400,e.message)}
      if(typeof body.revision!=='string')throw fail(400,'Versi data wajib diisi.');
      return json(res,200,await writeStore(await access(s),db,body.revision));
    }
    throw fail(405,'Metode tidak diizinkan.');
  }catch(error){
    const message=error.status?error.message:'Layanan Google belum dapat digunakan. Coba lagi tanpa menghapus data lokal.';
    if(action==='callback'&&configured())return redirect(res,origin()+'/?google=error&message='+encodeURIComponent(message));
    return json(res,error.status||502,{error:message});
  }
}
