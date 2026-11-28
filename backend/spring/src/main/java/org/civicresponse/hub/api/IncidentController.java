package org.civicresponse.hub.api;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.civicresponse.hub.service.IncidentService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.civicresponse.hub.security.AppUserPrincipal;

@RestController
@RequestMapping("/api/incidents")
public class IncidentController {
    private final IncidentService service;

    public IncidentController(IncidentService service) {
        this.service = service;
    }

    @GetMapping
    public List<IncidentResponse> list(Authentication authentication) {
        boolean staff = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_STAFF")
                        || authority.getAuthority().equals("ROLE_ADMIN"));
        return service.list().stream().map(incident -> staff ? incident : incident.publicView()).toList();
    }

    @GetMapping("/mine")
    public List<IncidentResponse> myReports(Authentication authentication) {
        AppUserPrincipal principal = (AppUserPrincipal) authentication.getPrincipal();
        return service.listMine(principal.id()).stream().map(IncidentResponse::publicView).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public IncidentResponse create(@Valid @RequestBody CreateIncidentRequest request, Authentication authentication) {
        UUID reporterUserId = authentication != null && authentication.getPrincipal() instanceof AppUserPrincipal principal
                ? principal.id() : null;
        return service.create(request, reporterUserId).publicView();
    }

    @PatchMapping("/{id}")
    public IncidentResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateIncidentRequest request) {
        return service.update(id, request);
    }
}
