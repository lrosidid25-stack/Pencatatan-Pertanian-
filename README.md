# TaniNote

Aplikasi web pencatatan pertanian berbahasa Indonesia. Dibangun menggunakan React, Vite, Recharts, dan Lucide; font disertakan secara lokal.

## Menjalankan

```sh
npm install
npm run dev
```

Buka port 5173. Server mendukung live preview pada host eksternal.

```sh
npm run build
npm run preview
```

## Fitur

- Dashboard tanaman aktif, biaya, pendapatan, dan keuntungan bersih.
- Tambah, edit, hapus, cari, dan filter tanaman. Catat jenis, lahan, luas (opsional), modal bibit, tanggal beli/tanam, perkiraan panen, dan status.
- Pembelian bibit dan penanaman memiliki bagian terpisah dalam satu tanaman/lingkungan tanam: tanggal beli, jumlah dibeli, modal, tanggal tanam, dan jumlah ditanam. Jumlah dibeli/ditanam adalah bilangan bulat (bibit/pohon), boleh berbeda dan boleh dikosongkan. Nilai kosong tetap kosong pada data lama; angka 0 dibedakan dari belum diisi.
- Tambah, edit, dan hapus biaya pupuk, obat, jasa/tenaga kerja, serta pengeluaran lain untuk masing-masing tanaman. Kategori Jasa menyediakan penanaman, penyemprotan, macul, ngasak, pemupukan, penyiangan, panen, dan nama jasa lainnya. Biaya jasa dihitung dalam pengeluaran/keuntungan dan ditampilkan sebagai komposisi biaya tersendiri. Kategori Tenaga kerja pada data lama tetap didukung. Jenis jasa ikut ekspor CSV.
- Tambah, edit, dan hapus hasil panen dalam kg dan harga jual per kg.
- Grafik pendapatan/pengeluaran bulanan dengan pilihan tahun, grafik tahunan, komposisi biaya, dan keuntungan per tanaman.
- Ekspor seluruh catatan sebagai CSV dengan pemisah titik koma untuk spreadsheet lokal Indonesia.
- Desain responsif dan panduan penggunaan.

## Perhitungan

- Pendapatan = jumlah kg panen × harga jual per kg.
- Pengeluaran = modal bibit + seluruh biaya perawatan.
- Keuntungan bersih = pendapatan − pengeluaran.
- Kartu ringkasan dan tabel keuntungan mencakup seluruh periode; filter tahun/periode hanya berlaku untuk grafik keuangan.
- Grafik biaya bibit mengikuti tanggal beli bibit; pengeluaran lain dan panen mengikuti tanggal masing-masing catatan.
- Panen dapat dicatat beberapa kali per tanaman; nomor petikan otomatis mengikuti urutan tanggal (pada tanggal sama mengikuti urutan pencatatan). Riwayat di detail tanaman menampilkan tanggal, berat, harga per kg, penjualan, dan edit/hapus setiap petikan. Ringkasan menampilkan jumlah petikan, total kg, pendapatan, dan keuntungan berjalan. Modal bibit dihitung sekali per tanaman; status tanaman dikelola manual dan tidak otomatis selesai setelah panen. Tombol panen berikutnya memilih tanaman yang sama secara otomatis. Nomor petikan ikut ekspor CSV.
- Tanaman dengan catatan pengeluaran/panen terkait tidak dapat dihapus sebelum catatan terkait dihapus.

## Penyimpanan dan batasan

Data disimpan dalam `localStorage` browser (`taninote-v1`) dan bertahan setelah pemuatan ulang. Belum ada backend, autentikasi, atau sinkronisasi antarperangkat. Tidak ada koneksi ke layanan eksternal yang diperlukan untuk penggunaan normal. Data browser yang dihapus akan menghapus catatan; ekspor secara berkala untuk menyimpan salinan. CSV adalah ekspor, belum tersedia fitur impor.

Data contoh diisi pada kunjungan pertama. Gunakan **Pengaturan → Hapus seluruh data** untuk mulai mencatat kebun sendiri. Penghapusan ini mencakup semua catatan, bukan hanya data contoh.

## Pengujian

Jalankan server pengembangan, lalu pada terminal lain:

```sh
npm test
```

Smoke test menggunakan Playwright dan paket Chromium untuk Linux. Menguji dashboard, tambah/edit tanaman, penyimpanan setelah reload, tambah biaya dan panen, perhitungan keuntungan, pergantian grafik, ekspor CSV, modal detail/Escape, navigasi seluler tanpa overflow horizontal, serta tanggal/jumlah pembelian dan penanaman yang independen (termasuk 0, kosong, penyimpanan setelah reload, edit, dan ekspor CSV). Pengujian juga mencakup tiga petikan pada satu tanaman, tanggal mundur, edit/hapus petikan, pemilihan tanaman otomatis, perhitungan modal satu kali, persistensi, dan ekspor nomor petikan. Screenshot pengujian ada di `test-results/` (tidak dilacak Git).
