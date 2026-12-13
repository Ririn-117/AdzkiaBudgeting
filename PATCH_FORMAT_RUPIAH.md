# Patch format input Rupiah

Baseline: patch Substitusi-Akun dan Identitas-Unit pada versi 3NF setelah Merge-Tim.

## Perubahan
Komponen `src/components/ui/RupiahInput.jsx` menampilkan titik setiap tiga digit saat pengguna mengetik, dengan nilai state mentah tanpa pemisah ribuan. Contoh tampilan `10.000.000`, nilai state `10000000`; payload dan perhitungan tetap memakai konversi numerik yang sudah ada. Input menerima paste angka biasa atau Rupiah berformat Indonesia (termasuk awalan Rp); paste ambigu seperti `1000.50` ditolak agar tidak salah nominal. Jika nilai memiliki pecahan, koma digunakan untuk desimal, dan input yang sebelumnya mewajibkan Rupiah bulat tetap melakukan validasi tersebut. Input kosong tetap kosong, bukan nol otomatis.

Cakupan input yang ditemukan pada source frontend aktif:
- `pages/unit/PengajuanCreate.jsx`: harga satuan RAB manual dan form lanjut draft.
- `pages/unit/Pencairan.jsx`: nominal pencairan pagu.
- `components/finance/SubstitutionRab.jsx`: harga satuan per item RAB substitusi.
- `components/finance/LpjActivity.jsx`: realisasi per item LPJ.
- `pages/admin/AdminPages.jsx`: total pagu, plafon kategori belanja, dan konfigurasi `require_2fa_high_value`.

Volume, jumlah barang, persentase alokasi, kode akun, OTP, NIP, nomor rekening, file Excel, dan input nonmoneter tetap seperti sebelumnya. Tidak ada perubahan backend, database, dependency, stylesheet, atau alur persetujuan. Folder backup source tidak diubah. Input total pagu yang sebelumnya memakai spinner dengan step satu juta kini merupakan input teks terformat; validasi penyimpanan total pagu dan distribusi tetap sama.

## Instalasi
Hentikan frontend; backend dan XAMPP boleh tetap berjalan. Dari root AdzkiaBudgeting-3nf:

```sh
unzip -o ~/Downloads/AdzkiaBudgeting-3NF-Patch-Format-Rupiah.zip -d .
node --test tests/rupiahInput.test.js
npm run dev
```

Refresh browser. Tidak perlu migrasi database atau npm install.

## Pengujian
- 13 pengujian format Rupiah dan cakupan binding lulus.
- 5 pengujian identitas sebelumnya lulus.
- 99 unit test backend yang tersedia lulus.
- Pemeriksaan sintaks JS/JSX lulus.
- Build Vite dan uji UI React penuh belum dilakukan karena dependency frontend tidak terpasang pada lingkungan pengerjaan. Uji di MacBook: ketik dan hapus digit di tengah nominal, paste `Rp 10.000.000`, cek RAB (5 x Rp65.000 = Rp325.000), cek nominal pencairan, realisasi LPJ, serta simpan dan buka ulang total pagu.
