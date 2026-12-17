-- Misi Faham Matematik – skema awal (D1 / SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'parent' CHECK (role IN ('parent','admin')),
  pin_hash TEXT,
  consent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE parent_settings (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  settings_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE otp_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used_at INTEGER
);
CREATE INDEX idx_otp_email ON otp_codes(email);

CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  profile_scope_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT,
  revoked_at TEXT
);
CREATE INDEX idx_devices_account ON devices(account_id);

-- Sesi penjaga ('parent') dan sesi peranti kanak-kanak ('device'). Token disimpan hashed.
CREATE TABLE parent_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('parent','device')),
  device_id TEXT REFERENCES devices(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  elevated_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_sessions_account ON parent_sessions(account_id);

CREATE TABLE pairing_tokens (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  link_hash TEXT NOT NULL UNIQUE,
  profile_scope_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','approved','rejected','consumed','expired')),
  claim_hash TEXT UNIQUE,
  device_name TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_pairing_account ON pairing_tokens(account_id);

CREATE TABLE child_profiles (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 4),
  avatar TEXT NOT NULL,
  rank_name TEXT NOT NULL,
  leaderboard_opt_in INTEGER NOT NULL DEFAULT 0,
  settings_json TEXT NOT NULL DEFAULT '{}',
  placement_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE INDEX idx_profiles_account ON child_profiles(account_id);

CREATE TABLE curriculum_versions (
  id TEXT PRIMARY KEY,
  grade INTEGER NOT NULL,
  effective_year INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'belum_disahkan'
);

CREATE TABLE worlds (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  focus TEXT NOT NULL
);

CREATE TABLE skills (
  id TEXT NOT NULL,
  grade INTEGER NOT NULL,
  world_id INTEGER NOT NULL REFERENCES worlds(id),
  name TEXT NOT NULL,
  curriculum_version TEXT NOT NULL REFERENCES curriculum_versions(id),
  curriculum_ref TEXT,
  status TEXT NOT NULL DEFAULT 'belum_disahkan',
  PRIMARY KEY (id, grade)
);

CREATE TABLE levels (
  key TEXT PRIMARY KEY,
  grade INTEGER NOT NULL,
  world_id INTEGER NOT NULL REFERENCES worlds(id),
  level INTEGER NOT NULL,
  skill_id TEXT NOT NULL,
  is_checkpoint INTEGER NOT NULL DEFAULT 0,
  track TEXT NOT NULL DEFAULT 'kurikulum'
);
CREATE INDEX idx_levels_grade ON levels(grade, world_id);

CREATE TABLE question_versions (
  id TEXT PRIMARY KEY,
  content_version TEXT NOT NULL,
  level_key TEXT NOT NULL REFERENCES levels(key),
  idx INTEGER NOT NULL,
  variant INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL,
  kind TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft','review','published')),
  disabled INTEGER NOT NULL DEFAULT 0,
  provenance TEXT NOT NULL DEFAULT 'generator',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_qv_level ON question_versions(level_key, idx);

CREATE TABLE attempts (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('level','practice','placement')),
  level_key TEXT,
  practice_meta TEXT,
  question_ids_json TEXT NOT NULL,
  device_id TEXT,
  client_attempt_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  active_ms INTEGER NOT NULL DEFAULT 0,
  result_json TEXT,
  UNIQUE (profile_id, client_attempt_id)
);
CREATE INDEX idx_attempts_profile ON attempts(profile_id, started_at);

CREATE TABLE answer_events (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  q_index INTEGER NOT NULL,
  try_no INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  error_tag TEXT,
  hint_level INTEGER NOT NULL DEFAULT 0,
  skill_id TEXT NOT NULL,
  areas TEXT NOT NULL,
  is_transfer INTEGER NOT NULL DEFAULT 0,
  response_json TEXT NOT NULL,
  active_ms INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (attempt_id, q_index, try_no)
);
CREATE INDEX idx_events_profile ON answer_events(profile_id, created_at);

CREATE TABLE hint_events (
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  q_index INTEGER NOT NULL,
  level INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, q_index, level)
);

CREATE TABLE skill_mastery (
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  area TEXT NOT NULL,
  status TEXT NOT NULL,
  first_try_correct INTEGER NOT NULL DEFAULT 0,
  independent_items INTEGER NOT NULL DEFAULT 0,
  total_items INTEGER NOT NULL DEFAULT 0,
  sessions INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (profile_id, area)
);

CREATE TABLE level_progress (
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  level_key TEXT NOT NULL,
  best_score INTEGER NOT NULL DEFAULT 0,
  best_stars INTEGER NOT NULL DEFAULT 0,
  completions INTEGER NOT NULL DEFAULT 0,
  passed INTEGER NOT NULL DEFAULT 0,
  first_completed_at INTEGER,
  last_played_at INTEGER,
  PRIMARY KEY (profile_id, level_key)
);

CREATE TABLE review_queue (
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  error_tag TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  interval_idx INTEGER NOT NULL DEFAULT 0,
  misses INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (profile_id, error_tag)
);

CREATE TABLE reward_catalog (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('sticker','accessory','trophy')),
  name TEXT NOT NULL,
  criteria TEXT NOT NULL,
  art TEXT NOT NULL,
  sort INTEGER NOT NULL
);

CREATE TABLE reward_grants (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  reward_id TEXT NOT NULL REFERENCES reward_catalog(id),
  source_key TEXT NOT NULL,
  granted_at INTEGER NOT NULL,
  UNIQUE (profile_id, reward_id),
  UNIQUE (profile_id, source_key)
);

CREATE TABLE xp_ledger (
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  source_key TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (profile_id, source_key)
);

CREATE TABLE leaderboard_events (
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  source_key TEXT NOT NULL,
  grade INTEGER NOT NULL,
  stars INTEGER NOT NULL,
  week_key TEXT NOT NULL,
  month_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (profile_id, source_key)
);
CREATE INDEX idx_lb_week ON leaderboard_events(grade, week_key);
CREATE INDEX idx_lb_month ON leaderboard_events(grade, month_key);

CREATE TABLE certificates (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('world','champion')),
  scope TEXT NOT NULL,
  serial TEXT NOT NULL UNIQUE,
  issued_at INTEGER NOT NULL,
  UNIQUE (profile_id, kind, scope)
);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  actor_account_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  meta_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_time ON audit_events(created_at);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
