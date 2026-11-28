import pg from 'pg';
import { databaseUrl } from './env.js';
import { ApiError } from './pdf.js';

const connectionString = databaseUrl();
const statisticsPool = connectionString ? new pg.Pool({
  connectionString,
  max: 5,
  connectionTimeoutMillis: 3000,
  query_timeout: 5000,
  enableChannelBinding: true,
}) : null;

statisticsPool?.on('error', (error) => {
  console.error('PostgreSQL statistics connection error:', error.code ?? error.name);
});

export async function recordTopicSearch(topic) {
  if (!statisticsPool) return;

  const normalized = topic.toLocaleLowerCase('es').normalize('NFC').replace(/\s+/gu, ' ').trim();
  try {
    await statisticsPool.query(`
      INSERT INTO topic_statistics (topic, total_searches)
      VALUES ($1, 1)
      ON CONFLICT (topic) DO UPDATE SET
        total_searches = topic_statistics.total_searches + 1,
        updated_at = NOW()
    `, [normalized]);
  } catch (error) {
    console.error('PostgreSQL statistics write error:', error.code ?? error.name);
  }
}

export async function listTopicStatistics(limit = null) {
  if (!statisticsPool) throw new ApiError(503, 'Configura DATABASE_URL para habilitar las estadísticas de temas.');

  try {
    const { rows } = await statisticsPool.query(`
      SELECT topic, total_searches, updated_at
      FROM topic_statistics
      ORDER BY total_searches DESC, topic ASC
      LIMIT $1
    `, [limit]);
    return rows;
  } catch (error) {
    console.error('PostgreSQL statistics read error:', error.code ?? error.name);
    throw new ApiError(503, 'Las estadísticas de temas no están disponibles ahora.');
  }
}
