package com.app.biketaxi_dispatch.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

public class AdminApiKeyFilter extends OncePerRequestFilter {
    private final String configuredKey;
    public AdminApiKeyFilter(String configuredKey) { this.configuredKey = configuredKey; }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String contextPath = request.getContextPath();
        String requestPath = request.getRequestURI().substring(contextPath.length());
        if (!requestPath.equals("/api/admin") && !requestPath.startsWith("/api/admin/")) {
            chain.doFilter(request, response);
            return;
        }
        if (configuredKey == null || configuredKey.isBlank()) {
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE, "Admin API key is not configured");
            return;
        }
        String suppliedKey = request.getHeader("X-Admin-Key");
        boolean matches = suppliedKey != null && MessageDigest.isEqual(
                configuredKey.getBytes(StandardCharsets.UTF_8), suppliedKey.getBytes(StandardCharsets.UTF_8));
        if (!matches) {
            writeError(response, HttpServletResponse.SC_UNAUTHORIZED, "Valid X-Admin-Key header is required");
            return;
        }
        chain.doFilter(request, response);
    }

    private void writeError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }
}
