export const EMPTY_DB=()=>({crops:[],expenses:[],harvests:[]});
const dateOK=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
function text(value,label,max=200){if(typeof value!=='string'||value.length>max||!value.trim())throw new Error(`${label} tidak valid`);return value}
function number(value,label,min=0,optional=false,integer=false){if(optional&&value==null)return;if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>1e12||(integer&&!Number.isInteger(value)))throw new Error(`${label} tidak valid`)}
export function validateDb(db){
  if(!db||typeof db!=='object'||!['crops','expenses','harvests'].every(k=>Array.isArray(db[k])&&db[k].length<=2000))throw new Error('Struktur data tidak valid (maksimal 2.000 catatan per jenis)');
  for(const key of ['crops','expenses','harvests']){
    const ids=new Set();
    for(const item of db[key]){text(item.id,'ID',100);if(ids.has(item.id))throw new Error('ID catatan duplikat');ids.add(item.id);if(JSON.stringify(item).length>10000)throw new Error('Catatan terlalu panjang')}
  }
  const cropIds=new Set(db.crops.map(c=>c.id));
  for(const c of db.crops){text(c.name,'Nama tanaman');text(c.location,'Lingkungan tanam');text(c.type,'Jenis tanaman');if(!['Tumbuh','Siap panen','Selesai panen'].includes(c.status))throw new Error('Status tidak valid');for(const key of ['buyDate','plantDate','harvestDate'])if(!dateOK(c[key]))throw new Error('Tanggal tanaman tidak valid');number(c.seedCost,'Modal bibit');number(c.area,'Luas lahan',0,true);number(c.purchasedQty,'Jumlah dibeli',0,true,true);number(c.plantedQty,'Jumlah ditanam',0,true,true)}
  for(const e of db.expenses){text(e.name,'Pengeluaran');text(e.category,'Kategori');number(e.amount,'Biaya',1);if(!dateOK(e.date)||!cropIds.has(e.cropId))throw new Error('Tanggal atau tanaman pengeluaran tidak valid');if(e.serviceType!=null)text(e.serviceType,'Jenis jasa',100);if(e.note!=null&&(typeof e.note!=='string'||e.note.length>2000))throw new Error('Catatan terlalu panjang')}
  for(const h of db.harvests){number(h.kg,'Berat panen',0.01);number(h.price,'Harga panen',1);if(!dateOK(h.date)||!cropIds.has(h.cropId))throw new Error('Tanggal atau tanaman panen tidak valid');if(h.note!=null&&(typeof h.note!=='string'||h.note.length>2000))throw new Error('Catatan terlalu panjang')}
  return {crops:db.crops,expenses:db.expenses,harvests:db.harvests};
}
export function parseState(rows=[]){
  if(!rows.length)return {db:EMPTY_DB(),revision:'',savedAt:null};
  if(rows[0]?.[0]!=='TaniNote schema'||String(rows[0]?.[1])!=='1')throw new Error('Format penyimpanan Sheets tidak dikenal. Jangan ubah tab _TaniNote.');
  const db=EMPTY_DB();let revision='',savedAt=null;
  for(const [type,id,value] of rows.slice(1)){
    if(type==='revision')revision=String(id||'');else if(type==='savedAt')savedAt=id||null;
    else if(Object.hasOwn(db,type)){const item=JSON.parse(value);if(item.id!==id)throw new Error('ID data Sheets tidak cocok');db[type].push(item)}
    else if(type)throw new Error('Struktur penyimpanan Sheets tidak dikenal');
  }
  validateDb(db);return {db,revision,savedAt};
}
export function sheetData(db,revision,savedAt){
  const names=new Map(db.crops.map(c=>[c.id,c]));
  const sorted=db.harvests.slice().sort((a,b)=>a.date.localeCompare(b.date));
  const counts=new Map(),ordinals=new Map();for(const h of sorted){const n=(counts.get(h.cropId)||0)+1;counts.set(h.cropId,n);ordinals.set(h.id,n)}
  return {
    Tanaman:[['ID','Nama tanaman','Jenis','Lingkungan tanam','Luas (m²)','Modal bibit (Rp)','Tanggal beli bibit','Jumlah dibeli','Tanggal tanam','Jumlah ditanam','Perkiraan panen','Status'],...db.crops.map(c=>[c.id,c.name,c.type,c.location,c.area??'',c.seedCost,c.buyDate,c.purchasedQty??'',c.plantDate,c.plantedQty??'',c.harvestDate,c.status])],
    Pengeluaran:[['ID','ID tanaman','Tanaman','Lingkungan tanam','Tanggal','Nama','Kategori','Jenis jasa','Biaya (Rp)','Catatan'],...db.expenses.map(e=>[e.id,e.cropId,names.get(e.cropId)?.name||'',names.get(e.cropId)?.location||'',e.date,e.name,e.category,e.serviceType||'',e.amount,e.note||''])],
    Panen:[['ID','ID tanaman','Tanaman','Lingkungan tanam','Petikan ke','Tanggal','Hasil (kg)','Harga per kg (Rp)','Penjualan (Rp)','Catatan'],...sorted.map(h=>[h.id,h.cropId,names.get(h.cropId)?.name||'',names.get(h.cropId)?.location||'',ordinals.get(h.id),h.date,h.kg,h.price,h.kg*h.price,h.note||''])],
    Ringkasan:[['ID tanaman','Tanaman','Lingkungan tanam','Modal bibit (Rp)','Perawatan & jasa (Rp)','Jumlah petikan','Total hasil (kg)','Pendapatan (Rp)','Keuntungan berjalan (Rp)'],...db.crops.map(c=>{const exp=db.expenses.filter(e=>e.cropId===c.id).reduce((s,e)=>s+e.amount,0),hs=db.harvests.filter(h=>h.cropId===c.id),rev=hs.reduce((s,h)=>s+h.kg*h.price,0);return [c.id,c.name,c.location,c.seedCost,exp,hs.length,hs.reduce((s,h)=>s+h.kg,0),rev,rev-exp-c.seedCost]})],
    _TaniNote:[['TaniNote schema',1],['revision',revision],['savedAt',savedAt],...['crops','expenses','harvests'].flatMap(kind=>db[kind].map(item=>[kind,item.id,JSON.stringify(item)]))]
  };
}
export function cell(value){return {userEnteredValue:typeof value==='number'?{numberValue:value}:{stringValue:String(value??'')}}}
