package com.ad.scale.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonRawValue;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.data.annotation.Id;

public class FormSchema extends BaseEntity {
    @Id
    private Long id;
    private String scaleCode;
    private String scaleName;
    private String configJson;
    private String scoringRules;
    private String scoringVersion;
    private String description;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getScaleCode() { return scaleCode; }
    public void setScaleCode(String scaleCode) { this.scaleCode = scaleCode; }
    public String getScaleName() { return scaleName; }
    public void setScaleName(String scaleName) { this.scaleName = scaleName; }

    // 返回给前端时直接输出 JSON 对象，而不是带转义符的字符串
    @JsonRawValue
    public String getConfigJson() { return configJson; }

    @JsonIgnore
    public void setConfigJson(String configJson) { this.configJson = configJson; }

    /** 接收 configJson：JSON 对象或 JSON 字符串都行 */
    @JsonSetter("configJson")
    public void setConfigJsonNode(JsonNode node) {
        this.configJson = toJsonString(node);
    }

    @JsonRawValue
    public String getScoringRules() { return scoringRules; }

    @JsonIgnore
    public void setScoringRules(String scoringRules) { this.scoringRules = scoringRules; }

    /** 接收 scoringRules：JSON 对象或 JSON 字符串都行 */
    @JsonSetter("scoringRules")
    public void setScoringRulesNode(JsonNode node) {
        this.scoringRules = toJsonString(node);
    }

    public String getScoringVersion() { return scoringVersion; }
    public void setScoringVersion(String scoringVersion) { this.scoringVersion = scoringVersion; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    private static String toJsonString(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        return node.isTextual() ? node.asText() : node.toString();
    }
}