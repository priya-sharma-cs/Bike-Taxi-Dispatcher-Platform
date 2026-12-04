package com.app.biketaxi_dispatch.dto;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
public record CaptainRegistrationRequest(@NotBlank @Size(max = 120) String fullName, @NotBlank @Email @Size(max = 150) String email,
        @Size(max = 30) String phoneNumber, @NotBlank @Size(min = 8, max = 72) String password,
        @NotBlank @Size(max = 60) String licenseNumber) { }
