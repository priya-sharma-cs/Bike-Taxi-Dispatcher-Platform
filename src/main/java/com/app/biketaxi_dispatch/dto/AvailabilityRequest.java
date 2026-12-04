package com.app.biketaxi_dispatch.dto;
import jakarta.validation.constraints.NotNull;
public record AvailabilityRequest(@NotNull Boolean online) { }
