# SA-16 — Matriks Hak Akses dan Role Pengguna

**Project:** AdzkiaBudgeting — Sistem Informasi E-Budgeting Universitas Adzkia Padang
**Dokumen:** SA-16 (GitHub Issue #52)
**Tanggal Penyusunan:** 7 Desember 2026
**Penyusun:** System Analyst
**Status:** Final (berdasarkan audit source code aktual)

---

## 1. Tujuan

Menyusun matriks hak akses (CRUD + hak khusus) untuk seluruh role yang benar-benar ada pada sistem, berdasarkan audit terhadap database schema, seed data, middleware otorisasi, API endpoint, dan tampilan frontend. Dokumen ini membedakan antara:

- **Kebutuhan hasil wawancara** (konteks bisnis yang diberikan stakeholder),
- **Rancangan/role yang diharapkan**, dan
- **Implementasi aktual** di aplikasi.

---

## 2. Metode Audit

Audit dilakukan terhadap artefak berikut:

| Lapisan | Artefak yang Diperiksa |
|---|---|
| Database | `backend/src/database/schema.js`, `backend/src/database/seed.js`, `database/adzkia_ebudgeting.sql` |
| Backend | `backend/src/middleware/auth.js`, `backend/src/routes/*.js`, `backend/src/config/constants.js` |
| Frontend | `src/constants/roles.js`, `src/constants/*Menu.js`, `src/routes/ProtectedRoute.jsx`, `src/App.jsx`, `src/context/*`, `src/pages/**` |
| Konfigurasi | `README.md`, `backend/README.md`, `src/services/api.js` |

---

## 3. Role Aktual pada Sistem

### 3.1 Role yang Tersedia di Database dan Aplikasi

Terdapat **6 role** yang terdefinisi pada konstanta `ROLES` (`backend/src/config/constants.js` dan `src/constants/roles.js`) dan tersimpan pada tabel `users.role` serta `user_roles`:

| Kode Role | Label | Keterangan |
|---|---|---|
| `unit_prodi` | Unit / Prodi | Perwakilan satuan kerja (prodi, biro, lembaga) yang mengajukan anggaran |
| `bkpu` | BKPU | Biro Keuangan & Perencanaan Umum — verifikasi administrasi & LPJ |
| `wakil_rektor_2` | Wakil Rektor II | Persetujuan/disposisi anggaran |
| `yayasan` | Yayasan | Otorisasi pencairan dana |
| `rektor` | Rektor | Pengawasan eksekutif (read-only) |
| `administrator` | Administrator | Administrasi sistem dan pengguna |

### 3.2 Pemetaan Role Wawancara → Implementasi Aktual

| Role dari Wawancara | Role Aktual | Status Pemetaan |
|---|---|---|
| Admin | `administrator` | ✅ Ada dan sesuai |
| Unit/Biro/Prodi/Lembaga | `unit_prodi` | ✅ Ada; satu role mencakup semua jenis unit. Jenis unit (Program Studi / Biro / Lembaga) dibedakan melalui kolom `units.type`, bukan role terpisah |
| BKPU | `bkpu` | ✅ Ada dan sesuai |
| Bagian Perencanaan | **Tidak ada role tersendiri** | ⚠️ Fungsinya terpetakan ke `bkpu` (verifikasi/telaah) dan `wakil_rektor_2` (pemeriksaan lanjutan/persetujuan). Tidak ada akun "Bagian Perencanaan" yang berdiri sendiri |
| WR II | `wakil_rektor_2` | ✅ Ada dan sesuai |
| Yayasan | `yayasan` | ✅ Ada dan sesuai |
| *(tidak disebut di wawancara)* | `rektor` | ➕ Role tambahan pada implementasi: pengawasan eksekutif read-only |

### 3.3 Mekanisme Multi-Role

- Setiap pengguna memiliki satu `role` utama (`users.role`) dan dapat memiliki beberapa role tambahan melalui tabel `user_roles`.
- Pada login, pengguna dapat memilih role aktif melalui `POST /api/auth/select-role`; JWT diperbarui dengan role aktif tersebut (`auth.routes.js`, `middleware/auth.js`).
- Administrator dapat menetapkan/mencabut daftar role pengguna melalui `PUT /api/admin/users/:id`.

---

## 4. Inventarisasi Modul dan Fitur Aktual

| # | Modul | Endpoint Backend | Role yang Mengakses (route guard aktual) |
|---|---|---|---|
| M1 | Autentikasi & Profil | `/api/auth/*` | Semua (publik untuk login/register/forgot) |
| M2 | Master Unit Kerja | `/api/master/units` | GET: semua role terautentikasi; CUD: `administrator` |
| M3 | Periode Anggaran | `/api/master/periods` | GET: semua; CUD: `administrator` |
| M4 | Kategori Anggaran | `/api/master/categories` | GET: semua; CUD: `administrator`, `bkpu` |
| M5 | Tarif SBM | `/api/master/sbm` | GET: semua; POST: `administrator`, `bkpu` |
| M6 | Pengajuan Anggaran (RKAT) | `/api/submissions` | Lihat: semua (list difilter per unit); Buat/edit/hapus draft: `unit_prodi`, `administrator`; Verifikasi: `bkpu`, `administrator`; Persetujuan: `wakil_rektor_2`, `yayasan`, `rektor`, `administrator` |
| M7 | Import Anggaran (Excel/PDF) | `/api/imports` | `unit_prodi`, `administrator` |
| M8 | Pencairan Dana | `/api/disbursements` | Lihat: semua (list difilter per unit); Ajukan: `unit_prodi`, `administrator`; Proses/otorisasi: `yayasan`, `bkpu`, `wakil_rektor_2`, `administrator` |
| M9 | LPJ / Pertanggungjawaban | `/api/lpjs` | Lihat: semua (list difilter per unit); Buat/edit/upload dokumen/submit: `unit_prodi`, `administrator`; Verifikasi: `bkpu`, `wakil_rektor_2`, `administrator` |
| M10 | Dashboard per Role | `/api/dashboard` | Semua role (respons disesuaikan role aktif) |
| M11 | Notifikasi | `/api/notifications` | Semua role (difilter `user_id`/`role_target`) |
| M12 | Manajemen Pengguna | `/api/admin/users` | `administrator` |
| M13 | Matriks Hak Akses (RBAC) | `/api/admin/roles` | `administrator` (baca/tulis) |
| M14 | Konfigurasi Sistem | `/api/admin/configs` | `administrator` |
| M15 | Audit Log | `/api/admin/audit-logs` | `administrator` |

### 4.1 Catatan Penting tentang Penegakan Hak Akses

1. **Tabel `role_permissions` ada tetapi tidak ditegakkan.** Tabel `role_permissions` (module, can_view, can_create, can_edit, can_delete, can_verify, can_approve) diisi oleh seeder dan dapat diedit Administrator melalui `PUT /api/admin/roles`, serta diekspos ke frontend via `GET /api/auth/me`. Namun **tidak ada middleware yang membaca tabel ini** — penegakan aktual sepenuhnya bersifat hardcoded melalui `requireRole(...)` pada tiap route. Perubahan matriks di UI Admin **tidak berpengaruh** terhadap akses API. *(Temuan — lihat SA-20.)*
2. **Beberapa endpoint hanya memakai `requireAuth` tanpa `requireRole` dan tanpa filter kepemilikan:**
   - `PUT /api/submissions/:idOrCode` dan `DELETE /api/submissions/:idOrCode` — pengguna terautentikasi mana pun dapat mengubah/menghapus draft milik unit lain (DELETE dibatasi status `draft`).
   - `GET /api/submissions/:idOrCode` — detail pengajuan dapat dibaca lintas unit (filter unit hanya berlaku pada endpoint list `/`).
   - `POST /api/submissions/:idOrCode/documents` — upload dokumen hanya `requireAuth`.
   - `PUT /api/lpjs/:idOrCode`, `POST /api/lpjs/:idOrCode/documents` — `documents` hanya `requireAuth`; `PUT` dibatasi role unit/admin tetapi tanpa cek kepemilikan unit.
   - `GET /api/lpjs/:idOrCode` — detail LPJ lintas unit.
   - *(Temuan — lihat SA-20.)*
3. **Frontend routing** memakai `ProtectedRoute` dengan `allowedRoles` per layout (`src/App.jsx`), sehingga akses halaman dibatasi per role di sisi UI; namun proteksi ini bukan pengganti otorisasi server.

---

## 5. Matriks Hak Akses Final

Legenda: **C**=Create, **R**=Read/View, **U**=Update/Edit, **D**=Delete, **V**=Verify (verifikasi/telaah), **A**=Approve (persetujuan/otorisasi), **—**=tidak ada akses.

### 5.1 Matriks per Modul (berdasarkan penegakan aktual backend)

| Modul / Fitur | `unit_prodi` | `bkpu` | `wakil_rektor_2` | `yayasan` | `rektor` | `administrator` |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| **M1. Autentikasi & Profil** (login, register, profil, ganti password, sesi) | CRUD profil sendiri | CRUD profil sendiri | CRUD profil sendiri | CRUD profil sendiri | CRUD profil sendiri | CRUD profil sendiri |
| **M2. Master Unit Kerja** | R | R | R | R | R | CRUD |
| **M3. Periode Anggaran** | R | R | R | R | R | CRUD |
| **M4. Kategori Anggaran** | R | R + CU | R | R | R | CRUD |
| **M5. Tarif SBM** | R | R + C | R | R | R | R + C |
| **M6a. Pengajuan — lihat list** | R (unit sendiri) | R (semua) | R (semua) | R (semua) | R (semua) | R (semua) |
| **M6b. Pengajuan — buat draft/edit/hapus** | C, U, D (draft) | — | — | — | — | C, U, D (draft) |
| **M6c. Pengajuan — submit** | submit | — | — | — | — | submit |
| **M6d. Pengajuan — upload dokumen** | upload | — | — | — | — | upload |
| **M6e. Pengajuan — verifikasi BKPU** (approve→WR2 / revisi / tolak) | — | V | — | — | — | V |
| **M6f. Pengajuan — persetujuan akhir** (approve→SK / revisi / tolak) | — | — | A | A | A | A |
| **M7. Import Excel/PDF RKAT** | parse, confirm | — | — | — | — | parse, confirm |
| **M8a. Pencairan — lihat list** | R (unit sendiri) | R (semua) | R (semua) | R (semua) | R (semua) | R (semua) |
| **M8b. Pencairan — ajukan permohonan** | C | — | — | — | — | C |
| **M8c. Pencairan — proses/otorisasi** (cair/proses/ditolak, SP2D) | — | proses | proses | proses | — | proses |
| **M9a. LPJ — lihat list** | R (unit sendiri) | R (semua) | R (semua) | R (semua) | R (semua) | R (semua) |
| **M9b. LPJ — buat/edit/upload dokumen/submit** | C, U, upload, submit | — | — | — | — | C, U, upload, submit |
| **M9c. LPJ — verifikasi/pemeriksaan** (approve→BAP / revisi) | — | V | V | — | — | V |
| **M10. Dashboard** | dashboard unit | dashboard BKPU | dashboard WR2 | dashboard yayasan | dashboard rektor | dashboard admin |
| **M11. Notifikasi** | notifikasi sendiri/role | notifikasi sendiri/role | notifikasi sendiri/role | notifikasi sendiri/role | notifikasi sendiri/role | notifikasi sendiri/role |
| **M12. Manajemen Pengguna** | — | — | — | — | — | CRUD |
| **M13. Matriks Hak Akses** | — | — | — | — | — | R + U |
| **M14. Konfigurasi Sistem** | — | — | — | — | — | R + U |
| **M15. Audit Log** | — | — | — | — | — | R |
| **M16. Laporan/ekspor** | PDF/Excel data milik unit | PDF/Excel modul verifikasi | PDF/Excel laporan anggaran | PDF/Excel laporan keuangan | PDF/Excel laporan konsolidasi | — |

### 5.2 Matriks Fitur Frontend per Role (menu & halaman)

| Role | Halaman yang Tersedia (`src/App.jsx`) |
|---|---|
| `unit_prodi` | Dashboard, Daftar/Buat/Detail Pengajuan, Import Excel, Pencairan (+detail), LPJ (+detail), Notifikasi, Profil |
| `bkpu` | Dashboard, Menunggu Verifikasi, Semua Pengajuan, Telaah Pengajuan, LPJ (+antrean, detail), Riwayat Pemeriksaan, Matriks SLA, Panduan SBM, Notifikasi, Profil |
| `wakil_rektor_2` | Dashboard, Menunggu Persetujuan, Semua Pengajuan, Keputusan, Riwayat Keputusan, Laporan Anggaran (+detail unit), Notifikasi, Profil |
| `yayasan` | Dashboard, Menunggu Persetujuan (pencairan), Semua Permintaan, Keputusan, Monitoring Anggaran, Laporan Keuangan, Riwayat Keputusan, Notifikasi, Profil |
| `rektor` | Dashboard Eksekutif, Monitoring Anggaran, Laporan Anggaran, Laporan Pencairan, Laporan LPJ, Notifikasi, Profil |
| `administrator` | Dashboard, Manajemen Pengguna, Role & Hak Akses, Periode Anggaran, Kategori Anggaran, Data Unit/Prodi, Konfigurasi Sistem, Audit Log, Notifikasi, Profil |

---

## 6. Tanggung Jawab dan Batasan per Role

| Role | Tanggung Jawab | Batasan Akses |
|---|---|---|
| `unit_prodi` | Menyusun & mengajukan RKAT (manual/import), melengkapi dokumen, menanggapi revisi, mengajukan pencairan, menyusun & mengunggah LPJ | Hanya melihat/mengubah data unitnya sendiri (pada endpoint list); tidak dapat memverifikasi/menyetujui; tidak dapat mengakses master data kecuali read |
| `bkpu` | Verifikasi kelayakan administrasi & SBM pengajuan; memeriksa LPJ; mengelola kategori anggaran & tarif SBM | Tidak dapat membuat/menghapus pengajuan unit; tidak dapat memberikan persetujuan akhir SK; tidak dapat memproses pencairan menjadi "cair" lewat UI sendiri namun endpoint mengizinkan (lihat temuan) |
| **Catatan:** `POST /api/disbursements/:id/process` mengizinkan `bkpu` dan `wakil_rektor_2` selain `yayasan` — lebih luas dari desain menu Yayasan. | | |
| `wakil_rektor_2` | Menelaah & memutuskan pengajuan (setuju/revisi/tolak) dengan penerbitan nomor SK; memeriksa LPJ | Tidak mengelola master data; tidak memproses pencairan di menu (walau endpoint mengizinkan) |
| `yayasan` | Mengaudit & mengotorisasi permintaan pencairan (cair/proses/ditolak); monitoring likuiditas & laporan keuangan | Tidak terlibat pada alur persetujuan anggaran (RKAT) pada implementasi aktual — padahal wawancara menyebut yayasan terlibat dalam persetujuan (lihat temuan SA-20) |
| `rektor` | Pengawasan eksekutif: dashboard, monitoring, laporan anggaran/pencairan/LPJ | Read-only pada level menu; namun endpoint `/api/submissions/:id/approve` mengizinkan `rektor` melakukan approve — ketidaksesuaian desain read-only vs implementasi (temuan) |
| `administrator` | CRUD pengguna & role, master unit/periode/kategori, konfigurasi, audit log | Administrator **ikut diizinkan** pada endpoint bisnis (buat pengajuan, submit, verifikasi, approve, proses pencairan, kelola LPJ) — implikasi kontrol akses (temuan) |

---

## 7. Matriks Hak Akses Konseptual vs Implementasi (tabel `role_permissions` seed)

Tabel `role_permissions` di-seed dengan 6 modul konseptual (`Usulan RKAT`, `Verifikasi Dokumen`, `Persetujuan SK`, `Permintaan Pencairan`, `LPJ & Pajak`, `Manajemen Akun`) dan flag `[view, create, edit, delete, verify, approve]`. Matriks hasil seed:

| Role | Usulan RKAT | Verifikasi Dok | Persetujuan SK | Permintaan Pencairan | LPJ & Pajak | Manajemen Akun |
|---|---|---|---|---|---|---|
| `unit_prodi` | V C E D | V | V | V C | V C E | — |
| `bkpu` | V | V C E V | V | V E V | V | — |
| `wakil_rektor_2` | V | V | V C A | V | V | — |
| `yayasan` | V | V | V | V A | V | — |
| `rektor` | V | V | V C | V | V | — |
| `administrator` | V | V | V | V | V | V C E D V A |

> **Peringatan:** matriks di atas adalah **konfigurasi yang disimpan**, bukan penegakan. Ia tidak sinkron penuh dengan guard aktual (mis. `yayasan` tidak punya menu/tampilan LPJ verify, `rektor` read-only di UI tetapi diizinkan approve di API, dan `administrator` diberi akses penuh di API bisnis padahal di matriks hanya `Manajemen Akun`). Perbedaan ini didokumentasikan sebagai temuan pada SA-20.

---

## 8. Validasi Silang Hak Akses

| Aspek | Metode Validasi | Hasil |
|---|---|---|
| Role di database | `users.role`, `user_roles`, konstanta `ROLES`, seed users | 6 role konsisten frontend–backend |
| Guard endpoint | `requireAuth` + `requireRole` di `backend/src/routes/*.js` | Sebagian besar endpoint bisnis terproteksi; beberapa endpoint CRUD hanya `requireAuth` (temuan) |
| Proteksi halaman | `ProtectedRoute allowedRoles` + layout per role di `App.jsx` | Konsisten dengan 6 role |
| Menu per role | `src/constants/*Menu.js` | Konsisten dengan halaman yang ada |
| Matriks RBAC | `role_permissions` + `AdminPages.jsx` | Ada & dapat diedit, **namun tidak ditegakkan sistem** (temuan) |
| Multi-role login | `POST /api/auth/select-role`, `user_roles` | Berfungsi; JWT membawa role aktif |

---

## 9. Referensi File

- `backend/src/config/constants.js` — definisi `ROLES`, status, checklist
- `backend/src/middleware/auth.js` — `requireAuth`, `requireRole`
- `backend/src/database/schema.js` — tabel `users`, `user_roles`, `role_permissions`
- `backend/src/database/seed.js` — akun default & seed matriks `role_permissions`
- `backend/src/routes/*.js` — guard aktual per endpoint
- `src/constants/roles.js`, `src/constants/*Menu.js` — role & menu frontend
- `src/routes/ProtectedRoute.jsx`, `src/App.jsx` — proteksi rute frontend
- `src/pages/admin/AdminPages.jsx` — UI matriks hak akses
