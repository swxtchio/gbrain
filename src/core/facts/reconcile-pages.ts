import type { BrainEngine } from '../engine.ts';
import { FACTS_FENCE_BEGIN, FACTS_FENCE_END } from '../facts-fence.ts';

/** Discovery must keep removed and broken fences eligible without transferring unrelated bodies. */
export async function selectFactsReconcileSlugs(engine: BrainEngine, sourceId: string): Promise<string[]> {
  const rows = await engine.executeRaw<{ slug: string }>(
    `SELECT p.slug FROM pages p
      WHERE p.source_id = $1 AND p.deleted_at IS NULL
        AND (p.compiled_truth LIKE $2 OR p.compiled_truth LIKE $3
          OR p.timeline LIKE $2 OR p.timeline LIKE $3
          OR EXISTS (SELECT 1 FROM page_body_manifest m
            JOIN page_segment_texts t ON t.source_id = m.source_id AND t.sha256 = m.sha256
            WHERE m.page_id = p.id AND m.source_id = p.source_id
              AND m.gen_to IS NULL AND m.staging_id IS NULL
              AND (m.facts_slots <> '[]'::jsonb
                OR (m.cut_kind = 'forced' AND get_byte(t.body, length(t.body) - 1) <> 10)
                OR position($4::bytea in t.body) > 0 OR position($5::bytea in t.body) > 0))
          OR EXISTS (SELECT 1 FROM facts f
            WHERE f.source_id = p.source_id AND f.source_markdown_slug = p.slug
              AND COALESCE(f.source, '') NOT LIKE 'cli:%'
              AND NOT (f.row_num IS NULL AND f.expired_at IS NOT NULL)))
      ORDER BY p.slug`,
    [sourceId, `%${FACTS_FENCE_BEGIN}%`, `%${FACTS_FENCE_END}%`, Buffer.from(FACTS_FENCE_BEGIN, 'utf8'), Buffer.from(FACTS_FENCE_END, 'utf8')],
  );
  return rows.map(row => row.slug);
}
