package com.ad.scale.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonRawValue;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.data.annotation.Id;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public class Score extends BaseEntity {
    @Id
    private String uuid;
    private String responseUuid;
    private BigDecimal totalScore;
    private String resultLevel;
    private String itemScores; // JSON: 条目分明细
    private String scoringVersion;
    private LocalDateTime calculateTime;

    public String getUuid() { return uuid; }
    public void setUuid(String uuid) { this.uuid = uuid; }
    public String getResponseUuid() { return responseUuid; }
    public void setResponseUuid(String responseUuid) { this.responseUuid = responseUuid; }
    public BigDecimal getTotalScore() { return totalScore; }
    public void setTotalScore(BigDecimal totalScore) { this.totalScore = totalScore; }
    public String getResultLevel() { return resultLevel; }
    public void setResultLevel(String resultLevel) { this.resultLevel = resultLevel; }

    // 返回给前端时直接输出 JSON，不要带转义符
    @JsonRawValue
    public String getItemScores() { return itemScores; }

    @JsonIgnore
    public void setItemScores(String itemScores) { this.itemScores = itemScores; }

    /** 接收 itemScores：JSON 对象/数组或 JSON 字符串都行 */
    @JsonSetter("itemScores")
    public void setItemScoresJson(JsonNode node) {
        if (node == null || node.isNull()) {
            this.itemScores = null;
        } else if (node.isTextual()) {
            this.itemScores = node.asText();
        } else {
            this.itemScores = node.toString();
        }
    }

    public String getScoringVersion() { return scoringVersion; }
    public void setScoringVersion(String scoringVersion) { this.scoringVersion = scoringVersion; }
    public LocalDateTime getCalculateTime() { return calculateTime; }
    public void setCalculateTime(LocalDateTime calculateTime) { this.calculateTime = calculateTime; }
}