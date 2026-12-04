package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.*;
import com.app.biketaxi_dispatch.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AccountController {
    private final AccountService accounts;
    public AccountController(AccountService accounts) { this.accounts = accounts; }
    @PostMapping("/riders/register") @ResponseStatus(HttpStatus.CREATED)
    public RiderSessionResponse registerRider(@Valid @RequestBody RegistrationRequest request) { return accounts.registerRider(request); }
    @PostMapping("/captains/register") @ResponseStatus(HttpStatus.CREATED)
    public AccountResponse registerCaptain(@Valid @RequestBody CaptainRegistrationRequest request) { return accounts.registerCaptain(request); }
    @PostMapping("/riders/login")
    public RiderSessionResponse loginRider(@Valid @RequestBody LoginRequest request) { return accounts.loginRider(request); }
    @PostMapping("/captains/login")
    public AccountResponse loginCaptain(@Valid @RequestBody LoginRequest request) { return accounts.loginCaptain(request); }
    @GetMapping("/captains/{id}")
    public AccountResponse captainProfile(@PathVariable Long id) { return accounts.captainProfile(id); }
}
