import { databaseUrl } from '../src/env.js';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const connectionString = databaseUrl('DATABASE_URL_UNPOOLED') || databaseUrl();
if (!connectionString) {
  console.error('Configura DATABASE_URL_UNPOOLED o DATABASE_URL antes de ejecutar la migración.');
  process.exitCode = 1;
} else {
  const database = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
    enableChannelBinding: true,
  });
  try {
    const sql = await readFile(new URL('../db/topic_statistics.sql', import.meta.url), 'utf8');
    await database.connect();
    await database.query(sql);
    console.log('La tabla topic_statistics está lista.');
  } catch (error) {
    console.error('No se pudo crear la tabla topic_statistics:', error.code ?? error.name);
    process.exitCode = 1;
  } finally {
    await database.end();
  }
}
