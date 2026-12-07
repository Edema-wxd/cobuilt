import { query, queryOne } from '../db';

/**
 * The media library (docs/media-library.md): every image already on the site,
 * so an editor can reuse one rather than upload it again.
 *
 * There is no table of its own. Images are read from where they are used:
 * standalone uploads (the `news_images` table, which holds every upload made
 * through the library, whatever field it was for), gallery photographs,
 * article and project covers and sharing images, leadership portraits,
 * passport photographs, and video and tour thumbnails. One address used in
 * several places is one entry, listing each use. Deleted articles and
 * projects do not count as uses.
 */

export const LIBRARY_KINDS = ['upload', 'gallery', 'news', 'project', 'leadership', 'passport', 'video', 'tour'] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export const LIBRARY_PAGE_SIZE = 24;

export interface LibraryUse {
  kind: LibraryKind;
  label: string;
}

export interface LibraryImage {
  url: string;
  /** The most recent description written for this image anywhere, if any. */
  alt: string | null;
  uses: LibraryUse[];
  /** When it was last added or used, ISO. */
  lastUsedAt: string;
}

export interface LibraryQuery {
  q?: string;
  kind?: LibraryKind | '';
  /** Only https:// addresses: for fields that do not take site paths. */
  httpsOnly?: boolean;
  page?: number;
  pageSize?: number;
}

/** Every use of every image: one row per place an address appears. */
const USES = `
  SELECT i.url, NULL::text AS alt, i.name AS label, 'upload' AS kind, i.created_at AS at
    FROM news_images i
  UNION ALL
  SELECT g.image_url, g.alt_text, a.title, 'gallery', g.created_at
    FROM gallery_images g JOIN gallery_albums a ON a.id = g.album_id
  UNION ALL
  SELECT n.featured_image_url, n.cover_alt, n.title, 'news', n.updated_at
    FROM news_articles n WHERE n.deleted_at IS NULL
  UNION ALL
  SELECT n.og_image_url, NULL, n.title, 'news', n.updated_at
    FROM news_articles n WHERE n.deleted_at IS NULL
  UNION ALL
  SELECT p.featured_image_url, NULL, p.title, 'project', p.updated_at
    FROM projects p WHERE p.deleted_at IS NULL
  UNION ALL
  SELECT p.open_graph_image_url, NULL, p.title, 'project', p.updated_at
    FROM projects p WHERE p.deleted_at IS NULL
  UNION ALL
  SELECT l.photo_url, l.photo_alt, l.full_name, 'leadership', l.updated_at
    FROM leadership l
  UNION ALL
  SELECT photo.url, NULL, p.title || COALESCE(': ' || NULLIF(btrim(m.title), ''), ''), 'passport', m.updated_at
    FROM passport_milestones m
    JOIN projects p ON p.id = m.project_id AND p.deleted_at IS NULL
    CROSS JOIN LATERAL unnest(m.photo_urls) AS photo(url)
  UNION ALL
  SELECT v.thumbnail_url, NULL, v.title, 'video', v.updated_at
    FROM videos v
  UNION ALL
  SELECT t.thumbnail_url, NULL, t.tour_name, 'tour', t.updated_at
    FROM virtual_tours t
`;

/** Escapes LIKE's wildcards so a search for "50%" means those characters. */
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

interface LibraryRow {
  url: string;
  alt: string | null;
  uses: { kind: LibraryKind; label: string }[];
  last_used_at: Date;
  total: string;
}

export async function listLibrary(options: LibraryQuery = {}): Promise<{ results: LibraryImage[]; total: number }> {
  const q = options.q?.trim() ?? '';
  const pageSize = Math.min(Math.max(options.pageSize ?? LIBRARY_PAGE_SIZE, 1), 100);
  const page = Math.max(options.page ?? 1, 1);

  const { rows } = await query<LibraryRow>(
    `WITH uses AS (
       SELECT btrim(url) AS url, NULLIF(btrim(alt), '') AS alt, COALESCE(NULLIF(btrim(label), ''), 'Untitled') AS label,
              kind, at
         FROM (${USES}) u
        WHERE url IS NOT NULL AND btrim(url) <> ''
          AND (btrim(url) LIKE 'https://%' OR (NOT $3 AND btrim(url) LIKE '/%' AND btrim(url) NOT LIKE '//%'))
     )
     SELECT url,
            (array_agg(alt ORDER BY at DESC) FILTER (WHERE alt IS NOT NULL))[1] AS alt,
            jsonb_agg(DISTINCT jsonb_build_object('kind', kind, 'label', label)) AS uses,
            max(at) AS last_used_at,
            count(*) OVER () AS total
       FROM uses
      GROUP BY url
     HAVING ($1 = '' OR bool_or(url ILIKE $2 OR label ILIKE $2 OR COALESCE(alt, '') ILIKE $2))
        AND ($4 = '' OR bool_or(kind = $4))
      ORDER BY max(at) DESC, url
      LIMIT $5 OFFSET $6`,
    [q, likePattern(q), options.httpsOnly ?? false, options.kind ?? '', pageSize, (page - 1) * pageSize],
  );

  return {
    total: rows.length ? Number(rows[0]!.total) : 0,
    results: rows.map((row) => ({
      url: row.url,
      alt: row.alt,
      uses: row.uses,
      lastUsedAt: new Date(row.last_used_at).toISOString(),
    })),
  };
}

/** Records an image uploaded through the library. A repeated key keeps one row. */
export async function recordUpload(input: {
  fileKey: string;
  url: string;
  name: string;
  sizeBytes: number;
  uploadedBy: string;
}): Promise<{ id: string; url: string }> {
  const row = await queryOne<{ id: string; url: string }>(
    `INSERT INTO news_images (file_key, url, name, size_bytes, uploaded_by)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (file_key) DO UPDATE SET url = EXCLUDED.url
     RETURNING id, url`,
    [input.fileKey, input.url, input.name, input.sizeBytes, input.uploadedBy],
  );
  return row!;
}
