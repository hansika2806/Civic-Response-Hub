package org.civicresponse.hub.api;

import java.util.UUID;
import org.civicresponse.hub.domain.AppRole;
import org.civicresponse.hub.domain.AppUser;
import org.civicresponse.hub.security.AppUserPrincipal;

public record AuthUserResponse(UUID id, String email, String displayName, AppRole role) {
    public static AuthUserResponse from(AppUserPrincipal user) {
        return new AuthUserResponse(user.id(), user.email(), user.displayName(), user.role());
    }

    public static AuthUserResponse from(AppUser user) {
        return new AuthUserResponse(user.getId(), user.getEmail(), user.getDisplayName(), user.getRole());
    }
}
