package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.WalletResponse;
import com.app.biketaxi_dispatch.service.WalletService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/riders")
public class RiderController {
    private final WalletService wallets;
    public RiderController(WalletService wallets) { this.wallets = wallets; }
    @GetMapping("/{id}/wallet")
    public WalletResponse wallet(@PathVariable Long id) { return wallets.riderBalance(id); }
}
