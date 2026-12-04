package com.app.biketaxi_dispatch.dto;
public record DashboardResponse(long totalRiders, long totalCaptains, long pendingCaptains,
        long totalRides, long activeRides, long completedRides) { }
