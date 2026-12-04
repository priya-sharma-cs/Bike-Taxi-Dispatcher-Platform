package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.LocationRequest;
import com.app.biketaxi_dispatch.entity.Captain;
import com.app.biketaxi_dispatch.entity.Location;
import com.app.biketaxi_dispatch.enums.CaptainStatus;
import com.app.biketaxi_dispatch.repository.CaptainRepository;
import com.app.biketaxi_dispatch.repository.DispatchOfferRepository;
import com.app.biketaxi_dispatch.repository.LedgerEntryRepository;
import com.app.biketaxi_dispatch.repository.LocationRepository;
import com.app.biketaxi_dispatch.repository.RideRepository;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CaptainLocationServiceTest {
    @Test
    void savesAndReturnsCaptainCoordinatesAndReadableAddress() {
        Captain captain = new Captain("Captain", "captain-location@test.invalid", null, "hash", "license");
        ReflectionTestUtils.setField(captain, "id", 22L);
        captain.setStatus(CaptainStatus.APPROVED);
        LocationRepository locations = mock(LocationRepository.class);
        when(locations.findByCaptainId(22L)).thenReturn(Optional.empty());
        when(locations.save(any(Location.class))).thenAnswer(invocation -> invocation.getArgument(0));

        RideService service = service(captain, locations);
        var saved = service.updateLocation(22L, new LocationRequest(
                new BigDecimal("12.9716000"), new BigDecimal("77.5946000"), "MG Road, Bengaluru"));

        assertEquals(new BigDecimal("12.9716000"), saved.latitude());
        assertEquals(new BigDecimal("77.5946000"), saved.longitude());
        assertEquals("MG Road, Bengaluru", saved.address());
        var captor = org.mockito.ArgumentCaptor.forClass(Location.class);
        verify(locations).save(captor.capture());
        assertEquals("MG Road, Bengaluru", captor.getValue().getAddress());
    }

    @Test
    void cannotGoOnlineUntilReadableOperatingLocationHasBeenSaved() {
        Captain captain = new Captain("Captain", "captain-no-location@test.invalid", null, "hash", "license");
        ReflectionTestUtils.setField(captain, "id", 23L);
        captain.setStatus(CaptainStatus.APPROVED);
        LocationRepository locations = mock(LocationRepository.class);
        when(locations.findByCaptainId(23L)).thenReturn(Optional.empty());

        RideService service = service(captain, locations);

        assertThrows(ApiException.class, () -> service.setAvailability(23L, true));
    }

    private RideService service(Captain captain, LocationRepository locations) {
        CaptainRepository captains = mock(CaptainRepository.class);
        when(captains.findById((Long) ReflectionTestUtils.getField(captain, "id"))).thenReturn(Optional.of(captain));
        return new RideService(mock(RiderRepository.class), captains, locations, mock(RideRepository.class),
                mock(DispatchOfferRepository.class), mock(LedgerEntryRepository.class), mock(FareService.class),
                new RideOtpService("test-key"), new BCryptPasswordEncoder(), mock(SimpMessagingTemplate.class));
    }
}
