package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.HealthResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final DataSource dataSource;
    private final String applicationName;

    public HealthController(
            @Autowired(required = false) DataSource dataSource,
            @Value("${spring.application.name:biketaxi-dispatch}") String applicationName) {
        this.dataSource = dataSource;
        this.applicationName = applicationName;
    }

    @GetMapping
    public ResponseEntity<HealthResponse> health() {
        String dbStatus = "NOT_LOADED";
        if (dataSource != null) {
            try (Connection connection = dataSource.getConnection()) {
                dbStatus = connection.isValid(2) ? "UP" : "DOWN";
            } catch (Exception ex) {
                // Database exception text can include hostnames, usernames, or other connection details.
                dbStatus = "DOWN";
            }
        }
        return ResponseEntity.ok(HealthResponse.builder()
                .status("UP")
                .application(applicationName)
                .database(dbStatus)
                .timestamp(LocalDateTime.now())
                .build());
    }
}
