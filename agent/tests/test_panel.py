import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.services import panel


@pytest.mark.parametrize('selected,approved,status', [([0, 1], [1], 200), ([0], [1], 502), ([-1], [], 502), ([2], [], 502)])
def test_panel(monkeypatch, selected, approved, status):
    calls = []

    def respond(schema, **kwargs):
        calls.append(kwargs['user'])
        return panel.Proposal(selected=selected) if schema is panel.Proposal else panel.Decision(approved=approved)

    monkeypatch.setattr(panel, 'build_llm', lambda **kw: object())
    monkeypatch.setattr(panel, 'call_structured', respond)
    body = {'priority': 'privacy', 'candidates': [{'category': 'identity', 'affected': 1}, {'category': 'story', 'affected': 2}]}
    with TestClient(app) as client:
        response = client.post('/panel', json=body)
        assert response.status_code == status
        if status == 200:
            assert len(calls) == 2 and 'selected' in calls[1]
            assert response.json()['approved'] == [1]
        body['candidates'][0]['label'] = 'private'
        assert client.post('/panel', json=body).status_code == 422
