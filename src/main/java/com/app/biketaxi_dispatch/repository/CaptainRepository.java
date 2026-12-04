package com.app.biketaxi_dispatch.repository;

import com.app.biketaxi_dispatch.entity.Captain;
import com.app.biketaxi_dispatch.enums.CaptainStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface CaptainRepository extends JpaRepository<Captain, Long> {
    Optional<Captain> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    List<Captain> findByStatus(CaptainStatus status);
    List<Captain> findByStatusAndOnlineTrue(CaptainStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Captain c where c.id = :id")
    Optional<Captain> findByIdForUpdate(@Param("id") Long id);
}
