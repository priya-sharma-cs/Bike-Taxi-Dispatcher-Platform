package com.app.biketaxi_dispatch.dto;
import jakarta.validation.constraints.NotBlank;
public record StartRideRequest(@NotBlank String otp) { }
