package com.ad.scale.repository;

import com.ad.scale.model.Response;
import org.springframework.data.jdbc.repository.query.Modifying;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface ResponseRepository extends ListCrudRepository<Response, String> {
    @Query("SELECT * FROM response WHERE deleted = 0 AND assessment_record_uuid = :assessmentUuid")
    List<Response> findByAssessmentRecordUuid(String assessmentUuid);

    @Query("SELECT * FROM response WHERE uuid = :uuid AND deleted = 0")
    Optional<Response> findByUuidAndNotDeleted(String uuid);

    /**
     * 强制 INSERT（绕过 Spring Data JDBC 的 save() 判重逻辑）
     */
    @Modifying
    @Query("INSERT INTO response (uuid, assessment_record_uuid, form_schema_id, submitted_by, submit_time, responses, create_time, update_time, deleted) VALUES (:uuid, :assessmentRecordUuid, :formSchemaId, :submittedBy, :submitTime, :responses, NOW(), NOW(), 0)")
    int forceInsert(String uuid, String assessmentRecordUuid, Long formSchemaId, Long submittedBy, java.time.LocalDateTime submitTime, String responses);
}
