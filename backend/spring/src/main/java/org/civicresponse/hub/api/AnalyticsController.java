package org.civicresponse.hub.api;

import org.civicresponse.hub.service.IncidentService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {
    private final IncidentService service;

    public AnalyticsController(IncidentService service) {
        this.service = service;
    }

    @GetMapping("/summary")
    public AnalyticsSummary summary() {
        return service.analytics();
    }
}
