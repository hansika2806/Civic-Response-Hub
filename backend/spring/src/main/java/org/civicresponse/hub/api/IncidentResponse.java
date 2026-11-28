package org.civicresponse.hub.api;

import java.time.Instant;
import java.util.UUID;
import org.civicresponse.hub.domain.Incident;
import org.civicresponse.hub.domain.IncidentCategory;
import org.civicresponse.hub.domain.IncidentPriority;
import org.civicresponse.hub.domain.IncidentStatus;

public record IncidentResponse(
        UUID id,
        String title,
        String description,
        IncidentCategory category,
        IncidentPriority priority,
        IncidentStatus status,
        String location,
        Double latitude,
        Double longitude,
        String reporterName,
        String assignedTo,
        String triageTags,
        String staffNote,
        Instant createdAt,
        Instant updatedAt) {
    public static IncidentResponse from(Incident incident) {
        return new IncidentResponse(
                incident.getId(), incident.getTitle(), incident.getDescription(),
                incident.getCategory(), incident.getPriority(), incident.getStatus(),
                incident.getLocation(), incident.getLatitude(), incident.getLongitude(),
                incident.getReporterName(), incident.getAssignedTo(), incident.getTriageTags(),
                incident.getStaffNote(), incident.getCreatedAt(), incident.getUpdatedAt());
    }

    public IncidentResponse publicView() {
        return new IncidentResponse(id, title, description, category, priority, status, location,
                latitude, longitude, reporterName, null, triageTags, null, createdAt, updatedAt);
    }
}
