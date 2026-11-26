import React, {useState} from 'react';
import {Plus, Wheat, Pencil, Trash2, ArrowRight} from 'lucide-react';
import {money, num, date, today, cropHarvests, pickingNumber} from './utils';

function totals(rows){return {kg:rows.reduce((sum,h)=>sum+h.kg,0),revenue:rows.reduce((sum,h)=>sum+h.kg*h.price,0)}}

export function HarvestCropCard({crop,harvests,onDetail,onAdd}){
  const rows=cropHarvests(harvests,crop.id);
  const total=totals(rows);
  return <article className="harvest-crop-card">
    <div className="harvest-card-heading"><span className="activity-icon harvest"><Wheat size={18}/></span><div><h4>{crop.name}</h4><p>{crop.location}</p></div><span className="count-badge">{rows.length} petikan</span></div>
    <div className="harvest-card-totals"><span>Total hasil<strong>{num(total.kg)} kg</strong></span><span>Pendapatan<strong>{money(total.revenue)}</strong></span></div>
    <p className="harvest-last">{rows.length?`Petikan terakhir: ${date(rows[rows.length-1].date)}`:'Belum ada panen. Mulai catat petikan pertama.'}</p>
    <div className="harvest-card-actions"><button className="text-link" onClick={onDetail}>Riwayat panen <ArrowRight size={13}/></button><button className="secondary" onClick={onAdd}><Plus size={14}/>{rows.length?'Panen berikutnya':'Catat panen'}</button></div>
  </article>
}

export function HarvestHistory({crop,harvests,expenses,onAdd,onEdit,onDelete}){
  const rows=cropHarvests(harvests,crop.id);
  const total=totals(rows);
  const cost=crop.seedCost+expenses.filter(e=>e.cropId===crop.id).reduce((sum,e)=>sum+e.amount,0);
  return <section className="harvest-history" aria-label="Riwayat panen tanaman">
    <div className="section-heading"><div><h3><Wheat size={17}/>Riwayat panen <span className="count-badge">{rows.length} petikan</span></h3><p>Satu tanaman bisa dipanen berkali-kali, tanpa mencatat modal bibit ulang.</p></div></div>
    <div className="harvest-history-totals">
      <div><span>Total hasil panen</span><strong>{num(total.kg)} kg</strong></div>
      <div><span>Total pendapatan</span><strong>{money(total.revenue)}</strong></div>
      <div><span>Keuntungan berjalan</span><strong className={total.revenue-cost>=0?'positive':'negative'}>{money(total.revenue-cost)}</strong></div>
    </div>
    <p className="form-hint">Keuntungan berjalan = seluruh pendapatan panen − modal bibit satu kali − semua biaya perawatan dan jasa ({money(cost)} total biaya).</p>
    <button type="button" className="primary harvest-next" onClick={onAdd}><Plus size={16}/>{rows.length?'Catat panen berikutnya':'Catat panen pertama'}</button>
    <div className="picking-list">{rows.length?rows.map((h,i)=><article key={h.id} className="picking-entry" aria-label={`Petikan ke-${i+1}`}>
      <div className="picking-heading"><div><b>Petikan ke-{i+1}</b><span>{date(h.date)}</span></div><div className="row-actions"><button type="button" aria-label={`Edit petikan ke-${i+1}`} onClick={()=>onEdit(h)}><Pencil size={14}/></button><button type="button" aria-label={`Hapus petikan ke-${i+1}`} onClick={()=>onDelete(h)}><Trash2 size={14}/></button></div></div>
      <div className="picking-values"><span>Hasil<strong>{num(h.kg)} kg</strong></span><span>Harga / kg<strong>{money(h.price)}</strong></span><span>Penjualan<strong className="positive">{money(h.kg*h.price)}</strong></span></div>
      {h.note&&<p className="picking-note">{h.note}</p>}
    </article>):<div className="harvest-empty"><Wheat size={24}/><p>Belum ada petikan. Catat panen pertama untuk tanaman ini.</p></div>}</div>
    <p className="form-hint harvest-status-note">Status saat ini: <b>{crop.status}</b>. Pencatatan panen tidak mengubah status tanaman. Pilih “Selesai panen” lewat Edit tanaman hanya setelah masa tanam berakhir.</p>
  </section>
}

export function HarvestFields({crops,harvests,item,cropId}){
  const [selected,setSelected]=useState(item?.cropId||cropId||crops[0]?.id||'');
  const rows=cropHarvests(harvests,selected);
  const total=totals(rows);
  return <>
    <label>Tanaman<select name="cropId" value={selected} onChange={e=>setSelected(e.target.value)} required>{crops.map(c=><option value={c.id} key={c.id}>{c.name} — {c.location}</option>)}</select></label>
    <div className="info-box picking-context"><b>{item?`Edit petikan ke-${pickingNumber(harvests,{...item,cropId:selected})||'baru'}`:rows.length?'Catat petikan berikutnya':'Catat petikan pertama'}</b><p>{rows.length?`Sudah tercatat ${rows.length} petikan · ${num(total.kg)} kg · ${money(total.revenue)}`:'Belum ada panen tercatat untuk tanaman ini.'}</p><p>Gunakan tanaman yang sama untuk setiap petikan. Tanggal, berat, dan harga jual boleh berbeda; nomor petikan mengikuti urutan tanggal.</p></div>
    <label>Tanggal panen / penjualan<input name="date" type="date" defaultValue={item?.date||today} required/></label>
    <div className="form-row"><label>Berat hasil panen (kg)<input name="kg" type="number" min="0.01" step="0.01" defaultValue={item?.kg??''} required/></label><label>Harga jual per kg (Rp)<input name="price" type="number" min="1" defaultValue={item?.price??''} required/></label></div>
    <p className="form-hint">Pendapatan = berat × harga jual per kg. Modal bibit tidak ditambahkan lagi dan status tanaman tidak berubah saat catatan disimpan.</p>
  </>
}
