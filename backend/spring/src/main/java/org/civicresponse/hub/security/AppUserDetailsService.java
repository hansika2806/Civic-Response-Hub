package org.civicresponse.hub.security;

import org.civicresponse.hub.repository.AppUserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class AppUserDetailsService implements UserDetailsService {
    private final AppUserRepository users;

    public AppUserDetailsService(AppUserRepository users) {
        this.users = users;
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        return users.findByEmailIgnoreCase(email.trim())
                .map(user -> new AppUserPrincipal(user.getId(), user.getEmail(), user.getDisplayName(),
                        user.getPasswordHash(), user.getRole(), user.isEnabled()))
                .orElseThrow(() -> new UsernameNotFoundException("Account not found"));
    }
}
