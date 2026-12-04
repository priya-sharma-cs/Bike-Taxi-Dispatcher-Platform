package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.*;
import com.app.biketaxi_dispatch.entity.*;
import com.app.biketaxi_dispatch.enums.*;
import com.app.biketaxi_dispatch.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Service
public class RideService {
    private static final Logger log = LoggerFactory.getLogger(RideService.class);
    private final RiderRepository riders;
    private final CaptainRepository captains;
    private final LocationRepository locations;
    private final RideRepository rides;
    private final DispatchOfferRepository offers;
    private final LedgerEntryRepository ledger;
    private final FareService fareService;
    private final RideOtpService otpService;
    private final PasswordEncoder passwordEncoder;
    private final SimpMessagingTemplate messaging;
    @Value("${dispatch.radius-km:5.0}") private double dispatchRadiusKm;
    @Value("${dispatch.offer-expiry-seconds:30}") private long offerExpirySeconds;
    @Value("${settlement.captain-share:0.80}") private BigDecimal captainShare;
    @Value("${ride.start-otp-ttl-seconds:300}") private long startOtpTtlSeconds;
    @Value("${ride.start-otp-max-attempts:5}") private int startOtpMaxAttempts;

    public RideService(RiderRepository riders, CaptainRepository captains, LocationRepository locations,
            RideRepository rides, DispatchOfferRepository offers, LedgerEntryRepository ledger,
            FareService fareService, RideOtpService otpService, PasswordEncoder passwordEncoder,
            SimpMessagingTemplate messaging) {
        this.riders = riders; this.captains = captains; this.locations = locations; this.rides = rides;
        this.offers = offers; this.ledger = ledger; this.fareService = fareService;
        this.otpService = otpService; this.passwordEncoder = passwordEncoder; this.messaging = messaging;
    }

    @Transactional
    public RideResponse book(RideRequest request) {
        Rider rider = riders.findById(request.riderId()).orElseThrow(() -> ApiException.notFound("Rider not found"));
        FareResponse estimate = fareService.estimate(new FareRequest(request.pickupLatitude(), request.pickupLongitude(),
                request.dropoffLatitude(), request.dropoffLongitude()));
        Ride ride = rides.save(new Ride(rider, request.pickupLatitude(), request.pickupLongitude(),
                request.dropoffLatitude(), request.dropoffLongitude(), request.pickupAddress(), request.dropoffAddress(),
                estimate.estimatedFare(), BigDecimal.valueOf(estimate.distanceKm()), estimate.estimatedDurationMinutes()));
        Instant expiresAt = Instant.now().plusSeconds(offerExpirySeconds);
        Set<Long> busyCaptains = rides.findCaptainIdsWithActiveRides(
                List.of(RideStatus.ACCEPTED, RideStatus.ARRIVED, RideStatus.IN_PROGRESS));
        List<OfferResponse> createdOffers = new ArrayList<>();
        for (Captain captain : captains.findByStatusAndOnlineTrue(CaptainStatus.APPROVED)) {
            if (busyCaptains.contains(captain.getId())) continue;
            Location location = locations.findByCaptainId(captain.getId()).orElse(null);
            if (location == null) continue;
            double distance = FareService.distanceKm(request.pickupLatitude().doubleValue(), request.pickupLongitude().doubleValue(),
                    location.getLatitude().doubleValue(), location.getLongitude().doubleValue());
            if (distance <= dispatchRadiusKm) {
                DispatchOffer offer = offers.save(new DispatchOffer(ride, captain, expiresAt));
                createdOffers.add(offerResponse(offer));
            }
        }
        publish(ride);
        for (OfferResponse offer : createdOffers) {
            publishAfterCommit(() -> messaging.convertAndSend("/topic/captains/" + offer.captainId() + "/offers", offer));
        }
        return response(ride);
    }

    @Transactional(readOnly = true)
    public RideResponse getRide(Long rideId) { return response(findRide(rideId)); }

