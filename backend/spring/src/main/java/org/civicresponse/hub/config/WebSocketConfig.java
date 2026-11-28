package org.civicresponse.hub.config;

import org.civicresponse.hub.realtime.IncidentWebSocketHandler;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
    private final IncidentWebSocketHandler handler;
    private final String allowedOrigin;

    public WebSocketConfig(
            IncidentWebSocketHandler handler,
            @Value("${app.cors.allowed-origin}") String allowedOrigin) {
        this.handler = handler;
        this.allowedOrigin = allowedOrigin;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws/incidents").setAllowedOriginPatterns(allowedOrigin);
    }
}
