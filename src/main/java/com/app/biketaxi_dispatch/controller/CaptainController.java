package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.*;
import com.app.biketaxi_dispatch.service.RideService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/captains")
public class CaptainController {
    private final RideService rides;
    public CaptainController(RideService rides) { this.rides = rides; }
    @GetMapping("/{id}/offers") public List<OfferResponse> offers(@PathVariable Long id) { return rides.pendingOffers(id); }
    @PutMapping("/{id}/availability") public void availability(@PathVariable Long id, @Valid @RequestBody AvailabilityRequest request) { rides.setAvailability(id, request.online()); }
    @GetMapping("/{id}/location") public CaptainLocationResponse location(@PathVariable Long id) { return rides.captainLocation(id); }
    @PutMapping("/{id}/location") public CaptainLocationResponse location(@PathVariable Long id, @Valid @RequestBody LocationRequest request) { return rides.updateLocation(id, request); }
    @GetMapping("/{id}/earnings") public EarningsResponse earnings(@PathVariable Long id) { return new EarningsResponse(id, rides.earnings(id)); }
}
