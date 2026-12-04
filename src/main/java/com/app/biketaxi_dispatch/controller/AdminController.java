package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.*;
import com.app.biketaxi_dispatch.service.AdminService;
import com.app.biketaxi_dispatch.service.RideService;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AdminService admins;
    private final RideService rides;
    public AdminController(AdminService admins, RideService rides) { this.admins = admins; this.rides = rides; }
    @GetMapping("/captains/pending") public List<AccountResponse> pendingCaptains() { return admins.pendingCaptains(); }
    @GetMapping("/captains") public List<AccountResponse> allCaptains() { return admins.allCaptains(); }
    @GetMapping("/riders") public List<AccountResponse> allRiders() { return admins.allRiders(); }
    @PutMapping("/captains/{id}/approve") public AccountResponse approve(@PathVariable Long id) { return admins.approve(id); }
    @PutMapping("/captains/{id}/reject") public AccountResponse reject(@PathVariable Long id) { return admins.reject(id); }
    @GetMapping("/dashboard") public DashboardResponse dashboard() { return admins.dashboard(); }
    @GetMapping("/rides") public List<RideResponse> allRides() { return rides.allRides(); }
}
