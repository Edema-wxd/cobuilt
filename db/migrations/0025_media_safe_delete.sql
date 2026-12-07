-- 0025_media_safe_delete.sql
-- Safe deletion for the media library (docs/media-library.md).
--
-- `news_images` holds every image uploaded through the library. Deleting one
-- is allowed only when nothing on the site refers to it, and is soft at first:
-- it leaves the library at once, can be restored for a day, and the nightly
-- run then checks again for references before removing the stored file and
-- the row. A reference found by then restores it instead.

ALTER TABLE news_images
  ADD COLUMN deleted_at TIMESTAMPTZ,
  ADD COLUMN deleted_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX idx_news_images_deleted ON news_images (deleted_at) WHERE deleted_at IS NOT NULL;

COMMENT ON TABLE news_images IS
  'Every image uploaded through the media library, whatever field it was for. deleted_at: deleted, removed for good by the nightly run a day later.';
