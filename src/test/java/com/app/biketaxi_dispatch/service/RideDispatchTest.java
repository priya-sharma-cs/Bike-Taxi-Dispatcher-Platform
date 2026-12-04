package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.FareRequest;
import com.app.biketaxi_dispatch.dto.FareResponse;
import com.app.biketaxi_dispatch.dto.OfferResponse;
import com.app.biketaxi_dispatch.dto.RideRequest;
import com.app.biketaxi_dispatch.dto.RideResponse;
import com.app.biketaxi_dispatch.entity.Captain;
import com.app.biketaxi_dispatch.entity.DispatchOffer;
import com.app.biketaxi_dispatch.entity.Location;
import com.app.biketaxi_dispatch.entity.Rider;
import com.app.biketaxi_dispatch.enums.CaptainStatus;
import com.app.biketaxi_dispatch.enums.RideStatus;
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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class RideDispatchTest {
    @Test
    void onlyDispatchesToAvailableNearbyCaptainsAndNotifiesAfterCommit() {
        RiderRepository riders = mock(RiderRepository.class);
        CaptainRepository captains = mock(CaptainRepository.class);
        LocationRepository locations = mock(LocationRepository.class);
        RideRepository rides = mock(RideRepository.class);
        DispatchOfferRepository offers = mock(DispatchOfferRepository.class);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        FareService fares = mock(FareService.class);

        Rider rider = new Rider("Rider", "dispatch-rider@test.invalid", null, "hash");
        ReflectionTestUtils.setField(rider, "id", 7L);
        Captain available = captain(11L, "available@test.invalid");
        Captain alreadyBusy = captain(12L, "busy@test.invalid");
        BigDecimal pickupLat = new BigDecimal("12.9716000");
        BigDecimal pickupLng = new BigDecimal("77.5946000");

        when(riders.findById(7L)).thenReturn(Optional.of(rider));
        when(fares.estimate(any(FareRequest.class))).thenReturn(new FareResponse(4.25,
                new BigDecimal("76.00"), 12, List.of()));
        when(rides.findCaptainIdsWithActiveRides(anyCollection())).thenReturn(Set.of(12L));
        when(captains.findByStatusAndOnlineTrue(CaptainStatus.APPROVED)).thenReturn(List.of(available, alreadyBusy));
        when(locations.findByCaptainId(11L)).thenReturn(Optional.of(new Location(available,
                new BigDecimal("12.9720000"), new BigDecimal("77.5950000"), "Near pickup")));
        when(rides.save(any())).thenAnswer(invocation -> {
            var ride = invocation.<com.app.biketaxi_dispatch.entity.Ride>getArgument(0);
            ReflectionTestUtils.setField(ride, "id", 501L);
            return ride;
        });
        when(offers.save(any(DispatchOffer.class))).thenAnswer(invocation -> invocation.getArgument(0));

        RideService service = new RideService(riders, captains, locations, rides, offers,
                mock(LedgerEntryRepository.class), fares, new RideOtpService("test-key"),
                new BCryptPasswordEncoder(), messaging);
        ReflectionTestUtils.setField(service, "dispatchRadiusKm", 5.0);
        ReflectionTestUtils.setField(service, "offerExpirySeconds", 30L);
        RideRequest request = new RideRequest(7L, pickupLat, pickupLng,
                new BigDecimal("12.9900000"), new BigDecimal("77.6100000"), "Pickup address", "Drop-off address");

        TransactionSynchronizationManager.initSynchronization();
        try {
            RideResponse booked = service.book(request);
            assertEquals(RideStatus.SEARCHING, booked.status());
            assertEquals(new BigDecimal("76.00"), booked.estimatedFare());
            assertEquals(0, booked.estimatedDistanceKm().compareTo(new BigDecimal("4.25")));
            verify(offers).save(any(DispatchOffer.class));
            verify(locations, never()).findByCaptainId(12L);
            verifyNoInteractions(messaging);

            List<TransactionSynchronization> synchronizations = TransactionSynchronizationManager.getSynchronizations();
            synchronizations.forEach(TransactionSynchronization::afterCommit);

            var order = inOrder(offers, messaging);
            order.verify(offers).save(any(DispatchOffer.class));
            order.verify(messaging).convertAndSend(eq("/topic/rides/501"), any(RideResponse.class));
            var offerCaptor = org.mockito.ArgumentCaptor.forClass(OfferResponse.class);
            order.verify(messaging).convertAndSend(eq("/topic/captains/11/offers"), offerCaptor.capture());
            assertEquals(new BigDecimal("76.00"), offerCaptor.getValue().estimatedFare());
            assertEquals(new BigDecimal("4.25"), offerCaptor.getValue().estimatedDistanceKm());
            assertEquals("Pickup address", offerCaptor.getValue().pickupAddress());
            assertEquals("Drop-off address", offerCaptor.getValue().dropoffAddress());
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    private Captain captain(Long id, String email) {
        Captain captain = new Captain("Captain", email, null, "hash", "license-" + id);
        ReflectionTestUtils.setField(captain, "id", id);
        captain.setStatus(CaptainStatus.APPROVED);
        captain.setOnline(true);
        return captain;
    }
}
