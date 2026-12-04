package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.FareRequest;
import com.app.biketaxi_dispatch.dto.FareResponse;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;

class FareServiceTest {
    @Test void calculatesFareAndDurationFromDistance() {
        FareService service = new FareService();
        ReflectionTestUtils.setField(service, "baseFare", new BigDecimal("25.00"));
        ReflectionTestUtils.setField(service, "perKmRate", new BigDecimal("12.00"));
        ReflectionTestUtils.setField(service, "surgeMultiplier", BigDecimal.ONE);
        FareResponse response = service.estimate(new FareRequest(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE));
        assertEquals(111.19, response.distanceKm(), 0.05);
        assertEquals(0, response.estimatedFare().compareTo(new BigDecimal("1359.34")));
        assertTrue(response.estimatedDurationMinutes() > 0);
    }
}


