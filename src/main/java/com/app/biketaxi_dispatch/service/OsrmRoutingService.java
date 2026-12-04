package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.FareRequest;
import com.app.biketaxi_dispatch.dto.RouteCoordinate;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

@Service
public class OsrmRoutingService {
    private static final long CACHE_SECONDS = 600;
    private static final long REQUEST_INTERVAL_NANOS = TimeUnit.SECONDS.toNanos(1);
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<String, CachedRoute> cache = new ConcurrentHashMap<>();
    private final Object throttleLock = new Object();
    private long nextRequestAtNanos;
    @Value("${routing.osrm-base-url:https://router.project-osrm.org}")
    private String baseUrl;

    public RoadRoute route(FareRequest request) {
        String key = routeKey(request);
        CachedRoute cached = cache.get(key);
        if (cached != null && cached.expiresAt().isAfter(Instant.now())) return cached.route();

        awaitPermit();
        String coordinates = request.pickupLongitude().toPlainString() + ","
                + request.pickupLatitude().toPlainString() + ";"
                + request.dropoffLongitude().toPlainString() + ","
                + request.dropoffLatitude().toPlainString();
        URI uri = URI.create(baseUrl.replaceAll("/+$", "") + "/route/v1/driving/" + coordinates
                + "?overview=full&geometries=geojson&steps=false");
        HttpRequest httpRequest = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(8))
                .header("Accept", "application/json")
                .header("User-Agent", "BikeTaxiDispatchPlatform/1.0")
                .GET().build();

        try {
            HttpResponse<String> response = http.send(httpRequest, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw ApiException.unavailable("Routing service is unavailable. Try again shortly.");
            }
            RoadRoute route = parseRoute(response.body());
            cache.put(key, new CachedRoute(route, Instant.now().plusSeconds(CACHE_SECONDS)));
            if (cache.size() > 1000) cache.entrySet().removeIf(entry -> !entry.getValue().expiresAt().isAfter(Instant.now()));
            return route;
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw ApiException.unavailable("Routing request was interrupted. Try again shortly.");
        } catch (IOException exception) {
            throw ApiException.unavailable("Routing service could not be reached. Try again shortly.");
        }
    }

    private RoadRoute parseRoute(String json) throws JsonProcessingException {
        JsonNode root = objectMapper.readTree(json);
        JsonNode route = root.path("routes").path(0);
        if (!"Ok".equals(root.path("code").asText()) || route.isMissingNode()) {
            throw ApiException.badRequest("No road route was found between the selected locations.");
        }
        double distance = route.path("distance").asDouble(Double.NaN);
        double duration = route.path("duration").asDouble(Double.NaN);
        JsonNode coordinates = route.path("geometry").path("coordinates");
        if (!Double.isFinite(distance) || distance < 0 || !Double.isFinite(duration)
                || duration < 0 || !coordinates.isArray() || coordinates.size() < 2) {
            throw ApiException.unavailable("Routing service returned an invalid route. Try again shortly.");
        }

        List<RouteCoordinate> points = new ArrayList<>(coordinates.size());
        for (JsonNode coordinate : coordinates) {
            if (!coordinate.isArray() || coordinate.size() < 2) {
                throw ApiException.unavailable("Routing service returned an invalid route. Try again shortly.");
            }
            double longitude = coordinate.get(0).asDouble(Double.NaN);
            double latitude = coordinate.get(1).asDouble(Double.NaN);
            if (!Double.isFinite(latitude) || !Double.isFinite(longitude)
                    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
                throw ApiException.unavailable("Routing service returned an invalid route. Try again shortly.");
            }
            points.add(new RouteCoordinate(latitude, longitude));
        }
        return new RoadRoute(distance, duration, List.copyOf(points));
    }

    private String routeKey(FareRequest request) {
        return request.pickupLatitude().stripTrailingZeros().toPlainString() + ":"
                + request.pickupLongitude().stripTrailingZeros().toPlainString() + ":"
                + request.dropoffLatitude().stripTrailingZeros().toPlainString() + ":"
                + request.dropoffLongitude().stripTrailingZeros().toPlainString();
    }

    private void awaitPermit() {
        long delay;
        synchronized (throttleLock) {
            long now = System.nanoTime();
            long permittedAt = Math.max(now, nextRequestAtNanos);
            nextRequestAtNanos = permittedAt + REQUEST_INTERVAL_NANOS;
            delay = permittedAt - now;
        }
        if (delay <= 0) return;
        try {
            TimeUnit.NANOSECONDS.sleep(delay);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw ApiException.unavailable("Routing request was interrupted. Try again shortly.");
        }
    }

    private record CachedRoute(RoadRoute route, Instant expiresAt) { }
}
