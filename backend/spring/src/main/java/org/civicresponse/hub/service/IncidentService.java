package org.civicresponse.hub.service;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.civicresponse.hub.api.AnalyticsSummary;
import org.civicresponse.hub.api.CreateIncidentRequest;
import org.civicresponse.hub.api.IncidentResponse;
import org.civicresponse.hub.api.UpdateIncidentRequest;
import org.civicresponse.hub.domain.Incident;
import org.civicresponse.hub.domain.IncidentCategory;
import org.civicresponse.hub.domain.IncidentPriority;
import org.civicresponse.hub.domain.IncidentStatus;
import org.civicresponse.hub.realtime.IncidentChangedEvent;
import org.civicresponse.hub.repository.IncidentRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class IncidentService {
    private final IncidentRepository repository;
    private final TriageClient triageClient;
    private final ApplicationEventPublisher eventPublisher;

    public IncidentService(IncidentRepository repository, TriageClient triageClient,
                           ApplicationEventPublisher eventPublisher) {
        this.repository = repository;
        this.triageClient = triageClient;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public List<IncidentResponse> list() {
        return repository.findAllByOrderByCreatedAtDesc().stream().map(IncidentResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<IncidentResponse> listMine(UUID reporterUserId) {
        return repository.findAllByReporterUserIdOrderByCreatedAtDesc(reporterUserId)
                .stream().map(IncidentResponse::from).toList();
    }

    @Transactional
    public IncidentResponse create(CreateIncidentRequest request, UUID reporterUserId) {
        var triage = triageClient.classify(request);
        Incident incident = new Incident();
        incident.setTitle(request.title().trim());
        incident.setDescription(request.description().trim());
        incident.setCategory(request.category());
        incident.setPriority(parsePriority(triage.priority()));
        incident.setStatus(IncidentStatus.REPORTED);
        incident.setLocation(request.location().trim());
        incident.setLatitude(request.latitude());
        incident.setLongitude(request.longitude());
        incident.setReporterName(blankToDefault(request.reporterName(), "Community member"));
        incident.setReporterUserId(reporterUserId);
        incident.setTriageTags(String.join(",", triage.tags()));
        IncidentResponse response = IncidentResponse.from(repository.saveAndFlush(incident));
        eventPublisher.publishEvent(new IncidentChangedEvent("incident.created", response));
        return response;
    }

    @Transactional
    public IncidentResponse update(UUID id, UpdateIncidentRequest request) {
        if (request.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide a status, assignee, or staff note");
        }
        Incident incident = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Incident not found"));
        if (request.status() != null) incident.setStatus(request.status());
        if (request.assignedTo() != null) incident.setAssignedTo(blankToNull(request.assignedTo()));
        if (request.staffNote() != null) incident.setStaffNote(blankToNull(request.staffNote()));
        IncidentResponse response = IncidentResponse.from(repository.saveAndFlush(incident));
        eventPublisher.publishEvent(new IncidentChangedEvent("incident.updated", response));
        return response;
    }

    @Transactional(readOnly = true)
    public AnalyticsSummary analytics() {
        List<IncidentResponse> incidents = list();
        AnalyticsSummary result = triageClient.summarize(incidents);
        if (result != null) return result;

        Map<IncidentPriority, Long> priorityCounts = incidents.stream()
                .collect(Collectors.groupingBy(IncidentResponse::priority, () -> new EnumMap<>(IncidentPriority.class), Collectors.counting()));
        Map<IncidentCategory, Long> categoryCounts = incidents.stream()
                .collect(Collectors.groupingBy(IncidentResponse::category, () -> new EnumMap<>(IncidentCategory.class), Collectors.counting()));
        long open = incidents.stream().filter(i -> i.status() == IncidentStatus.REPORTED || i.status() == IncidentStatus.ACKNOWLEDGED).count();
        long inProgress = incidents.stream().filter(i -> i.status() == IncidentStatus.IN_PROGRESS).count();
        long resolved = incidents.stream().filter(i -> i.status() == IncidentStatus.RESOLVED).count();
        return new AnalyticsSummary(incidents.size(), open, inProgress, resolved,
                stringifyKeys(priorityCounts), stringifyKeys(categoryCounts));
    }

    private static <K extends Enum<K>> Map<String, Long> stringifyKeys(Map<K, Long> values) {
        Map<String, Long> result = new java.util.LinkedHashMap<>();
        values.forEach((key, value) -> result.put(key.name(), value));
        return result;
    }

    private static IncidentPriority parsePriority(String value) {
        try {
            return IncidentPriority.valueOf(value.toUpperCase());
        } catch (Exception ignored) {
            return IncidentPriority.MEDIUM;
        }
    }

    private static String blankToDefault(String value, String fallback) {
        String cleaned = blankToNull(value);
        return cleaned == null ? fallback : cleaned;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
