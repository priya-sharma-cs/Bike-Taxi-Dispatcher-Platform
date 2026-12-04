package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.RideResponse;
import com.app.biketaxi_dispatch.entity.Captain;
import com.app.biketaxi_dispatch.entity.DispatchOffer;
import com.app.biketaxi_dispatch.entity.Ride;
import com.app.biketaxi_dispatch.entity.Rider;
import com.app.biketaxi_dispatch.dto.LocationRequest;
import com.app.biketaxi_dispatch.enums.CaptainStatus;
import com.app.biketaxi_dispatch.enums.OfferStatus;
import com.app.biketaxi_dispatch.enums.RideStatus;
import com.app.biketaxi_dispatch.repository.CaptainRepository;
import com.app.biketaxi_dispatch.repository.DispatchOfferRepository;
import com.app.biketaxi_dispatch.repository.LedgerEntryRepository;
import com.app.biketaxi_dispatch.repository.LocationRepository;
import com.app.biketaxi_dispatch.repository.RideRepository;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
class RideConcurrencyIntegrationTest {
    @Autowired private RideService rideService;
    @Autowired private RiderRepository riders;
    @Autowired private CaptainRepository captains;
    @Autowired private RideRepository rides;
    @Autowired private DispatchOfferRepository offers;
    @Autowired private LedgerEntryRepository ledger;
    @Autowired private LocationRepository locations;
    @Autowired private PasswordEncoder encoder;

    private Long rideId;
    private Long firstCaptainId;
    private Long secondCaptainId;

    @BeforeEach
    @Transactional
    void createRideAndOffers() {
        offers.deleteAll();
        ledger.deleteAll();
        rides.deleteAll();
        captains.deleteAll();
        riders.deleteAll();
        Rider rider = riders.saveAndFlush(new Rider("Test Rider", "race-rider@test.invalid", null, encoder.encode("password1")));
        Captain first = approvedCaptain("race-one@test.invalid", "LIC-RACE-1");
        Captain second = approvedCaptain("race-two@test.invalid", "LIC-RACE-2");
        captains.saveAllAndFlush(List.of(first, second));
        Ride ride = rides.saveAndFlush(new Ride(rider, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ONE, "Pickup", "Dropoff", new BigDecimal("100.00")));
        offers.saveAllAndFlush(List.of(new DispatchOffer(ride, first, Instant.now().plusSeconds(60)),
                new DispatchOffer(ride, second, Instant.now().plusSeconds(60))));
        rideId = ride.getId();
        firstCaptainId = first.getId();
        secondCaptainId = second.getId();
    }

    @Test
    void concurrentAcceptRequestsAssignRideToExactlyOneCaptain() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<Object> first = pool.submit(() -> acceptAfterBarrier(firstCaptainId, ready, start));
            Future<Object> second = pool.submit(() -> acceptAfterBarrier(secondCaptainId, ready, start));
            ready.await();
            start.countDown();
            Object firstResult = first.get();
            Object secondResult = second.get();
            long successes = List.of(firstResult, secondResult).stream().filter(RideResponse.class::isInstance).count();
            long conflicts = List.of(firstResult, secondResult).stream().filter(ApiException.class::isInstance).count();
            assertEquals(1, successes);
            assertEquals(1, conflicts);
            Ride stored = rides.findById(rideId).orElseThrow();
            assertEquals(RideStatus.ACCEPTED, stored.getStatus());
            assertTrue(stored.getCaptain().getId().equals(firstCaptainId) || stored.getCaptain().getId().equals(secondCaptainId));
            assertEquals(1, offers.findByRideId(rideId).stream().filter(o -> o.getStatus() == OfferStatus.ACCEPTED).count());
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void completingRideRepeatedlyCreatesOnlyOnePairOfLedgerEntries() {
        Ride ride = rides.findById(rideId).orElseThrow();
        Captain captain = captains.findById(firstCaptainId).orElseThrow();
        ride.setCaptain(captain);
        ride.setStatus(RideStatus.IN_PROGRESS);
        rides.saveAndFlush(ride);

        rideService.complete(rideId, firstCaptainId, null);
        rideService.complete(rideId, firstCaptainId, null);

        assertEquals(2, ledger.findByRideId(rideId).size());
        assertEquals(2, ledger.findByRideId(rideId).stream().map(e -> e.getIdempotencyKey()).distinct().count());
    }

    @Test
    void captainWithActiveRideCannotAcceptAnotherRide() {
        rideService.accept(rideId, firstCaptainId);

        Rider rider = riders.findByEmailIgnoreCase("race-rider@test.invalid").orElseThrow();
        Ride nextRide = rides.saveAndFlush(new Ride(rider, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ONE, "Pickup 2", "Dropoff 2", new BigDecimal("100.00")));
        Captain firstCaptain = captains.findById(firstCaptainId).orElseThrow();
        offers.saveAndFlush(new DispatchOffer(nextRide, firstCaptain, Instant.now().plusSeconds(60)));

        ApiException exception = org.junit.jupiter.api.Assertions.assertThrows(ApiException.class,
                () -> rideService.accept(nextRide.getId(), firstCaptainId));
        assertEquals(409, exception.getStatus().value());
    }

    @Test
    @Transactional
    void captainOperatingAddressIsPersistedAlongsideCoordinates() {
        Captain captain = approvedCaptain("captain-location-h2@test.invalid", "LIC-LOCATION-H2");
        captain = captains.saveAndFlush(captain);

        var saved = rideService.updateLocation(captain.getId(), new LocationRequest(
                new BigDecimal("12.9716000"), new BigDecimal("77.5946000"), "MG Road, Bengaluru"));

        var stored = locations.findByCaptainId(captain.getId()).orElseThrow();
        assertEquals(new BigDecimal("12.9716000"), saved.latitude());
        assertEquals(new BigDecimal("77.5946000"), saved.longitude());
        assertEquals("MG Road, Bengaluru", saved.address());
        assertEquals("MG Road, Bengaluru", stored.getAddress());
    }

    private Object acceptAfterBarrier(Long captainId, CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        start.await();
        try {
            return rideService.accept(rideId, captainId);
        } catch (ApiException exception) {
            return exception;
        }
    }

    private Captain approvedCaptain(String email, String license) {
        Captain captain = new Captain("Test Captain", email, null, encoder.encode("password1"), license);
        captain.setStatus(CaptainStatus.APPROVED);
        captain.setOnline(true);
        return captain;
    }
}
