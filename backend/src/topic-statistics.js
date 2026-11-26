import pg from 'pg';
import { ApiError } from './pdf.js';

const connectionString = process.env.DATABASE_URL?.trim();
export const statisticsPool = connectionString ? new pg.Pool({
  connectionString,
  max: 5,
  connectionTimeoutMillis: 3000,
  statement_timeout: 5000,
}) : null;

statisticsPool?.on('error', (error) => {
  console.error('PostgreSQL statistics connection error:', error.code ?? error.name);
});

async function queryStatistics(sql, values) {
  if (!statisticsPool) throw new ApiError(503, 'Configura DATABASE_URL para habilitar las estadísticas de temas.');
  try {
    return await statisticsPool.query(sql, values);
  } catch (error) {
    console.error('PostgreSQL statistics query error:', error.code ?? error.name);
    throw new ApiError(503, 'Las estadísticas de temas no están disponibles ahora.');
  }
}

export async function recordTopicSearch(topic) {
  if (!statisticsPool) return;

  const normalized = topic.toLocaleLowerCase('es').normalize('NFC').replace(/\s+/gu, ' ').trim();
  await queryStatistics(`
    INSERT INTO topic_statistics (topic, total_searches)
    VALUES ($1, 1)
    ON CONFLICT (topic) DO UPDATE SET
      total_searches = topic_statistics.total_searches + 1,
      updated_at = NOW()
  `, [normalized]);
}

export async function listTopicStatistics(limit = null) {
  const { rows } = await queryStatistics(`
    SELECT topic, total_searches, updated_at
    FROM topic_statistics
    ORDER BY total_searches DESC, topic ASC
    LIMIT $1
  `, [limit]);
  return rows;
}
