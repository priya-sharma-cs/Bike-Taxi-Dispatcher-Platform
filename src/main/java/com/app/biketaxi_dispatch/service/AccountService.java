package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.AccountResponse;
import com.app.biketaxi_dispatch.dto.CaptainRegistrationRequest;
import com.app.biketaxi_dispatch.dto.LoginRequest;
import com.app.biketaxi_dispatch.dto.RegistrationRequest;
import com.app.biketaxi_dispatch.dto.RiderSessionResponse;
import com.app.biketaxi_dispatch.entity.Captain;
import com.app.biketaxi_dispatch.entity.Rider;
import com.app.biketaxi_dispatch.enums.CaptainStatus;
import com.app.biketaxi_dispatch.repository.CaptainRepository;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
    private final RiderRepository riderRepository;
    private final CaptainRepository captainRepository;
    private final PasswordEncoder passwordEncoder;
    private final RiderSessionService riderSessions;
    public AccountService(RiderRepository riders, CaptainRepository captains, PasswordEncoder encoder,
            RiderSessionService riderSessions) {
        riderRepository = riders; captainRepository = captains; passwordEncoder = encoder;
        this.riderSessions = riderSessions;
    }
    @Transactional
    public RiderSessionResponse registerRider(RegistrationRequest request) {
        if (riderRepository.existsByEmailIgnoreCase(request.email())) throw ApiException.conflict("Email is already registered");
        Rider rider = riderRepository.save(new Rider(request.fullName().trim(), request.email().trim().toLowerCase(),
                request.phoneNumber(), passwordEncoder.encode(request.password())));
        return riderSessions.issue(rider);
    }
    @Transactional
    public AccountResponse registerCaptain(CaptainRegistrationRequest request) {
        if (captainRepository.existsByEmailIgnoreCase(request.email())) throw ApiException.conflict("Email is already registered");
        Captain captain = captainRepository.save(new Captain(request.fullName().trim(), request.email().trim().toLowerCase(),
                request.phoneNumber(), passwordEncoder.encode(request.password()), request.licenseNumber().trim()));
        return new AccountResponse(captain.getId(), captain.getFullName(), captain.getEmail(), CaptainStatus.PENDING_APPROVAL.name());
    }
    @Transactional
    public RiderSessionResponse loginRider(LoginRequest request) {
        Rider rider = riderRepository.findByEmailIgnoreCase(request.email()).orElseThrow(() -> ApiException.badRequest("Invalid email or password"));
        if (!passwordEncoder.matches(request.password(), rider.getPasswordHash())) throw ApiException.badRequest("Invalid email or password");
        return riderSessions.issue(rider);
    }
    @Transactional(readOnly = true)
    public AccountResponse loginCaptain(LoginRequest request) {
        Captain captain = captainRepository.findByEmailIgnoreCase(request.email()).orElseThrow(() -> ApiException.badRequest("Invalid email or password"));
        if (!passwordEncoder.matches(request.password(), captain.getPasswordHash())) throw ApiException.badRequest("Invalid email or password");
        return new AccountResponse(captain.getId(), captain.getFullName(), captain.getEmail(), captain.getStatus().name());
    }

    @Transactional(readOnly = true)
    public AccountResponse captainProfile(Long captainId) {
        Captain captain = captainRepository.findById(captainId)
                .orElseThrow(() -> ApiException.notFound("Captain not found"));
        return new AccountResponse(captain.getId(), captain.getFullName(), captain.getEmail(), captain.getStatus().name());
    }
}
