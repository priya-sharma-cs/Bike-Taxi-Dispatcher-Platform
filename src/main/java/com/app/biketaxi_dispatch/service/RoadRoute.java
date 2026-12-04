package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.RouteCoordinate;

import java.util.List;

public record RoadRoute(double distanceMeters, double durationSeconds, List<RouteCoordinate> coordinates) { }
