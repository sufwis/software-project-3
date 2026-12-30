package com.ad.scale.repository;

import com.ad.scale.model.AssessmentRecord;
import org.springframework.data.jdbc.repository.query.Modifying;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface AssessmentRecordRepository extends ListCrudRepository<AssessmentRecord, String> {
    @Query("SELECT * FROM assessment_record WHERE deleted = 0 AND subject_uuid = :subjectUuid")
    List<AssessmentRecord> findBySubjectUuid(String subjectUuid);

    @Query("SELECT * FROM assessment_record WHERE deleted = 0 AND hospital_id = :hospitalId")
    List<AssessmentRecord> findByHospitalId(Long hospitalId);

    /**
     * 强制 INSERT（绕过 Spring Data JDBC 的 save() 判重逻辑）
     */
    @Modifying
    @Query("INSERT INTO assessment_record (uuid, subject_uuid, doctor_id, hospital_id, assess_time, assess_type, follow_up_date, remark, create_time, update_time, deleted) VALUES (:uuid, :subjectUuid, :doctorId, :hospitalId, :assessTime, :assessType, :followUpDate, :remark, NOW(), NOW(), 0)")
    int forceInsert(String uuid, String subjectUuid, Long doctorId, Long hospitalId, java.time.LocalDateTime assessTime, Integer assessType, java.time.LocalDate followUpDate, String remark);
}
