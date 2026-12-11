# Adzkia E-Budgeting — Pengajuan, LPJ dan Dana Substitusi

Basis: ZIP AdzkiaBudgeting-main, commit `6ac05f41499e4d016adc650cd9e9e9cb30ca1511`.

## Instalasi tanpa reset database

1. Buat branch baru pada repository lokal (`git switch -c fitur/lpj-substitusi`). Pastikan perubahan lokal yang lain telah disimpan. ZIP patch berisi hanya file baru/berubah dengan path relatif terhadap root repository, bukan node_modules, database dump atau `.env`.
2. Ekstrak ZIP patch di **root** repository, timpa file yang namanya sama (contoh: `unzip -o ~/Downloads/AdzkiaBudgeting_revisi_aman.zip -d .`). Periksa `git status` dan `git diff`.
3. Cadangkan MySQL sebelum menjalankan backend, misalnya `mysqldump -u root -p adzkia_ebudgeting > ../adzkia_backup.sql` (sesuaikan database/host/user dengan `backend/.env`). Jangan import ulang dump bawaan ke database produksi.
4. Jalankan `npm ci` di root dan `npm ci` di `backend/` jika dependencies belum terpasang. Gunakan versi Node yang kompatibel dengan Vite proyek (misalnya Node 22.16+; cek persyaratan paket bila ada pesan engine).
5. Jalankan backend: `cd backend && npm run dev`. Startup `seedIfEmpty()` memanggil `initSchema()`, yang otomatis menjalankan migrasi aditif `backend/src/database/substitutionMigration.js`. Jangan menjalankan `npm run seed -- --force` pada data yang ingin dipertahankan. Jika kredensial MySQL hanya memiliki izin DML, administrator DB perlu memberi izin CREATE/ALTER yang diperlukan untuk migrasi.
6. Terminal baru pada root: `npm run dev`. Uji dengan akun Unit/Prodi, BKPU dan Bendahara sesuai akun lokal. Gunakan `npm run build` sebelum deploy.
7. **Data seed aslinya memakai periode 2025 yang sudah lewat.** Pada Administrator > Periode Anggaran buat/aktifkan periode yang mencakup hari berjalan (termasuk alokasi unit). Gunakan RAB baru untuk menguji, jangan memindahkan kegiatan historis ke periode baru semata untuk menghidupkan kembali saldo lama.
8. Setelah pengujian lokal selesai: `git add .`, `git commit -m "Implement LPJ per item and substitution fund workflow"`, `git push -u origin fitur/lpj-substitusi`. Tidak ada push otomatis yang dilakukan.

## Implementasi

- Unit: pengajuan menjadi dua bagian; dokumen pendukung tidak diwajibkan. Kategori aktivitas Akademik, Non Akademik, Internal; filter dan import Excel menggunakan kategori yang sama.
- BKPU: kolom Dokumen TOR dan bagian kelengkapan berkas pengajuan dihapus. Telaah RAB membaca item database; checklist telaah bukan checklist lampiran.
- LPJ: daftar aktivitas muncul setelah setidaknya satu transaksi benar-benar cair. Label selesai didasarkan pada tanggal selesai kegiatan, bukan bukti kegiatan berlangsung. Final harus sudah melewati/mencapai tanggal selesai dan tanpa pencairan tertunda. Satu LPJ aktif per kegiatan; realisasi per item kumulatif, nilai rupiah bulat nonnegatif. Realisasi tiap item boleh melampaui anggaran item, tetapi total tidak boleh melampaui dana aktual cair. Multi-file foto JPG/PNG/WebP atau PDF, maksimal 20 file per permintaan dan 10 MB per file. Sisa LPJ sementara belum menjadi saldo.
- Termin 2: bisa diminta setelah laporan realisasi dan bukti Termin 1 dikirim (bukan progres 80%). Nominal Termin 2 melunasi sisa RAB. Setelah pencairan berikutnya, laporan yang sama kembali menjadi draft untuk realisasi kumulatif dan bukti tahap baru. LPJ final menutup kegiatan untuk pencairan berikutnya. Pilih Termin Tunggal untuk pencairan penuh sekaligus.
- Substitusi: sisa dana aktual cair dikurangi realisasi yang disahkan BKPU. Kredit per LPJ final hanya sekali, dengan referensi unit, periode dan kegiatan asal. Reservasi saat permintaan dibuat; saldo tersedia = kredit - transaksi cair - permintaan menunggu BKPU/ACC Bendahara. Penolakan melepaskan reservasi. Saldo periode berakhir tidak dapat digunakan untuk permintaan atau pencairan baru. Riwayat tetap ada.
- Pencairan substitusi: Unit memilih sumber Substitusi (otomatis dari tombol Cairkan Substitusi), isi keperluan baru, alasan, tanggal, item dan nominal. BKPU menyetujui/menolak; Bendahara memproses transaksi yang disetujui. Kegiatan substitusi memiliki LPJ sendiri dan sisanya dapat kembali ke saldo periode asal setelah pengesahan final. Transaksi pagu langsung ke Bendahara.
- Bendahara: sumber anggaran ditampilkan pada dashboard/ACC/rekap dan ekspor. Tidak ada perubahan file halaman Rektor/Yayasan; ringkasan backend yang mengukur pagu tidak menghitung ulang pengeluaran substitusi sebagai pagu baru.

