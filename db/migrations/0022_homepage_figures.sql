-- 0022_homepage_figures.sql
-- The landing page's stat band, as the client set it in March 2026:
--   11 projects delivered, 3 under development, 2 future projects, 6 locations.
--
-- These are stored as the overrides an administrator would set at
-- /admin/homepage, so they can be changed there afterwards like any other
-- figure. Units developed is cleared, which hides it: the client's band has
-- four figures. Every other field of the homepage document (hero copy, video,
-- section switches) is left as it is; a database with no homepage document
-- gets one holding only the figures, and the rest reads as "as built"
-- (src/lib/schemas/settings.ts reads the document field by field).

INSERT INTO site_settings (key, value)
VALUES (
  'homepage',
  jsonb_build_object(
    'stats',
    jsonb_build_object(
      'completed', jsonb_build_object('value', 11, 'plus', false),
      'ongoing',   jsonb_build_object('value', 3,  'plus', false),
      'future',    jsonb_build_object('value', 2,  'plus', false),
      'units',     NULL,
      'locations', jsonb_build_object('value', 6,  'plus', false)
    )
  )
)
ON CONFLICT (key) DO UPDATE SET
  value = jsonb_set(
    site_settings.value,
    '{stats}',
    COALESCE(
      CASE WHEN jsonb_typeof(site_settings.value -> 'stats') = 'object'
           THEN site_settings.value -> 'stats' END,
      '{}'::jsonb
    ) || (EXCLUDED.value -> 'stats')
  ),
  updated_at = NOW();
