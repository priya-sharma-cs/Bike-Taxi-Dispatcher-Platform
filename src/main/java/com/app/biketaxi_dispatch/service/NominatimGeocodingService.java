package com.app.biketaxi_dispatch.service;

import com.app.biketaxi_dispatch.dto.GeoPlaceResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

@Service
public class NominatimGeocodingService {
    private static final long CACHE_SECONDS = 600;
    private static final long REQUEST_INTERVAL_NANOS = TimeUnit.MILLISECONDS.toNanos(1100);
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Map<String, Timed<List<GeoPlaceResponse>>> searchCache = new ConcurrentHashMap<>();
    private final Map<String, Timed<GeoPlaceResponse>> reverseCache = new ConcurrentHashMap<>();
    private final Object throttleLock = new Object();
    private long nextRequestAtNanos;
    @Value("${geocoding.nominatim-base-url:https://nominatim.openstreetmap.org}")
    private String baseUrl;
    @Value("${geocoding.user-agent:BikeTaxiDispatchPlatform/1.0}")
    private String userAgent;
    @Value("${geocoding.country-codes:in}")
    private String countryCodes;

    public List<GeoPlaceResponse> search(String query) {
        String normalized = query == null ? "" : query.trim().replaceAll("\\s+", " ");
        if (normalized.length() < 3 || normalized.length() > 200) {
            throw ApiException.badRequest("Search text must be between 3 and 200 characters.");
        }
        String key = normalized.toLowerCase(java.util.Locale.ROOT);
        List<GeoPlaceResponse> cached = cached(searchCache, key);
        if (cached != null) return cached;

        StringBuilder url = baseUrl().append("/search?q=").append(encode(normalized))
                .append("&format=jsonv2&addressdetails=1&limit=5");
        if (countryCodes != null && !countryCodes.isBlank()) url.append("&countrycodes=").append(encode(countryCodes));
        JsonNode results = request(url.toString());
        if (!results.isArray()) throw ApiException.unavailable("Place search returned an invalid response.");
        List<GeoPlaceResponse> places = new ArrayList<>();
        for (JsonNode result : results) {
            GeoPlaceResponse place = parsePlace(result, result.path("display_name").asText(""));
            if (place != null) places.add(place);
        }
        List<GeoPlaceResponse> immutable = List.copyOf(places);
        cache(searchCache, key, immutable);
        return immutable;
    }

    public GeoPlaceResponse reverse(BigDecimal latitude, BigDecimal longitude) {
        String key = latitude.setScale(5, RoundingMode.HALF_UP).toPlainString() + ":"
                + longitude.setScale(5, RoundingMode.HALF_UP).toPlainString();
        GeoPlaceResponse cached = cached(reverseCache, key);
        if (cached != null) return cached;

        String url = baseUrl().append("/reverse?lat=").append(encode(latitude.toPlainString()))
                .append("&lon=").append(encode(longitude.toPlainString()))
                .append("&format=jsonv2&addressdetails=1").toString();
        JsonNode result = request(url);
        GeoPlaceResponse place = parsePlace(result, result.path("display_name").asText(""));
        if (place == null) throw ApiException.notFound("No address was found for these map coordinates.");
        cache(reverseCache, key, place);
        return place;
    }

    private JsonNode request(String url) {
        awaitPermit();
        HttpRequest request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(8))
                .header("Accept", "application/json")
                .header("User-Agent", userAgent)
                .GET().build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw ApiException.unavailable("Place search is temporarily unavailable. Try again shortly.");
            }
            return objectMapper.readTree(response.body());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw ApiException.unavailable("Place search was interrupted. Try again shortly.");
        } catch (IOException exception) {
            throw ApiException.unavailable("Place search could not be reached. Try again shortly.");
        }
    }

    private GeoPlaceResponse parsePlace(JsonNode node, String displayName) {
        if (node == null || !node.hasNonNull("lat") || !node.hasNonNull("lon") || displayName.isBlank()) return null;
        try {
            BigDecimal latitude = new BigDecimal(node.path("lat").asText());
            BigDecimal longitude = new BigDecimal(node.path("lon").asText());
            if (latitude.compareTo(BigDecimal.valueOf(-90)) < 0 || latitude.compareTo(BigDecimal.valueOf(90)) > 0
                    || longitude.compareTo(BigDecimal.valueOf(-180)) < 0 || longitude.compareTo(BigDecimal.valueOf(180)) > 0) {
                return null;
            }
            return new GeoPlaceResponse(displayName, latitude, longitude);
        } catch (NumberFormatException exception) {
            return null;
        }
    }

    private StringBuilder baseUrl() {
        return new StringBuilder(baseUrl.replaceAll("/+$", ""));
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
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
            throw ApiException.unavailable("Place search was interrupted. Try again shortly.");
        }
    }

    private <T> T cached(Map<String, Timed<T>> cache, String key) {
        Timed<T> value = cache.get(key);
        if (value == null) return null;
        if (value.expiresAt().isAfter(Instant.now())) return value.value();
        cache.remove(key, value);
        return null;
    }

    private <T> void cache(Map<String, Timed<T>> cache, String key, T value) {
        cache.put(key, new Timed<>(value, Instant.now().plusSeconds(CACHE_SECONDS)));
        if (cache.size() > 1000) cache.entrySet().removeIf(entry -> !entry.getValue().expiresAt().isAfter(Instant.now()));
        if (cache.size() > 1000) cache.clear();
    }

    private record Timed<T>(T value, Instant expiresAt) { }
}
