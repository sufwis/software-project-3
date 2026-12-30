package com.ad.scale.service;

import com.ad.scale.model.Subject;
import com.ad.scale.repository.SubjectRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Optional;

@Service
public class SubjectService {
    @Autowired
    private SubjectRepository subjectRepository;

    public List<Subject> getAllSubjects(Long hospitalId) {
        if (hospitalId != null) {
            return subjectRepository.findByHospitalId(hospitalId);
        }
        return (List<Subject>) subjectRepository.findAll();
    }

    public Subject getSubjectByUuid(String uuid) {
        return subjectRepository.findById(uuid).orElse(null);
    }

    /**
     * 创建受试者 - 使用自定义 INSERT 绕过 Spring Data JDBC 的 save() 判重问题
     */
    public Subject createSubject(Subject subject) {
        // 如果前端没传 uuid，后端自动生成
        if (subject.getUuid() == null || subject.getUuid().isEmpty()) {
            subject.setUuid(java.util.UUID.randomUUID().toString());
        }
        // 幂等检查：已存在则直接返回
        Optional<Subject> existing = subjectRepository.findById(subject.getUuid());
        if (existing.isPresent()) {
            return existing.get();
        }
        // 使用自定义 SQL INSERT，避免 save() 误走 UPDATE 路径
        subjectRepository.forceInsert(
            subject.getUuid(),
            subject.getHospitalId(),
            subject.getPatientNo(),
            subject.getName(),
            subject.getGender(),
            subject.getBirthDate(),
            subject.getEducationYears(),
            subject.getOccupation(),
            subject.getMarriage(),
            subject.getPhone(),
            subject.getAddress(),
            subject.getFamilyDementia()
        );
        return subjectRepository.findById(subject.getUuid()).orElse(subject);
    }

    public Subject updateSubject(String uuid, Subject updated) {
        Subject existing = subjectRepository.findById(uuid).orElse(null);
        if (existing == null) return null;
        existing.setPatientNo(updated.getPatientNo());
        existing.setName(updated.getName());
        existing.setGender(updated.getGender());
        existing.setBirthDate(updated.getBirthDate());
        existing.setEducationYears(updated.getEducationYears());
        existing.setOccupation(updated.getOccupation());
        existing.setMarriage(updated.getMarriage());
        existing.setPhone(updated.getPhone());
        existing.setAddress(updated.getAddress());
        existing.setFamilyDementia(updated.getFamilyDementia());
        return subjectRepository.save(existing);
    }
}
