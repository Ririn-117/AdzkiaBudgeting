# Patch penerimaan pengajuan BKPU dan WR II

Basis: AdzkiaBudgeting-main (6).zip, commit asal 47ed500. Patch lokal ini belum di-commit atau di-deploy. Tidak ada perubahan DDL/skema 3NF. Terapkan frontend dan backend bersamaan karena kontrak API keputusan berubah.

## Cakupan
- Pengajuan Unit, telaah BKPU, keputusan WR II, revisi, penolakan dan pengajuan ulang.
- Data telaah, antrean, dashboard pengajuan, riwayat, notifikasi dan panduan SBM menggunakan data aktual API; informasi yang tidak tersedia ditampilkan sebagai kosong/belum tersedia.
- RAB, jadwal, periode, Renstra, dokumen yang sudah diunggah, rekening, pagu dan verifikator aktual ditampilkan dalam lembar telaah bersama.
- Checklist BKPU dikirim ke server dan dicatat dalam timeline; WR II melihat hasil pemeriksaan. Tidak ada klaim pencocokan otomatis SBM (belum ada relasi item–tarif). Telaah tarif merupakan pemeriksaan manual terhadap master SBM.
- Keputusan menunggu respons server, termasuk kolektif; kegagalan tidak dianggap sukses. Revisi/penolakan wajib memiliki alasan. Tidak ada catatan keputusan contoh, OTP/TTE simulasi, atau opsi persetujuan bertahap semu. Nomor SK dibentuk server, bukan tanda tangan elektronik atau SK resmi terverifikasi.
- Versi pengajuan dan tahap workflow diperiksa di dalam transaksi dengan locking. Pagu periode dan RAB divalidasi kembali; cegah keputusan stale/ganda. Perubahan RAB invalid memicu rollback. Perhitungan draft yang dibuka ulang diperbaiki.
- Usia antrean berdasarkan waktu aktual dalam hari kalender; belum ada aturan SLA hari kerja resmi. Tidak ada klaim kepatuhan SLA tanpa data.
- Dokumen hanya ditampilkan jika tersedia di database; fitur unggah pada form Unit dan penyimpanan versi RAB historis lengkap bukan bagian patch ini. Riwayat lama tidak dikarang; nominal keputusan baru dicatat pada timeline.
- Pencairan, LPJ, substitusi, profil, dan fitur role lain tidak diaudit atau dibersihkan secara menyeluruh dalam patch ini. Seed database dapat masih berisi data demo. A5 tidak diubah.

## Verifikasi yang dilakukan
- `npm run --prefix backend test:unit`: 125 lulus, 0 gagal (13 pengujian tambahan terkait penerimaan pengajuan).
- Parsing 226 file JS/JSX: 0 kesalahan sintaks.
- Belum menjalankan build Vite atau E2E MySQL. Lingkungan pengerjaan tidak dapat mengakses registry npm (DNS gagal) dan tidak tersedia database MySQL aktif. Unit test tidak menggantikan pengujian transaksi dan browser.

## Cara mencoba secara lokal
1. Ekstrak ke direktori baru. Cadangkan database dan source code yang sedang digunakan. Gunakan database uji terpisah; jangan menimpa database produksi/Railway. Salin konfigurasi lokal `.env` secara hati-hati dan sesuaikan `DB_NAME` untuk database uji. Baca README.md dan FINALISASI_3NF.md. Jangan impor DDL ke database transaksi yang sudah berisi data. Pastikan periode aktif mencakup tanggal uji dan Unit memiliki pagu.
2. Dari root: `npm ci`, `npm run build`. Dari backend: `npm ci`, `npm run test:unit`, `npm run dev`. Terminal frontend dari root: `npm run dev`.
3. Jalankan skenario berikut dan catat hasil aktual sebelum memasukkan patch ke branch utama.

