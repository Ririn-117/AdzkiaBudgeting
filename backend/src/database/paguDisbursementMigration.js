// Additive migration for the staged pagu disbursement flow:
// Unit -> BKPU verify (+ yayasan category) -> Yayasan ACC -> Bendahara ACC -> cair.
// No rows are deleted; legacy 'proses' pagu rows are moved back to 'menunggu_bkpu'
// because they never passed BKPU verification under the new rules.
const YAYASAN_CATEGORY_BY_EMAIL = {
  'yayasan.akademik@adzkia.ac.id': 'Akademik',
  'yayasan.nonakademik@adzkia.ac.id': 'Non Akademik',
  'yayasan.internal@adzkia.ac.id': 'Internal',
};

const VALID_CATEGORIES = ['Akademik', 'Non Akademik', 'Internal'];

function addColumn(db, table, col, def) {
  const exists = db.prepare(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?'
  ).get(table, col);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}

export function migratePaguDisbursement(db) {
  addColumn(db, 'users', 'yayasan_category', 'VARCHAR(32) NULL');
  addColumn(db, 'disbursements', 'yayasan_category', 'VARCHAR(32) NULL');
  addColumn(db, 'disbursements', 'yayasan_by', 'INT NULL');
  addColumn(db, 'disbursements', 'yayasan_at', 'DATETIME NULL');

  const updUser = db.prepare("UPDATE users SET yayasan_category = ? WHERE email = ? AND role = 'yayasan'");
  for (const [email, cat] of Object.entries(YAYASAN_CATEGORY_BY_EMAIL)) updUser.run(cat, email);

  // Pre-fill the Yayasan category on pagu rows from the submission category so
  // historical rows remain visible to the correct Yayasan account.
  const validList = VALID_CATEGORIES.map((c) => `'${c}'`).join(',');
  db.exec(`
    UPDATE disbursements d
    JOIN submissions s ON s.id = d.submission_id
    SET d.yayasan_category = s.category
    WHERE d.funding_source = 'pagu'
      AND d.yayasan_category IS NULL
      AND s.category IN (${validList})
  `);

  // Legacy pagu rows stuck in 'proses' never went through BKPU verification;
  // send them back to the first stage of the new flow.
  db.exec(`
    UPDATE disbursements
    SET status = 'menunggu_bkpu',
        status_label = 'Menunggu Verifikasi BKPU',
        status_note = 'Migrasi alur baru: menunggu verifikasi BKPU'
    WHERE funding_source = 'pagu' AND status = 'proses'
  `);
}
