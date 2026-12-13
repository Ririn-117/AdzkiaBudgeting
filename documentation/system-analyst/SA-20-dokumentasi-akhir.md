# SA-20 — Dokumentasi Akhir dan Validasi Kesesuaian Sistem

**Project:** AdzkiaBudgeting — Sistem Informasi E-Budgeting Universitas Adzkia Padang
**Dokumen:** SA-20 (GitHub Issue #56)
**Tanggal Penyusunan:** 7 Desember 2026
**Penyusun:** System Analyst
**Status:** Final — menggabungkan SA-16 s.d. SA-19

---

## 1. Ringkasan Eksekutif

Audit terhadap repository AdzkiaBudgeting menunjukkan aplikasi **Full-Stack (React + Express + MySQL)** yang telah mengimplementasikan alur inti e-budgeting: pengajuan RKAT → verifikasi BKPU → persetujuan WR2/Yayasan/Rektor → pencairan dana → LPJ, lengkap dengan notifikasi, audit log, dashboard per role, dan manajemen pengguna.

Namun terdapat **ketidaksesuaian signifikan** antara kebutuhan hasil wawancara dengan implementasi aktual, terutama pada: (a) tidak adanya modul pemasukan dan belanja wajib, (b) tidak adanya alokasi anggaran berbasis persentase, (c) persetujuan anggaran tidak berjenjang ke Yayasan (`yayasan_review` tidak dipakai), (d) tidak adanya role "Bagian Perencanaan" tersendiri, dan (e) beberapa celah otorisasi pada endpoint backend. Detail lengkap pada Bagian 6.

---

## 2. Dokumen Terkait

| Dokumen | Isi |
|---|---|
| `SA-16-matriks-hak-akses.md` | 6 role aktual, pemetaan role wawancara, matriks CRUD+Verify+Approve per modul, temuan penegakan akses |
| `SA-17-workflow.md` | Definisi & transisi status submissions/disbursements/lpjs, diagram Mermaid, aktor berwenang |
| `SA-18-acceptance-criteria.md` | Acceptance criteria per fitur (F1–F8) dalam format GWT + tabel ringkasan |
| `SA-19-skenario-uat.md` | 61 skenario UAT (positif & negatif), seluruh berstatus `NOT TESTED` |

---

## 3. Kebutuhan Bisnis (Hasil Wawancara)

| ID | Kebutuhan Bisnis | Sumber Wawancara |
|---|---|---|
| KB-01 | Pengelolaan anggaran terpusat pada universitas dan yayasan | Konteks #1 |
| KB-02 | Pemasukan dicatat oleh BKPU | Konteks #2 |
| KB-03 | Anggaran dialokasikan untuk belanja wajib terlebih dahulu (air, listrik, internet, gaji) | Konteks #3 |
| KB-04 | Sisa anggaran dibagikan ke unit/biro/lembaga/prodi berdasarkan persentase | Konteks #4 |
| KB-05 | Unit menyusun rencana kegiatan berdasarkan alokasi & indikator Renstra | Konteks #5 |
| KB-06 | Pengajuan rencana kegiatan pada periode tertentu (umumnya tahunan) | Konteks #6 |
| KB-07 | Pengajuan diperiksa bagian perencanaan, melibatkan WR II dan yayasan sesuai mekanisme | Konteks #7 |
| KB-08 | Kegiatan disetujui dapat diajukan pencairan sesuai jadwal yang dibuka bagian keuangan | Konteks #8 |
| KB-09 | Pencairan umumnya dibuka setiap tanggal 20 sesuai kebijakan periode | Konteks #9 |
| KB-10 | Setelah dana dicairkan, unit melaksanakan kegiatan | Konteks #10 |
| KB-11 | Unit mengunggah LPJ: bukti transaksi, nota, dokumentasi, daftar peserta, waktu, tempat | Konteks #11 |
| KB-12 | LPJ diperiksa bagian perencanaan dan WR II | Konteks #12 |
| KB-13 | Dokumen fisik LPJ dan nota tetap dikumpulkan setelah unggah digital | Konteks #13 |

**Role yang diharapkan:** Admin, Unit/Biro/Prodi/Lembaga, BKPU, Bagian Perencanaan, WR II, Yayasan.

---

## 4. Pemetaan Kebutuhan → Fitur → Implementasi

| KB | Kebutuhan | Fitur Sistem (aktual) | Role Sistem | Status Kesesuaian |
|---|---|---|---|---|
| KB-01 | Anggaran terpusat | Seluruh modul terpusat dalam satu aplikasi dengan dashboard konsolidasi (Rektor/Yayasan) | 6 role | ✅ Sesuai (dengan catatan cakupan modul) |
| KB-02 | Pemasukan oleh BKPU | **Tidak ada modul/tabel pemasukan** | — | ❌ Tidak diimplementasikan |
| KB-03 | Belanja wajib dulu | **Tidak ada** alokasi belanja wajib; `units.pagu_allocated` diisi langsung | — | ❌ Tidak diimplementasikan |
| KB-04 | Alokasi persentase sisa anggaran | `pagu_allocated` statis per unit via admin; **tidak ada** perhitungan persentase sisa | administrator | ⚠️ Sebagian (pagu ada, mekanisme alokasi tidak) |
| KB-05 | Rencana kegiatan + indikator Renstra | Form pengajuan (judul, PIC, kategori, RAB, dokumen); **tidak ada field indikator Renstra** | unit_prodi | ⚠️ Sebagian |
| KB-06 | Periode pengajuan tahunan | `budget_periods` + `rkat_deadline`; **deadline tidak ditegakkan** saat submit | administrator | ⚠️ Sebagian |
| KB-07 | Periksa perencanaan → WR II → yayasan | Verifikasi BKPU → approval WR2/Yayasan/Rektor **paralel** (satu endpoint, tanpa stage `yayasan_review`) | bkpu, wakil_rektor_2, yayasan, rektor | ⚠️ Sebagian — tidak berjenjang; "bagian perencanaan" tidak ada |
| KB-08 | Pencairan sesuai jadwal keuangan | Ajukan & proses pencairan ada; **tidak ada mekanisme jadwal/buka periode** | unit_prodi, yayasan (+bkpu,wr2,admin) | ⚠️ Sebagian |
| KB-09 | Pencairan dibuka tgl 20 | Tidak ada konfigurasi tanggal pembukaan | — | ❌ Tidak diimplementasikan |
| KB-10 | Eksekusi kegiatan pasca-cair | `submissions.phase` → `lpj` setelah cair; LPJ dibuat unit | unit_prodi | ✅ Sesuai |
| KB-11 | LPJ: bukti transaksi, nota, dokumentasi, peserta, waktu/tempat | Checklist 6 item LPJ (kuitansi, faktur/nota, BA, daftar hadir, bukti potong, dokumentasi); waktu/tempat tercakup dalam Berita Acara | unit_prodi | ✅ Sesuai (dengan catatan kelengkapan tidak dipaksa) |
| KB-12 | LPJ diperiksa perencanaan & WR II | Satu tahap verifikasi oleh `bkpu`/`wakil_rektor_2`/`administrator` → `disetujui`/`revisi`; **tidak berjenjang** | bkpu, wakil_rektor_2 | ⚠️ Sebagian |
| KB-13 | Dokumen fisik tetap dikumpulkan | Tidak ada penanda/fitur arsip fisik | — | ❌ Tidak diimplementasikan |

**Pemetaan Role:**

| Role Wawancara | Role Sistem | Keterangan |
|---|---|---|
| Admin | `administrator` | ✅ |
| Unit/Biro/Prodi/Lembaga | `unit_prodi` | ✅ satu role; jenis unit via `units.type` |
| BKPU | `bkpu` | ✅ |
| Bagian Perencanaan | *(tidak ada)* | ⚠️ fungsinya menyatu pada `bkpu` (verifikasi) & `wakil_rektor_2` (persetujuan) |
| WR II | `wakil_rektor_2` | ✅ |
| Yayasan | `yayasan` | ✅ (namun tidak terlibat pada alur persetujuan anggaran di implementasi) |
| *(tambahan)* | `rektor` | Role ekstra: pengawasan read-only |

---

## 5. Ringkasan Kesesuaian per Modul

| Modul | Implementasi | Kesesuaian Kebutuhan |
|---|---|---|
| Autentikasi, multi-role, profil, sesi | Lengkap | ✅ Baik; melebihi kebutuhan (2FA flag, foto, tanda tangan) |
| Master data (unit, periode, kategori, SBM) | Lengkap | ✅ Baik |
| Pengajuan RKAT (draft/submit/dokumen/RAB/import Excel-PDF) | Lengkap | ✅ Baik untuk inti; minus field Renstra & penegakan deadline |
| Workflow persetujuan anggaran | BKPU → WR2/Yayasan/Rektor paralel | ⚠️ Tidak berjenjang; stage `yayasan_review` mati; tidak ada "bagian perencanaan" |
| Pencairan dana | Ada (termin, SP2D, kuitansi, aturan termin-2) | ⚠️ Tidak ada jadwal periode/buka tanggal 20 |
| LPJ & bukti | Checklist 6 dokumen, realisasi/silpa, BAP | ⚠️ Satu tahap verifikasi; tidak ada status tolak; tidak ada penanda arsip fisik |
| Notifikasi & audit log | Lengkap | ✅ Baik |
| Dashboard & laporan per role | Lengkap | ✅ Baik (Rektor read-only di UI) |
| Manajemen pengguna & RBAC | Ada | ⚠️ Matriks `role_permissions` tidak ditegakkan; beberapa endpoint longgar |
| Pemasukan / belanja wajib / alokasi % | Tidak ada | ❌ Gap utama |

---

## 6. Temuan, Kekurangan, dan Rekomendasi

### 6.1 Temuan Kritis / Celah Akses (perlu tindak lanjut)

| # | Temuan | Dampak | Rekomendasi |
|---|---|---|---|
| T-01 | `role_permissions` disimpan & dapat diedit admin, tetapi **tidak dibaca middleware manapun** — penegakan murni hardcoded `requireRole` | Matriks hak akses di UI bersifat kosmetik; perubahan tidak berpengaruh | Implementasikan middleware yang membaca `role_permissions`, atau hapus UI matriks agar tidak menyesatkan |
| T-02 | `PUT/DELETE/GET detail /api/submissions/:id` dan `POST documents` hanya `requireAuth` tanpa cek role/kepemilikan unit | Pengguna terautentikasi dapat mengubah/melihat data unit lain (dalam kondisi `locked`=0) | Tambahkan filter `unit_id` untuk `unit_prodi` dan `requireRole` yang sesuai |
| T-03 | `POST /api/submissions/:id/verify` & `/approve` tidak memeriksa `workflow_stage`/`status` saat ini; `/approve` bahkan dapat **membuat record baru** via `ensureSubmissionExists` | Integritas workflow dapat dilompati; data phantom dapat tercipta | Wajibkan stage valid sebelum transisi; hapus auto-create pada endpoint keputusan |
| T-04 | `rektor` (didokumentasikan read-only) diizinkan `approve` pengajuan; `administrator` diizinkan pada hampir semua endpoint bisnis | Pelanggaran least privilege; persetujuan dapat dilakukan admin | keluarkan `rektor` dari `/approve`; tinjau ulang akses `administrator` pada endpoint bisnis |
| T-05 | `yayasan` diizinkan memproses pencairan (sesuai desain) **dan** approve pengajuan setara WR2, tetapi `yayasan_review` tidak pernah dipakai | Alur persetujuan tidak sesuai mekanisme bertingkat | Definisikan apakah yayasan wajib menyetujui anggaran; jika ya, aktifkan stage `yayasan_review` |
| T-06 | `POST /api/disbursements/:id/process` tidak memvalidasi status awal; fallback dapat membuat disbursement phantom | Status dapat melompat (mis. `cair`→`ditolak`) | Guard transisi status; hapus auto-create |
| T-07 | LPJ dapat disubmit dengan progress dokumen <100%; tidak ada status `ditolak` untuk LPJ; upload dokumen LPJ hanya `requireAuth` | LPJ tidak lengkap dapat masuk audit; celah upload lintas role | Opsional: blokir submit <100% atau jadikan warning formal; tambah `requireRole`; pertimbangkan status tolak |
| T-08 | `lpjService.updateLpj()` memanggil `POST /api/lpjs/:id/process` yang **tidak ada** di backend | Dead code; error bila dipakai | Hapus atau arahkan ke endpoint yang benar |

### 6.2 Gap Fungsional vs Kebutuhan Wawancara

| # | Gap | Kebutuhan Terkait | Rekomendasi |
|---|---|---|---|
| G-01 | Tidak ada modul **pemasukan** | KB-02 | Tambahkan entitas/mutasi pemasukan & role BKPU pencatat |
| G-02 | Tidak ada **belanja wajib** & perhitungan sisa anggaran | KB-03, KB-04 | Tambahkan konfigurasi belanja wajib & engine alokasi persentase |
| G-03 | Tidak ada **indikator Renstra** | KB-05 | Tambahkan field/mapping Renstra pada pengajuan |
| G-04 | Deadline pengajuan (`rkat_deadline`, `lpj_deadline`) tidak ditegakkan | KB-06 | Validasi periode/status periode saat submit & upload LPJ |
| G-05 | Persetujuan tidak berjenjang ke **Yayasan**; tidak ada role **Bagian Perencanaan** | KB-07, KB-12 | Aktifkan `yayasan_review` atau dokumentasikan wewenang final WR2; pertimbangkan role perencanaan atau petakan eksplisit ke BKPU |
| G-06 | Tidak ada **jadwal/periode pencairan** (tanggal 20) | KB-08, KB-09 | Tambahkan konfigurasi periode pencairan & status "periode tertutup" |
| G-07 | Tidak ada **penanda dokumen fisik** LPJ | KB-13 | Tambahkan checklist arsip fisik/non-digital pada LPJ |
| G-08 | LPJ hanya satu tahap verifikasi; tidak ada tolak | KB-12 | Desain ulang verifikasi LPJ berjenjang + status `ditolak` |

### 6.3 Catatan Minor / Kualitas

- Kode unit untuk generate submission code hardcode tahun `2025` (`generateSubmissionCode`).
- `units.type` mencakup Program Studi/Biro/Lembaga tetapi tetap satu role `unit_prodi` — dapat diterima, dokumentasikan pada panduan.
- `rektor` diizinkan approve (lihat T-04) — perlu keputusan bisnis.
- Direktori `*_backup_20261116_093448` mengandung salinan halaman lama; disarankan membersihkan agar tidak menimbulkan kebingungan audit.
- Uji UAT (SA-19) belum dieksekusi; seluruh 61 skenario `NOT TESTED`.

---

## 7. Kesimpulan Validasi Sistem

1. **Cakupan implementasi:** Sistem telah mengimplementasikan alur e-budgeting inti (pengajuan → verifikasi → persetujuan → pencairan → LPJ) dengan antarmuka untuk 6 role dan dukungan multi-role, notifikasi, audit, serta laporan. Ini **sejalan** dengan kebutuhan KB-01, KB-10, KB-11 dan sebagian KB-05/06/07/08/12.
2. **Kesesuaian role:** 5 dari 6 role wawancara terpetakan langsung; "Bagian Perencanaan" tidak berdiri sendiri melainkan menyatu pada BKPU/WR2; role `rektor` merupakan tambahan di luar wawancara.
3. **Kesenjangan utama** terletak pada modul hilir/hulu yang belum dibangun: pemasukan (KB-02), belanja wajib & alokasi persentase (KB-03/04), indikator Renstra (KB-05), jadwal pencairan (KB-09), penanda arsip fisik (KB-13), serta alur persetujuan yang belum berjenjang ke Yayasan (KB-07).
4. **Kualitas teknis** menunjukkan beberapa celah otorisasi dan integritas workflow (T-01 s.d. T-08) yang **sebaiknya diselesaikan sebelum UAT formal** karena dapat memengaruhi validitas hasil pengujian.
5. **Status validasi:** Audit berbasis source code telah lengkap dan konsisten antar dokumen SA-16 s.d. SA-20. Validasi runtime (UAT) belum dilakukan — 61 skenario pada SA-19 siap dieksekusi.

**Kesimpulan:** Sistem **layak sebagai fondasi** e-budgeting Universitas Adzkia, namun **belum sepenuhnya sesuai** dengan kebutuhan hasil wawancara. Rekomendasi prioritas: (1) perbaiki celah otorisasi T-01–T-08, (2) putuskan mekanisme persetujuan berjenjang & role perencanaan, (3) lengkapi modul pemasukan, belanja wajib, alokasi persentase, serta penjadwalan periode, (4) jalankan UAT SA-19 dan dokumentasikan hasil aktual.

---

## 8. Konsistensi Antar Dokumen

| Aspek | SA-16 | SA-17 | SA-18 | SA-19 | SA-20 |
|---|---|---|---|---|---|
| Jumlah role | 6 | — | 6 | 6 | 6 |
| Nama status submissions | — | draft/verifikasi/revisi/disetujui/ditolak | sama | sama | sama |
| Stage `yayasan_review` | — | terdefinisi, tidak dipakai | — | — | dikonfirmasi gap |
| Role "Bagian Perencanaan" | tidak ada | — | — | gap | gap KB-07/12 |
| Temuan akses | T-01–T-05, T-08 | — | catatan AC-F3-09/F6-06 | UAT-PGJ-15/16/17, UAT-LPJ-08/09, UAT-RPT-05 | T-01–T-08 |
| Status UAT | — | — | — | 61 NOT TESTED | konsisten |

*Dokumen ini disusun dari audit source code aktual per 7 Desember 2026 dan tidak mengklaim adanya pengujian runtime.*
