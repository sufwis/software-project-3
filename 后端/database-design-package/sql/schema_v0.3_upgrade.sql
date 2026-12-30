-- AD临床前期SCD人群筛查量表系统 - 数据库升级脚本（对接算法 v0.3）
-- 执行前请备份现有数据

USE dementia_scale_system;

-- ============================================================
-- 1. 升级 form_schema 表：增加 scoring_version 字段（如已存在则跳过）
-- ============================================================
ALTER TABLE form_schema ADD COLUMN IF NOT EXISTS scoring_version VARCHAR(20) COMMENT '计分规则版本';

-- ============================================================
-- 2. 升级 score 表：增加算法 v0.3 所需字段
-- ============================================================
ALTER TABLE score ADD COLUMN IF NOT EXISTS case_key VARCHAR(36) COMMENT '病例级标识（CDR多卷合并用）';
ALTER TABLE score ADD COLUMN IF NOT EXISTS inputs_json TEXT COMMENT '参与计分的答卷uuid数组';
ALTER TABLE score ADD COLUMN IF NOT EXISTS metrics_json TEXT COMMENT '[{key,label,value,unit,primary}]';
ALTER TABLE score ADD COLUMN IF NOT EXISTS grade_json TEXT COMMENT '{text,abnormal,node,band_label,caveat}';
ALTER TABLE score ADD COLUMN IF NOT EXISTS detail_json TEXT COMMENT '逐条目+逐规则留痕';
ALTER TABLE score ADD COLUMN IF NOT EXISTS na_count INT DEFAULT 0 COMMENT 'NA条目数';
ALTER TABLE score ADD COLUMN IF NOT EXISTS skipped_count INT DEFAULT 0 COMMENT '跳过条目数';
ALTER TABLE score ADD COLUMN IF NOT EXISTS evaluable_count INT DEFAULT 0 COMMENT '可评条目数';

-- ============================================================
-- 3. 升级 response 表：增加 case_key 字段（CDR三卷共用）
-- ============================================================
ALTER TABLE response ADD COLUMN IF NOT EXISTS case_key VARCHAR(36) COMMENT '病例分组键（CDR三卷共用）';

-- ============================================================
-- 4. 创建索引
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_scores_case ON score(case_key);
CREATE INDEX IF NOT EXISTS idx_scores_subject ON score(response_uuid);
CREATE INDEX IF NOT EXISTS idx_responses_case ON response(case_key);

SELECT 'Schema upgraded to v0.3 successfully!' AS status;
