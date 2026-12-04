package com.app.biketaxi_dispatch.dto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
public record StartRideRequest(@NotBlank @Pattern(regexp = "\\d{8}") String otp) { }
