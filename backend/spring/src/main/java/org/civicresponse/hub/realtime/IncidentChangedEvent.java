package org.civicresponse.hub.realtime;

import org.civicresponse.hub.api.IncidentResponse;

public record IncidentChangedEvent(String type, IncidentResponse incident) {
}
