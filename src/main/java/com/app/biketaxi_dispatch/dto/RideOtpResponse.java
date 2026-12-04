package com.app.biketaxi_dispatch.dto;

import java.time.Instant;

public record RideOtpResponse(String otp, Instant expiresAt) { }
