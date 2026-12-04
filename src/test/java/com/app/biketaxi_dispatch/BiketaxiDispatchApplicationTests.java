package com.app.biketaxi_dispatch;

import com.app.biketaxi_dispatch.controller.HealthController;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup;

class BiketaxiDispatchApplicationTests {
    @Test void healthEndpointReturnsUp() throws Exception {
        MockMvc mockMvc = standaloneSetup(new HealthController(null, "biketaxi-dispatch")).build();
        mockMvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
    }
}

