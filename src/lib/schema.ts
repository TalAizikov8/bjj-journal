export const SCHEMA_SQL = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE user_preferences (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE seed_runs (
  key TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  type TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_created ON audit_log(created_at);

CREATE TABLE systems (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  parent_id TEXT REFERENCES systems(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_systems_parent ON systems(parent_id, sort_order);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  system_id TEXT NOT NULL REFERENCES systems(id) ON DELETE RESTRICT,
  parent_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (system_id, slug)
);
CREATE INDEX idx_categories_system ON categories(system_id, sort_order);
CREATE INDEX idx_categories_parent ON categories(parent_id, sort_order);

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE techniques (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  alternate_names TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL DEFAULT '',
  explanation TEXT NOT NULL DEFAULT '',
  steps TEXT NOT NULL DEFAULT '[]',
  key_details TEXT NOT NULL DEFAULT '[]',
  common_mistakes TEXT NOT NULL DEFAULT '[]',
  technique_types TEXT NOT NULL DEFAULT '[]',
  gi_status TEXT NOT NULL DEFAULT 'both' CHECK (gi_status IN ('gi', 'nogi', 'both')),
  difficulty TEXT NOT NULL DEFAULT 'unspecified',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  cover_media_id TEXT,
  is_example INTEGER NOT NULL DEFAULT 0 CHECK (is_example IN (0, 1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_techniques_status ON techniques(status);
CREATE INDEX idx_techniques_name ON techniques(name);

CREATE TABLE slug_redirects (
  entity_type TEXT NOT NULL,
  slug TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (entity_type, slug)
);

CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  class_date TEXT NOT NULL CHECK (class_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  start_time TEXT,
  end_time TEXT,
  class_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('planned', 'completed', 'cancelled')),
  description TEXT NOT NULL DEFAULT '',
  objectives TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  warmup_notes TEXT NOT NULL DEFAULT '',
  reflections TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  is_example INTEGER NOT NULL DEFAULT 0 CHECK (is_example IN (0, 1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_classes_date ON classes(class_date);
CREATE INDEX idx_classes_status ON classes(status, class_date);

CREATE TABLE class_instructors (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  UNIQUE (class_id, label)
);

CREATE TABLE class_techniques (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL,
  class_specific_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE (class_id, technique_id)
);
CREATE INDEX idx_ct_technique ON class_techniques(technique_id);
CREATE INDEX idx_ct_class ON class_techniques(class_id, sort_order);

CREATE TABLE technique_systems (
  technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  system_id TEXT NOT NULL REFERENCES systems(id) ON DELETE RESTRICT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  PRIMARY KEY (technique_id, system_id)
);

CREATE TABLE technique_categories (
  technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  PRIMARY KEY (technique_id, category_id)
);

CREATE TABLE technique_tags (
  technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (technique_id, tag_id)
);

CREATE TABLE technique_videos (
  id TEXT PRIMARY KEY,
  technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  video_type TEXT NOT NULL DEFAULT 'main',
  storage_provider TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  thumbnail_key TEXT,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  duration_seconds REAL,
  width INTEGER,
  height INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  upload_status TEXT NOT NULL DEFAULT 'ready' CHECK (upload_status IN ('uploading', 'ready', 'failed', 'processing')),
  timestamp_notes TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_videos_technique ON technique_videos(technique_id, sort_order);

CREATE TABLE technique_media (
  id TEXT PRIMARY KEY,
  technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  step_id TEXT,
  media_type TEXT NOT NULL,
  storage_provider TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_media_technique ON technique_media(technique_id);

CREATE TABLE technique_relations (
  id TEXT PRIMARY KEY,
  source_technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  target_technique_id TEXT NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE (source_technique_id, target_technique_id, relation_type),
  CHECK (source_technique_id <> target_technique_id)
);
CREATE INDEX idx_rel_target ON technique_relations(target_technique_id);

CREATE TABLE saved_views (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  entity TEXT NOT NULL,
  query TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE media_deletions (
  id TEXT PRIMARY KEY,
  storage_provider TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE VIRTUAL TABLE technique_search USING fts5(
  technique_id UNINDEXED,
  name,
  body,
  tokenize = 'porter unicode61'
);

CREATE VIRTUAL TABLE class_search USING fts5(
  class_id UNINDEXED,
  title,
  body,
  tokenize = 'porter unicode61'
);
`;
