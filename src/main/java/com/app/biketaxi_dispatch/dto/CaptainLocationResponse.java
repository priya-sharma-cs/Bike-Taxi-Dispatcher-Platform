package com.app.biketaxi_dispatch.dto;

import java.math.BigDecimal;

public record CaptainLocationResponse(Long captainId, BigDecimal latitude, BigDecimal longitude,
        String address, boolean online) { }
