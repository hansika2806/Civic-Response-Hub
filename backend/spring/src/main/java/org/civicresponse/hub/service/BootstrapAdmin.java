package org.civicresponse.hub.service;

import org.civicresponse.hub.domain.AppRole;
import org.civicresponse.hub.domain.AppUser;
import org.civicresponse.hub.repository.AppUserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import java.util.Locale;

@Component
public class BootstrapAdmin implements ApplicationRunner {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final String email;
    private final String password;

    public BootstrapAdmin(
            AppUserRepository users,
            PasswordEncoder passwordEncoder,
            @Value("${civic.bootstrap-admin.email:}") String email,
            @Value("${civic.bootstrap-admin.password:}") String password) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.email = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        this.password = password == null ? "" : password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (email.isBlank() || password.isBlank()) return;
        var existing = users.findByEmailIgnoreCase(email);
        if (existing.isPresent()) {
            if (existing.get().getRole() != AppRole.ADMIN) {
                throw new IllegalStateException("The configured bootstrap email already belongs to a non-admin account.");
            }
            return;
        }
        if (password.length() < 12) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_PASSWORD must contain at least 12 characters.");
        }

        AppUser admin = new AppUser();
        admin.setEmail(email);
        admin.setDisplayName("Cornerdesk administrator");
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setRole(AppRole.ADMIN);
        users.save(admin);
    }
}
