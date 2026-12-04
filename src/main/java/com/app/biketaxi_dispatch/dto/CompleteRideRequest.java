package com.app.biketaxi_dispatch.dto;
import java.math.BigDecimal;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
public record CompleteRideRequest(@DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal finalFare) { }
