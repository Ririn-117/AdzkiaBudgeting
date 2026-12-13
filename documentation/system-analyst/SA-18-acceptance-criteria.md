# SA-18 — Acceptance Criteria Setiap Fitur

**Project:** AdzkiaBudgeting — Sistem Informasi E-Budgeting Universitas Adzkia Padang
**Dokumen:** SA-18 (GitHub Issue #54)
**Tanggal Penyusunan:** 7 Desember 2026
**Penyusun:** System Analyst
**Status:** Final (berdasarkan audit source code aktual)

---

## 1. Tujuan dan Ruang Lingkup

Dokumen ini merumuskan acceptance criteria (AC) untuk seluruh fitur utama yang **benar-benar tersedia** pada aplikasi, berdasarkan audit SA-16 dan SA-17. Setiap AC ditulis agar dapat diuji (testable) dan mencakup kondisi normal, kondisi gagal, validasi input, serta pembatasan hak akses.

Konvensi:

- **Given/When/Then (GWT)** digunakan untuk skenario utama.
- **Tabel ringkasan AC** memetakan ID → fitur → role → kondisi → tindakan → hasil yang diharapkan.
- Role mengacu pada kode aktual: `unit_prodi`, `bkpu`, `wakil_rektor_2`, `yayasan`, `rektor`, `administrator`.
- AC diturunkan dari perilaku aktual endpoint (`backend/src/routes/*.js`). Bila suatu perilaku aktual dinilai bermasalah, dicatat sebagai catatan — AC tetap menggambarkan perilaku yang **seharusnya** diterima sistem untuk pengujian, dan perbedaannya dirujuk ke SA-20.

---

## 2. Fitur F1 — Autentikasi & Manajemen Akun

| ID | Fitur | Role | Skenario |
|---|---|---|---|
| AC-F1-01 | Login berhasil | Semua | GWT di bawah |
| AC-F1-02 | Login gagal | Semua | GWT |
| AC-F1-03 | Registrasi mandiri | Publik | GWT |
| AC-F1-04 | Pilih peran (multi-role) | User multi-role | GWT |
| AC-F1-05 | Ganti password & sesi | Semua | GWT |

### AC-F1-01 — Login berhasil

- **Given** pengguna terdaftar dengan status `aktif` dan password benar,
- **When** `POST /api/auth/login` dengan `identifier` + `password` (+ `role` opsional yang memang dimiliki),
- **Then** respons 200 berisi `token` JWT dan `user` (tanpa `password_hash`); sesi baru tercatat di `user_sessions`; audit log `login` dibuat.

### AC-F1-02 — Login gagal

- **Given** password salah / identifier tidak dikenal / akun `pending` atau nonaktif,
- **When** `POST /api/auth/login`,
- **Then** respons 401 (kredensial salah) atau 403 (akun belum aktif / role tidak sesuai); tidak ada token diterbitkan.

### AC-F1-03 — Registrasi mandiri

- **Given** email `@adzkia.ac.id` belum terdaftar,
- **When** `POST /api/auth/register` (nama, email, password ≥8, role opsional),
- **Then** role `unit_prodi` langsung `aktif` (wajib memilih unit); role lain `pending` menunggu admin; role `administrator` ditolak; notifikasi dikirim ke admin.

### AC-F1-04 — Pilih peran

- **Given** pengguna memiliki >1 role di `user_roles`,
- **When** `POST /api/auth/select-role` dengan role yang dimiliki,
- **Then** JWT baru dengan `role` tersebut diterbitkan; role di luar `user_roles` ditolak 403.

### AC-F1-05 — Ganti password & sesi

- **Given** pengguna login,
- **When** `PUT /api/auth/change-password` dengan `current` benar dan `next` ≥8 karakter,
- **Then** password_hash diperbarui; `current` salah → 400; daftar sesi (`GET /auth/sessions`) hanya menampilkan sesi aktif milik sendiri; `DELETE /auth/sessions/:id` mengakhiri sesi tersebut.

---

## 3. Fitur F2 — Master Data

| ID | Fitur | Role |
|---|---|---|
| AC-F2-01 | Kelola Unit Kerja | administrator (CRUD); semua role (read) |
| AC-F2-02 | Kelola Periode Anggaran | administrator |
| AC-F2-03 | Kelola Kategori Anggaran | administrator, bkpu |
| AC-F2-04 | Kelola Tarif SBM | administrator, bkpu |

### AC-F2-01 — Unit Kerja

- **Given** administrator login,
- **When** `POST /api/master/units` dengan `code` unik dan `name`,
- **Then** unit tersimpan 201; `code` duplikat → 409; `GET /api/master/units` dapat diakses semua role terautentikasi (dibutuhkan halaman register); `DELETE /api/master/units/:id` menghapus unit.

### AC-F2-02 — Periode Anggaran

- **Given** administrator login,
- **When** `POST /api/master/periods` tanpa `code`/`academic_year`/`semester`/`start_date`/`end_date`,
- **Then** 400; data lengkap → 201; `PUT /:id` dapat mengubah `status`, deadline, label.

### AC-F2-03/04 — Kategori & Tarif SBM

- Kategori: `POST` tanpa `code`/`name` → 400; `PUT` pada ID tak dikenal → 404. Role non-admin/bkpu → 403.
- SBM: `POST` tanpa `component`/`unit`/`max_rate>0` → 400.

---

## 4. Fitur F3 — Pengajuan Anggaran (RKAT)

| ID | Fitur | Role |
|---|---|---|
| AC-F3-01 | Buat draft pengajuan | unit_prodi, administrator |
| AC-F3-02 | Buat & langsung submit | unit_prodi, administrator |
| AC-F3-03 | Validasi submit | unit_prodi, administrator |
| AC-F3-04 | Edit/Hapus draft | unit_prodi, administrator |
| AC-F3-05 | Upload dokumen wajib | unit_prodi, administrator |
| AC-F3-06 | Submit ulang dari revisi | unit_prodi, administrator |
| AC-F3-07 | Verifikasi BKPU | bkpu, administrator |
| AC-F3-08 | Persetujuan akhir WR2/Yayasan/Rektor | wakil_rektor_2, yayasan, rektor, administrator |
| AC-F3-09 | Pembatasan akses lintas unit & role | semua |

### AC-F3-01 — Buat draft

- **Given** unit_prodi login,
- **When** `POST /api/submissions` dengan `title`, `category`, `pic`, `items` (tanpa submit),
- **Then** 201; status `draft`, stage `draft`, `locked`=0, kode format `XXX-2025-Dnn`; `completeness` 75 (ada item) atau 40 (tanpa item); `total_amount` = Σ qty×price.

### AC-F3-02 — Buat & submit langsung

- **Given** unit_prodi login,
- **When** `POST /api/submissions` dengan flag `submit`/`submitNow`=true,
- **Then** status `verifikasi`, stage `bkpu_review`, `locked`=1, `completeness`=100, `submitted_at` terisi; notifikasi `USULAN BARU` terkirim ke role `bkpu`.

### AC-F3-03 — Validasi submit

- **Given** pengajuan draft,
- **When** submit tanpa item RAB, atau total > `pagu_allocated` unit,
- **Then** 400 dengan pesan "RAB tidak boleh kosong" / "melebihi pagu unit".

### AC-F3-04 — Edit & Hapus

- **Given** pengajuan `draft`/`revisi` milik unit,
- **When** `PUT /:idOrCode` (ubah field/items) → 200 dan `total_amount` dihitung ulang; `DELETE /:idOrCode` pada `draft` → 200;
- **Then** pada status non-draft DELETE → 400; pada `locked`=1 PUT → 409.

### AC-F3-05 — Upload dokumen

- **Given** pengajuan ada,
- **When** `POST /:idOrCode/documents` multipart `files` (PDF, maks 10),
- **Then** 201; dokumen tercatat dengan `doc_type` (default `Proposal`, `KAK/TOR`, `Surat Permohonan` sesuai urutan); tanpa file → 400.

### AC-F3-06 — Submit ulang dari revisi

- **Given** pengajuan `revisi` dengan `revision_note`,
- **When** `POST /:idOrCode/submit`,
- **Then** kembali `verifikasi`/`bkpu_review`, `locked`=1, `revision_note` kosong; notifikasi ke BKPU.

### AC-F3-07 — Verifikasi BKPU

- **Given** pengajuan `verifikasi` stage `bkpu_review`,
- **When** BKPU `POST /:idOrCode/verify` dengan `decision`:
  - `approve` → status tetap `verifikasi`, stage `wr2_review`, notifikasi ke WR2;
  - `revisi` (note wajib) → `revisi`/`revisi_unit`, `locked`=0, notifikasi ke unit;
  - `reject` → `ditolak`/`rejected`, `locked`=1;
- **Then** decision di luar {approve,revisi,reject} → 400; `revisi` tanpa note → 400; timeline & audit tercatat.

### AC-F3-08 — Persetujuan akhir

- **Given** pengajuan stage `wr2_review`,
- **When** `wakil_rektor_2`/`yayasan`/`rektor`/`administrator` `POST /:idOrCode/approve` dengan `decision`:
  - `approve` → `disetujui`/`approved`, `phase`='cairkan', `sk_number` terisi (input atau generate `NNN/UN-ADZ/KU/YYYY`), `approved_at` terisi;
  - `revisi` → `revisi`/`revisi_unit`; `reject` → `ditolak`/`rejected`;
- **Then** notifikasi ke unit dengan referensi SK (approve) atau catatan (lainnya); audit `Persetujuan` tercatat.

### AC-F3-09 — Pembatasan akses

- **Given** role selain `unit_prodi`/`administrator`,
- **When** mencoba `POST /api/submissions`, `POST /:id/submit`, `POST /imports/parse`,
- **Then** 403. `unit_prodi` pada `GET /api/submissions` hanya menerima data `unit_id` miliknya.
- **Catatan uji:** `PUT`/`DELETE`/`GET detail`/`POST documents` saat ini hanya `requireAuth` tanpa cek role/kepemilikan — skenario lintas unit **kemungkinan besar lolos** (temuan SA-16/SA-20; uji untuk membuktikan).

---

## 5. Fitur F4 — Import Anggaran (Excel/PDF)

| ID | Fitur | Role |
|---|---|---|
| AC-F4-01 | Unduh template | unit_prodi, administrator |
| AC-F4-02 | Parse file | unit_prodi, administrator |
| AC-F4-03 | Konfirmasi import | unit_prodi, administrator |

### AC-F4-01 — Template

- **When** `GET /api/imports/template` (auth),
- **Then** 200 `application/vnd...spreadsheetml.sheet` dengan header `Kode Akun, Nama Item Belanja, Volume, Satuan Unit, Harga Satuan, Keterangan`.

### AC-F4-02 — Parse

- **Given** file `.xlsx/.xls` atau `.pdf` sesuai template,
- **When** `POST /api/imports/parse` multipart `file`,
- **Then** 200 berisi `importId`, `stats` (total/valid/errors/warnings/sum) dan `rows` terklasifikasi `valid|warning|error` (error: kode/nama kosong, harga/volume invalid; warning: harga=0, volume≤0); `excel_imports` tersimpan status `parsed`; tanpa file → 400; PDF tanpa baris terbaca → 400; role lain → 403.

### AC-F4-03 — Konfirmasi

- **Given** import `parsed` dengan ≥1 baris valid,
- **When** `POST /api/imports/:id/confirm`,
- **Then** submission `draft` baru dibuat (kode `IMP-YYYY-nnn`, source `Import Excel`) berisi hanya baris valid; `total_amount` = Σ subtotal; `excel_imports.status`='confirmed'; konfirmasi ulang → 400; tanpa baris valid → 400.

---

## 6. Fitur F5 — Pencairan Dana

| ID | Fitur | Role |
|---|---|---|
| AC-F5-01 | Ajukan permohonan pencairan | unit_prodi, administrator |
| AC-F5-02 | Validasi pagu & termin | unit_prodi, administrator |
| AC-F5-03 | Proses/otorisasi pencairan | yayasan, bkpu, wakil_rektor_2, administrator |
| AC-F5-04 | Ringkasan & filter | semua role |

### AC-F5-01 — Ajukan

- **Given** pengajuan `disetujui`,
- **When** unit `POST /api/disbursements` (`submission_code`/`submission_id`, `termin`, `amount`),
- **Then** 201; status `proses`, label `Menunggu Verifikasi Kasir`, kode `PC-YYYY-nnn`; notifikasi `PENCAIRAN BARU` ke role `yayasan`.

### AC-F5-02 — Validasi

- Kegiatan belum `disetujui` → 400; nominal ≤ 0 → 400; akumulasi (status≠ditolak) + nominal > total disetujui → 400 (pesan menyertakan sisa pagu); termin mengandung "termin 2" tanpa LPJ terverifikasi ≥80%/disetujui → 400.

### AC-F5-03 — Proses

- **Given** disbursement `proses`,
- **When** `POST /:idOrCode/process` (`decision` ∈ {cair, proses, ditolak}):
  - `cair` → status `cair`, label `Telah Dicairkan`, SP2D & kuitansi terisi/digenerate, `disbursed_at` terisi, `submissions.phase`→`lpj`, notifikasi ke unit;
  - `proses` → label `Proses Kasir / SP2D Terbit`;
  - `ditolak` → status `ditolak`;
- **Then** decision invalid → 400; role di luar {yayasan,bkpu,wakil_rektor_2,administrator} → 403; audit `Pencairan` tercatat. `rektor`/`unit_prodi` → 403.

### AC-F5-04 — List & ringkasan

- **When** `GET /api/disbursements` (filter `q`,`status`,`page`,`size`),
- **Then** `unit_prodi` hanya melihat unitnya; respons memuat `summary` {disetujui, dicairkan+percent, proses, siap}; `GET /:idOrCode` mengembalikan detail.

---

## 7. Fitur F6 — LPJ / Pertanggungjawaban

| ID | Fitur | Role |
|---|---|---|
| AC-F6-01 | Buat draft LPJ | unit_prodi, administrator |
| AC-F6-02 | Isi realisasi & silpa | unit_prodi, administrator |
| AC-F6-03 | Upload bukti checklist | unit_prodi, administrator |
| AC-F6-04 | Submit LPJ | unit_prodi, administrator |
| AC-F6-05 | Verifikasi LPJ | bkpu, wakil_rektor_2, administrator |
| AC-F6-06 | Pembatasan | semua |

### AC-F6-01 — Buat LPJ

- **Given** pengajuan `disetujui` dengan dana `cair`,
- **When** `POST /api/lpjs` (`submission_code`/`submission_id`, `extra_label`),
- **Then** 201; status `draft`, kode `LPJ-YYYY-nnn`, `dana_dicairkan` = Σ disbursement cair; kegiatan belum disetujui → 400.

### AC-F6-02 — Realisasi & Silpa

- **When** `PUT /:idOrCode` (`realisasi_belanja`, `silpa_amount`, `extra_label`),
- **Then** 200; `silpa` default = dana − realisasi; status `disetujui` → 400 (tidak dapat diubah).

### AC-F6-03 — Upload bukti

- **Given** LPJ draft/verifikasi/revisi,
- **When** `POST /:idOrCode/documents` multipart `file` + `checklist_item` (salah satu 6 item `LPJ_CHECKLIST`),
- **Then** 201; `progress` = % item checklist unik terunggah; `docs_summary` = "n dari 6 Berkas"; tanpa file → 400. **Catatan:** endpoint ini hanya `requireAuth` tanpa role guard — uji akses lintas role (temuan).

### AC-F6-04 — Submit

- **Given** LPJ `draft`/`revisi`,
- **When** `POST /:idOrCode/submit`,
- **Then** status `verifikasi`, `doc_warn`=0, `submitted_at` terisi; notifikasi `AUDIT LPJ` ke BKPU; status lain → 400.

### AC-F6-05 — Verifikasi

- **Given** LPJ `verifikasi`,
- **When** `POST /:idOrCode/verify` oleh `bkpu`/`wakil_rektor_2`/`administrator`:
  - `approve` (+`bap_number` opsional) → `disetujui`, BAP terisi/generate `NNN/BAP-LPJ/ADZ/YYYY`, progress=100, `verified_at` terisi;
  - `revisi` (note wajib) → `revisi`, `doc_warn`=1;
- **Then** decision `reject`/lainnya → 400; revisi tanpa note → 400; notifikasi ke unit; audit tercatat.

### AC-F6-06 — Pembatasan

- `unit_prodi` hanya melihat LPJ unitnya (list); `yayasan`/`rektor` tidak dapat verify (403) — verifikasi bahwa perilaku ini memang diinginkan (lihat SA-20).

---

## 8. Fitur F7 — Dashboard, Notifikasi, Laporan

| ID | Fitur | Role |
|---|---|---|
| AC-F7-01 | Dashboard per role | semua |
| AC-F7-02 | Notifikasi | semua |
| AC-F7-03 | Ekspor laporan (PDF/Excel/CSV) | role dengan akses halaman laporan |

### AC-F7-01 — Dashboard

- **When** `GET /api/dashboard` dengan JWT tiap role,
- **Then** respons memuat `role`, `period`, `unreadNotifications` dan blok statistik spesifik role (unit: pagu/diajukan/disetujui/dicairkan/pipeline; bkpu: antrean verifikasi & LPJ; wr2: antrean & total disetujui; yayasan: pencairan; rektor: serapan & ringkasan unit; admin: pengguna & log 24 jam).

### AC-F7-02 — Notifikasi

- **When** `GET /api/notifications` (filter `category`, `unread`),
- **Then** hanya notifikasi `user_id`=sendiri atau `role_target`=role aktif; `PUT /:id/read`, `PUT /read-all`, `DELETE /:id` hanya memengaruhi milik sendiri/role sendiri; notifikasi lintas user → 404.

### AC-F7-03 — Ekspor

- **Given** halaman laporan/daftar pada unit, BKPU, WR2, yayasan, rektor,
- **When** pengguna mengekspor PDF/Excel/CSV (jsPDF, jspdf-autotable, SheetJS, `src/utils/*`),
- **Then** berkas terunduh berisi data yang difilter role tersebut. *Catatan: ekspor dilakukan di frontend dari data yang sudah di-fetch; tidak ada endpoint ekspor khusus.*

---

## 9. Fitur F8 — Administrasi (Administrator)

| ID | Fitur | Role |
|---|---|---|
| AC-F8-01 | CRUD Pengguna & Role | administrator |
| AC-F8-02 | Matriks Hak Akses | administrator |
| AC-F8-03 | Konfigurasi Sistem | administrator |
| AC-F8-04 | Audit Log | administrator |

### AC-F8-01 — Pengguna

- **Given** administrator login,
- **When** `POST /api/admin/users` tanpa username/email/nama/role → 400; username/email duplikat → 409; `PUT /:id` mengubah roles → `user_roles` disinkronkan; `DELETE /:id` pada diri sendiri → 400; role non-admin → 403 untuk seluruh `/api/admin/*` (`router.use(requireRole(ADMINISTRATOR))`).

### AC-F8-02 — Matriks Hak Akses

- **When** `GET /api/admin/roles` → daftar `role_permissions`; `PUT /api/admin/roles` dengan array permissions → upsert per (role,module);
- **Then** **CATATAN PENTING:** perubahan matriks **tidak mengubah penegakan akses aktual** karena tidak ada middleware yang membaca `role_permissions` — uji untuk mengonfirmasi temuan ini.

### AC-F8-03/04 — Konfigurasi & Audit

- `PUT /api/admin/configs` memperbarui `system_configs.value` per `key`; `GET /api/admin/audit-logs` memfilter `module`,`status`,`date` dengan paginasi; semua aksi admin tercatat di `audit_logs`.

---

## 10. Tabel Ringkasan Acceptance Criteria

| ID | Fitur | Role | Kondisi Awal | Tindakan | Hasil yang Diharapkan |
|---|---|---|---|---|---|
| AC-F1-01 | Login | semua | user aktif | POST /auth/login | token + user JSON |
| AC-F1-02 | Login gagal | semua | kredensial salah | POST /auth/login | 401/403, tanpa token |
| AC-F1-03 | Register | publik | email @adzkia.ac.id baru | POST /auth/register | unit_prodi aktif; lain pending |
| AC-F1-04 | Pilih role | multi-role | >1 role | POST /auth/select-role | JWT role baru |
| AC-F1-05 | Password/sesi | semua | login | PUT change-password, GET/DELETE sessions | password ganti; sesi kelola |
| AC-F2-01 | Unit kerja | admin | login admin | POST/PUT/DELETE /master/units | CRUD; duplikat code 409 |
| AC-F2-02 | Periode | admin | login admin | POST/PUT /master/periods | CRUD + validasi wajib |
| AC-F2-03 | Kategori | admin,bkpu | login | POST/PUT /master/categories | CRUD; validasi code/name |
| AC-F2-04 | Tarif SBM | admin,bkpu | login | POST /master/sbm | tambah tarif; validasi rate>0 |
| AC-F3-01 | Draft pengajuan | unit,admin | login unit | POST /submissions | draft, kode Dnn, completeness |
| AC-F3-02 | Submit langsung | unit,admin | draft+items | POST /submissions submit | verifikasi/bkpu_review, notif BKPU |
| AC-F3-03 | Validasi submit | unit,admin | RAB kosong/pagu lebihi | submit | 400 |
| AC-F3-04 | Edit/hapus | unit,admin | draft/revisi vs locked | PUT/DELETE | 200 / 400 / 409 |
| AC-F3-05 | Upload dok | unit,admin | pengajuan ada | POST documents | dokumen tersimpan |
| AC-F3-06 | Resubmit revisi | unit,admin | status revisi | POST submit | kembali verifikasi |
| AC-F3-07 | Verifikasi BKPU | bkpu,admin | stage bkpu_review | POST verify | stage lanjut/revisi/ditolak |
| AC-F3-08 | Approval | wr2,yayasan,rektor,admin | stage wr2_review | POST approve | SK terbit / revisi / tolak |
| AC-F3-09 | Akses lintas | non-unit | login role lain | endpoint unit | 403 (list terfilter) |
| AC-F4-01 | Template | unit,admin | login | GET /imports/template | file xlsx |
| AC-F4-02 | Parse import | unit,admin | file xlsx/pdf | POST /imports/parse | stats + rows berlevel |
| AC-F4-03 | Confirm import | unit,admin | import parsed | POST /imports/:id/confirm | draft submission + items |
| AC-F5-01 | Ajukan cair | unit,admin | submission disetujui | POST /disbursements | proses + notif yayasan |
| AC-F5-02 | Validasi cair | unit,admin | berbagai kondisi | POST /disbursements | 400 sesuai aturan |
| AC-F5-03 | Proses cair | yayasan,bkpu,wr2,admin | disb proses | POST process | cair/proses/ditolak + SP2D |
| AC-F5-04 | List pencairan | semua | login | GET /disbursements | list+summary terfilter |
| AC-F6-01 | Buat LPJ | unit,admin | sub disetujui+dana cair | POST /lpjs | draft LPJ |
| AC-F6-02 | Realisasi/silpa | unit,admin | LPJ non-final | PUT /lpjs/:id | update; final → 400 |
| AC-F6-03 | Upload bukti LPJ | unit,admin | LPJ ada | POST documents | progress & summary update |
| AC-F6-04 | Submit LPJ | unit,admin | draft/revisi | POST submit | verifikasi + notif BKPU |
| AC-F6-05 | Verifikasi LPJ | bkpu,wr2,admin | LPJ verifikasi | POST verify | disetujui(BAP)/revisi |
| AC-F6-06 | Akses LPJ | semua | lintas unit/role | GET/verify | terfilter / 403 |
| AC-F7-01 | Dashboard | semua | login | GET /dashboard | statistik per role |
| AC-F7-02 | Notifikasi | semua | login | GET/PUT/DELETE /notifications | milik sendiri/role |
| AC-F7-03 | Ekspor | unit,s.d.rektor | halaman laporan | export PDF/Excel/CSV | berkas terunduh |
| AC-F8-01 | Manajemen user | admin | login admin | /admin/users CRUD | CRUD + 400/409/403 |
| AC-F8-02 | Matriks akses | admin | login admin | GET/PUT /admin/roles | simpan; tidak menegakkan (temuan) |
| AC-F8-03 | Konfigurasi | admin | login admin | GET/PUT /admin/configs | update system_configs |
| AC-F8-04 | Audit log | admin | login admin | GET /admin/audit-logs | list terfilter+paging |

---

## 11. Catatan Validasi

1. AC disusun dari perilaku aktual kode; beberapa AC menandai perilaku yang **diduga cacat** (mis. endpoint tanpa role guard, stage tidak ditegakkan) — verifikasi aktual dilakukan pada SA-19.
2. Fitur yang **tidak ada** di aplikasi (pemasukan, belanja wajib, alokasi persentase, indikator Renstra, jadwal pencairan tanggal 20, penanda dokumen fisik LPJ) **tidak memiliki AC** karena tidak dapat diuji — didokumentasikan sebagai gap pada SA-20.
3. Semua skenario UAT turunan dari tabel §10 tersedia pada `SA-19-skenario-uat.md`.
