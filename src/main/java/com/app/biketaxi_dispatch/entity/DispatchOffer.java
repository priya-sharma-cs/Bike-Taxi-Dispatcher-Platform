package com.app.biketaxi_dispatch.entity;

import com.app.biketaxi_dispatch.enums.OfferStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(
    name = "dispatch_offers",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_dispatch_offer_ride_captain", columnNames = {"ride_id", "captain_id"})
    }
)
@Getter
@Setter
@NoArgsConstructor
public class DispatchOffer extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ride_id", nullable = false)
    private Ride ride;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "captain_id", nullable = false)
    private Captain captain;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private OfferStatus status = OfferStatus.PENDING;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    public DispatchOffer(Ride ride, Captain captain, Instant expiresAt) {
        this.ride = ride;
        this.captain = captain;
        this.expiresAt = expiresAt;
        this.status = OfferStatus.PENDING;
    }
}
