// Additive, repeatable migration; no historical LPJ is automatically credited.
export function migrateSubstitution(db) {
  const columns = {
    submissions: { funding_source: "VARCHAR(32) NOT NULL DEFAULT 'pagu'" },
    disbursements: { funding_source: "VARCHAR(32) NOT NULL DEFAULT 'pagu'", bkpu_note: 'TEXT', bkpu_by: 'INT NULL', bkpu_at: 'DATETIME NULL' },
    lpjs: { is_final: 'TINYINT NOT NULL DEFAULT 0', itemized: 'TINYINT NOT NULL DEFAULT 0', evidence_floor: 'INT NOT NULL DEFAULT 0' },
  };
  for (const [table, cols] of Object.entries(columns)) for (const [col, def] of Object.entries(cols)) {
    if (!db.prepare('SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?').get(table,col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS lpj_item_realizations (
    lpj_id INT NOT NULL, item_id INT NOT NULL, amount DECIMAL(18,0) NOT NULL,
    PRIMARY KEY(lpj_id,item_id), FOREIGN KEY(lpj_id) REFERENCES lpjs(id) ON DELETE CASCADE,
    FOREIGN KEY(item_id) REFERENCES submission_items(id) ON DELETE CASCADE
  ) ENGINE=InnoDB;
  CREATE TABLE IF NOT EXISTS substitution_credits (
    lpj_id INT PRIMARY KEY, unit_id INT NULL, period_id INT NOT NULL, amount DECIMAL(18,0) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(lpj_id) REFERENCES lpjs(id) ON DELETE RESTRICT,
    FOREIGN KEY(unit_id) REFERENCES units(id) ON DELETE SET NULL,
    FOREIGN KEY(period_id) REFERENCES budget_periods(id) ON DELETE RESTRICT,
    INDEX idx_substitution_unit_period(unit_id,period_id)
  ) ENGINE=InnoDB`);
  // Upgrade the earlier patch's unit FK without preventing existing Admin unit deletion.
  const oldFk = db.prepare(`SELECT k.CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE k
    JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA
      AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
    WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='substitution_credits' AND k.COLUMN_NAME='unit_id'
      AND k.REFERENCED_TABLE_NAME='units' AND r.DELETE_RULE!='SET NULL'`).get();
  if (oldFk) {
    const safeName = String(oldFk.CONSTRAINT_NAME).replace(/`/g,'``');
    db.exec(`ALTER TABLE substitution_credits DROP FOREIGN KEY \`${safeName}\`, MODIFY COLUMN unit_id INT NULL,
      ADD CONSTRAINT fk_substitution_credit_unit FOREIGN KEY(unit_id) REFERENCES units(id) ON DELETE SET NULL`);
  }
  normalizeCategories(db);
}
export function normalizeCategories(db) {
  db.exec(`UPDATE submissions SET category=CASE WHEN category='Akademik & Kurikulum' THEN 'Akademik' ELSE 'Non Akademik' END WHERE category NOT IN ('Akademik','Non Akademik','Internal');
    UPDATE budget_categories SET name=CASE WHEN name='Akademik & Kurikulum' THEN 'Akademik' ELSE 'Non Akademik' END WHERE name NOT IN ('Akademik','Non Akademik','Internal')`);
  // Account codes are retained, because they are not the same as activity categories.
  for (const [code,name] of [['KAT-AKA','Akademik'],['KAT-NON','Non Akademik'],['KAT-INT','Internal']]) {
    if (!db.prepare('SELECT 1 FROM budget_categories WHERE name=?').get(name)) {
      let candidate=code, n=1;
      while(db.prepare('SELECT 1 FROM budget_categories WHERE code=?').get(candidate)) candidate=`${code}-${n++}`;
      db.prepare('INSERT INTO budget_categories(code,name) VALUES (?,?)').run(candidate,name);
    }
  }
}
