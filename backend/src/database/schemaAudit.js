import { splitExpressions } from './normalizedQueries.js';

// Parse only the canonical, application-owned DDL format, not arbitrary SQL.
export function expectedSchema(ddl) {
  const tables = new Map();
  const tablePattern = /CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(([\s\S]*?)\)\s*ENGINE\s*=/gi;
  for (const [, table, definitions] of ddl.matchAll(tablePattern)) {
    const columns = splitExpressions(definitions).filter(def => !/^(?:CONSTRAINT|PRIMARY|UNIQUE|FOREIGN|CHECK|KEY|INDEX|FULLTEXT|SPATIAL)\b/i.test(def))
      .map(def => def.match(/^`?(\w+)`?\s+/)?.[1]);
    if (columns.some(c => !c) || !columns.length) throw new Error(`Tidak dapat membaca definisi kolom ${table}.`);
    tables.set(table, columns);
  }
  const views = [...ddl.matchAll(/CREATE OR REPLACE VIEW\s+(\w+)\s+AS\b/gi)].map(m => m[1]);
  if (!tables.size || !views.length) throw new Error('DDL skema tidak dapat dibaca.');
  return { tables, views };
}

export function compareSchema(ddl, tableRows, columnRows) {
  const expected = expectedSchema(ddl);
  const actual = new Map(tableRows.map(r => [r.table_name, r.table_type]));
  const columns = new Map();
  for (const row of columnRows) {
    if (!columns.has(row.table_name)) columns.set(row.table_name, new Set());
    columns.get(row.table_name).add(row.column_name);
  }
  const missingTables = [], missingColumns = [], missingViews = [];
  for (const [table, names] of expected.tables) {
    if (actual.get(table) !== 'BASE TABLE') { missingTables.push(table); continue; }
    for (const name of names) if (!columns.get(table)?.has(name)) missingColumns.push(`${table}.${name}`);
  }
  for (const view of expected.views) if (actual.get(view) !== 'VIEW') missingViews.push(view);
  return { tablesChecked: expected.tables.size, viewsChecked: expected.views.length, missingTables, missingColumns, missingViews };
}
