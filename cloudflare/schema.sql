CREATE TABLE IF NOT EXISTS synote_quota (id INTEGER PRIMARY KEY CHECK(id=1), minute_bucket INTEGER NOT NULL, minute_count INTEGER NOT NULL, day_bucket INTEGER NOT NULL, day_count INTEGER NOT NULL);
INSERT OR IGNORE INTO synote_quota VALUES (1,0,0,0,0);

-- Один допущенный анализ = одна запись. Адрес и текст в базу не передаются.
CREATE TABLE IF NOT EXISTS synote_ip_usage (
  visitor TEXT NOT NULL,
  at_sec INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS synote_ip_window ON synote_ip_usage(visitor, at_sec);

-- Обновление общих счётчиков входит в ту же транзакцию, что и INSERT.
CREATE TRIGGER IF NOT EXISTS synote_count_analysis
AFTER INSERT ON synote_ip_usage
BEGIN
  UPDATE synote_quota SET
    minute_count = CASE WHEN minute_bucket = NEW.at_sec/60 THEN minute_count+1 ELSE 1 END,
    day_count = CASE WHEN day_bucket = NEW.at_sec/86400 THEN day_count+1 ELSE 1 END,
    minute_bucket = NEW.at_sec/60,
    day_bucket = NEW.at_sec/86400
  WHERE id=1;
  DELETE FROM synote_ip_usage WHERE at_sec <= NEW.at_sec-86400;
END;
