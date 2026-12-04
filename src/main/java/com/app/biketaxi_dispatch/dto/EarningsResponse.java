package com.app.biketaxi_dispatch.dto;
import java.math.BigDecimal;
public record EarningsResponse(Long captainId, BigDecimal totalEarnings) { }
