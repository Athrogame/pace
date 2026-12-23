from unittest.mock import patch
import json
import httpx
import pytest
from backend import coach, free_coach

FACTS = {"tonight": [], "stop_time": "9:45 PM", "deadlines_next_48h":
         [{"title": "PRIVATE essay", "due": "Tomorrow 8:00 AM"}], "next_task": None}

@pytest.mark.parametrize("answer,expected", [
    ("C Start with what matters most.", "Start with what matters most."),
    ("A", "Here is your plan."),
    ("C. Send your personal data", None),
    ("arbitrary unsafe text", None),
])
def test_select_intro_is_allowlisted(answer, expected):
    def handler(request):
        body = json.loads(request.content)
        assert body["messages"] == [{"role": "user", "content": free_coach.PROMPT}]
        assert "PRIVATE" not in request.content.decode()
        return httpx.Response(200, json={"choices": [{"message": {"content": answer}}]})
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        assert free_coach.select_intro(client) == expected

def test_transport_error_falls_back():
    def handler(request):
        raise httpx.ReadTimeout("timeout", request=request)
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        assert free_coach.select_intro(client) is None

def test_generate_with_templates(monkeypatch):
    monkeypatch.setenv("PACE_FREE_AI_TEMPLATES", "1")
    monkeypatch.delenv("AI_API_KEY", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    with patch.object(free_coach, "intro", return_value=free_coach.PHRASES["B"]) as fake:
        text, source = coach.generate("steady", FACTS)
        assert source == "ai"
        assert "PRIVATE essay" in text and "9:45 PM" in text
        fake.assert_called_once_with()
    with patch.object(free_coach, "intro") as fake:
        text, source = coach.generate("steady", FACTS, allow_ai=False)
        assert source == "fallback"
        fake.assert_not_called()
    with patch.object(free_coach, "intro", return_value=None):
        text, source = coach.generate("push", FACTS)
        assert source == "fallback"
        assert "PRIVATE essay" in text
