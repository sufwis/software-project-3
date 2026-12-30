-- 演示数据（虚构，仅供测试）
USE dementia_scale_system;

-- 1. 插入医院
INSERT INTO sys_hospital (hospital_code, hospital_name, address) VALUES
('XW001', '宣武医院', '北京市西城区'),
('PKU001', '北京大学第一医院', '北京市西城区');

-- 2. 插入用户
INSERT INTO sys_user (hospital_id, username, password, real_name, role, phone) VALUES
(1, 'admin', 'admin123', '超级管理员', 1, NULL),
(1, 'doctor_zhang', 'doc123', '张医生', 3, '13800000001'),
(2, 'doctor_li', 'doc456', '李医生', 3, '13800000002');

-- 3. 插入受试者
INSERT INTO subject (uuid, hospital_id, patient_no, name, gender, birth_date, education_years, occupation, marriage, phone, address, family_dementia) VALUES
('a1b2c3d4-e5f6-7890-abcd-ef1234567890', 1, 'P001', '王建国', 1, '1945-03-15', 12, '退休教师', 2, '13900000001', '北京市西城区XX街道', 0),
('b2c3d4e5-f6a7-8901-bcde-f12345678901', 1, 'P002', '李秀英', 2, '1950-08-22', 6, '退休工人', 4, '13900000002', '北京市东城区YY小区', 1);

-- 4. 插入评估记录
INSERT INTO assessment_record (uuid, subject_uuid, doctor_id, hospital_id, assess_time, assess_type, remark) VALUES
('c3d4e5f6-a7b8-9012-cdef-123456789012', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', 2, 1, '2026-12-01 09:30:00', 1, '基线期首次评估'),
('d4e5f6a7-b8c9-0123-defa-234567890123', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', 2, 1, '2026-12-15 14:00:00', 2, '第一次随访');

-- 5. 插入答卷示例（MMSE）
INSERT INTO response (uuid, assessment_record_uuid, form_schema_id, submitted_by, submit_time, responses) VALUES
('e5f6a7b8-c9d0-1234-efab-345678901234', 'c3d4e5f6-a7b8-9012-cdef-123456789012', 1, 2, '2026-12-01 10:15:00',
'[{"item_id":"ORIENTATION_TIME_1","value":1,"state":"ANSWERED"},{"item_id":"ORIENTATION_TIME_2","value":0,"state":"ANSWERED"}]');

-- 6. 插入计分结果
INSERT INTO score (uuid, response_uuid, total_score, result_level, item_scores, scoring_version, calculate_time) VALUES
('f6a7b8c9-d0e1-2345-fabc-456789012345', 'e5f6a7b8-c9d0-1234-efab-345678901234', 1.0, '待完善分级', '{"ORIENTATION_TIME_1":1,"ORIENTATION_TIME_2":0}', 'v1.0', '2026-12-01 10:16:00');

SELECT 'Demo data inserted successfully!' AS status;
