package com.app.biketaxi_dispatch.entity;

import com.app.biketaxi_dispatch.enums.RideStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "rides")
@Getter
@Setter
@NoArgsConstructor
public class Ride extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "rider_id", nullable = false)
    private Rider rider;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "captain_id")
    private Captain captain;

    @Column(name = "pickup_latitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal pickupLatitude;

    @Column(name = "pickup_longitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal pickupLongitude;

    @Column(name = "dropoff_latitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal dropoffLatitude;

    @Column(name = "dropoff_longitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal dropoffLongitude;

    @Column(name = "pickup_address", length = 255)
    private String pickupAddress;

    @Column(name = "dropoff_address", length = 255)
    private String dropoffAddress;

    @Column(name = "estimated_fare", nullable = false, precision = 10, scale = 2)
    private BigDecimal estimatedFare;

    @Column(name = "estimated_distance_km", precision = 10, scale = 2)
    private BigDecimal estimatedDistanceKm;

    @Column(name = "estimated_duration_minutes")
    private Integer estimatedDurationMinutes;

    @Column(name = "final_fare", precision = 10, scale = 2)
    private BigDecimal finalFare;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private RideStatus status = RideStatus.SEARCHING;

    @Column(name = "start_otp_hash")
    private String startOtpHash;

    @Column(name = "start_otp_encrypted", length = 512)
    private String startOtpEncrypted;

    @Column(name = "start_otp_expires_at")
    private Instant startOtpExpiresAt;

    @Column(name = "start_otp_attempts", nullable = false)
    private int startOtpAttempts;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Version
    private Long version;

    public Ride(Rider rider, BigDecimal pickupLatitude, BigDecimal pickupLongitude,
                BigDecimal dropoffLatitude, BigDecimal dropoffLongitude,
                String pickupAddress, String dropoffAddress, BigDecimal estimatedFare) {
        this(rider, pickupLatitude, pickupLongitude, dropoffLatitude, dropoffLongitude,
                pickupAddress, dropoffAddress, estimatedFare, null, null);
    }

    public Ride(Rider rider, BigDecimal pickupLatitude, BigDecimal pickupLongitude,
                BigDecimal dropoffLatitude, BigDecimal dropoffLongitude,
                String pickupAddress, String dropoffAddress, BigDecimal estimatedFare,
                BigDecimal estimatedDistanceKm, Integer estimatedDurationMinutes) {
        this.rider = rider;
        this.pickupLatitude = pickupLatitude;
        this.pickupLongitude = pickupLongitude;
        this.dropoffLatitude = dropoffLatitude;
        this.dropoffLongitude = dropoffLongitude;
        this.pickupAddress = pickupAddress;
        this.dropoffAddress = dropoffAddress;
        this.estimatedFare = estimatedFare;
        this.estimatedDistanceKm = estimatedDistanceKm;
        this.estimatedDurationMinutes = estimatedDurationMinutes;
        this.status = RideStatus.SEARCHING;
    }
}
