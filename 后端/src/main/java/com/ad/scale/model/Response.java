package com.ad.scale.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonRawValue;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.data.annotation.Id;
import java.time.LocalDateTime;

public class Response extends BaseEntity {
    @Id
    private String uuid;
    private String assessmentRecordUuid;
    private Long formSchemaId;
    private Long submittedBy;
    private LocalDateTime submitTime;
    private String responses; // JSON字符串（数据库里是 JSON 列）

    public String getUuid() { return uuid; }
    public void setUuid(String uuid) { this.uuid = uuid; }
    public String getAssessmentRecordUuid() { return assessmentRecordUuid; }
    public void setAssessmentRecordUuid(String assessmentRecordUuid) { this.assessmentRecordUuid = assessmentRecordUuid; }
    public Long getFormSchemaId() { return formSchemaId; }
    public void setFormSchemaId(Long formSchemaId) { this.formSchemaId = formSchemaId; }
    public Long getSubmittedBy() { return submittedBy; }
    public void setSubmittedBy(Long submittedBy) { this.submittedBy = submittedBy; }
    public LocalDateTime getSubmitTime() { return submitTime; }
    public void setSubmitTime(LocalDateTime submitTime) { this.submitTime = submitTime; }

    // 返回给前端时直接把 JSON 吐出去，不要变成带转义符的字符串
    @JsonRawValue
    public String getResponses() { return responses; }

    @JsonIgnore
    public void setResponses(String responses) { this.responses = responses; }

    /**
     * 接收前端/Postman 传来的 responses：
     * 写成 JSON 数组（[{...}]）或写成 JSON 字符串（"[{...}]"）都能收。
     */
    @JsonSetter("responses")
    public void setResponsesJson(JsonNode node) {
        if (node == null || node.isNull()) {
            this.responses = null;
        } else if (node.isTextual()) {
            this.responses = node.asText();
        } else {
            this.responses = node.toString();
        }
    }
}