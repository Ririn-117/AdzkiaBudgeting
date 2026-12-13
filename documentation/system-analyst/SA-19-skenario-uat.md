# SA-19 — Skenario UAT dan Validasi Kebutuhan

**Project:** AdzkiaBudgeting — Sistem Informasi E-Budgeting Universitas Adzkia Padang
**Dokumen:** SA-19 (GitHub Issue #55)
**Tanggal Penyusunan:** 7 Desember 2026
**Penyusun:** System Analyst
**Status:** Final — **seluruh skenario berstatus NOT TESTED** (pengujian belum dijalankan; disiapkan untuk dieksekusi UAT)

---

## 1. Tujuan dan Keterangan Status

Dokumen ini menerjemahkan Acceptance Criteria (SA-18) menjadi skenario UAT yang dapat dieksekusi pada aplikasi aktual. Skenario dikelompokkan berdasarkan modul dan role, mencakup pengujian **positif** dan **negatif**.

**Legenda Status:**

| Status | Arti |
|---|---|
| `NOT TESTED` | Skenario disusun tetapi **belum dijalankan** — menunggu eksekusi UAT |
| `PASS` | Diuji dan hasil sesuai ekspektasi |
| `FAIL` | Diuji dan hasil tidak sesuai ekspektasi |
| `BLOCKED` | Tidak dapat diuji karena prasyarat/lingkungan tidak tersedia |

> **Penting:** Tidak ada satupun skenario yang diklaim telah diuji dalam penyusunan dokumen ini. Seluruh baris "Hasil Aktual" diisi `—` (belum diuji) dan status `NOT TESTED`. Kolom **Bukti Screenshot** disiapkan kosong untuk diisi pelaksana UAT.

## 2. Lingkungan & Data Uji yang Disarankan

| Item | Nilai |
|---|---|
| Frontend | `http://localhost:5173` (`npm run dev`) |
| Backend | `http://localhost:5000` (`cd backend && npm run dev`) |
| Database | MySQL `adzkia_ebudgeting` (auto-create + seed saat backend start) |
| Akun uji | `unit` / `bkpu` / `wr2` / `yayasan` / `rektor` / `admin` — password `password123` |
| Data uji rujukan | Seed: periode aktif `TA-2024-2-GENAP`; unit `prodi-pgmi` dst.; contoh pengajuan `PGMI-2025-001` s.d. `PGMI-2025-D02` pada berbagai status |

## 3. Skenario UAT per Modul

### 3.1 Modul Autentikasi & Profil (Role: semua)

| ID Uji | Tujuan | Prasyarat | Langkah Pengujian | Data Uji | Hasil Diharapkan | Hasil Aktual | Status | Bukti Screenshot |
|---|---|---|---|---|---|---|---|---|
| UAT-AUTH-01 | Login berhasil | Backend & DB jalan | 1. Buka `/login`. 2. Masuk sebagai `unit`/`password123`. 3. Amati redirect | Akun `unit` | Token tersimpan, redirect ke `/pilih-peran` atau dashboard unit | — | NOT TESTED | |
| UAT-AUTH-02 | Login gagal — password salah | — | 1. Login `unit` + password salah | — | Pesan error 401, tetap di halaman login | — | NOT TESTED | |
| UAT-AUTH-03 | Login gagal — akun pending | Ada user `pending` | 1. Register role non-unit. 2. Coba login sebelum aktivasi | Email baru `@adzkia.ac.id` | 403 "menunggu verifikasi Administrator" | — | NOT TESTED | |
| UAT-AUTH-04 | Registrasi unit langsung aktif | — | 1. `/register` isi nama/email `@adzkia.ac.id`/password/unit, role `unit_prodi` | Email uji baru | Akun `aktif`, bisa login langsung | — | NOT TESTED | |
| UAT-AUTH-05 | Registrasi role pimpinan → pending | — | Register dengan role `bkpu`/`wr2`/dll | Email uji baru | Status `pending`; admin mendapat notifikasi | — | NOT TESTED | |
| UAT-AUTH-06 | Pilih peran multi-role | User punya >1 role (set via admin) | 1. Login. 2. `/pilih-peran` pilih role lain | User multi-role | JWT berganti role; menu berubah | — | NOT TESTED | |
| UAT-AUTH-07 | Ganti password | Login | Ubah password via Profil; coba login password lama/baru | Password lama & baru | Lama ditolak, baru diterima | — | NOT TESTED | |
| UAT-AUTH-08 | Kelola sesi | Login | Buka sesi dari 2 browser; keluarkan salah satu | 2 sesi | Sesi dikeluarkan → 401 pada sesi itu | — | NOT TESTED | |

### 3.2 Modul Master Data (Role: administrator; read semua)

| ID Uji | Tujuan | Prasyarat | Langkah | Data Uji | Hasil Diharapkan | Hasil Aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| UAT-ADM-01 | CRUD unit | Login admin | Tambah unit baru (code unik); edit; hapus | Code `unit-uji-01` | 201/200/200; duplikat code → 409 | — | NOT TESTED | |
| UAT-ADM-02 | CRUD periode | Login admin | Tambah periode; ubah status `aktif` | Periode uji | Tersimpan; submit pengajuan memakai periode aktif terakhir | — | NOT TESTED | |
| UAT-ADM-03 | CRUD kategori & SBM | Login admin/bkpu | Tambah kategori & tarif SBM | Kategori uji | Tersimpan; role unit hanya read | — | NOT TESTED | |
| UAT-ADM-04 | Manajemen pengguna | Login admin | Tambah user + role ganda; edit roles; nonaktifkan; hapus | User uji | `user_roles` tersinkron; hapus diri sendiri → 400 | — | NOT TESTED | |
| UAT-ADM-05 | Matriks hak akses (uji penegakan) | Login admin | 1. Ubah matriks `unit_prodi` (mis. hapus semua centang). 2. Simpan. 3. Login unit, coba buat pengajuan | Perubahan matriks | **Ekspektasi bisnis:** akses mengikuti matriks. **Ekspektasi aktual (dugaan):** akses TIDAK berubah karena `role_permissions` tidak ditegakkan | — | NOT TESTED | |
| UAT-ADM-06 | Audit log | Login admin | Lakukan aksi (login, tambah user); buka Audit Log | — | Entri audit muncul dengan modul/aksi benar | — | NOT TESTED | |

### 3.3 Modul Pengajuan Anggaran (Role: unit_prodi, bkpu, wakil_rektor_2, yayasan, rektor, administrator)

| ID Uji | Tujuan | Prasyarat | Langkah | Data Uji | Hasil Diharapkan | Hasil Aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| UAT-PGJ-01 | Buat draft manual | Login unit | `/dashboard/unit/pengajuan/baru` isi kegiatan+PIC+item RAB, simpan draft | Item uji | Draft tersimpan, kode `...-Dnn`, status draft | — | NOT TESTED | |
| UAT-PGJ-02 | Submit langsung | Login unit | Buat pengajuan dengan submit=true | Item uji | Status verifikasi, masuk antrean BKPU, notif ke BKPU | — | NOT TESTED | |
| UAT-PGJ-03 | Validasi RAB kosong | Login unit | Submit tanpa item | — | 400 "RAB tidak boleh kosong" | — | NOT TESTED | |
| UAT-PGJ-04 | Validasi pagu | Login unit | Submit total > pagu unit | Nominal besar | 400 "melebihi pagu" | — | NOT TESTED | |
| UAT-PGJ-05 | Upload dokumen | Login unit | Upload PDF Proposal/KAK-TOR/Surat Permohonan | File PDF uji | 201; dokumen tercatat | — | NOT TESTED | |
| UAT-PGJ-06 | Edit draft & kunci | Login unit | Edit draft → OK; submit → coba edit | Draft uji | Draft bisa diedit; setelah submit PUT → 409 | — | NOT TESTED | |
| UAT-PGJ-07 | Hapus draft | Login unit | Hapus draft; coba hapus non-draft | Draft uji | Draft terhapus; non-draft → 400 | — | NOT TESTED | |
| UAT-PGJ-08 | Verifikasi BKPU — approve | Login bkpu | Buka antrean verifikasi → Telaah → approve | `PGMI-2025-003` (stage wr2_review) / pengajuan uji di bkpu_review | Stage → wr2_review; notif ke WR2 | — | NOT TESTED | |
| UAT-PGJ-09 | Verifikasi BKPU — revisi | Login bkpu | Verify decision=revisi + catatan | Pengajuan uji | Status revisi; unit menerima notif revisi | — | NOT TESTED | |
| UAT-PGJ-10 | Verifikasi BKPU — revisi tanpa catatan | Login bkpu | Verify revisi, note kosong | — | 400 "catatan revisi wajib" | — | NOT TESTED | |
| UAT-PGJ-11 | Verifikasi BKPU — reject | Login bkpu | Verify reject | Pengajuan uji | Status ditolak; locked | — | NOT TESTED | |
| UAT-PGJ-12 | Resubmit dari revisi | Login unit | Perbaiki & submit ulang pengajuan revisi | `PGMI-2025-004` | Kembali verifikasi/bkpu_review | — | NOT TESTED | |
| UAT-PGJ-13 | Approval WR2 | Login wr2 | Menunggu Persetujuan → setuju (SK) | Pengajuan uji stage wr2_review | Status disetujui, SK terbit, phase=cairkan | — | NOT TESTED | |
| UAT-PGJ-14 | Approval — revisi/tolak | Login wr2 | Keputusan revisi & tolak | Pengajuan uji | Status revisi/ditolak sesuai | — | NOT TESTED | |
| UAT-PGJ-15 | Akses role salah — endpoint verify/approve | Login unit/rektor | Coba panggil verify/approve via API | curl/Postman | unit → 403; **rektor → 200 (dugaan lolos — temuan)** | — | NOT TESTED | |
| UAT-PGJ-16 | Akses lintas unit — detail/edit | Login unit | Akses detail/edit kode pengajuan unit lain via API | Kode unit lain | **Dugaan:** detail terbaca & draft dapat diedit lintas unit (temuan) | — | NOT TESTED | |
| UAT-PGJ-17 | Stage tidak ditegakkan | Login bkpu/wr2 | Verify draft / approve sebelum BKPU via API | Draft uji | **Dugaan:** endpoint tetap memproses (temuan integritas) | — | NOT TESTED | |
| UAT-PGJ-18 | Yayasan pada alur anggaran | Login yayasan | Coba verify/approve pengajuan via API | Pengajuan uji | Endpoint mengizinkan yayasan approve (setara WR2) — konfirmasi apakah sesuai desain | — | NOT TESTED | |

### 3.4 Modul Import Excel/PDF (Role: unit_prodi, administrator)

| ID Uji | Tujuan | Prasyarat | Langkah | Data Uji | Hasil Diharapkan | Hasil Aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| UAT-IMP-01 | Unduh template | Login unit | `/pengajuan/import` → unduh template | — | File xlsx dengan 6 kolom | — | NOT TESTED | |
| UAT-IMP-02 | Parse file valid | Login unit | Upload xlsx sesuai template | File uji | Stats valid/errors; rows berlevel | — | NOT TESTED | |
| UAT-IMP-03 | Parse file dengan error | Login unit | Upload baris harga kosong/nama kosong | File uji | Rows `error` dengan pesan | — | NOT TESTED | |
| UAT-IMP-04 | Parse PDF | Login unit | Upload PDF RAB | File PDF uji | Baris terbaca atau 400 bila kosong | — | NOT TESTED | |
| UAT-IMP-05 | Konfirmasi import | Login unit | Confirm import parsed | Import uji | Draft submission + items valid masuk | — | NOT TESTED | |
| UAT-IMP-06 | Double confirm | Login unit | Confirm ulang import sama | — | 400 "sudah dikonfirmasi" | — | NOT TESTED | |
| UAT-IMP-07 | Role lain | Login bkpu | Coba parse/confirm | — | 403 | — | NOT TESTED | |

### 3.5 Modul Pencairan Dana (Role: unit, yayasan, bkpu, wr2, rektor, admin)

| ID Uji | Tujuan | Prasyarat | Langkah | Data Uji | Hasil Diharapkan | Hasil Aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| UAT-PC-01 | Ajukan pencairan | Pengajuan disetujui (`PGMI-2025-002`) | Unit: Pencairan → ajukan termin | Nominal ≤ sisa | Disbursement `proses`; notif ke yayasan | — | NOT TESTED | |
| UAT-PC-02 | Validasi nominal | — | Ajukan > sisa pagu / nominal 0 | — | 400 dengan sisa pagu | — | NOT TESTED | |
| UAT-PC-03 | Validasi kegiatan belum disetujui | Pengajuan draft/verifikasi | Ajukan pencairan | Kode non-disetujui | 400 "harus disetujui" | — | NOT TESTED | |
| UAT-PC-04 | Aturan Termin 2 | Ada LPJ T1 <80% | Ajukan termin 2 | Termin 2 | 400 syarat LPJ T1 | — | NOT TESTED | |
| UAT-PC-05 | Otorisasi yayasan — cair | Login yayasan | Menunggu Persetujuan → setujui | Disbursement uji | Status cair, SP2D+kuitansi, phase→lpj, notif unit | — | NOT TESTED | |
| UAT-PC-06 | Proses kasir & tolak | Login yayasan/bkpu/wr2 | Process decision=proses / ditolak | Disbursement uji | Label SP2D terbit / status ditolak | — | NOT TESTED | |
| UAT-PC-07 | Akses role salah | Login rektor/unit | Coba process | — | 403 | — | NOT TESTED | |
| UAT-PC-08 | List & ringkasan | Login tiap role | Buka Pencairan/Monitoring | — | List terfilter unit; summary benar | — | NOT TESTED | |

### 3.6 Modul LPJ (Role: unit, bkpu, wr2, admin; yayasan/rektor read)

| ID Uji | Tujuan | Prasyarat | Langkah | Data Uji | Hasil Diharapkan | Hasil Aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| UAT-LPJ-01 | Buat LPJ | Kegiatan disetujui + dana cair | Unit: Laporan (LPJ) → buat | Ref `PGMI-2025-002` | Draft LPJ, dana=Σ cair | — | NOT TESTED | |
| UAT-LPJ-02 | Isi realisasi & silpa | LPJ draft | Isi realisasi belanja | Nominal uji | Silpa auto = dana−realisasi | — | NOT TESTED | |
| UAT-LPJ-03 | Upload 6 checklist | LPJ draft | Upload tiap checklist item | File uji | progress naik; summary "n dari 6 Berkas" | — | NOT TESTED | |
| UAT-LPJ-04 | Submit LPJ | LPJ draft (progress <100) | Submit | — | Status verifikasi; **catatan:** tidak ada blokir kelengkapan (dugaan temuan) | — | NOT TESTED | |
| UAT-LPJ-05 | Verifikasi approve | Login bkpu | Telaah LPJ → approve + BAP | LPJ uji | Status disetujui, BAP terbit | — | NOT TESTED | |
| UAT-LPJ-06 | Verifikasi revisi | Login bkpu/wr2 | Verify revisi tanpa note / dengan note | — | Tanpa note → 400; dengan note → revisi + doc_warn | — | NOT TESTED | |
| UAT-LPJ-07 | Ubah LPJ final | Login unit | PUT pada LPJ disetujui | — | 400 "tidak dapat diubah" | — | NOT TESTED | |
| UAT-LPJ-08 | Akses lintas | Login unit lain / role lain | GET detail LPJ unit lain; upload dokumen via API | — | **Dugaan:** detail terbaca lintas unit; upload hanya requireAuth (temuan) | — | NOT TESTED | |
| UAT-LPJ-09 | Yayasan/rektor verify | Login yayasan/rektor | Coba verify LPJ via API | — | 403 (tidak termasuk role verify) | — | NOT TESTED | |

### 3.7 Modul Dashboard, Notifikasi, Laporan

| ID Uji | Tujuan | Prasyarat | Langkah | Data Uji | Hasil Diharapkan | Hasil Aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| UAT-RPT-01 | Dashboard per role | Login tiap role | Buka dashboard | — | Statistik sesuai role; unread notif benar | — | NOT TESTED | |
| UAT-RPT-02 | Notifikasi targeted | Login unit & bkpu | Picu submit pengajuan; cek notif | Pengajuan uji | Unit: notif revisi/approval; BKPU: notif antrean | — | NOT TESTED | |
| UAT-RPT-03 | Tandai baca/hapus | Login | PUT read, read-all, DELETE | — | Hanya notif milik sendiri/role | — | NOT TESTED | |
| UAT-RPT-04 | Ekspor PDF/Excel/CSV | Login unit & rektor | Ekspor daftar/laporan | — | Berkas terunduh sesuai data role | — | NOT TESTED | |
| UAT-RPT-05 | Laporan rektor read-only | Login rektor | Coba aksi mutasi via API | — | Mutasi → 403; **approve → dugaan lolos (temuan)** | — | NOT TESTED | |

---

## 4. Matriks Ringkas Kesiapan Uji

| Modul | Skenario | Dapat Diuji? | Catatan |
|---|---|---|---|
| Autentikasi | 8 | Ya | Termasuk multi-role & sesi |
| Master Data & Admin | 6 | Ya | UAT-ADM-05 khusus menguji penegakan RBAC |
| Pengajuan | 18 | Ya (sebagian via API) | UAT-PGJ-15/16/17/18 dirancang membuktikan temuan akses |
| Import | 7 | Ya | Butuh file uji xlsx/pdf |
| Pencairan | 8 | Ya | Butuh pengajuan disetujui & dana cair |
| LPJ | 9 | Ya | Butuh alur pencairan dulu |
| Dashboard/Notif/Laporan | 5 | Ya | Ekspor perlu verifikasi visual |
| **Total** | **61** | | Semua `NOT TESTED` |

## 5. Kebutuhan yang TIDAK Dapat Diuji (Gap Fungsional)

Fitur berikut **tidak tersedia** sehingga tidak memiliki skenario UAT — dirujuk ke SA-20:

1. Pencatatan **pemasukan** oleh BKPU.
2. Pengelolaan **belanja wajib** (listrik, air, internet, gaji) sebelum alokasi.
3. **Alokasi anggaran berbasis persentase** sisa anggaran ke unit/biro/lembaga/prodi.
4. **Indikator Renstra** pada rencana kegiatan unit.
5. **Periode/jadwal pengajuan & pencairan** (mis. batas tahunan, pembukaan tanggal 20).
6. **Persetujuan berjenjang WR II → Yayasan** untuk anggaran (`yayasan_review` tidak dipakai).
7. **Peran "Bagian Perencanaan"** tersendiri (fungsinya menyatu dengan BKPU/WR2).
8. **Penanda dokumen fisik LPJ** tetap dikumpulkan setelah unggah digital.
9. **Pemeriksaan LPJ berjenjang** (perencanaan lalu WR II) — aktual satu tahap.
10. Status **penolakan LPJ** (`ditolak`) — tidak tersedia.

## 6. Instruksi Eksekusi UAT

1. Jalankan backend (`cd backend && npm run dev`) dan frontend (`npm run dev`) hingga `/api/health` OK.
2. Gunakan akun seed; untuk skenario multi-role, atur `user_roles` melalui Admin → Manajemen Pengguna.
3. Untuk skenario API-level (UAT-PGJ-15/16/17, UAT-LPJ-08/09, UAT-RPT-05), gunakan curl/Postman dengan Bearer token dari `POST /api/auth/login`.
4. Isi kolom **Hasil Aktual**, ubah **Status** (`PASS`/`FAIL`/`BLOCKED`), dan lampirkan **Bukti Screenshot** per baris.
5. Temuan yang terkonfirmasi (`FAIL` atau celah akses) dicatat pada SA-20 bagian Temuan.
