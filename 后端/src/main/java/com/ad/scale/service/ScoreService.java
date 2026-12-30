package com.ad.scale.service;

import com.ad.scale.client.ScoringClient;
import com.ad.scale.model.Score;
import com.ad.scale.repository.ScoreRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class ScoreService {
    @Autowired
    private ScoreRepository scoreRepository;
    
    @Autowired
    private ScoringClient scoringClient;

    public List<Score> getAllScores() {
        return scoreRepository.findAllActive();
    }

    public Optional<Score> getScoreByResponseUuid(String responseUuid) {
        return scoreRepository.findByResponseUuid(responseUuid);
    }

    /**
     * 创建计分结果
     * 注意：Score 的主键 uuid 是手动赋值的，Spring Data JDBC 的 save() 会把它当成"已存在的记录"去走 UPDATE，
     * 数据库里没有这行就会报 IncorrectUpdateSemanticsDataAccessException（500）。
     * 所以新增必须走自定义的 forceInsert；已经存在则更新（同一答卷重复算分不报错）。
     */
    public Score createScore(Score score) {
        // 如果前端没传 uuid，后端自动生成
        if (score.getUuid() == null || score.getUuid().isEmpty()) {
            score.setUuid(java.util.UUID.randomUUID().toString());
        }
        if (score.getCalculateTime() == null) {
            score.setCalculateTime(LocalDateTime.now());
        }

        // 已存在同 uuid 的记录：更新
        Optional<Score> byUuid = scoreRepository.findById(score.getUuid());
        if (byUuid.isPresent()) {
            Score old = byUuid.get();
            copyFields(old, score);
            return scoreRepository.save(old);
        }

        // 同一份答卷只能有一条计分（response_uuid 有唯一约束）：已存在则更新那一条
        if (score.getResponseUuid() != null) {
            Optional<Score> byResponse = scoreRepository.findByResponseUuid(score.getResponseUuid());
            if (byResponse.isPresent()) {
                Score old = byResponse.get();
                copyFields(old, score);
                return scoreRepository.save(old);
            }
        }

        // 不存在：使用自定义 SQL INSERT，绕过 save() 的 UPDATE 误判
        scoreRepository.forceInsert(
            score.getUuid(),
            score.getResponseUuid(),
            score.getTotalScore(),
            score.getResultLevel(),
            score.getItemScores(),
            score.getScoringVersion(),
            score.getCalculateTime()
        );
        return scoreRepository.findById(score.getUuid()).orElse(score);
    }

    private void copyFields(Score target, Score source) {
        target.setTotalScore(source.getTotalScore());
        target.setResultLevel(source.getResultLevel());
        target.setItemScores(source.getItemScores());
        target.setScoringVersion(source.getScoringVersion());
        target.setCalculateTime(source.getCalculateTime());
    }

    /**
     * 调用算法模块自动算分
     * 
     * @param responseUuid 答卷UUID
     * @param formId 量表ID (如 mmse, moca_b, cdr_rating)
     * @param requestBody JSON: {formId, response, subject}
     * @return 计分结果
     */
    public Score calculateScore(String responseUuid, String formId, String requestBody) {
        try {
            // 调用算法服务
            String resultJson = scoringClient.score(formId, requestBody);
            
            // 解析结果并保存（简化处理，实际应解析JSON）
            Score score = new Score();
            score.setUuid(UUID.randomUUID().toString());
            score.setResponseUuid(responseUuid);
            score.setTotalScore(new BigDecimal("0")); // 占位，实际应从resultJson解析
            score.setResultLevel("待完善");
            score.setItemScores(resultJson); // 存储原始结果
            score.setScoringVersion("v1.0");
            score.setCalculateTime(LocalDateTime.now());
            score.setDeleted(0);
            
            return createScore(score);
        } catch (Exception e) {
            throw new RuntimeException("算分失败: " + e.getMessage(), e);
        }
    }
}