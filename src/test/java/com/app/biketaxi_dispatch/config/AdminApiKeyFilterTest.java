package com.app.biketaxi_dispatch.config;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class AdminApiKeyFilterTest {
    private static final String TEST_ONLY_ADMIN_KEY_PLACEHOLDER = "test-only-placeholder";

    @Test void rejectsAdminRequestWithoutConfiguredKey() throws Exception {
        AdminApiKeyFilter filter = new AdminApiKeyFilter(TEST_ONLY_ADMIN_KEY_PLACEHOLDER);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/admin/dashboard");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertEquals(401, response.getStatus());
        verifyNoInteractions(chain);
    }

    @Test void allowsAdminRequestWithMatchingKey() throws Exception {
        AdminApiKeyFilter filter = new AdminApiKeyFilter(TEST_ONLY_ADMIN_KEY_PLACEHOLDER);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/admin/dashboard");
        request.addHeader("X-Admin-Key", TEST_ONLY_ADMIN_KEY_PLACEHOLDER);
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
    }
}
