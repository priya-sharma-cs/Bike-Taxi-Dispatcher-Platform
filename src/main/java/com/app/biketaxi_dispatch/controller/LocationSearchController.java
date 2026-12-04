package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.GeoPlaceResponse;
import com.app.biketaxi_dispatch.service.NominatimGeocodingService;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

@Validated
@RestController
@RequestMapping("/api/locations")
public class LocationSearchController {
    private final NominatimGeocodingService geocoding;

    public LocationSearchController(NominatimGeocodingService geocoding) {
        this.geocoding = geocoding;
    }

    @GetMapping("/search")
    public List<GeoPlaceResponse> search(@RequestParam("q") @NotBlank @Size(max = 200) String query) {
        return geocoding.search(query);
    }

    @GetMapping("/reverse")
    public GeoPlaceResponse reverse(
            @RequestParam @DecimalMin("-90.0") @DecimalMax("90.0") BigDecimal latitude,
            @RequestParam @DecimalMin("-180.0") @DecimalMax("180.0") BigDecimal longitude) {
        return geocoding.reverse(latitude, longitude);
    }
}
