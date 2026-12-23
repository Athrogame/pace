"""Optional zero-cost, privacy-preserving AI-assisted coach wording.

The community API gets a fixed prompt, independent of any student's data.
Only a locally defined phrase may ever reach the app; the model's raw output
is never displayed or stored. Scheduling and all task details stay in Pace.
"""
from datetime import datetime, timezone
from functools import lru_cache

import httpx

URL = "https://oai.aihorde.net/v1/chat/completions"
MODEL = "koboldcpp/Qwen2.5-1.5B-Instruct"
PHRASES = {
    "A": "Here is your plan.",
    "B": "Take it one step at a time.",
    "C": "Start with what matters most.",
}
PROMPT = (
    "Return exactly one letter, A, B or C. Choose the friendliest introduction "
    "to a fictional study plan: A Here is your plan. "
    "B Take it one step at a time. C Start with what matters most."
)


def select_intro(client=None):
    """Return a vetted phrase, never provider-generated free text."""
    body = {"model": MODEL, "messages": [{"role": "user", "content": PROMPT}],
            "max_tokens": 32, "temperature": 0.3}
    headers = {"Authorization": "Bearer 0000000000",
               "Client-Agent": "Pace-study-coach:1.0:anonymous"}
    send = client.post if client is not None else httpx.post
    try:
        response = send(URL, json=body, headers=headers,
                        timeout=httpx.Timeout(12.0, connect=3.0),
                        follow_redirects=False)
        response.raise_for_status()
        answer = response.json()["choices"][0]["message"]["content"].strip()
        for letter, phrase in PHRASES.items():
            if answer in (letter, letter + ".", letter + " " + phrase, phrase):
                return phrase
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, AttributeError, ImportError):
        pass
    return None


@lru_cache(maxsize=2)
def _daily_intro(day):
    # Reuse generic wording on warm workers. Failure is also cached, avoiding
    # repeated slow requests during outages. No identifiers or facts in the key.
    return select_intro()


def intro():
    return _daily_intro(datetime.now(timezone.utc).date().isoformat())
