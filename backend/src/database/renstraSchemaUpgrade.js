

const REQUIRED_COLUMNS = [


  ['users', 'nidn', 'VARCHAR(100) DEFAULT NULL, ADD UNIQUE KEY uq_users_nidn (nidn)'],
  ['users', 'nip', 'VARCHAR(100) DEFAULT NULL, ADD UNIQUE KEY uq_users_nip (nip)'],
  ['users', 'rank', "VARCHAR(150) NOT NULL DEFAULT ''"],
  ['users', 'employment_status', "VARCHAR(150) NOT NULL DEFAULT ''"],
  ['users', 'phone', "VARCHAR(64) NOT NULL DEFAULT ''"],
  ['users', 'twofa_enabled', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['users', 'whatsapp_notif', 'TINYINT(1) NOT NULL DEFAULT 1'],
  ['users', 'revisi_notif', 'TINYINT(1) NOT NULL DEFAULT 1'],
  ['users', 'photo_url', 'VARCHAR(500) DEFAULT NULL'],
  ['users', 'signature_url', 'VARCHAR(500) DEFAULT NULL'],
  ['users', 'yayasan_category_id', 'INT NULL, ADD FOREIGN KEY (yayasan_category_id) REFERENCES activity_categories(id)'],

  ['notifications', 'unit_id', 'INT DEFAULT NULL, ADD FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL'],
  ['submissions', 'program_id', 'INT DEFAULT NULL, ADD FOREIGN KEY (program_id) REFERENCES master_programs(id) ON DELETE SET NULL'],
  ['submissions', 'indicator_id', 'INT DEFAULT NULL, ADD FOREIGN KEY (indicator_id) REFERENCES master_indicators(id) ON DELETE SET NULL'],
  ['budget_periods', 'lpj_deadline', "VARCHAR(32) NOT NULL DEFAULT ''"],
  ['budget_periods', 'disbursement_start_date', "VARCHAR(32) NOT NULL DEFAULT ''"],
  ['budget_periods', 'disbursement_end_date', "VARCHAR(32) NOT NULL DEFAULT ''"],
];

export function upgradeRenstraSchema(db) {
  const exists = db.prepare(`SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`);
  const added = [];
  for (const [table, column, definition] of REQUIRED_COLUMNS) {
    if (exists.get(table, column)) continue;

    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column === 'rank' ? '`rank`' : column} ${definition}`);
    added.push(`${table}.${column}`);
  }
  return added;
}

export function initializeSchemaObjects(db, ddl) {
  const viewStart = ddl.search(/CREATE OR REPLACE VIEW\b/i);
  if (viewStart < 0) throw new Error('Definisi view skema tidak ditemukan.');
  db.exec(ddl.slice(0, viewStart));
  upgradeRenstraSchema(db);

  db.exec(ddl.slice(viewStart));
}
