package com.app.biketaxi_dispatch.dto;
import com.app.biketaxi_dispatch.enums.OfferStatus;
import java.math.BigDecimal;
import java.time.Instant;
public record OfferResponse(Long rideId, Long captainId, OfferStatus status, Instant expiresAt,
        String pickupAddress, String dropoffAddress, BigDecimal pickupLatitude, BigDecimal pickupLongitude,
        BigDecimal dropoffLatitude, BigDecimal dropoffLongitude, BigDecimal estimatedFare,
        BigDecimal estimatedDistanceKm, Integer estimatedDurationMinutes) { }
