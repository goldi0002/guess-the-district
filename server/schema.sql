-- One number per day and kind of result, never a row about a player.
-- kind: 'normal' or 'hard' (value: tries needed, or 'X' for not found), 'first' (value: id of a wrong first guess),
--       or 'start' for games begun (value: 'normal' or 'hard')
CREATE TABLE IF NOT EXISTS counts (
  day INTEGER NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, kind, value)
) WITHOUT ROWID;

-- Random receipts, so a result sent twice counts once. Deleted after a few days.
CREATE TABLE IF NOT EXISTS receipts (
  day INTEGER NOT NULL,
  receipt TEXT NOT NULL,
  PRIMARY KEY (day, receipt)
) WITHOUT ROWID;
