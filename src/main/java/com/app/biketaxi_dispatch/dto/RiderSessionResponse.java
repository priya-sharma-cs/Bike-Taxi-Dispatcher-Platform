package com.app.biketaxi_dispatch.dto;

import java.time.Instant;

public record RiderSessionResponse(Long id, String fullName, String email, String status,
        String accessToken, Instant expiresAt) { }
