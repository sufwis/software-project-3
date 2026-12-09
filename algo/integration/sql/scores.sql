-- 老年痴呆症量表输入系统 · 计分相关表结构（配置格式 v0.3 对应）
-- 与《需求分析》5.1 / 后端五表方案兼容：仅对 scores 表做增量，其余四表字段不变。
-- 数据库：SQLite 3（单机，本地文件）

-- ============ 受试者（沿用后端方案，字段不变） ============
CREATE TABLE IF NOT EXISTS subjects (
  subject_uuid TEXT PRIMARY KEY,
  site         TEXT NOT NULL,
  code         TEXT NOT NULL,
  name_abbr    TEXT,
  gender       TEXT,
  birth        TEXT,
  edu_years    INTEGER,
  edu_level    TEXT,                 -- 新增：文盲/小学/中学/大学（MoCA-B 按程度分层）
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  deleted      INTEGER NOT NULL DEFAULT 0
);

-- ============ 量表配置（沿用） ============
CREATE TABLE IF NOT EXISTS form_schemas (
  form_id  TEXT NOT NULL,
  version  INTEGER NOT NULL,
  json     TEXT NOT NULL,
  PRIMARY KEY (form_id, version)
);

-- ============ 答卷（沿用；answers 中每条必须带 state） ============
CREATE TABLE IF NOT EXISTS responses (
  response_uuid  TEXT PRIMARY KEY,
  subject_uuid   TEXT NOT NULL,
  form_id        TEXT NOT NULL,
  form_version   INTEGER NOT NULL,
  respondent_type TEXT,
  status         TEXT NOT NULL,          -- draft / completed
  answers_json   TEXT NOT NULL,          -- [{item_id, value, state}]
  client_uuid    TEXT UNIQUE,            -- 幂等
  case_key       TEXT,                   -- 病例分组键（CDR 三卷共用）
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  deleted        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_responses_subject ON responses(subject_uuid, form_id);

-- ============ 计分结果（v0.3 增量：case 级 + 多指标 + NA 计数） ============
CREATE TABLE IF NOT EXISTS scores (
  score_uuid      TEXT PRIMARY KEY,
  case_key        TEXT,                  -- 病例级：CDR 的三份答卷归到同一个 case_key
  subject_uuid    TEXT,
  form_id         TEXT NOT NULL,
  form_version    INTEGER NOT NULL,
  scoring_version INTEGER NOT NULL,
  inputs_json     TEXT NOT NULL,         -- 参与计分的答卷 uuid 数组
  metrics_json    TEXT NOT NULL,         -- [{key,label,value,unit,primary}]
  grade_json      TEXT,                  -- {text, abnormal, node, band_label, caveat}
  detail_json     TEXT NOT NULL,         -- 逐条目 + 逐规则留痕
  na_count        INTEGER NOT NULL DEFAULT 0,
  skipped_count   INTEGER NOT NULL DEFAULT 0,
  evaluable_count INTEGER NOT NULL DEFAULT 0,
  computed_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scores_case ON scores(case_key);
CREATE INDEX IF NOT EXISTS idx_scores_subject ON scores(subject_uuid, form_id, computed_at);

-- ============ 查询示例 ============
-- 某受试者的全部结果（主指标）
-- SELECT s.form_id, json_extract(m.value, '$.label') AS label,
--        json_extract(m.value, '$.value') AS value, s.grade_json, s.computed_at
-- FROM scores s, json_each(s.metrics_json) m
-- WHERE s.subject_uuid = ? AND json_extract(m.value, '$.primary') = 1
-- ORDER BY s.computed_at DESC;
--
-- 某量表分数分布（按 5 分一段统计主指标）
-- SELECT CAST(json_extract(m.value,'$.value') / 5 AS INTEGER) * 5 AS bucket, COUNT(*) AS n
-- FROM scores s, json_each(s.metrics_json) m
-- WHERE s.form_id = 'mmse' AND json_extract(m.value,'$.primary') = 1
-- GROUP BY bucket ORDER BY bucket;
