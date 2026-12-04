package com.app.biketaxi_dispatch.dto;
import java.util.List;
import java.math.BigDecimal;
public record FareResponse(double distanceKm, BigDecimal estimatedFare, int estimatedDurationMinutes,
        List<RouteCoordinate> routeCoordinates) { }
