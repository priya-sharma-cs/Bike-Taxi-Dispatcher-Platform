package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.RideResponse;
import com.app.biketaxi_dispatch.entity.*;
import com.app.biketaxi_dispatch.enums.*;
import com.app.biketaxi_dispatch.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RideServiceTest {
    @Test void onlyOneCaptainCanAcceptRideInSequentialRequests() {
        Rider rider = new Rider("Rider", "rider@test.com", null, "hash");
        Captain first = captain(11L);
        Captain second = captain(12L);
        Ride ride = ride(rider, RideStatus.SEARCHING);
        ReflectionTestUtils.setField(ride, "id", 7L);
        DispatchOffer firstOffer = new DispatchOffer(ride, first, Instant.now().plusSeconds(30));
        DispatchOffer secondOffer = new DispatchOffer(ride, second, Instant.now().plusSeconds(30));
        RideRepository rideRepository = mock(RideRepository.class);
        CaptainRepository captainRepository = mock(CaptainRepository.class);
        DispatchOfferRepository offerRepository = mock(DispatchOfferRepository.class);
        when(rideRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(ride));
        when(captainRepository.findByIdForUpdate(11L)).thenReturn(Optional.of(first));
        when(captainRepository.findByIdForUpdate(12L)).thenReturn(Optional.of(second));
        when(offerRepository.findByRideIdAndCaptainId(7L, 11L)).thenReturn(Optional.of(firstOffer));
        when(offerRepository.findByRideIdAndCaptainId(7L, 12L)).thenReturn(Optional.of(secondOffer));
        when(offerRepository.findByRideId(7L)).thenReturn(List.of(firstOffer, secondOffer));
        RideService service = service(rideRepository, captainRepository, offerRepository, mock(LedgerEntryRepository.class));

        RideResponse accepted = service.accept(7L, 11L);
        assertEquals(RideStatus.ACCEPTED, accepted.status());
        assertEquals(11L, accepted.captainId());
        assertThrows(ApiException.class, () -> service.accept(7L, 12L));
    }

    @Test void repeatedCompletionCreatesSettlementEntriesOnlyOnce() {
        Rider rider = new Rider("Rider", "rider@test.com", null, "hash");
        Captain captain = captain(11L);
        Ride ride = ride(rider, RideStatus.IN_PROGRESS);
        ReflectionTestUtils.setField(ride, "id", 7L);
        ride.setCaptain(captain);
        LedgerEntryRepository ledger = mock(LedgerEntryRepository.class);
        when(ledger.existsByIdempotencyKey(anyString())).thenReturn(false);
        RideRepository rideRepository = mock(RideRepository.class);
        when(rideRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(ride));
        RideService service = service(rideRepository, mock(CaptainRepository.class), mock(DispatchOfferRepository.class), ledger);

        service.complete(7L, 11L, null);
        service.complete(7L, 11L, null);
        verify(ledger, times(2)).save(any(LedgerEntry.class));
    }

    private RideService service(RideRepository rides, CaptainRepository captains,
            DispatchOfferRepository offers, LedgerEntryRepository ledger) {
        RideService service = new RideService(mock(RiderRepository.class), captains, mock(LocationRepository.class), rides,
                offers, ledger, new FareService(), mock(PasswordEncoder.class), mock(SimpMessagingTemplate.class));
        ReflectionTestUtils.setField(service, "captainShare", new BigDecimal("0.80"));
        return service;
    }

    private Captain captain(Long id) {
        Captain captain = new Captain("Captain", "captain" + id + "@test.com", null, "hash", "license" + id);
        ReflectionTestUtils.setField(captain, "id", id);
        captain.setStatus(CaptainStatus.APPROVED);
        captain.setOnline(true);
        return captain;
    }

    private Ride ride(Rider rider, RideStatus status) {
        Ride ride = new Ride(rider, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE,
                "Pickup", "Dropoff", new BigDecimal("100.00"));
        ride.setStatus(status);
        return ride;
    }
}
