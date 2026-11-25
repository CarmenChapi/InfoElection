import '../src/env.js';
import { readFile } from 'node:fs/promises';
import { statisticsPool } from '../src/topic-statistics.js';

if (!statisticsPool) {
  console.error('Configura DATABASE_URL antes de ejecutar la migración.');
  process.exitCode = 1;
} else {
  try {
    const sql = await readFile(new URL('../db/topic_statistics.sql', import.meta.url), 'utf8');
    await statisticsPool.query(sql);
    console.log('La tabla topic_statistics está lista.');
  } catch (error) {
    console.error('No se pudo crear la tabla topic_statistics:', error.code ?? error.name);
    process.exitCode = 1;
  } finally {
    await statisticsPool.end();
  }
}
