package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.RiderSessionResponse;
import com.app.biketaxi_dispatch.entity.Rider;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class RiderSessionService {
    private final RiderRepository riders;
    private final SecureRandom random = new SecureRandom();
    @Value("${rider.session-ttl-seconds:43200}")
    private long sessionTtlSeconds;

    public RiderSessionService(RiderRepository riders) {
        this.riders = riders;
    }

    public RiderSessionResponse issue(Rider rider) {
        byte[] tokenBytes = new byte[32];
        random.nextBytes(tokenBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
        Instant expiresAt = Instant.now().plusSeconds(sessionTtlSeconds);
        rider.setSessionTokenHash(hash(token));
        rider.setSessionTokenExpiresAt(expiresAt);
        return new RiderSessionResponse(rider.getId(), rider.getFullName(), rider.getEmail(),
                "ACTIVE", token, expiresAt);
    }

    @Transactional(readOnly = true)
    public Rider authenticate(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            throw ApiException.unauthorized("A valid rider session is required");
        }
        String token = authorizationHeader.substring("Bearer ".length()).trim();
        if (token.isEmpty()) throw ApiException.unauthorized("A valid rider session is required");
        Rider rider = riders.findBySessionTokenHash(hash(token))
                .orElseThrow(() -> ApiException.unauthorized("Rider session is invalid or expired"));
        if (rider.getSessionTokenExpiresAt() == null || !rider.getSessionTokenExpiresAt().isAfter(Instant.now())) {
            throw ApiException.unauthorized("Rider session is invalid or expired");
        }
        return rider;
    }

    @Transactional
    public void revoke(String authorizationHeader) {
        Rider rider = authenticate(authorizationHeader);
        rider.setSessionTokenHash(null);
        rider.setSessionTokenExpiresAt(null);
        riders.save(rider);
    }

    private String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is required for rider sessions", exception);
        }
    }
}
