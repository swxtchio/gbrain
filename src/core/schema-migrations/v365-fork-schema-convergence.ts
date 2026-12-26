import type { Migration } from './types.ts';
import { buildIndexesOnlineOrStop } from './helpers.ts';
import { v261 } from './v261-persistence-request-transient-retries.ts';

// Postgres replays the schema blob before migrations, so keep this online index migration-owned; PGLite creates code-edge tables in earlier migrations.
const RESOLVED_CHUNK_INDEX = {
  name: 'idx_code_edges_symbol_resolved_chunk',
  table: 'code_edges_symbol',
  sql: `CREATE INDEX IF NOT EXISTS idx_code_edges_symbol_resolved_chunk
    ON code_edges_symbol (source_id, ((edge_metadata->>'resolved_chunk_id')::int));`,
};

export const v365: Migration = {
  version: 365,
  name: 'fork_schema_convergence',
  idempotent: true,
  transaction: false,
  // Older fork databases already recorded 261 for this index and therefore
  // skipped upstream's retry columns. Reapply that same idempotent DDL here.
  sql: v261.sql,
  handler: engine => buildIndexesOnlineOrStop(engine, 365, [RESOLVED_CHUNK_INDEX]),
};
