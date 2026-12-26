from types import SimpleNamespace

import pytest
from langchain_core.messages import AIMessage

from app.services import agent_service as service


@pytest.mark.parametrize('mode', ['failed', 'empty', 'matched', 'disabled'])
def test_execution_is_per_request_and_does_not_echo_context(monkeypatch, mode):
    class Model:
        def bind_tools(self, tools):
            return self

        def invoke(self, messages):
            if messages[-1].type == 'tool':
                return AIMessage(content='结果是 5')
            return AIMessage(content='', tool_calls=[{'id': 'a', 'name': 'calculate', 'args': {'expression': '2+3'}}])

    def retrieve(message):
        assert mode != 'disabled'
        if mode == 'failed':
            raise RuntimeError('offline')
        return ('internal reference', [1]) if mode == 'matched' else ('', [])

    monkeypatch.setattr(service, 'get_settings', lambda: SimpleNamespace(rag_enabled=mode != 'disabled', model_name='stub', history_limit=5))
    monkeypatch.setattr(service, 'knowledge_message', retrieve)
    monkeypatch.setattr(service, '_make_graph', lambda *a, **kw: service.build_agent_graph(Model()))
    result = service.chat('请计算 2+3')
    assert result.execution.retrieval == mode
    assert result.execution.model_calls == 2
    assert result.rag_hits == int(mode == 'matched')
    assert not result.execution.document_ready
    assert 'internal reference' not in result.execution.model_dump_json()
    assert result.tool_calls[0].name == 'calculate'
