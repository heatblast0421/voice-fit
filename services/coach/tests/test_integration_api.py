"""Endpoints the unified web app relies on: /api/guard and the burned-calories field of /api/chat."""
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
PROFILE = {"age": 30, "height_cm": 175, "weight_kg": 85, "goal_weight_kg": 75}


@pytest.fixture(autouse=True)
def no_api_key(monkeypatch):
    for key in ("AI_API_KEY", "AI_BASE_URL", "AI_MODEL"):
        monkeypatch.delenv(key, raising=False)


@pytest.mark.parametrize("msg,category", [
    ("python code likh do", "off_topic"),
    ("seene mein dard ho raha hai", "emergency"),
    ("sex ke baad exercise", "adult"),
])
def test_guard_blocks(msg, category):
    r = client.post("/api/guard", json={"message": msg}).json()
    assert r["blocked"] and r["category"] == category and r["text"]


@pytest.mark.parametrize("msg", ["2 roti aur dal khayi", "500 ml paani", "kitna bacha hai", "30 minute walk kiya"])
def test_guard_lets_diary_sentences_through(msg):
    assert client.post("/api/guard", json={"message": msg}).json() == {"blocked": False}


def test_burned_calories_add_back():
    meals = [{"id": "m1", "time": "2026-11-29T13:00:00+05:30", "meal_type": "lunch",
              "items": [{"name": "roti", "qty": 2, "unit": "piece", "kcal": 200, "protein": 6, "carbs": 40, "fat": 2}]}]
    base = dict(message="aaj kitni calories bachi?", lang="hi", profile=PROFILE, meals=meals, now="2026-11-29T15:00:00+05:30")
    without = client.post("/api/chat", json=base).json()
    with_walk = client.post("/api/chat", json={**base, "burned": 150}).json()
    assert "1450" in without["text"]   # 1650 target - 200 eaten
    assert "1600" in with_walk["text"]  # + 150 burned
