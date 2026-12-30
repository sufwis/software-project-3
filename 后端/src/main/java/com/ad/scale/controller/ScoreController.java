package com.ad.scale.controller;

import com.ad.scale.model.Score;
import com.ad.scale.service.ScoreService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * 计分结果管理接口
 */
@RestController
@RequestMapping("/api/scores")
public class ScoreController {
    @Autowired
    private ScoreService scoreService;

    /** GET /api/scores - 获取所有计分结果 */
    @GetMapping
    public List<Score> getAll() {
        return scoreService.getAllScores();
    }

    /** GET /api/scores/response/{responseUuid} */
    @GetMapping("/response/{responseUuid}")
    public ResponseEntity<Score> getByResponse(@PathVariable String responseUuid) {
        Optional<Score> s = scoreService.getScoreByResponseUuid(responseUuid);
        return s.map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }

    /** POST /api/scores - 创建计分结果 */
    @PostMapping
    public Score create(@RequestBody Score score) {
        return scoreService.createScore(score);
    }

    /** POST /api/scores/calculate/{responseUuid} - 自动算分（不需要请求体） */
    @PostMapping("/calculate/{responseUuid}")
    public ResponseEntity<Score> calculate(@PathVariable String responseUuid) {
        // TODO: 调用算法模块进行实际算分
        // 当前为占位实现，返回空结果
        Score score = new Score();
        score.setUuid(java.util.UUID.randomUUID().toString());
        score.setResponseUuid(responseUuid);
        score.setTotalScore(new java.math.BigDecimal("0"));
        score.setResultLevel("待完善");
        score.setItemScores("{}");
        score.setScoringVersion("v1.0");
        score.setCalculateTime(java.time.LocalDateTime.now());
        return ResponseEntity.ok(scoreService.createScore(score));
    }
}
