import { AsyncLocalStorage } from 'node:async_hooks';
import type { PageReadScope } from '../types.ts';
import { pageReadFilter } from '../search/read-policy-sql.ts';
import { chunkGenerationFilter, requiresSafeChunks, safeChunksFilter, servedTextProjectionFilter } from '../search/safe-chunks.ts';

export interface CodeReadScope extends PageReadScope {
  allSources?: boolean;
}

// Graph SQL is shared by both SQL engines. Keep the request policy across every
// traversal hop, including nested engine calls, without storing it on an engine.
const graphReadPolicy = new AsyncLocalStorage<CodeReadScope>();
export function withGraphReadPolicy<T>(scope: CodeReadScope, run: () => Promise<T>): Promise<T> {
  return graphReadPolicy.run(scope, run);
}

export function codeReadFilter(params: unknown[], scope: CodeReadScope, chunkAlias?: string): string {
  const policy = scope.allSources && scope.sourceIds === undefined ? { ...scope, sourceId: undefined } : scope;
  return [
    pageReadFilter('p', policy, params, true),
    scope.sourceIds?.length === 0 ? 'FALSE' : 'TRUE',
    servedTextProjectionFilter('p'),
    ...(requiresSafeChunks(scope) ? [safeChunksFilter('p'), ...(chunkAlias ? [chunkGenerationFilter('p', chunkAlias)] : [])] : []),
  ].join(' AND ');
}

/** Traversal statements already bind a concrete source; the ambient policy contributes only visibility. */
export function graphChunkReadFilter(): string {
  return codeReadFilter([], graphReadPolicy.getStore() ?? {}, 'content_chunks');
}

export function currentCodeEdgeFilter(edgeAlias: string, resolved: boolean): string {
  const policy = graphReadPolicy.getStore();
  const endpoint = (chunk: string) => `EXISTS (
    SELECT 1 FROM content_chunks cc JOIN pages p ON p.id=cc.page_id
    WHERE cc.id=${chunk} AND ${codeReadFilter([], policy ?? {}, 'cc')}
    ${policy ? `AND p.source_id = ${edgeAlias}.source_id` : ''}
  )`;
  const from = endpoint(`${edgeAlias}.from_chunk_id`);
  if (resolved) return `${from} AND ${endpoint(`${edgeAlias}.to_chunk_id`)}`;
  if (!policy) return from;
  // A symbol edge can be resolved in metadata even without a foreign key.
  const resolvedId = `${edgeAlias}.edge_metadata->>'resolved_chunk_id'`;
  return `${from} AND ((${resolvedId}) IS NULL OR ${endpoint(`((${resolvedId})::int)`)})`;
}
