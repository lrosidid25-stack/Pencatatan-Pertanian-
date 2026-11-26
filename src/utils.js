export const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n||0);
export const num=n=>new Intl.NumberFormat('id-ID').format(n||0);
export const date=d=>new Date(d+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
export const today=new Date().toISOString().slice(0,10);
export const cropHarvests=(harvests,cropId)=>harvests.filter(h=>h.cropId===cropId).sort((a,b)=>a.date.localeCompare(b.date));
export const pickingNumber=(harvests,h)=>cropHarvests(harvests,h.cropId).findIndex(row=>row.id===h.id)+1;
