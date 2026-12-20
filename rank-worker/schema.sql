-- CYBER ARCADE global ranking — D1 schema.
-- One row per (game, uid): each player keeps only their personal best, so the table stays tiny.
CREATE TABLE IF NOT EXISTS scores (
  game    TEXT    NOT NULL,
  uid     TEXT    NOT NULL,
  name    TEXT    NOT NULL,
  score   INTEGER NOT NULL,
  level   INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (game, uid)
);
CREATE INDEX IF NOT EXISTS idx_scores_game_score ON scores (game, score DESC);
