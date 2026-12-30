package com.ad.scale.repository;

import com.ad.scale.model.Score;
import org.springframework.data.jdbc.repository.query.Modifying;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface ScoreRepository extends ListCrudRepository<Score, String> {
    @Query("SELECT * FROM score WHERE deleted = 0 AND response_uuid = :responseUuid")
    Optional<Score> findByResponseUuid(String responseUuid);

    @Query("SELECT * FROM score WHERE deleted = 0")
    List<Score> findAllActive();

    /**
     * 强制 INSERT（绕过 Spring Data JDBC 的 save() 判重逻辑）
     */
    @Modifying
    @Query("INSERT INTO score (uuid, response_uuid, total_score, result_level, item_scores, scoring_version, calculate_time, create_time, update_time, deleted) VALUES (:uuid, :responseUuid, :totalScore, :resultLevel, :itemScores, :scoringVersion, :calculateTime, NOW(), NOW(), 0)")
    int forceInsert(String uuid, String responseUuid, java.math.BigDecimal totalScore, String resultLevel, String itemScores, String scoringVersion, java.time.LocalDateTime calculateTime);
}
