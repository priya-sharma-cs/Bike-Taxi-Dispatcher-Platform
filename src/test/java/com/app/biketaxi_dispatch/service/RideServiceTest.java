package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.RideResponse;
import com.app.biketaxi_dispatch.dto.RideOtpResponse;
import com.app.biketaxi_dispatch.dto.RideActionResponse;
import com.app.biketaxi_dispatch.entity.*;
import com.app.biketaxi_dispatch.enums.*;
import com.app.biketaxi_dispatch.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RideServiceTest {
    @Test void captainWithAnActiveRideCannotRetrieveOtherPendingOffers() {
        Captain captain = captain(11L);
        RideRepository rideRepository = mock(RideRepository.class);
        CaptainRepository captainRepository = mock(CaptainRepository.class);
        DispatchOfferRepository offerRepository = mock(DispatchOfferRepository.class);
        when(captainRepository.findById(11L)).thenReturn(Optional.of(captain));
        when(rideRepository.existsByCaptainIdAndStatusIn(eq(11L), anyCollection())).thenReturn(true);
        RideService service = service(rideRepository, captainRepository, offerRepository, mock(LedgerEntryRepository.class));

        assertTrue(service.pendingOffers(11L).isEmpty());
        verify(offerRepository, never()).findByCaptainIdAndStatusOrderByCreatedAtDesc(eq(11L), any());
    }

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

    @Test void arrivalDoesNotReturnOtpAndOnlyRiderCanRetrieveIt() {
        Rider rider = rider(21L);
        Captain captain = captain(11L);
        Ride ride = ride(rider, RideStatus.ACCEPTED);
        ride.setCaptain(captain);
        ReflectionTestUtils.setField(ride, "id", 7L);
        RideRepository rideRepository = mock(RideRepository.class);
        when(rideRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(ride));
        RideService service = service(rideRepository, mock(CaptainRepository.class),
                mock(DispatchOfferRepository.class), mock(LedgerEntryRepository.class));

        RideActionResponse response = service.markArrived(7L, captain.getId());

        assertEquals(RideStatus.ARRIVED, response.ride().status());
        assertEquals(1, RideActionResponse.class.getRecordComponents().length);
        assertTrue(ride.getStartOtpHash() != null);
        assertTrue(ride.getStartOtpEncrypted() != null);
        assertTrue(ride.getStartOtpExpiresAt().isAfter(Instant.now()));
        RideOtpResponse otp = service.startOtpForRider(7L, rider.getId());
        assertTrue(Pattern.matches("\\d{8}", otp.otp()));
        assertNotEquals(otp.otp(), ride.getStartOtpHash());
        assertThrows(ApiException.class, () -> service.startOtpForRider(7L, 999L));
    }

    @Test void captainMustEnterTheUnexpiredCodeAndItIsInvalidatedAfterStarting() {
        Rider rider = rider(21L);
        Captain captain = captain(11L);
        Ride ride = ride(rider, RideStatus.ACCEPTED);
        ride.setCaptain(captain);
        ReflectionTestUtils.setField(ride, "id", 7L);
        RideRepository rideRepository = mock(RideRepository.class);
        when(rideRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(ride));
        PasswordEncoder encoder = new BCryptPasswordEncoder();
        RideService service = service(rideRepository, mock(CaptainRepository.class),
                mock(DispatchOfferRepository.class), mock(LedgerEntryRepository.class), encoder);
        service.markArrived(7L, captain.getId());
        String otp = service.startOtpForRider(7L, rider.getId()).otp();

        String wrongOtp = (otp.charAt(0) == '0' ? "1" : "0") + otp.substring(1);
        assertThrows(ApiException.class, () -> service.start(7L, captain.getId(), wrongOtp));
        assertEquals(RideStatus.ARRIVED, ride.getStatus());
        assertEquals(RideStatus.IN_PROGRESS, service.start(7L, captain.getId(), otp).status());
        assertNull(ride.getStartOtpHash());
        assertNull(ride.getStartOtpEncrypted());
        assertNull(ride.getStartOtpExpiresAt());
        assertThrows(ApiException.class, () -> service.start(7L, captain.getId(), otp));
    }

    @Test void expiredOtpCannotBeRetrievedOrUsed() {
        Rider rider = rider(21L);
        Captain captain = captain(11L);
        Ride ride = ride(rider, RideStatus.ACCEPTED);
        ride.setCaptain(captain);
        ReflectionTestUtils.setField(ride, "id", 7L);
        RideRepository rideRepository = mock(RideRepository.class);
        when(rideRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(ride));
        RideService service = service(rideRepository, mock(CaptainRepository.class),
                mock(DispatchOfferRepository.class), mock(LedgerEntryRepository.class));
        service.markArrived(7L, captain.getId());
        ride.setStartOtpExpiresAt(Instant.now().minusSeconds(1));

        assertThrows(ApiException.class, () -> service.startOtpForRider(7L, rider.getId()));
        assertNull(ride.getStartOtpHash());
        assertThrows(ApiException.class, () -> service.start(7L, captain.getId(), "12345678"));
    }

    @Test void repeatedIncorrectOtpAttemptsInvalidateTheCode() {
        Rider rider = rider(21L);
        Captain captain = captain(11L);
        Ride ride = ride(rider, RideStatus.ACCEPTED);
        ride.setCaptain(captain);
        ReflectionTestUtils.setField(ride, "id", 7L);
        RideRepository rideRepository = mock(RideRepository.class);
        when(rideRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(ride));
        RideService service = service(rideRepository, mock(CaptainRepository.class),
                mock(DispatchOfferRepository.class), mock(LedgerEntryRepository.class));
        service.markArrived(7L, captain.getId());
        String otp = service.startOtpForRider(7L, rider.getId()).otp();
        String incorrectOtp = (otp.charAt(0) == '0' ? "1" : "0") + otp.substring(1);

        for (int attempt = 0; attempt < 5; attempt++) {
            assertThrows(ApiException.class, () -> service.start(7L, captain.getId(), incorrectOtp));
        }

        assertNull(ride.getStartOtpHash());
        assertNull(ride.getStartOtpEncrypted());
        assertThrows(ApiException.class, () -> service.startOtpForRider(7L, rider.getId()));
    }

    private RideService service(RideRepository rides, CaptainRepository captains,
            DispatchOfferRepository offers, LedgerEntryRepository ledger) {
        return service(rides, captains, offers, ledger, new BCryptPasswordEncoder());
    }

    private RideService service(RideRepository rides, CaptainRepository captains,
            DispatchOfferRepository offers, LedgerEntryRepository ledger, PasswordEncoder encoder) {
        RideService service = new RideService(mock(RiderRepository.class), captains, mock(LocationRepository.class), rides,
                offers, ledger, mock(FareService.class), new RideOtpService("test-encryption-key"),
                encoder, mock(SimpMessagingTemplate.class));
        ReflectionTestUtils.setField(service, "captainShare", new BigDecimal("0.80"));
        ReflectionTestUtils.setField(service, "startOtpTtlSeconds", 300L);
        ReflectionTestUtils.setField(service, "startOtpMaxAttempts", 5);
        return service;
    }

    private Rider rider(Long id) {
        Rider rider = new Rider("Rider", "rider" + id + "@test.com", null, "hash");
        ReflectionTestUtils.setField(rider, "id", id);
        return rider;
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
