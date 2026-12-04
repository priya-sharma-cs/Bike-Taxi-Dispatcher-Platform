package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.FareRequest;
import com.app.biketaxi_dispatch.dto.FareResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import java.math.RoundingMode;

@Service
public class FareService {
    private final OsrmRoutingService routing;
    @Value("${fare.base:25.00}") private BigDecimal baseFare;
    @Value("${fare.per-km:12.00}") private BigDecimal perKmRate;
    @Value("${fare.surge-multiplier:1.00}") private BigDecimal surgeMultiplier;

    public FareService(OsrmRoutingService routing) {
        this.routing = routing;
    }

    public FareResponse estimate(FareRequest request) {
        if (baseFare.signum() < 0 || perKmRate.signum() < 0 || surgeMultiplier.signum() <= 0) {
            throw new IllegalStateException("Fare configuration must use non-negative rates and a positive surge multiplier");
        }
        RoadRoute route = routing.route(request);
        BigDecimal distance = BigDecimal.valueOf(route.distanceMeters())
                .divide(BigDecimal.valueOf(1000), 6, RoundingMode.HALF_UP);
        BigDecimal fare = baseFare.add(perKmRate.multiply(distance)).multiply(surgeMultiplier).setScale(2, RoundingMode.HALF_UP);
        int durationMinutes = (int) Math.ceil(route.durationSeconds() / 60.0);
        return new FareResponse(distance.setScale(2, RoundingMode.HALF_UP).doubleValue(), fare,
                durationMinutes, route.coordinates());
    }

    public static double distanceKm(double lat1, double lon1, double lat2, double lon2) {
        double earthRadiusKm = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        a = Math.max(0.0, Math.min(1.0, a));
        return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
