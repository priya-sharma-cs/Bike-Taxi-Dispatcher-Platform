package com.app.biketaxi_dispatch.controller;

import com.app.biketaxi_dispatch.dto.FareRequest;
import com.app.biketaxi_dispatch.dto.FareResponse;
import com.app.biketaxi_dispatch.service.FareService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/fares")
public class FareController {
    private final FareService fares;
    public FareController(FareService fares) { this.fares = fares; }
    @PostMapping("/estimate")
    public FareResponse estimate(@Valid @RequestBody FareRequest request) { return fares.estimate(request); }
}