## Koreksi regresi dari revisi pertama

- Validasi pembuatan Unit/Prodi kembali sama dengan baseline. Semua endpoint periode anggaran dan perhitungan alokasi asli identik.
- Form periode saja: mengganti `toast.success/error` yang tidak tersedia menjadi `toast.push`, menampilkan error API dan mencegah submit berulang. Jika periode pernah tersimpan walau form gagal menutup, refresh daftar dan jangan membuat kode duplikat.
- Semua file halaman Rektor, WR II dan Yayasan identik dengan baseline. Query ringkasan/list backend bersama diberi filter sumber dana agar record substitusi tidak masuk antrean/pagu lama. Ini bukan perubahan rumus pagu atau halaman role tersebut.
- Hak akses dan notifikasi pencairan pagu lama dipertahankan, termasuk notifikasi Yayasan. Hanya aturan LPJ Termin 2 dan perlindungan kepemilikan data yang disesuaikan.
- Isolasi READ COMMITTED hanya dipakai transaksi fitur keuangan baru, bukan transaksi global.
- Perubahan ini dapat ditimpa langsung pada ZIP asli atau revisi pertama. Jika ada modifikasi lokal sendiri, tinjau diff sebelum menimpa. Backup DB tetap wajib: migrasi tidak mengembalikan klasifikasi lama atau data yang telah berubah akibat revisi terdahulu.

## Database dan kompatibilitas

Migrasi otomatis menambahkan kolom `funding_source` di submissions/disbursements, metadata persetujuan BKPU, flag final/itemized dan batas bukti pada lpjs, tabel `lpj_item_realizations` serta `substitution_credits`. Kategori historis Akademik & Kurikulum menjadi Akademik, kategori selain tiga kategori baru menjadi Non Akademik. Kode akun belanja lama tetap ada sehingga beberapa akun dapat memiliki klasifikasi yang sama; Internal ditambahkan bila belum ada. Tidak ada penghapusan lampiran lama. Dump SQL asli tidak ditimpa; setelah import database baru dari dump, startup backend tetap menjalankan migrasi.

Kebutuhan substitusi disimpan sebagai record kegiatan internal dengan `funding_source='substitusi'`, agar dapat menggunakan tabel item, pencairan dan LPJ yang sama. Record ini disaring dari daftar RAB pagu. Operasi substitusi dan LPJ baru dilakukan dalam transaksi MySQL dengan lock per unit, sehingga permintaan substitusi pada unit sama diserialisasi. Transaksi lama tidak diubah isolasinya. API unit membatasi kepemilikan data pada unit pengguna.

LPJ historis yang telah disahkan sebelum migrasi tidak diberi kredit ulang otomatis: data lama mungkin merupakan dana yang sudah disetor, memiliki transaksi yang tidak konsisten, atau belum punya realisasi item. Lakukan rekonsiliasi bersama BKPU jika diperlukan. LPJ lama yang belum sah dapat direvisi dan diisi per item menggunakan bukti baru. Jika suatu kegiatan memiliki beberapa LPJ historis, sistem memilih LPJ sah jika ada atau LPJ terbaru; record lama tidak dihapus. Kegiatan tanpa rincian RAB atau tanggal selesai harus dikoreksi melalui proses pengelolaan data yang sah sebelum LPJ final.

