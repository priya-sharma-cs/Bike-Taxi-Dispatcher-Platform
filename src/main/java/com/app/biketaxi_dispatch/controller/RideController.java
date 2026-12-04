package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.*;
import com.app.biketaxi_dispatch.entity.Rider;
import com.app.biketaxi_dispatch.service.RideService;
import com.app.biketaxi_dispatch.service.RiderSessionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api")
public class RideController {
    private final RideService rides;
    private final RiderSessionService riderSessions;
    public RideController(RideService rides, RiderSessionService riderSessions) {
        this.rides = rides;
        this.riderSessions = riderSessions;
    }
    @PostMapping("/rides") public RideResponse book(@Valid @RequestBody RideRequest request) { return rides.book(request); }
    @GetMapping("/rides/{id}") public RideResponse get(@PathVariable Long id) { return rides.getRide(id); }
    @GetMapping("/rides/{id}/start-otp")
    public RideOtpResponse startOtp(@PathVariable Long id, @RequestHeader("Authorization") String authorization) {
        Rider rider = riderSessions.authenticate(authorization);
        return rides.startOtpForRider(id, rider.getId());
    }
    @GetMapping("/rides/rider/{id}") public List<RideResponse> riderHistory(@PathVariable Long id) { return rides.riderHistory(id); }
    @GetMapping("/rides/captain/{id}") public List<RideResponse> captainHistory(@PathVariable Long id) { return rides.captainHistory(id); }
    @PutMapping("/rides/{id}/accept") public RideResponse accept(@PathVariable Long id, @RequestParam Long captainId) { return rides.accept(id, captainId); }
    @PutMapping("/rides/{id}/reject") public void reject(@PathVariable Long id, @RequestParam Long captainId) { rides.reject(id, captainId); }
    @PutMapping("/rides/{id}/arrived") public RideActionResponse arrived(@PathVariable Long id, @RequestParam Long captainId) { return rides.markArrived(id, captainId); }
    @PutMapping("/rides/{id}/start-otp/reissue")
    public RideResponse reissueStartOtp(@PathVariable Long id, @RequestParam Long captainId) {
        return rides.reissueStartOtp(id, captainId);
    }
    @PostMapping("/rides/{id}/start") public RideResponse start(@PathVariable Long id, @RequestParam Long captainId, @Valid @RequestBody StartRideRequest request) { return rides.start(id, captainId, request.otp()); }
    @PostMapping("/rides/{id}/complete") public RideResponse complete(@PathVariable Long id, @RequestParam Long captainId, @RequestBody(required = false) CompleteRideRequest request) {
        BigDecimal fare = request == null ? null : request.finalFare(); return rides.complete(id, captainId, fare);
    }
    @PostMapping("/rides/{id}/cancel") public RideResponse cancel(@PathVariable Long id, @Valid @RequestBody CancelRideRequest request) { return rides.cancel(id, request.actorType(), request.actorId()); }
}
