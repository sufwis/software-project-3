package com.ad.scale.repository;

import com.ad.scale.model.Subject;
import org.springframework.data.jdbc.repository.query.Modifying;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface SubjectRepository extends ListCrudRepository<Subject, String> {
    @Query("SELECT * FROM subject WHERE deleted = 0 AND hospital_id = :hospitalId")
    List<Subject> findByHospitalId(Long hospitalId);

    /**
     * 强制 INSERT（绕过 Spring Data JDBC 的 save() 判重逻辑）
     */
    @Modifying
    @Query("INSERT INTO subject (uuid, hospital_id, patient_no, name, gender, birth_date, education_years, occupation, marriage, phone, address, family_dementia, create_time, update_time, deleted) VALUES (:uuid, :hospitalId, :patientNo, :name, :gender, :birthDate, :educationYears, :occupation, :marriage, :phone, :address, :familyDementia, NOW(), NOW(), 0)")
    int forceInsert(String uuid, Long hospitalId, String patientNo, String name, Integer gender, java.time.LocalDate birthDate, Integer educationYears, String occupation, Integer marriage, String phone, String address, Integer familyDementia);
}
