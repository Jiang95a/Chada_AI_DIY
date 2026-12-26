package com.campus.server.service;

import com.campus.server.mapper.InsightMapper;
import com.campus.server.mapper.SubmissionMapper;
import com.campus.server.mapper.ToolRecordMapper;
import com.campus.server.mapper.TraceMapper;
import com.campus.server.security.CurrentUser;
import com.campus.server.support.JsonUtil;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InsightServiceTest {
    @Test
    void onlyDatedEventsInsideUtcPeriodContributeToReview() {
        TraceMapper traces = mock(TraceMapper.class);
        when(traces.listByUserSince(eq("student"), anyLong(), anyInt())).thenAnswer(call -> {
            long start = call.getArgument(1);
            long end = start + Duration.ofDays(30).toMillis();
            String payload = """
                    {"history":[
                      {"at":%d,"tags":["已过期"],"summary":"旧摘要"},
                      {"at":%d,"tags":["开头"]},
                      {"at":%d,"tags":["结尾"],"summary":"新摘要"},
                      {"at":%d,"tags":["未来"]},
                      {"tags":["无日期"]}
                    ]}
                    """.formatted(start - 1, start, end - 1, end);
            return List.of(Map.of("public_slug", "garden", "updated_at_ms", end - 1,
                    "payload", payload, "summary", "整场活动的摘要"));
        });
        InsightService service = new InsightService(traces, mock(SubmissionMapper.class),
                mock(InsightMapper.class), mock(ToolRecordMapper.class), JsonUtil.mapper());
        CurrentUser.set(new CurrentUser("student", "student@example.org"));
        try {
            var facts = service.facts(30);
            assertEquals(2, facts.events().size());
            assertNull(facts.events().get(0).summary());
            assertEquals("新摘要", facts.events().get(1).summary());
            assertEquals(Map.of("开头", 1L, "结尾", 1L), facts.tagCounts());
            assertEquals(List.of("开头", "结尾"), facts.activities().get(0).tags());
        } finally {
            CurrentUser.clear();
        }
    }
}