    @Transactional(readOnly = true)
    public List<RideResponse> riderHistory(Long riderId) {
        if (!riders.existsById(riderId)) throw ApiException.notFound("Rider not found");
        return rides.findByRiderIdOrderByCreatedAtDesc(riderId).stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public List<RideResponse> captainHistory(Long captainId) {
        if (!captains.existsById(captainId)) throw ApiException.notFound("Captain not found");
        return rides.findByCaptainIdOrderByCreatedAtDesc(captainId).stream().map(this::response).toList();
    }

    @Transactional
    public RideResponse accept(Long rideId, Long captainId) {
        Ride ride = lockRide(rideId);
        Captain captain = captains.findByIdForUpdate(captainId).orElseThrow(() -> ApiException.notFound("Captain not found"));
        if (captain.getStatus() != CaptainStatus.APPROVED || !captain.isOnline()) throw ApiException.badRequest("Captain must be approved and online");
        DispatchOffer offer = offers.findByRideIdAndCaptainId(rideId, captainId).orElseThrow(() -> ApiException.notFound("Ride offer not found"));
        if (offer.getStatus() != OfferStatus.PENDING || offer.getExpiresAt().isBefore(Instant.now())) {
            offer.setStatus(OfferStatus.EXPIRED);
            throw ApiException.conflict("Ride offer is no longer available");
        }
        if (ride.getStatus() != RideStatus.SEARCHING || ride.getCaptain() != null) throw ApiException.conflict("Ride has already been assigned");
        if (rides.existsByCaptainIdAndStatusIn(captainId, List.of(RideStatus.ACCEPTED, RideStatus.ARRIVED, RideStatus.IN_PROGRESS))) {
            throw ApiException.conflict("Captain already has an active ride");
        }
        ride.setCaptain(captain);
        ride.setStatus(RideStatus.ACCEPTED);
        offer.setStatus(OfferStatus.ACCEPTED);
        for (DispatchOffer other : offers.findByRideId(rideId)) {
            if (!other.getCaptain().getId().equals(captainId) && other.getStatus() == OfferStatus.PENDING) other.setStatus(OfferStatus.CANCELLED);
        }
        publish(ride);
        return response(ride);
    }

    @Transactional
    public void reject(Long rideId, Long captainId) {
        DispatchOffer offer = offers.findByRideIdAndCaptainId(rideId, captainId).orElseThrow(() -> ApiException.notFound("Ride offer not found"));
        if (offer.getStatus() != OfferStatus.PENDING) throw ApiException.conflict("Offer is no longer pending");
        offer.setStatus(OfferStatus.REJECTED);
    }

    @Transactional(readOnly = true)
    public List<OfferResponse> pendingOffers(Long captainId) {
        Captain captain = findCaptain(captainId);
        if (captain.getStatus() != CaptainStatus.APPROVED || !captain.isOnline()) return List.of();
        if (rides.existsByCaptainIdAndStatusIn(captainId,
                List.of(RideStatus.ACCEPTED, RideStatus.ARRIVED, RideStatus.IN_PROGRESS))) return List.of();
        Instant now = Instant.now();
        return offers.findByCaptainIdAndStatusOrderByCreatedAtDesc(captainId, OfferStatus.PENDING).stream()
                .filter(offer -> offer.getExpiresAt().isAfter(now))
                .map(this::offerResponse).toList();
    }

    @Transactional
    public void setAvailability(Long captainId, boolean online) {
        Captain captain = findCaptain(captainId);
        if (online && captain.getStatus() != CaptainStatus.APPROVED) throw ApiException.badRequest("Only approved captains can go online");
        if (online && locations.findByCaptainId(captainId).filter(location -> location.getAddress() != null && !location.getAddress().isBlank()).isEmpty()) {
            throw ApiException.badRequest("Select and save a current operating location before going online");
        }
        if (online && rides.existsByCaptainIdAndStatusIn(captainId,
                List.of(RideStatus.ACCEPTED, RideStatus.ARRIVED, RideStatus.IN_PROGRESS))) {
            throw ApiException.conflict("Captain with an active ride cannot go online for new offers");
        }
        captain.setOnline(online);
    }

    @Transactional
    public CaptainLocationResponse updateLocation(Long captainId, LocationRequest request) {
        Captain captain = findCaptain(captainId);
        if (captain.getStatus() != CaptainStatus.APPROVED) throw ApiException.badRequest("Captain is not approved");
        Location location = locations.findByCaptainId(captainId).orElse(null);
        String address = request.address().trim();
        if (location == null) location = locations.save(new Location(captain, request.latitude(), request.longitude(), address));
        else location.update(request.latitude(), request.longitude(), address);
        return locationResponse(captain, location);
    }

    @Transactional(readOnly = true)
    public CaptainLocationResponse captainLocation(Long captainId) {
        Captain captain = findCaptain(captainId);
        return locationResponse(captain, locations.findByCaptainId(captainId).orElse(null));
    }

    @Transactional
    public RideActionResponse markArrived(Long rideId, Long captainId) {
        Ride ride = lockRide(rideId);
        requireAssignedCaptain(ride, captainId);
        if (ride.getStatus() != RideStatus.ACCEPTED) throw ApiException.conflict("Ride must be accepted before arrival");
        issueStartOtp(ride);
        ride.setStatus(RideStatus.ARRIVED);
        publish(ride);
        return new RideActionResponse(response(ride));
    }

    @Transactional
    public RideResponse reissueStartOtp(Long rideId, Long captainId) {
        Ride ride = lockRide(rideId);
        requireAssignedCaptain(ride, captainId);
        if (ride.getStatus() != RideStatus.ARRIVED) {
            throw ApiException.conflict("A ride start code can only be reissued after the captain arrives");
        }
        issueStartOtp(ride);
        publish(ride);
        return response(ride);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RideResponse start(Long rideId, Long captainId, String otp) {
        Ride ride = lockRide(rideId);
        requireAssignedCaptain(ride, captainId);
        if (ride.getStatus() != RideStatus.ARRIVED || ride.getStartOtpHash() == null
                || ride.getStartOtpExpiresAt() == null) {
            throw ApiException.conflict("Ride start code is not available or has already been used");
        }
        if (!ride.getStartOtpExpiresAt().isAfter(Instant.now())) {
            clearStartOtp(ride);
            throw ApiException.conflict("Ride start code has expired");
        }
        if (ride.getStartOtpAttempts() >= startOtpMaxAttempts) {
            clearStartOtp(ride);
            throw ApiException.conflict("Ride start code has been invalidated after too many attempts");
        }
        if (otp == null || !passwordEncoder.matches(otp, ride.getStartOtpHash())) {
            ride.setStartOtpAttempts(ride.getStartOtpAttempts() + 1);
            if (ride.getStartOtpAttempts() >= startOtpMaxAttempts) clearStartOtp(ride);
            throw ApiException.badRequest("Ride start code is incorrect");
        }
        clearStartOtp(ride);
        ride.setStatus(RideStatus.IN_PROGRESS);
        ride.setStartedAt(Instant.now());
        publish(ride);
        return response(ride);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RideOtpResponse startOtpForRider(Long rideId, Long riderId) {
        Ride ride = lockRide(rideId);
        if (!ride.getRider().getId().equals(riderId)) throw ApiException.notFound("Ride not found");
        if (ride.getStatus() != RideStatus.ARRIVED || ride.getStartOtpEncrypted() == null
                || ride.getStartOtpExpiresAt() == null) {
            throw ApiException.conflict("Ride start code is not available");
        }
        if (!ride.getStartOtpExpiresAt().isAfter(Instant.now())) {
            clearStartOtp(ride);
            throw ApiException.conflict("Ride start code has expired");
        }
        try {
            return new RideOtpResponse(otpService.decrypt(ride.getStartOtpEncrypted()), ride.getStartOtpExpiresAt());
        } catch (GeneralSecurityException | IllegalArgumentException exception) {
            clearStartOtp(ride);
            throw ApiException.conflict("Ride start code is no longer available. Ask the captain to reissue it.");
        }
    }

    @Transactional
    public RideResponse complete(Long rideId, Long captainId, BigDecimal finalFare) {
        Ride ride = lockRide(rideId);
        requireAssignedCaptain(ride, captainId);
        if (ride.getStatus() == RideStatus.COMPLETED) return response(ride);
        if (ride.getStatus() != RideStatus.IN_PROGRESS) throw ApiException.conflict("Ride must be in progress before completion");
        BigDecimal fare = finalFare == null ? ride.getEstimatedFare() : finalFare;
        if (fare.signum() < 0) throw ApiException.badRequest("Fare cannot be negative");
        BigDecimal earning = fare.multiply(captainShare).setScale(2, RoundingMode.HALF_UP);
        ride.setFinalFare(fare.setScale(2, RoundingMode.HALF_UP));
        ride.setCompletedAt(Instant.now());
        ride.setStatus(RideStatus.COMPLETED);
        String key = "ride:" + rideId;
        if (!ledger.existsByIdempotencyKey(key + ":rider"))
            ledger.save(new LedgerEntry(ride, ride.getRider(), null, LedgerEntryType.RIDE_FARE, fare.negate(), key + ":rider"));
        if (!ledger.existsByIdempotencyKey(key + ":captain"))
            ledger.save(new LedgerEntry(ride, null, ride.getCaptain(), LedgerEntryType.RIDE_EARNING, earning, key + ":captain"));
        publish(ride);
        return response(ride);
    }

    @Transactional
    public RideResponse cancel(Long rideId, String actorType, Long actorId) {
        Ride ride = lockRide(rideId);
        boolean isRider = actorType.equalsIgnoreCase("RIDER") && ride.getRider().getId().equals(actorId);
        boolean isCaptain = actorType.equalsIgnoreCase("CAPTAIN") && ride.getCaptain() != null && ride.getCaptain().getId().equals(actorId);
        if (!isRider && !isCaptain) throw ApiException.badRequest("Actor does not belong to this ride");
        if (ride.getStatus() != RideStatus.REQUESTED && ride.getStatus() != RideStatus.SEARCHING
                && ride.getStatus() != RideStatus.ACCEPTED && ride.getStatus() != RideStatus.ARRIVED)
            throw ApiException.conflict("Ride can no longer be cancelled");
        ride.setStatus(RideStatus.CANCELLED);
        clearStartOtp(ride);
        for (DispatchOffer offer : offers.findByRideId(rideId)) if (offer.getStatus() == OfferStatus.PENDING) offer.setStatus(OfferStatus.CANCELLED);
        publish(ride);
        return response(ride);
    }

    @Transactional(readOnly = true)
    public BigDecimal earnings(Long captainId) {
        findCaptain(captainId);
        return ledger.sumCaptainEarnings(captainId);
    }

    @Transactional(readOnly = true)
    public List<RideResponse> allRides() { return rides.findAll().stream().map(this::response).toList(); }

    private Ride findRide(Long id) { return rides.findById(id).orElseThrow(() -> ApiException.notFound("Ride not found")); }
    private Ride lockRide(Long id) { return rides.findByIdForUpdate(id).orElseThrow(() -> ApiException.notFound("Ride not found")); }
    private Captain findCaptain(Long id) { return captains.findById(id).orElseThrow(() -> ApiException.notFound("Captain not found")); }
    private void requireAssignedCaptain(Ride ride, Long captainId) {
        if (ride.getCaptain() == null || !ride.getCaptain().getId().equals(captainId)) throw ApiException.badRequest("Ride is assigned to a different captain");
    }
    private void clearStartOtp(Ride ride) {
        ride.setStartOtpHash(null);
        ride.setStartOtpEncrypted(null);
        ride.setStartOtpExpiresAt(null);
        ride.setStartOtpAttempts(0);
    }
    private void issueStartOtp(Ride ride) {
        String otp = otpService.generate();
        ride.setStartOtpHash(passwordEncoder.encode(otp));
        ride.setStartOtpEncrypted(otpService.encrypt(otp));
        ride.setStartOtpExpiresAt(Instant.now().plusSeconds(startOtpTtlSeconds));
        ride.setStartOtpAttempts(0);
    }
    private RideResponse response(Ride ride) {
        return new RideResponse(ride.getId(), ride.getRider().getId(), ride.getCaptain() == null ? null : ride.getCaptain().getId(),
                ride.getStatus(), ride.getEstimatedFare(), ride.getFinalFare(), ride.getPickupLatitude(), ride.getPickupLongitude(),
                ride.getDropoffLatitude(), ride.getDropoffLongitude(), ride.getPickupAddress(), ride.getDropoffAddress(),
                ride.getCreatedAt(), ride.getEstimatedDistanceKm(), ride.getEstimatedDurationMinutes());
    }

    private OfferResponse offerResponse(DispatchOffer offer) {
        Ride ride = offer.getRide();
        return new OfferResponse(ride.getId(), offer.getCaptain().getId(), offer.getStatus(), offer.getExpiresAt(),
                ride.getPickupAddress(), ride.getDropoffAddress(), ride.getPickupLatitude(), ride.getPickupLongitude(),
                ride.getDropoffLatitude(), ride.getDropoffLongitude(), ride.getEstimatedFare(),
                ride.getEstimatedDistanceKm(), ride.getEstimatedDurationMinutes());
    }

    private CaptainLocationResponse locationResponse(Captain captain, Location location) {
        return new CaptainLocationResponse(captain.getId(), location == null ? null : location.getLatitude(),
                location == null ? null : location.getLongitude(), location == null ? null : location.getAddress(), captain.isOnline());
    }

    private void publish(Ride ride) {
        RideResponse update = response(ride);
        publishAfterCommit(() -> messaging.convertAndSend("/topic/rides/" + ride.getId(), update));
    }

    private void publishAfterCommit(Runnable message) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            message.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    message.run();
                } catch (RuntimeException exception) {
                    log.warn("Could not publish a real-time ride update; REST polling remains available");
                }
            }
        });
    }
}
