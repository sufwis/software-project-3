-- AD临床前期SCD人群筛查量表系统 - 数据库建表脚本
-- 库名：dementia_scale_system
-- 字符集：utf8mb4，排序规则：utf8mb4_unicode_ci

USE dementia_scale_system;

-- ============================================================
-- 1. 医院表
-- ============================================================
CREATE TABLE IF NOT EXISTS sys_hospital (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    hospital_code VARCHAR(50) UNIQUE NOT NULL COMMENT '医院代号',
    hospital_name VARCHAR(100) NOT NULL COMMENT '医院名称',
    address VARCHAR(255) COMMENT '地址',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted INT DEFAULT 0 COMMENT '逻辑删除: 0-未删除, 1-已删除'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. 用户表
-- ============================================================
CREATE TABLE IF NOT EXISTS sys_user (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    hospital_id BIGINT COMMENT '所属医院ID',
    username VARCHAR(50) UNIQUE NOT NULL COMMENT '账号',
    password VARCHAR(255) NOT NULL COMMENT '加密密码',
    real_name VARCHAR(50) COMMENT '真实姓名',
    role INT NOT NULL DEFAULT 3 COMMENT '角色: 1-超级管理员, 2-医院管理员, 3-医生录入员',
    phone VARCHAR(20) COMMENT '联系电话',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted INT DEFAULT 0 COMMENT '逻辑删除: 0-未删除, 1-已删除',
    FOREIGN KEY (hospital_id) REFERENCES sys_hospital(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. 受试者/患者表（UUID主键）
-- ============================================================
CREATE TABLE IF NOT EXISTS subject (
    uuid VARCHAR(36) PRIMARY KEY COMMENT 'UUID标识符',
    hospital_id BIGINT NOT NULL COMMENT '所属医院ID',
    patient_no VARCHAR(50) COMMENT '病历号',
    name VARCHAR(100) NOT NULL COMMENT '姓名',
    gender INT COMMENT '性别: 1-男, 2-女',
    birth_date DATE COMMENT '出生日期',
    education_years INT COMMENT '受教育年限（影响MMSE等参考分档）',
    occupation VARCHAR(100) COMMENT '职业',
    marriage INT COMMENT '婚姻状态: 1-未婚, 2-已婚, 3-离异, 4-丧偶',
    phone VARCHAR(20) COMMENT '联系电话',
    address VARCHAR(255) COMMENT '住址',
    family_dementia INT COMMENT '痴呆家族史: 0-无, 1-有',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted INT DEFAULT 0 COMMENT '逻辑删除: 0-未删除, 1-已删除',
    FOREIGN KEY (hospital_id) REFERENCES sys_hospital(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 同一家医院内，填写了的患者编号不能重复
CREATE UNIQUE INDEX IF NOT EXISTS idx_subject_hospital_patient_no
ON subject(hospital_id, patient_no)
WHERE patient_no IS NOT NULL AND patient_no <> '';

-- ============================================================
-- 4. 评估主记录表（UUID主键）
-- ============================================================
CREATE TABLE IF NOT EXISTS assessment_record (
    uuid VARCHAR(36) PRIMARY KEY COMMENT 'UUID标识符',
    subject_uuid VARCHAR(36) NOT NULL COMMENT '受试者UUID',
    doctor_id BIGINT COMMENT '操作医生ID',
    hospital_id BIGINT NOT NULL COMMENT '所属医院ID',
    assess_time DATETIME COMMENT '评估时间',
    assess_type INT DEFAULT 1 COMMENT '评估类型: 1-基线期, 2-随访期',
    follow_up_date DATE COMMENT '预计随访日期',
    remark TEXT COMMENT '备注',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted INT DEFAULT 0 COMMENT '逻辑删除: 0-未删除, 1-已删除',
    FOREIGN KEY (subject_uuid) REFERENCES subject(uuid),
    FOREIGN KEY (doctor_id) REFERENCES sys_user(id),
    FOREIGN KEY (hospital_id) REFERENCES sys_hospital(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 方便按患者查询其历次评估记录
CREATE INDEX IF NOT EXISTS idx_assessment_subject
ON assessment_record(subject_uuid);

-- ============================================================
-- 5. 量表配置表（核心创新 - 配置驱动）
-- ============================================================
CREATE TABLE IF NOT EXISTS form_schema (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    scale_code VARCHAR(50) UNIQUE NOT NULL COMMENT '量表编码，如 MMSE, HAMD, CDR',
    scale_name VARCHAR(100) NOT NULL COMMENT '量表名称',
    config_json JSON NOT NULL COMMENT '完整量表配置（条目、选项、计分方式、跳转规则）',
    scoring_rules JSON COMMENT '计分规则（总分计算、分级阈值、教育年限分档）',
    scoring_version VARCHAR(20) COMMENT '规则版本，用于历史分数追溯',
    description TEXT COMMENT '量表说明',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted INT DEFAULT 0 COMMENT '逻辑删除: 0-未删除, 1-已删除'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. 答卷表（UUID主键 = client_uuid，幂等判重）
-- ============================================================
CREATE TABLE IF NOT EXISTS response (
    uuid VARCHAR(36) PRIMARY KEY COMMENT 'client_uuid，由客户端生成，幂等判重用',
    assessment_record_uuid VARCHAR(36) NOT NULL COMMENT '关联评估记录UUID',
    form_schema_id BIGINT NOT NULL COMMENT '关联量表配置ID',
    submitted_by BIGINT COMMENT '提交/录入医生ID',
    submit_time DATETIME COMMENT '提交时间',
    responses JSON NOT NULL COMMENT '答卷内容（每条答案含state: ANSWERED/NA/SKIPPED）',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted INT DEFAULT 0 COMMENT '逻辑删除: 0-未删除, 1-已删除',
    FOREIGN KEY (assessment_record_uuid) REFERENCES assessment_record(uuid),
    FOREIGN KEY (form_schema_id) REFERENCES form_schema(id),
    FOREIGN KEY (submitted_by) REFERENCES sys_user(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 7. 计分结果表（与答卷一对一）
-- ============================================================
CREATE TABLE IF NOT EXISTS score (
    uuid VARCHAR(36) PRIMARY KEY COMMENT 'UUID标识符',
    response_uuid VARCHAR(36) UNIQUE NOT NULL COMMENT '关联答卷UUID',
    total_score DECIMAL(10,1) COMMENT '总分（整数或一位小数）',
    result_level VARCHAR(50) COMMENT '参考分级文本',
    item_scores JSON COMMENT '条目分明细',
    scoring_version VARCHAR(20) COMMENT '所用规则版本',
    calculate_time DATETIME COMMENT '计算时间',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted INT DEFAULT 0 COMMENT '逻辑删除: 0-未删除, 1-已删除',
    FOREIGN KEY (response_uuid) REFERENCES response(uuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
