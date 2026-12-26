package com.campus.server.service;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class AiCapabilitiesTest {
    @Test void separatesHealthFromConfigurationAndWhitelistsFields() {
        var builder = RestClient.builder().baseUrl("http://agent.test");
        var stub = MockRestServiceServer.bindTo(builder).build();
        var service = new AiService(null, builder.build());
        stub.expect(requestTo("http://agent.test/health")).andRespond(withSuccess(
                "{\"ok\":true,\"llm\":{\"key_configured\":false,\"base_url\":\"internal\",\"db\":{}}}", MediaType.APPLICATION_JSON));
        stub.expect(requestTo("http://agent.test/health")).andRespond(withSuccess("{\"ok\":true}", MediaType.APPLICATION_JSON));
        stub.expect(requestTo("http://agent.test/health")).andRespond(withServerError());
        assertEquals(Map.of("ok", true, "configured", false), service.capabilities());
        assertEquals(Map.of("ok", true), service.capabilities());
        assertEquals(Map.of("ok", false), service.capabilities());
        stub.verify();
    }
}
