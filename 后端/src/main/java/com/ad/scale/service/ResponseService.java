package com.ad.scale.service;

import com.ad.scale.model.Response;
import com.ad.scale.repository.ResponseRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Optional;

@Service
public class ResponseService {
    @Autowired
    private ResponseRepository responseRepository;

    public List<Response> getResponsesByAssessment(String assessmentUuid) {
        return responseRepository.findByAssessmentRecordUuid(assessmentUuid);
    }

    public Optional<Response> getResponseByUuid(String uuid) {
        return responseRepository.findByUuidAndNotDeleted(uuid);
    }

    /**
     * 新增答卷 - 支持幂等：按uuid判重，已存在则更新
     */
    public Response createOrUpdateResponse(Response response) {
        // 如果前端没传 uuid，后端自动生成（否则数据库会报 uuid 不能为空）
        if (response.getUuid() == null || response.getUuid().isEmpty()) {
            response.setUuid(java.util.UUID.randomUUID().toString());
        }
        // 先检查是否已存在（幂等）
        Optional<Response> existing = responseRepository.findByUuidAndNotDeleted(response.getUuid());
        if (existing.isPresent()) {
            Response update = existing.get();
            update.setResponses(response.getResponses());
            update.setSubmitTime(response.getSubmitTime());
            return responseRepository.save(update);
        }
        // 不存在：使用自定义 SQL INSERT 绕过 save() 的 UPDATE 误判
        // 这里直接用 save() 但确保 uuid 不为 null 且数据库中确实没有这条记录
        // 不存在：使用自定义 SQL INSERT 绕过 save() 的 UPDATE 误判
        responseRepository.forceInsert(
            response.getUuid(),
            response.getAssessmentRecordUuid(),
            response.getFormSchemaId(),
            response.getSubmittedBy(),
            response.getSubmitTime(),
            response.getResponses()
        );
        return responseRepository.findById(response.getUuid()).orElse(response);
    }
}
