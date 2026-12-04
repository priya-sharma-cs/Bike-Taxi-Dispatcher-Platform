package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.AccountResponse;
import com.app.biketaxi_dispatch.dto.DashboardResponse;
import com.app.biketaxi_dispatch.entity.Captain;
import com.app.biketaxi_dispatch.enums.CaptainStatus;
import com.app.biketaxi_dispatch.enums.RideStatus;
import com.app.biketaxi_dispatch.repository.CaptainRepository;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import com.app.biketaxi_dispatch.repository.RideRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
public class AdminService {
    private final CaptainRepository captains;
    private final RiderRepository riders;
    private final RideRepository rides;
    public AdminService(CaptainRepository captains, RiderRepository riders, RideRepository rides) {
        this.captains = captains; this.riders = riders; this.rides = rides;
    }
    @Transactional(readOnly = true)
    public List<AccountResponse> pendingCaptains() {
        return captains.findByStatus(CaptainStatus.PENDING_APPROVAL).stream()
                .map(c -> new AccountResponse(c.getId(), c.getFullName(), c.getEmail(), c.getStatus().name())).toList();
    }
    @Transactional(readOnly = true)
    public List<AccountResponse> allCaptains() {
        return captains.findAll().stream()
                .map(c -> new AccountResponse(c.getId(), c.getFullName(), c.getEmail(), c.getStatus().name())).toList();
    }
    @Transactional(readOnly = true)
    public List<AccountResponse> allRiders() {
        return riders.findAll().stream()
                .map(r -> new AccountResponse(r.getId(), r.getFullName(), r.getEmail(), "ACTIVE")).toList();
    }
    @Transactional
    public AccountResponse approve(Long id) { return setStatus(id, CaptainStatus.APPROVED); }
    @Transactional
    public AccountResponse reject(Long id) { return setStatus(id, CaptainStatus.REJECTED); }
    private AccountResponse setStatus(Long id, CaptainStatus status) {
        Captain captain = captains.findById(id).orElseThrow(() -> ApiException.notFound("Captain not found"));
        if (captain.getStatus() != CaptainStatus.PENDING_APPROVAL) throw ApiException.conflict("Captain application has already been reviewed");
        captain.setStatus(status);
        return new AccountResponse(captain.getId(), captain.getFullName(), captain.getEmail(), captain.getStatus().name());
    }
    public DashboardResponse dashboard() {
        long active = rides.countByStatus(RideStatus.SEARCHING) + rides.countByStatus(RideStatus.ACCEPTED)
                + rides.countByStatus(RideStatus.ARRIVED) + rides.countByStatus(RideStatus.IN_PROGRESS);
        return new DashboardResponse(riders.count(), captains.count(), captains.findByStatus(CaptainStatus.PENDING_APPROVAL).size(),
                rides.count(), active, rides.countByStatus(RideStatus.COMPLETED));
    }
}
