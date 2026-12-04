package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.WalletResponse;
import com.app.biketaxi_dispatch.service.RiderSessionService;
import com.app.biketaxi_dispatch.service.WalletService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/riders")
public class RiderController {
    private final WalletService wallets;
    private final RiderSessionService riderSessions;
    public RiderController(WalletService wallets, RiderSessionService riderSessions) {
        this.wallets = wallets;
        this.riderSessions = riderSessions;
    }
    @GetMapping("/{id}/wallet")
    public WalletResponse wallet(@PathVariable Long id) { return wallets.riderBalance(id); }

    @org.springframework.web.bind.annotation.PostMapping("/logout")
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@org.springframework.web.bind.annotation.RequestHeader("Authorization") String authorization) {
        riderSessions.revoke(authorization);
    }
}
