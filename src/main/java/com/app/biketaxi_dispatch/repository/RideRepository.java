package com.app.biketaxi_dispatch.repository;

import com.app.biketaxi_dispatch.entity.Ride;
import com.app.biketaxi_dispatch.enums.RideStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.Collection;
import java.util.Set;

public interface RideRepository extends JpaRepository<Ride, Long> {
    long countByStatus(RideStatus status);
    List<Ride> findByRiderIdOrderByCreatedAtDesc(Long riderId);
    List<Ride> findByCaptainIdOrderByCreatedAtDesc(Long captainId);
    boolean existsByCaptainIdAndStatusIn(Long captainId, Collection<RideStatus> statuses);

    @Query("select distinct ride.captain.id from Ride ride where ride.captain is not null and ride.status in :statuses")
    Set<Long> findCaptainIdsWithActiveRides(@Param("statuses") Collection<RideStatus> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Ride r where r.id = :id")
    Optional<Ride> findByIdForUpdate(@Param("id") Long id);
}
