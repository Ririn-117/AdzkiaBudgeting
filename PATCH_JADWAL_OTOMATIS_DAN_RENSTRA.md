# Patch jadwal otomatis dan indikator Renstra — 13 Desember 2026

Basis: ZIP `AdzkiaBudgeting-main (4).zip`. Tidak ada file proyek lama yang dihapus.

## Aturan yang diterapkan

1. Unit dapat mengirim permohonan pencairan pagu Termin 1 dan Termin Tunggal yang telah disetujui pada tanggal 1–3 (inklusif, hari kalender WIB) bulan **tanggal mulai kegiatan**. Jika periode dimulai/berakhir di tengah bulan, jendela dibatasi oleh periode aktif. Jadwal yang tidak valid atau berada di luar periode ditolak. Persetujuan BKPU/Yayasan/Bendahara tidak dibatasi tanggal 1–3, tetapi validasi periode yang sudah ada tetap berlaku.
2. **Revisi kebijakan:** Termin 2 dapat dikirim selama periode aktif setelah syarat finansial (Termin 1 cair dan LPJ sementara beserta bukti sudah dikirim) terpenuhi. Batas akhir adalah tanggal yang lebih dahulu antara satu bulan kalender setelah `submissions.end_date` dan `budget_periods.end_date`, inklusif. Tanggal akhir kegiatan saat ini adalah tanggal yang tercatat pada pengajuan; sistem belum menyimpan tanggal selesai aktual terpisah. Bila bulan tujuan lebih pendek, gunakan hari terakhir bulan itu. Substitusi langsung diajukan pencairannya tanpa pengajuan kegiatan terpisah, kapan saja dalam periode aktif selama saldo/RAB dan syarat yang ada terpenuhi. Pengiriman ulang revisi mengikuti jendela jenis pencairan yang bersangkutan. Termin 1/Tunggal tidak mendapat dispensasi otomatis apabila melewati tanggal 3.
3. LPJ sementara/final, simpan draf dan pengiriman ulang ditolak setelah `budget_periods.end_date` dari periode kegiatan asal. Tanggal akhir inklusif sampai 23:59:59 WIB. BKPU masih dapat menelaah LPJ yang sudah terkirim; aturan verifikasi/SILPA lama dipertahankan. LPJ final tetap boleh dikirim lebih awal jika kegiatan selesai dan memenuhi validasi yang sudah ada.
4. Admin hanya mengatur periode anggaran dan jadwal pengajuan RKAT seperti sebelumnya. Kolom jadwal pencairan lama disimpan kosong untuk kompatibilitas; `lpj_deadline` diselaraskan dengan `end_date`. Input lama dari API diabaikan.

## Indikator Renstra

Sumber: sheet `TARGET`, baris 2–140 dari `Capaian Target Renstra 2026-2027 SI (1).xlsx`. Ada 139 baris bernomor, nomor 74 muncul dua kali dengan nama/leading sektor/target dan hierarki yang sama; diimpor sekali. Total 138 indikator unik, nomor 1–138. Kode sumber diberi namespace `R2627SI-001` s.d. `R2627SI-138` agar tidak menimpa kode master lama.

Master strategis yang ada digunakan kembali. Sasaran strategis Excel dipetakan ke master_goals, strategi ke master_strategies, program ke master_programs. Karena struktur lama mengharuskan master_targets, dibuat satu kelompok `Target 2026/2027 SI` per program; target individual ada pada master_indicators. Leading sektor dimuat dalam deskripsi. Nilai persen dibaca berdasarkan format Excel dan dikonversi ke satuan persen (0,55 menjadi 55% bila format persen); nilai kosong tetap NULL, angka 0 tetap 0, target teks `4 tahun` dan `6 bulan` dipertahankan di deskripsi. JSON sumber mempertahankan nilai mentah, metadata dan hierarki. Target Excel khusus SI tidak dianggap sebagai target seluruh unit universitas.

