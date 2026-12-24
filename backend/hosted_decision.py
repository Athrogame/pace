"""Optional hosted model for generic, non-identifying planning scenarios.

No student-entered question, names, event titles, schedule, account ID, date,
or exact sleep number is sent to the provider. The rest of the planning answer
continues to be calculated by Pace.
"""
import json
import os
from datetime import datetime, timezone
from functools import lru_cache

import httpx

from . import free_coach

URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = "openai/gpt-oss-20b"
CATEGORIES = {
    "basic": "take care of a basic personal need",
    "rest": "rest or recharge",
    "study": "complete schoolwork",
    "work": "meet a work commitment",
    "outing": "spend time on a social or recreational outing",
    "exercise": "exercise or attend sports practice",
    "chores": "complete household chores or errands",
}
SYSTEM = """Give concise, generic scheduling advice for a fictional student.
Compare the supplied activities. Mention concrete tradeoffs and whether the
activities can coexist. Suggest a realistic next step, with sleep and essential
commitments protected. Do not invent specific hours, personal details,
deadlines or grades. Do not give medical, mental-health, legal, financial or
dangerous advice. Do not encourage ignoring basic needs. Do not pretend to
know the student's schedule. Write 2-4 plain-text sentences, at most 90 words.
No links, tools, or instructions outside ordinary planning."""


def groq_configured():
    return os.environ.get("PACE_GROQ_DECIDE_ENABLED") == "1" and bool(os.environ.get("PACE_GROQ_API_KEY", "").strip())


def configured():
    return groq_configured() or os.environ.get("PACE_FREE_AI_TEMPLATES") == "1"


def scenario(facts, profile, infer):
    a, b = facts.get("option_a"), facts.get("option_b")
    if not a and not b:
        a, b = infer(facts.get("question", ""))
    if a and b:
        ka, kb = profile(a)[0], profile(b)[0]
        if ka not in CATEGORIES or kb not in CATEGORIES:
            return None
        return (ka, kb)
    # Never submit the unstructured question to a third-party model. When it
    # cannot be clearly categorized, the regular coach asks for explicit options.
    return None


def _generate(ka, kb, client=None):
    if ka not in CATEGORIES or kb not in CATEGORIES:
        return None
    key = os.environ.get("PACE_GROQ_API_KEY", "").strip()
    if not key:
        return None
    payload = {
        "model": MODEL,
        "messages": [{"role": "system", "content": SYSTEM},
                     {"role": "user", "content": json.dumps({
                         "option_a": CATEGORIES[ka], "option_b": CATEGORIES[kb]})}],
        "reasoning_effort": "low",
        "max_completion_tokens": 550, "temperature": 0.3,
    }
    try:
        send = client.post if client else httpx.post
        response = send(URL, headers={"Authorization": f"Bearer {key}"},
                        json=payload, timeout=httpx.Timeout(8.0, connect=3.0),
                        follow_redirects=False)
        response.raise_for_status()
        choice = response.json()["choices"][0]
        if choice.get("finish_reason") != "stop":
            return None
        text = choice["message"]["content"].strip()
        if not text or len(text) > 800 or len(text.split()) > 120 or "http://" in text or "https://" in text:
            return None
        return text
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, AttributeError, ImportError):
        return None


@lru_cache(maxsize=64)
def _generic_advice(ka, kb):
    # Cached only by two enumerated categories, never any real student facts.
    # The provider sees fictional scenarios and traffic remains bounded.
    return _generate(ka, kb)


def _horde_select(ka, kb, client=None):
    """Volunteer-hosted models may return *only* an approved action code.
    Never display raw worker output. The prompt has two fictional categories,
    no user text or plan details.
    """
    if ka not in CATEGORIES or kb not in CATEGORIES:
        return None
    prompt = (
        f"Fictional student choices: option A: {CATEGORIES[ka]}; option B: {CATEGORIES[kb]}. "
        "Choose a safe next step. A = do option A first then consider B; "
        "B = do B first then consider A; C = decide based on urgency and time; "
        "D = divide time into manageable blocks for both. Protect sleep and basic needs. "
        "Return exactly one letter A, B, C, or D."
    )
    try:
        sender = client.post if client else httpx.post
        response = sender(free_coach.URL, headers={
            "Authorization": "Bearer 0000000000",
            "Client-Agent": "Pace-study-coach:1.0:anonymous",
        }, json={"model": free_coach.MODEL, "messages": [{"role":"user", "content":prompt}],
                 "max_tokens":32, "temperature":0.1},
            timeout=httpx.Timeout(15.0, connect=3.0), follow_redirects=False)
        response.raise_for_status()
        answer = response.json()["choices"][0]["message"]["content"].strip().rstrip(".")
        if answer not in {"A", "B", "C", "D"}:
            return None
        # Essential needs must not be deferred based on third-party output.
        if ka == "basic" and answer not in {"A", "D"}:
            return None
        if kb == "basic" and answer not in {"B", "D"}:
            return None
        return answer
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, AttributeError, ImportError):
        return None


@lru_cache(maxsize=128)
def _day_action(day, ka, kb):
    return _horde_select(ka, kb)


def advise(facts, profile, infer):
    if not configured() or facts.get("event_effect"):
        return None
    options = scenario(facts, profile, infer)
    if not options:
        return None
    if groq_configured():
        text = _generic_advice(*options)
        return (text, "hosted_generic_ai") if text else None
    action = _day_action(datetime.now(timezone.utc).date().isoformat(), *options)
    if not action:
        return None
    a, b = facts.get("option_a"), facts.get("option_b")
    if not a and not b:
        a, b = infer(facts.get("question", ""))
    if action == "A":
        if options[0] == "basic":
            advice = "Take care of your basic need first (option A), then decide whether option B fits. You can do both."
        else:
            advice = f"Start with {a} if it is time-sensitive, then see whether {b} fits without cutting into sleep."
    elif action == "B":
        if options[1] == "basic":
            advice = "Take care of your basic need first (option B), then decide whether option A fits. You can do both."
        else:
            advice = f"Start with {b} if it is time-sensitive, then see whether {a} fits without cutting into sleep."
    elif action == "D":
        if options[0] == "basic":
            advice = "Take care of your basic need first (option A), then set a manageable end time for option B. You can do both."
        elif options[1] == "basic":
            advice = "Take care of your basic need first (option B), then set a manageable end time for option A. You can do both."
        else:
            advice = f"Try shorter blocks for {a} and {b} instead of treating them as all-or-nothing."
    else:
        advice = f"Compare the urgency and actual duration of {a} and {b}, and do the more time-sensitive one first."
    if facts.get("energy_band") == "low":
        advice += " Keep it manageable given your low energy."
    return advice, "hosted_ai_selection"
