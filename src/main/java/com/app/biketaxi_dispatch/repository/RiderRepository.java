package com.app.biketaxi_dispatch.repository;

import com.app.biketaxi_dispatch.entity.Rider;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface RiderRepository extends JpaRepository<Rider, Long> {
    Optional<Rider> findByEmailIgnoreCase(String email);
    Optional<Rider> findBySessionTokenHash(String sessionTokenHash);
    boolean existsByEmailIgnoreCase(String email);
}
