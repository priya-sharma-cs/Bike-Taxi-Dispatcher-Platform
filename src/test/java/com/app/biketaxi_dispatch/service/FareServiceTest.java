package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.FareRequest;
import com.app.biketaxi_dispatch.dto.FareResponse;
import com.app.biketaxi_dispatch.dto.RouteCoordinate;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.math.BigDecimal;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FareServiceTest {
    @Test void calculatesConfiguredFareFromOsrmRoadDistanceForArbitraryCoordinates() {
        OsrmRoutingService routing = mock(OsrmRoutingService.class);
        FareService service = new FareService(routing);
        ReflectionTestUtils.setField(service, "baseFare", new BigDecimal("25.00"));
        ReflectionTestUtils.setField(service, "perKmRate", new BigDecimal("12.00"));
        ReflectionTestUtils.setField(service, "surgeMultiplier", new BigDecimal("1.50"));
        FareRequest request = new FareRequest(new BigDecimal("-33.8688"), new BigDecimal("151.2093"),
                new BigDecimal("40.7128"), new BigDecimal("-74.0060"));
        List<RouteCoordinate> route = List.of(new RouteCoordinate(-33.8688, 151.2093),
                new RouteCoordinate(40.7128, -74.0060));
        when(routing.route(request)).thenReturn(new RoadRoute(10_250, 1_600, route));

        FareResponse response = service.estimate(request);

        assertEquals(10.25, response.distanceKm(), 0.001);
        assertEquals(0, response.estimatedFare().compareTo(new BigDecimal("222.00")));
        assertEquals(27, response.estimatedDurationMinutes());
        assertEquals(route, response.routeCoordinates());
        verify(routing).route(request);
    }
}


