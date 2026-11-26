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

### Google Sheets pribadi (memerlukan aktivasi OAuth)

Backend Vercel ada di `api/google.js` / `server/google.js`. Frontend menggunakan URL relatif `/api/google?action=...`; Vite menyajikan handler yang sama untuk pengembangan. Google Sheets menjadi penyimpanan utama **setelah** enam environment variable server lengkap dan pengguna memberi izin lewat Google. Konektor percakapan Arena bukan kredensial website. Tidak ada integrasi Calendar.

Panduan pengguna/administrator: **[public/google-sheets-setup.html](public/google-sheets-setup.html)** (tersedia pada `/google-sheets-setup.html`). Salin `.env.example` menjadi `.env.local` untuk pengembangan. Jangan commit file rahasia dan jangan gunakan awalan `VITE_`.

- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: OAuth Web application, Sheets API aktif, scope openid/email/spreadsheets.
- `GOOGLE_REDIRECT_URI`: URL HTTPS tetap, misalnya `https://taninote-kappa.vercel.app/api/google?action=callback`. Tambahkan URI persis di Google Cloud Console. Cookie Secure memerlukan HTTPS, termasuk untuk pengujian autentikasi lokal melalui HTTPS proxy.
- `TANINOTE_SESSION_SECRET`: acak minimal 32 karakter; misalnya hasil `openssl rand -base64 48`.
- `TANINOTE_OWNER_EMAIL`: satu alamat pemilik yang diverifikasi melalui Google userinfo; akun lain ditolak.
- `GOOGLE_SPREADSHEET_ID`: workbook milik pemilik dengan tab **Tanaman, Pengeluaran, Panen, Ringkasan, _TaniNote**. Untuk workbook baru kosong, isi `_TaniNote!A1:B1` dengan `TaniNote schema` dan `1`. Gunakan workbook khusus karena isi tab ini dikelola TaniNote. Tidak perlu membuat named range sendiri.

OAuth authorization-code memakai state + PKCE, refresh token hanya dalam cookie AES-GCM Secure/HttpOnly/SameSite=Lax (7 hari), tidak pernah dikirim sebagai JSON ke frontend. PUT/logout memeriksa Origin terhadap origin redirect tetap. Semua akses data membutuhkan sesi pemilik; endpoint tidak menerima ID spreadsheet dari browser. Logout menghapus cookie; pencabutan izin penuh dilakukan di akun Google. Jangan pakai perangkat bersama untuk data lokal/draf. Jangan membagikan workbook secara publik.

Data lengkap/canonical berada di `_TaniNote` (JSON per catatan, versi, waktu simpan); empat tab lainnya adalah tampilan terstruktur, termasuk nomor petikan dan keuntungan berjalan. **Edit dari aplikasi**, bukan dari tab spreadsheet; perubahan manual tab tampilan tidak dibaca kembali dan akan ditimpa. Sel string ditulis sebagai string literal, bukan formula. Kelima tab ditulis dengan satu atomic batch. Named range unik `TaniNoteRevision` diganti dalam batch untuk menolak penulisan dengan versi lama, termasuk first-write bersamaan. Jangan mengubah named range atau tab canonical. Maksimal 2.000 catatan per jenis dan request 2 MB. Data tidak dipolling real-time; gunakan muat ulang untuk melihat perubahan perangkat lain. Jika konflik, unduh draf dan muat ulang Sheets, lalu terapkan ulang perubahan secara manual.

Migrasi catatan browser memerlukan tinjauan/konfirmasi eksplisit; tidak pernah otomatis mengunggah data contoh. Pilihan kebun kosong tidak menghapus catatan browser lama. Migrasi eksplisit menggabungkan ID (browser menang untuk ID sama) dan ditandai satu kali di browser setelah berhasil. Tidak ada akses ke localStorage pengguna dari sandbox. Saat gagal simpan, UI tidak mengklaim berhasil; draf `taninote-cloud-draft` bisa diunduh/dicoba ulang, dan tidak diunggah otomatis sesudah reload. Jika versi draf berbeda dari Sheets, perlu penyelesaian manual. Cadangan JSON dapat diunduh untuk penyelamatan; impor JSON umum belum tersedia.

**Sebelum aktivasi:** aplikasi tetap memakai `localStorage` browser (`taninote-v1`) dan menampilkan peringatan Sheets belum aktif. Data browser tidak tersimpan di server; data contoh diisi pada kunjungan pertama. Hapus data contoh melalui Pengaturan untuk memulai kebun sendiri, atau pilih kebun kosong saat mengaktifkan Sheets. Mode lokal belum memiliki autentikasi; data hanya tersedia pada browser perangkat tersebut. Setelah konfigurasi aktif, aplikasi menampilkan gerbang masuk pemilik sebelum membuka catatan Sheets. Jika konfigurasi/status gagal diperiksa, aplikasi tidak diam-diam beralih ke mode lokal.

### Status verifikasi

Tes API/UI Google menggunakan mock, bukan akun/secret sungguhan. Login OAuth dan round-trip Sheets dari produksi **belum terverifikasi sampai administrator melengkapi konfigurasi dan pemilik masuk**. Lakukan uji tambah catatan nyata → periksa workbook → reload → perangkat kedua setelah aktivasi. Mode Testing Google dapat meminta otorisasi ulang setelah tujuh hari; lihat panduan consent.

## Pengujian

Jalankan server pengembangan, lalu pada terminal lain:

```sh
npm test
```

Smoke test menggunakan Playwright dan paket Chromium untuk Linux. Menguji dashboard, tambah/edit tanaman, penyimpanan setelah reload, tambah biaya dan panen, perhitungan keuntungan, pergantian grafik, ekspor CSV, modal detail/Escape, navigasi seluler tanpa overflow horizontal, serta tanggal/jumlah pembelian dan penanaman yang independen (termasuk 0, kosong, penyimpanan setelah reload, edit, dan ekspor CSV). Pengujian juga mencakup tiga petikan pada satu tanaman, tanggal mundur, edit/hapus petikan, pemilihan tanaman otomatis, perhitungan modal satu kali, persistensi, dan ekspor nomor petikan. Screenshot pengujian ada di `test-results/` (tidak dilacak Git).

Tes `tests/sheets.mjs` mencakup validasi, enkripsi sesi, penolakan akun lain, state/PKCE, Origin, round-trip data, literal formula, batch lima tab, dan stale revision. Smoke test juga memeriksa gerbang masuk, migrasi eksplisit satu kali, gagal simpan/draf/retry, tidak mengunggah ulang saat reload, serta tampilan cloud seluler dengan API Google mock.