Endpoint LPJ lama (POST/PUT/documents/submit/verify) tidak lagi menerima perubahan; gunakan API `/api/finance/activities`. Endpoint GET lama tetap dipertahankan untuk pembacaan. Hak akses dan notifikasi pencairan pagu mengikuti repository asli, termasuk Yayasan, BKPU, WR II, Bendahara dan Administrator pada endpoint proses. Substitusi harus oleh BKPU lalu Bendahara. Bukti menggunakan penyimpanan upload lokal bawaan; kebijakan backup dan kontrol akses untuk direktori upload perlu disesuaikan di deployment produksi.

## API baru

| Method | Path | Peran |
|---|---|---|
| GET | `/api/finance/activities` | Unit, BKPU |
| GET | `/api/finance/activities/:id` | Unit pemilik, BKPU |
| POST | `/api/finance/activities/:id/lpj` | Unit pemilik, multipart `realizations` JSON, `final`, `files` |
| POST | `/api/finance/activities/:id/verify` | BKPU (`approve`/`revisi`) |
| GET | `/api/finance/substitusi` | Unit |
| POST | `/api/finance/substitusi` | Unit |
| GET | `/api/finance/substitusi/queue` | BKPU |
| POST | `/api/finance/substitusi/:id/decision` | BKPU (`approve`/`reject`) |

## Pengujian

Telah dijalankan: 13/13 unit test aturan bisnis, `node --check` backend, parser TypeScript JS/JSX dan resolusi import lokal pada 41 file kode baru/berubah (195 file JS/JSX diperiksa). Tidak ada error sintaks atau import relatif. npm ci gagal di lingkungan pengerjaan, sehingga build Vite, pengujian visual browser dan integrasi MySQL belum terverifikasi. Jangan langsung deploy production sebelum uji lokal.

```
cd backend
node --test tests/financeRules.test.js
node --test tests/financeWorkflow.test.js
```

Tes integrasi baru membuat database uji unik `adzkia_finance_test_*` (MySQL harus berjalan; kredensial harus punya izin CREATE DATABASE), menjalankan alur HTTP dari termin 1 sampai saldo substitusi dan LPJ substitusi, serta regresi tambah Unit/Prodi, tambah/edit periode, notifikasi dan hak akses pencairan pagu. Database uji bisa dihapus manual setelah selesai. Tes API lama dari repo memiliki ekspektasi kategori/LPJ/checklist lama; perlu diperbarui untuk kontrak baru sebelum digunakan sebagai regression suite. Tes integrasi baru disediakan tetapi belum dijalankan dalam sandbox. Gunakan prosedur manual berikut bila perlu.

1. Unit: buat pengajuan tanpa dokumen pendukung, kategori Akademik, RAB dua item Rp400.000 dan Rp600.000. Ikuti jalur persetujuan lama sampai disetujui.
2. Unit: ajukan Termin 1 Rp500.000, Bendahara ACC/cair. Coba Termin 2 sebelum LPJ sementara: ditolak.
3. Unit: LPJ sementara Rp400.000 dan bukti. Termin 2 Rp500.000 dapat diajukan. Setelah cair, LPJ yang sama bisa dilengkapi lagi.
4. LPJ final: realisasi item Rp450.000 dan Rp350.000, bukti baru, tanggal kegiatan selesai. Total Rp800.000, calon sisa Rp200.000. Sebelum BKPU sahkan, saldo belum naik. Setelah sah, saldo naik Rp200.000. Coba sahkan lagi: tidak boleh menggandakan saldo.
5. Unit: dari Substitusi klik Cairkan Substitusi; sumber otomatis. Ajukan kebutuhan Rp150.000. Saldo tersedia Rp50.000 karena Rp150.000 dicadangkan; permintaan lain Rp150.000 ditolak. Bendahara tidak dapat cairkan sebelum persetujuan BKPU.
6. BKPU: setujui. Bendahara: ACC dan cairkan. Sumber terlihat Substitusi. Saldo tersedia tetap Rp50.000.
7. LPJ kegiatan substitusi: realisasi Rp100.000. Setelah BKPU sahkan, Rp50.000 masuk kembali, saldo Rp100.000.
8. Uji penolakan BKPU/Bendahara, akses silang unit, nominal invalid, revisi LPJ, refresh halaman, periode berakhir, tampilan dan ekspor Excel/PDF. Pastikan setelah periode berakhir saldo tidak tersedia dan tidak terbawa ke periode baru.
