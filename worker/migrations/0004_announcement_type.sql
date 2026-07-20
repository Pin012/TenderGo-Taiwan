ALTER TABLE tenders ADD COLUMN announcement_type TEXT NOT NULL DEFAULT 'tender';

DROP INDEX IF EXISTS idx_tenders_unique_tender_title;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenders_unique_announcement_version
ON tenders (tender_id, title, announcement_type, source_hash);

CREATE INDEX IF NOT EXISTS idx_tenders_announcement_type
ON tenders (announcement_type);