Form Pengajuan Unit menyediakan pencarian kode/nama/leading sektor/program, checkbox banyak pilihan, jumlah terpilih, penghapusan pilihan, pemuatan kembali saat edit/draft/revisi, dan ringkasan pada detail. Program Kinerja tetap opsional; pilih Semua program untuk mengaitkan indikator lintas program. Indikator tetap opsional agar draft/import Excel lama tidak terblokir. Format Excel impor pengajuan tidak diubah; draft hasil impor dapat dilengkapi indikator dari form. Belum ada fitur pengukuran realisasi indikator atau laporan Renstra baru.

## Database

- `submission_indicators(submission_id, indicator_id)`: PK gabungan, FK ke `submissions` dan `master_indicators`; penghapusan pengajuan menghapus relasi, indikator yang dipakai tidak dapat dihapus.
- `renstra_import_versions`: penanda impor sekali agar restart tidak menambah duplikat atau menimpa perubahan master.
- Saat startup normal, DDL additive dibuat; pilihan `submissions.indicator_id` lama dipindahkan ke junction lalu kolom lama dikosongkan. Kolom fisik lama dipertahankan untuk kompatibilitas. Master dan transaksi lain tidak dihapus. Tiga salinan DDL disamakan. Skema fisik sekarang 39 tabel, 15 view. Migrasi database lama ke 3NF tidak mengisi master sebelum migrasi data selesai; startup berikutnya menjalankan impor.

## Menjalankan dan menguji

1. Backup database MySQL, folder upload, dan `.env` aktual. Hentikan backend. Gunakan salinan database untuk uji pertama.
2. Salin file patch ke proyek yang sama; pertahankan `.git`, `.env` dan `backend/uploads` milik lokal. Jangan hapus database, jalankan `seed --force`, atau impor DDL secara manual. Jika versi database masih lama, ikuti panduan `FINALISASI_3NF.md` terlebih dahulu.
3. Root: `npm ci` jika dependensi belum ada; `npm run dev`. Terminal backend: `cd backend`, `npm ci` jika belum ada, `npm run dev`. Saat startup master otomatis terisi.
4. Login Admin > Master Strategis: cek indikator kode R2627SI, cari 074 dan pastikan satu entri. Admin > Periode Anggaran: batas LPJ mengikuti akhir periode, jadwal pencairan hanya informasi otomatis.
5. Login Unit > Pengajuan Baru: cari indikator, centang beberapa dari program yang berbeda, simpan draf, buka lagi, cek pilihan; kirim jika jadwal pengajuan/pagu/RAB valid. Detail pengajuan menampilkan indikator. Uji juga API dengan ID invalid/nonaktif.
6. Pada DB pengujian dan tanggal yang sesuai, cek Termin 1/Tunggal tanggal 1, 2, 3 diterima apabila persyaratan lain terpenuhi; tanggal 4 ditolak. Cek Termin 2 setelah tanggal 3 dengan syarat LPJ sementara terpenuhi, tanggal akhir inklusif, hari berikutnya ditolak, serta batas akhir periode. Cek substitusi pada tanggal 4 atau lebih, dengan saldo cukup. Cek batas LPJ hari terakhir periode dan hari berikutnya. Jangan mengubah waktu server produksi untuk pengujian.

## Verifikasi paket

- `cd backend && npm run test:unit`: 110 lulus, 0 gagal (11 pengujian khusus jadwal dan Renstra).
- Revisi termin: pemeriksaan sintaks empat file backend dan satu service frontend, parsing JSX tiga halaman yang diubah: lulus.
- Build Vite tidak dapat dijalankan karena Vite/dependensi frontend belum terpasang di lingkungan pemeriksaan. Uji integrasi MySQL dan browser belum dilakukan; wajib uji di salinan database sebelum push ke main/produksi. `npm run test:finance` memerlukan MySQL dan menguji alur dengan tanggal simulasi hari ke-2.
