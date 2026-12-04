package com.app.biketaxi_dispatch.repository;

import com.app.biketaxi_dispatch.entity.DispatchOffer;
import com.app.biketaxi_dispatch.enums.OfferStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DispatchOfferRepository extends JpaRepository<DispatchOffer, Long> {
    Optional<DispatchOffer> findByRideIdAndCaptainId(Long rideId, Long captainId);
    List<DispatchOffer> findByRideId(Long rideId);
    List<DispatchOffer> findByCaptainIdAndStatusOrderByCreatedAtDesc(Long captainId, OfferStatus status);
}
