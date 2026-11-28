package org.civicresponse.hub.service;

import java.util.List;
import java.util.Locale;
import org.civicresponse.hub.api.CreateStaffRequest;
import org.civicresponse.hub.api.RegisterRequest;
import org.civicresponse.hub.api.StaffAccountResponse;
import org.civicresponse.hub.domain.AppRole;
import org.civicresponse.hub.domain.AppUser;
import org.civicresponse.hub.repository.AppUserRepository;
import org.civicresponse.hub.security.AppUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserAccountService {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public UserAccountService(AppUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public AppUserPrincipal registerResident(RegisterRequest request) {
        return principal(create(request.displayName(), request.email(), request.password(), AppRole.RESIDENT));
    }

    @Transactional
    public StaffAccountResponse createStaff(CreateStaffRequest request) {
        return StaffAccountResponse.from(create(request.displayName(), request.email(), request.password(), AppRole.STAFF));
    }

    @Transactional(readOnly = true)
    public List<StaffAccountResponse> listStaff() {
        return users.findAllByRoleOrderByCreatedAtDesc(AppRole.STAFF).stream()
                .map(StaffAccountResponse::from)
                .toList();
    }

    private AppUser create(String displayName, String rawEmail, String rawPassword, AppRole role) {
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with that email already exists.");
        }
        AppUser user = new AppUser();
        user.setEmail(email);
        user.setDisplayName(displayName.trim());
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setRole(role);
        return users.saveAndFlush(user);
    }

    private static AppUserPrincipal principal(AppUser user) {
        return new AppUserPrincipal(user.getId(), user.getEmail(), user.getDisplayName(),
                user.getPasswordHash(), user.getRole(), user.isEnabled());
    }
}
