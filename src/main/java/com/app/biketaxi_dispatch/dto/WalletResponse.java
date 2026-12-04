package com.app.biketaxi_dispatch.dto;
import java.math.BigDecimal;
public record WalletResponse(Long riderId, BigDecimal balance) { }
