import pg from 'pg';

// Credenziali lette dalle variabili PG* standard (PGHOST, PGUSER, ...)
export const pool = new pg.Pool({
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 5_000,       // nessuna query puo' bloccare il server
  query_timeout: 6_000,
});

pool.on('error', (err) => console.error('[db] errore pool:', err.message));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id             BIGSERIAL PRIMARY KEY,
  username       VARCHAR(20)  NOT NULL,
  password_hash  TEXT         NOT NULL,
  tier           VARCHAR(10)  NOT NULL DEFAULT 'guest' CHECK (tier IN ('guest', 'premium')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_login_at  TIMESTAMPTZ,
  CONSTRAINT username_format CHECK (username ~ '^[A-Za-z0-9_]{3,20}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username));
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;
-- verifica in due passaggi (twofa.js): segreto cifrato AES-GCM, hash dei codici di recupero
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_recovery TEXT[];

CREATE TABLE IF NOT EXISTS scores (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id      VARCHAR(32) NOT NULL,
  score        INTEGER     NOT NULL CHECK (score >= 0),
  duration_ms  INTEGER     NOT NULL CHECK (duration_ms >= 0),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scores_game_score_idx ON scores (game_id, score DESC);
CREATE INDEX IF NOT EXISTS scores_user_idx ON scores (user_id, game_id);

CREATE TABLE IF NOT EXISTS auth_events (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  event       VARCHAR(32) NOT NULL,
  ip          INET,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_events_user_idx ON auth_events (user_id, created_at DESC);
`;

// extra: schemi dei moduli (es. forum.js), applicati sotto lo stesso lock
export async function migrate(...extra) {
  // lock advisory: sicuro anche con piu' repliche dell'app
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(4242)');
    await client.query(SCHEMA);
    for (const sql of extra) await client.query(sql);
  } finally {
    await client.query('SELECT pg_advisory_unlock(4242)').catch(() => {});
    client.release();
  }
}

// Tutte le query sono parametrizzate: nessuna concatenazione di input utente (no SQL injection)
export const q = (text, params) => pool.query(text, params);
