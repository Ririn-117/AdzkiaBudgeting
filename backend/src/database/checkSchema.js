// Optional read-only audit: no startup/seed, no automatic CREATE DATABASE, no DDL/DML.
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { compareSchema, expectedSchema } from './schemaAudit.js';

let connection;
try {
  const ddl = fs.readFileSync(new URL('./schema3nf.sql', import.meta.url), 'utf8');
  connection = await mysql.createConnection({host: env.dbHost, port: env.dbPort, user: env.dbUser, password: env.dbPassword, database: env.dbName});
  const [tables] = await connection.query('SELECT TABLE_NAME AS table_name,TABLE_TYPE AS table_type FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');
  const [columns] = await connection.query('SELECT TABLE_NAME AS table_name,COLUMN_NAME AS column_name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()');
  const result = compareSchema(ddl, tables, columns);
  const invalidViews = [];
  for (const view of expectedSchema(ddl).views) {
    if (result.missingViews.includes(view)) continue;
    try { await connection.query(`SELECT * FROM \`${view}\` LIMIT 0`); }
    catch (err) { invalidViews.push({view, code: err.code, message: err.message}); }
  }
  console.log(JSON.stringify({...result, invalidViews}, null, 2));
  if (result.missingTables.length || result.missingColumns.length || result.missingViews.length || invalidViews.length) process.exitCode = 1;
} catch (err) {
  console.error('Audit skema gagal:', err.code || '', err.message);
  process.exitCode = 1;
} finally { if (connection) await connection.end(); }
