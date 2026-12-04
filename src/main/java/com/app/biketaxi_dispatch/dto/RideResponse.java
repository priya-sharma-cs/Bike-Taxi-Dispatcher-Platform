package com.app.biketaxi_dispatch.dto;
import com.app.biketaxi_dispatch.enums.RideStatus;
import java.math.BigDecimal;
import java.time.Instant;
public record RideResponse(Long id, Long riderId, Long captainId, RideStatus status,
        BigDecimal estimatedFare, BigDecimal finalFare, BigDecimal pickupLatitude,
        BigDecimal pickupLongitude, BigDecimal dropoffLatitude, BigDecimal dropoffLongitude,
        String pickupAddress, String dropoffAddress, Instant createdAt,
        BigDecimal estimatedDistanceKm, Integer estimatedDurationMinutes) { }
