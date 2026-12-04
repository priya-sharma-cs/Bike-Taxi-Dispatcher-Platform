package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.RiderSessionResponse;
import com.app.biketaxi_dispatch.entity.Rider;
import com.app.biketaxi_dispatch.repository.RiderRepository;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RiderSessionServiceTest {
    @Test
    void issuesHashedShortLivedBearerSessionAndAuthenticatesOnlyThatToken() {
        RiderRepository riders = mock(RiderRepository.class);
        RiderSessionService sessions = new RiderSessionService(riders);
        ReflectionTestUtils.setField(sessions, "sessionTtlSeconds", 3600L);
        Rider rider = new Rider("Rider", "rider@test.com", null, "password-hash");
        ReflectionTestUtils.setField(rider, "id", 42L);

        RiderSessionResponse session = sessions.issue(rider);

        assertNotNull(session.accessToken());
        assertEquals(43, session.accessToken().length());
        assertNotEquals(session.accessToken(), rider.getSessionTokenHash());
        assertTrue(session.expiresAt().isAfter(Instant.now()));
        when(riders.findBySessionTokenHash(rider.getSessionTokenHash())).thenReturn(Optional.of(rider));
        assertSame(rider, sessions.authenticate("Bearer " + session.accessToken()));
        assertThrows(ApiException.class, () -> sessions.authenticate("Bearer invalid-token"));
    }

    @Test
    void rejectsExpiredRiderSession() {
        RiderRepository riders = mock(RiderRepository.class);
        RiderSessionService sessions = new RiderSessionService(riders);
        ReflectionTestUtils.setField(sessions, "sessionTtlSeconds", 3600L);
        Rider rider = new Rider("Rider", "rider@test.com", null, "password-hash");
        RiderSessionResponse session = sessions.issue(rider);
        rider.setSessionTokenExpiresAt(Instant.now().minusSeconds(1));
        when(riders.findBySessionTokenHash(rider.getSessionTokenHash())).thenReturn(Optional.of(rider));

        assertThrows(ApiException.class, () -> sessions.authenticate("Bearer " + session.accessToken()));
    }
}
