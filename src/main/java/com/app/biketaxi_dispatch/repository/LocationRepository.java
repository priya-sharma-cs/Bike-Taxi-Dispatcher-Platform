package com.app.biketaxi_dispatch.repository;

import com.app.biketaxi_dispatch.entity.Location;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface LocationRepository extends JpaRepository<Location, Long> {
    Optional<Location> findByCaptainId(Long captainId);
}
