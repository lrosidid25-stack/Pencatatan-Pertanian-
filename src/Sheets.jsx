import React,{useEffect,useRef,useState} from 'react';
import {Cloud,ExternalLink,LockKeyhole,RefreshCw,LogOut,Sprout} from 'lucide-react';
const empty=()=>({crops:[],expenses:[],harvests:[]});
export function downloadJson(db,name='TaniNote-cadangan.json'){
  const url=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function stored(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
async function api(action,options={}){
  const response=await fetch(`/api/google?action=${action}`,{credentials:'same-origin',cache:'no-store',...options});
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Koneksi Google gagal.');return data;
}
export function useSheets(setDb){
  const [loginMessage]=useState(()=>new URLSearchParams(location.search).get('message')||'');
  const [cloud,setCloud]=useState({phase:'checking',configured:false,connected:false,message:''});
  const [migrated,setMigrated]=useState(()=>!!localStorage.getItem('taninote-sheets-migrated'));
  const [busy,setBusy]=useState(false);const lock=useRef(false),version=useRef('');
  const [legacy]=useState(()=>stored('taninote-v1'));const [draft,setDraft]=useState(()=>stored('taninote-cloud-draft'));
  const isEmpty=db=>!db.crops.length&&!db.expenses.length&&!db.harvests.length;
  async function load(){
    if(lock.current)return;lock.current=true;setBusy(true);
    try{
      const status=await api('status');setCloud({...status,phase:status.connected?'loading':status.configured?'signed-out':'local',message:loginMessage});
      if(status.connected){const data=await api('data');version.current=data.revision;setDb(data.db);setCloud({...status,phase:isEmpty(data.db)&&!data.revision?'choose':'ready',savedAt:data.savedAt,message:''})}
    }catch(e){setCloud(c=>({...c,phase:'error',message:e.message||'Tidak dapat memeriksa koneksi. Data belum diunggah.'}))}
    finally{lock.current=false;setBusy(false)}
  }
  useEffect(()=>{load();const params=new URLSearchParams(location.search);if(params.has('google')){const message=params.get('message');if(message)setCloud(c=>({...c,message}));history.replaceState({},'',location.pathname)}},[]);
  async function save(next,retryDraft=false){
    if(cloud.phase==='local'){
      try{localStorage.setItem('taninote-v1',JSON.stringify(next));setDb(next);return true}catch{setCloud(c=>({...c,message:'Penyimpanan browser penuh. Unduh cadangan.'}));return false}
    }
    if(draft&&!retryDraft){setCloud(c=>({...c,message:'Draf sebelumnya belum tersimpan. Simpan atau unduh dan buang draf sebelum mengubah catatan lain.'}));return false}
    if(lock.current||!cloud.connected||!['ready','choose'].includes(cloud.phase))return false;
    lock.current=true;setBusy(true);
    // A failed request remains an explicit draft, never a false cloud success.
    const pending={db:next,revision:version.current};
    try{
      localStorage.setItem('taninote-cloud-draft',JSON.stringify(pending));setDraft(pending);
      const data=await api('data',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending)});
      version.current=data.revision;setDb(next);localStorage.removeItem('taninote-cloud-draft');setDraft(null);
      setCloud(c=>({...c,phase:'ready',savedAt:data.savedAt,message:''}));return true;
    }catch(e){setCloud(c=>({...c,message:e.message}));return false}
    finally{lock.current=false;setBusy(false)}
  }
  async function retry(){
    if(!draft||draft.revision!==version.current){setCloud(c=>({...c,message:'Draf berasal dari versi lama. Unduh draf, lalu tinjau dan masukkan perubahan kembali agar data Sheets tidak tertimpa.'}));return false}
    return save(draft.db,true);
  }
  async function logout(){if(lock.current)return;if(draft&&!confirm('Masih ada draf belum tersimpan. Unduh draf sebelum keluar. Tetap keluar?'))return;try{await api('logout',{method:'POST'});setDb(empty());setCloud({configured:true,connected:false,phase:'signed-out',message:''})}catch(e){setCloud(c=>({...c,message:e.message}))}}
  return {...cloud,busy,legacy:migrated?null:legacy,draft,save,markMigrated(){localStorage.setItem('taninote-sheets-migrated','1');setMigrated(true)},retry,load,logout,discardDraft(){localStorage.removeItem('taninote-cloud-draft');setDraft(null)}};
}
export function SheetsPanel({cloud,db}){
  const [reviewed,setReviewed]=useState(false);
  const migrate=async()=>{if(reviewed&&confirm('Pindahkan seluruh catatan browser ini ke Sheets? Data dengan ID sama akan menggunakan catatan browser. Data contoh yang masih ada juga ikut dipindahkan.')){
    const merged={};for(const key of ['crops','expenses','harvests'])merged[key]=[...new Map([...db[key],...cloud.legacy[key]].map(x=>[x.id,x])).values()];if(await cloud.save(merged))cloud.markMigrated();
  }};
  return <section className="panel settings-panel sheets-panel"><span className="settings-icon"><Cloud size={24}/></span><h3>Google Sheets pribadi</h3><p>Tanaman, pengeluaran, jasa, dan setiap petikan panen disimpan dalam satu spreadsheet. Kalender tidak diaktifkan.</p>
    <div className="setting-detail"><span>Status</span><strong>{cloud.busy?'Menghubungi Google…':cloud.connected?'Terhubung':cloud.configured?'Perlu masuk Google':'Belum dikonfigurasi'}</strong></div>
    {cloud.connected&&<><div className="setting-detail"><span>Akun pemilik</span><strong>{cloud.email}</strong></div><p>{cloud.savedAt?`Penyimpanan terakhir: ${new Date(cloud.savedAt).toLocaleString('id-ID')}`:'Belum ada catatan tersimpan ke Sheets.'}</p><div className="sheets-actions"><a className="secondary" href={cloud.spreadsheetUrl} target="_blank" rel="noreferrer"><ExternalLink size={16}/>Buka spreadsheet</a><button className="secondary" disabled={cloud.busy} onClick={()=>{if(!cloud.draft||confirm('Muat ulang data terbaru dari Sheets? Draf lokal tetap tersedia untuk diunduh.'))cloud.load()}}><RefreshCw size={16}/>Muat ulang dari Sheets</button><a className="secondary" href="/api/google?action=login">Hubungkan ulang Google</a><button className="secondary" disabled={cloud.busy} onClick={cloud.logout}><LogOut size={16}/>Keluar</button></div></>}
    {!cloud.connected&&(cloud.configured?<a className="primary" href="/api/google?action=login">Masuk dengan Google</a>:<div className="info-box">Sinkronisasi belum aktif. Catatan saat ini masih tersimpan di browser, bukan Google Sheets. Administrator perlu memasang OAuth Google satu kali. <a href="/google-sheets-setup.html" target="_blank" rel="noreferrer">Lihat panduan aktivasi</a>.</div>)}
    {cloud.connected&&cloud.legacy&&<div className="migration-box"><h4>Pindahkan catatan lama dari browser</h4><p>Terdeteksi {cloud.legacy.crops.length} tanaman, {cloud.legacy.expenses.length} pengeluaran, dan {cloud.legacy.harvests.length} panen. Tidak ada unggahan otomatis. Periksa cadangan terlebih dahulu; data contoh yang masih tersisa akan ikut dipindahkan. Setelah berhasil, simpan cadangan dan jangan pindahkan ulang data lama yang sudah dihapus di Sheets.</p><button className="secondary" onClick={()=>downloadJson(cloud.legacy,'TaniNote-browser-lama.json')}>Unduh & tinjau catatan browser</button><label className="migration-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>Saya sudah meninjau catatan dan memastikan data ini memang ingin dipindahkan.</label><button className="primary" disabled={!reviewed||cloud.busy} onClick={migrate}>Pindahkan catatan browser</button></div>}
    <p className="sheets-privacy"><LockKeyhole size={15}/>Akses data Sheets hanya untuk akun pemilik. Ubah catatan melalui TaniNote, bukan langsung pada tab spreadsheet.</p>
  </section>;
}
export function SheetsBanner({cloud}){return <div className={'sheets-banner '+(cloud.message||cloud.draft?'warning':'')} role="status"><Cloud size={18}/><div><strong>{cloud.busy?'Menyimpan / memuat Google Sheets…':cloud.message?'Perlu perhatian':cloud.draft?'Ada draf yang belum tersimpan':cloud.connected?'Tersimpan di Google Sheets':'Google Sheets belum aktif — data masih di browser'}</strong><span>{cloud.message||(cloud.draft?'Unduh draf sebelum memuat ulang atau mengganti perangkat.':cloud.connected?'Penyimpanan otomatis setiap perubahan. Hanya akun Anda.':'Buka Pengaturan untuk melihat panduan aktivasi.')}</span>{cloud.draft&&<div className="sheets-actions"><button disabled={cloud.busy} onClick={cloud.retry}>Coba simpan draf</button><button onClick={()=>downloadJson(cloud.draft.db,'TaniNote-draf-belum-tersimpan.json')}>Unduh draf</button><button disabled={cloud.busy} onClick={()=>{if(confirm('Buang draf lokal? Data Sheets tidak dihapus.'))cloud.discardDraft()}}>Buang draf</button></div>}</div></div>}
export function SheetsGate({cloud,db}){return <main className="sheets-gate"><div className="gate-brand"><Sprout size={32}/>TaniNote</div><h1>{cloud.phase==='choose'?'Mulai dengan Google Sheets':cloud.phase==='signed-out'?'Kebun pribadi Anda':cloud.phase==='error'?'Koneksi perlu diperiksa':'Memeriksa penyimpanan…'}</h1>{cloud.phase==='signed-out'&&<p>Masuk dengan akun pemilik untuk membuka catatan kebun Anda.</p>}{cloud.message&&<p role="alert">{cloud.message}</p>}{cloud.phase==='error'&&<div className="sheets-actions"><button className="primary" disabled={cloud.busy} onClick={cloud.load}>Coba lagi</button>{cloud.configured&&<a className="secondary" href="/api/google?action=login">Hubungkan ulang Google</a>}</div>}{['choose','signed-out'].includes(cloud.phase)&&<SheetsPanel cloud={cloud} db={db}/>}{cloud.phase==='choose'&&<button className="secondary" disabled={cloud.busy} onClick={()=>{if(confirm('Mulai Sheets tanpa catatan browser? Catatan browser lama tetap tersedia untuk dipindahkan di Pengaturan.'))cloud.save(empty())}}>Mulai kebun kosong di Sheets</button>}{cloud.connected&&cloud.draft&&<SheetsBanner cloud={cloud}/>}</main>}
