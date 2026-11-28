package org.civicresponse.hub.repository;

import java.util.List;
import java.util.UUID;
import org.civicresponse.hub.domain.Incident;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IncidentRepository extends JpaRepository<Incident, UUID> {
    List<Incident> findAllByOrderByCreatedAtDesc();
    List<Incident> findAllByReporterUserIdOrderByCreatedAtDesc(UUID reporterUserId);
}