| Skenario | Hasil yang diharapkan (belum E2E) |
|---|---|
| Unit membuat usulan dengan RAB unik, beberapa indikator Renstra | BKPU menampilkan data sama dengan Unit, tidak ada item contoh |
| Pengajuan tanpa dokumen | Tidak ditampilkan sebagai lengkap atau berkas palsu |
| BKPU mencoba meneruskan tanpa checklist | Ditolak frontend dan backend |
| BKPU meminta revisi dengan alasan | Unit dapat memperbaiki, mengirim ulang; BKPU melihat versi baru |
| Unit memasukkan RAB tidak valid saat revisi | Perubahan gagal; RAB lama tetap utuh |
| BKPU meneruskan | WR II menerima RAB, pagu, Renstra, timeline dan catatan BKPU yang sama |
| WR II meminta revisi | Kembali ke Unit, kirim ulang melewati BKPU kembali |
| WR II menolak tanpa alasan | Ditolak frontend dan backend |
| WR II menyetujui | Status dan nomor SK berasal dari server |
| Paksa API keputusan merespons 500 | Pesan gagal, tidak ada sukses palsu atau perpindahan halaman |
| Kolektif WR II, sebagian gagal | Jumlah sukses/gagal sesuai respons, data disegarkan |
| Dua tab memutuskan versi yang sama | Hanya keputusan pertama berhasil; tab kedua mendapat konflik |
| Pagu nol, alokasi periode lain, atau alokasi turun | Persetujuan positif tidak boleh melewati batas pagu periode tersebut |
| Role tidak berwenang memanggil endpoint keputusan | Akses ditolak |
| Muat ulang dan lihat riwayat/notifikasi | Status dan hasil keputusan tetap sesuai database |
| Buka modul pencairan/LPJ/substitusi | Uji regresi agar fitur sebelumnya tetap bekerja |

Catatan: integrasi API atau skrip pengujian lama harus mengirim `review_version` dari detail/daftar, `checklist` untuk persetujuan BKPU, dan alasan untuk revisi/penolakan. Jangan mengubah hasil A5 lama menjadi lulus tanpa uji ulang.

## Daftar perubahan file

Diubah:
- `backend/package.json`
- `backend/src/database/normalizedQueries.js`
- `backend/src/routes/submissions.routes.js`
- `backend/src/utils/submissionIndicators.js`
- `src/components/bkpu/shared.jsx`
- `src/context/BkpuContext.jsx`
- `src/context/Wr2Context.jsx`
- `src/pages/bkpu/BkpuDashboard.jsx`
- `src/pages/bkpu/BkpuNotifikasi.jsx`
- `src/pages/bkpu/MatriksSla.jsx`
- `src/pages/bkpu/PanduanSbm.jsx`
- `src/pages/bkpu/Riwayat.jsx`
- `src/pages/bkpu/SemuaPengajuan.jsx`
- `src/pages/bkpu/TelaahPengajuan.jsx`
- `src/pages/bkpu/Verifikasi.jsx`
- `src/pages/unit/PengajuanCreate.jsx`
- `src/pages/wr2/Wr2Dashboard.jsx`
- `src/pages/wr2/Wr2Keputusan.jsx`
- `src/pages/wr2/Wr2Menunggu.jsx`
- `src/pages/wr2/Wr2Notifikasi.jsx`
- `src/pages/wr2/Wr2Riwayat.jsx`
- `src/pages/wr2/Wr2Semua.jsx`
- `src/services/unitService.js`

Ditambahkan:
- `HASIL_UNIT_TEST_PATCH_BKPU_WR2.txt`
- `PATCH_BKPU_WR2_PENERIMAAN.md`
- `backend/src/utils/submissionReview.js`
- `backend/tests/submissionReview.test.js`
- `src/components/finance/SubmissionReviewDetails.jsx`
- `src/components/finance/SubmissionReviewPage.jsx`
- `src/utils/reviewSubmission.js`
