package com.app.biketaxi_dispatch.dto;

import java.math.BigDecimal;

public record GeoPlaceResponse(String displayName, BigDecimal latitude, BigDecimal longitude) { }
