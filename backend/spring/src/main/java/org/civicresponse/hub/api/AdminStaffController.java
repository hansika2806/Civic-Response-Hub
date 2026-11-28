package org.civicresponse.hub.api;

import jakarta.validation.Valid;
import java.util.List;
import org.civicresponse.hub.service.UserAccountService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/staff")
public class AdminStaffController {
    private final UserAccountService accounts;

    public AdminStaffController(UserAccountService accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    public List<StaffAccountResponse> listStaff() {
        return accounts.listStaff();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public StaffAccountResponse createStaff(@Valid @RequestBody CreateStaffRequest request) {
        return accounts.createStaff(request);
    }
}
