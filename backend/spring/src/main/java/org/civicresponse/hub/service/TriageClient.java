package org.civicresponse.hub.service;

import java.util.List;
import java.time.Duration;
import org.civicresponse.hub.api.AnalyticsSummary;
import org.civicresponse.hub.api.IncidentResponse;
import org.civicresponse.hub.api.CreateIncidentRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class TriageClient {
    private final RestClient client;

    public TriageClient(@Value("${triage.service-url}") String serviceUrl) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(1));
        requestFactory.setReadTimeout(Duration.ofSeconds(2));
        this.client = RestClient.builder().baseUrl(serviceUrl).requestFactory(requestFactory).build();
    }

    public Classification classify(CreateIncidentRequest request) {
        try {
            Classification result = client.post()
                    .uri("/api/classify")
                    .body(new ClassificationRequest(request.title(), request.description(),
                            request.category().name(), request.location()))
                    .retrieve()
                    .body(Classification.class);
            if (result != null) return result;
        } catch (RestClientException ignored) {
            // Reporting remains available even if the optional triage service is offline.
        }
        return new Classification("MEDIUM", List.of("needs-review"), "Triage service unavailable");
    }

    public AnalyticsSummary summarize(List<IncidentResponse> incidents) {
        try {
            AnalyticsSummary result = client.post()
                    .uri("/api/analytics/summary")
                    .body(new AnalyticsRequest(incidents))
                    .retrieve()
                    .body(AnalyticsSummary.class);
            if (result != null) return result;
        } catch (RestClientException ignored) {
            // The caller computes a local summary as a fallback.
        }
        return null;
    }

    public record ClassificationRequest(String title, String description, String category, String location) {}
    public record Classification(String priority, List<String> tags, String summary) {}
    public record AnalyticsRequest(List<IncidentResponse> incidents) {}
}
