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
    @Test void panelOnlyAcceptsAnonymousConstraints() throws Exception {
        var builder = RestClient.builder().baseUrl("http://agent.test");
        var stub = MockRestServiceServer.bindTo(builder).build();
        var service = new AiService(null, builder.build());
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        var input = mapper.readTree("""
                {"priority":"privacy","candidates":[{"category":"identity","affected":2}]}
                """);
        stub.expect(requestTo("http://agent.test/panel")).andRespond(withSuccess(
                "{\"selected\":[0],\"approved\":[0]}", MediaType.APPLICATION_JSON));
        assertEquals(0, service.reviewPanel(input).path("approved").get(0).asInt());
        ((com.fasterxml.jackson.databind.node.ObjectNode) input.at("/candidates/0")).put("label", "private");
        org.junit.jupiter.api.Assertions.assertThrows(com.campus.server.common.BizException.class,
                () -> service.reviewPanel(input));
        stub.verify();
    }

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
