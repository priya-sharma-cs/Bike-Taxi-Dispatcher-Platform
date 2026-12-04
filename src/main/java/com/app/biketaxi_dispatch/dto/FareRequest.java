package com.app.biketaxi_dispatch.dto;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
public record FareRequest(
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") BigDecimal pickupLatitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") BigDecimal pickupLongitude,
        @NotNull @DecimalMin("-90.0") @DecimalMax("90.0") BigDecimal dropoffLatitude,
        @NotNull @DecimalMin("-180.0") @DecimalMax("180.0") BigDecimal dropoffLongitude) { }
