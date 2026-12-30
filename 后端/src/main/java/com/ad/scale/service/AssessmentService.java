package com.ad.scale.service;

import com.ad.scale.model.AssessmentRecord;
import com.ad.scale.repository.AssessmentRecordRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Optional;

@Service
public class AssessmentService {
    @Autowired
    private AssessmentRecordRepository assessmentRecordRepository;

    public List<AssessmentRecord> getAllAssessments(Long hospitalId) {
        if (hospitalId != null) {
            return assessmentRecordRepository.findByHospitalId(hospitalId);
        }
        return (List<AssessmentRecord>) assessmentRecordRepository.findAll();
    }

    public List<AssessmentRecord> getAssessmentsBySubject(String subjectUuid) {
        return assessmentRecordRepository.findBySubjectUuid(subjectUuid);
    }

    /**
     * 创建评估记录 - 使用自定义 INSERT 绕过 Spring Data JDBC 的 save() 判重问题
     */
    public AssessmentRecord createAssessment(AssessmentRecord record) {
        // 如果前端没传 uuid，后端自动生成
        if (record.getUuid() == null || record.getUuid().isEmpty()) {
            record.setUuid(java.util.UUID.randomUUID().toString());
        }
        // 幂等检查：已存在则直接返回
        Optional<AssessmentRecord> existing = assessmentRecordRepository.findById(record.getUuid());
        if (existing.isPresent()) {
            return existing.get();
        }
        // 使用自定义 SQL INSERT
        assessmentRecordRepository.forceInsert(
            record.getUuid(),
            record.getSubjectUuid(),
            record.getDoctorId(),
            record.getHospitalId(),
            record.getAssessTime(),
            record.getAssessType(),
            record.getFollowUpDate(),
            record.getRemark()
        );
        return assessmentRecordRepository.findById(record.getUuid()).orElse(record);
    }
}
