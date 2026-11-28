package org.civicresponse.hub.api;

import java.time.Instant;
import java.util.UUID;
import org.civicresponse.hub.domain.AppUser;

public record StaffAccountResponse(UUID id, String displayName, String email, boolean enabled, Instant createdAt) {
    public static StaffAccountResponse from(AppUser user) {
        return new StaffAccountResponse(user.getId(), user.getDisplayName(), user.getEmail(),
                user.isEnabled(), user.getCreatedAt());
    }
}
