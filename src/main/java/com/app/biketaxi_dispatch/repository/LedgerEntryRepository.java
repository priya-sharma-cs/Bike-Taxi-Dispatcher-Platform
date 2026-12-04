package com.app.biketaxi_dispatch.repository;

import com.app.biketaxi_dispatch.entity.LedgerEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Long> {
    boolean existsByIdempotencyKey(String idempotencyKey);
    Optional<LedgerEntry> findByIdempotencyKey(String idempotencyKey);
    List<LedgerEntry> findByRideId(Long rideId);
    @Query("select coalesce(sum(e.amount), 0) from LedgerEntry e where e.rider.id = :riderId")
    BigDecimal sumRiderBalance(@Param("riderId") Long riderId);
    @Query("select coalesce(sum(e.amount), 0) from LedgerEntry e where e.captain.id = :captainId and e.entryType = com.app.biketaxi_dispatch.enums.LedgerEntryType.RIDE_EARNING")
    BigDecimal sumCaptainEarnings(@Param("captainId") Long captainId);
}

