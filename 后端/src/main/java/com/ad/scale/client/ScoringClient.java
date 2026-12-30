package com.ad.scale.client;

import org.springframework.stereotype.Component;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * 计分服务客户端 - 调用算法模块的 Node.js HTTP 服务
 * 
 * 算法服务地址: http://localhost:3001
 * 启动方式: cd 算法 && node integration/server.js
 */
@Component
public class ScoringClient {
    
    private static final String SCORING_SERVICE_URL = "http://localhost:3001";
    private final HttpClient httpClient;
    
    public ScoringClient() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }
    
    /**
     * 获取所有量表列表
     */
    public String listForms() throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(SCORING_SERVICE_URL + "/api/forms"))
                .GET()
                .header("Content-Type", "application/json")
                .build();
        
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        return response.body();
    }
    
    /**
     * 获取指定量表的配置
     */
    public String getFormSchema(String formId) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(SCORING_SERVICE_URL + "/api/forms/" + formId))
                .GET()
                .header("Content-Type", "application/json")
                .build();
        
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        return response.body();
    }
    
    /**
     * 单卷计分（SCD/MMSE/MoCA-B/FAQ/PSQI）
     * 
     * @param formId 量表ID
     * @param requestBody JSON: {formId, response, subject}
     */
    public String score(String formId, String requestBody) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(SCORING_SERVICE_URL + "/api/score"))
                .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                .header("Content-Type", "application/json")
                .build();
        
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        return response.body();
    }
    
    /**
     * CDR 多卷计分
     * 
     * @param formId 量表ID (cdr_rating)
     * @param requestBody JSON: {formId, responses[], subject}
     */
    public String scoreCase(String formId, String requestBody) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(SCORING_SERVICE_URL + "/api/score-case"))
                .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                .header("Content-Type", "application/json")
                .build();
        
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        return response.body();
    }
}
