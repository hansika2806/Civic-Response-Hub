package org.civicresponse.hub.api;

import jakarta.validation.constraints.Size;
import org.civicresponse.hub.domain.IncidentStatus;

public record UpdateIncidentRequest(
        IncidentStatus status,
        @Size(max = 100) String assignedTo,
        @Size(max = 1000) String staffNote) {
    public boolean isEmpty() {
        return status == null && assignedTo == null && staffNote == null;
    }
}
