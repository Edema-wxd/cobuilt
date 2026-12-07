-- 0024_news_blueprint.sql
-- The media centre's articles become Markdown posts built for search, answer
-- engines and AI (docs/news-publishing.md). Everything here is additive: the
-- public predicate stays `published_at IS NOT NULL AND published_at <= NOW()`
-- (with `deleted_at IS NULL`), so the CMS sync, search and every existing
-- query keep working unchanged.

ALTER TABLE news_articles
  -- Search. Each falls back to the field above it when null.
  ADD COLUMN focus_keyword      VARCHAR(80),
  ADD COLUMN keywords           TEXT[]      NOT NULL DEFAULT '{}',
  -- Set only when the article first appeared elsewhere.
  ADD COLUMN canonical_url      VARCHAR(500),
  ADD COLUMN noindex            BOOLEAN     NOT NULL DEFAULT FALSE,

  -- Sharing. The cover is featured_image_url.
  ADD COLUMN cover_alt          VARCHAR(200),
  ADD COLUMN og_title           VARCHAR(120),
  ADD COLUMN og_description     VARCHAR(300),
  ADD COLUMN og_image_url       VARCHAR(500),

  -- Answer and generative engines.
  ADD COLUMN answer             VARCHAR(800),
  ADD COLUMN takeaways          TEXT[]      NOT NULL DEFAULT '{}',
  ADD COLUMN faq                JSONB       NOT NULL DEFAULT '[]'::jsonb,  -- [{ q, a }]
  ADD COLUMN steps              JSONB       NOT NULL DEFAULT '[]'::jsonb,  -- [{ name, text }]
  ADD COLUMN sources            JSONB       NOT NULL DEFAULT '[]'::jsonb,  -- [{ title, url, publisher }]
  ADD COLUMN about              TEXT[]      NOT NULL DEFAULT '{}',

  -- The byline. Blank shows the author account's name.
  ADD COLUMN author_name        VARCHAR(80),
  ADD COLUMN author_role        VARCHAR(120),
  ADD COLUMN author_url         VARCHAR(500),

  -- Unpublishing clears published_at (so the article leaves every public
  -- list at once) and keeps the date here, for when it goes out again.
  ADD COLUMN held_published_at  TIMESTAMPTZ,
  -- Set once an article has had a publish date and never cleared: only an
  -- address that was once live is worth redirecting when the slug changes.
  ADD COLUMN ever_published     BOOLEAN     NOT NULL DEFAULT FALSE,
  -- The visible "Updated" date. Set only when an editor marks a change as
  -- substantive, so a typo fix never makes an article look fresher.
  ADD COLUMN content_updated_at TIMESTAMPTZ,
  ADD COLUMN updated_by         UUID REFERENCES users(id) ON DELETE SET NULL,

  ADD CONSTRAINT news_faq_is_array     CHECK (jsonb_typeof(faq) = 'array'),
  ADD CONSTRAINT news_steps_is_array   CHECK (jsonb_typeof(steps) = 'array'),
  ADD CONSTRAINT news_sources_is_array CHECK (jsonb_typeof(sources) = 'array');

-- The search description's limit rises from 160 to 200; 70 to 160 stays the
-- target the editor's checklist aims for.
ALTER TABLE news_articles ALTER COLUMN meta_description TYPE VARCHAR(200);

ALTER TABLE news_articles DISABLE TRIGGER trg_news_updated_at;
UPDATE news_articles SET ever_published = TRUE WHERE published_at IS NOT NULL;
ALTER TABLE news_articles ENABLE TRIGGER trg_news_updated_at;

-- Every writer (the console, the API, the CMS sync) marks an article as
-- published once it has a date, without having to remember to.
CREATE OR REPLACE FUNCTION news_mark_ever_published() RETURNS trigger AS $$
BEGIN
  IF NEW.published_at IS NOT NULL THEN
    NEW.ever_published := TRUE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_news_ever_published
  BEFORE INSERT OR UPDATE OF published_at ON news_articles
  FOR EACH ROW EXECUTE FUNCTION news_mark_ever_published();

-- Old addresses of renamed articles, answered with a 308 to the current one.
CREATE TABLE news_article_slugs (
  slug        VARCHAR(255) PRIMARY KEY,
  article_id  UUID         NOT NULL REFERENCES news_articles(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_news_article_slugs_article ON news_article_slugs (article_id);

-- Images uploaded from the article editor. A table of its own, so no sweep of
-- unreferenced uploads can ever delete an article's cover.
CREATE TABLE news_images (
  id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  file_key     VARCHAR(255) NOT NULL UNIQUE,
  url          VARCHAR(512) NOT NULL,
  name         VARCHAR(255) NOT NULL,
  size_bytes   INTEGER      NOT NULL,
  uploaded_by  UUID         REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
