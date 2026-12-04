package com.app.biketaxi_dispatch.dto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
public record CancelRideRequest(@NotBlank String actorType, @NotNull Long actorId) { }
