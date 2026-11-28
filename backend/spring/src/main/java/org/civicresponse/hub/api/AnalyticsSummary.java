package org.civicresponse.hub.api;

import java.util.Map;

public record AnalyticsSummary(
        long total,
        long open,
        long inProgress,
        long resolved,
        Map<String, Long> byPriority,
        Map<String, Long> byCategory) {
}
