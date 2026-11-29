import io
import json

from app import foodsource, nutrition as n

DIARY_FOOD = {"id": "moong-dal-chilla", "name": "Moong Dal Chilla", "aliases": ["moong chilla", "chilla"],
              "servings": {"piece": 80}, "per100": {"kcal": 150, "protein": 8.8, "carbs": 18.8, "fat": 3.8}, "sweet": False, "custom": False}


def test_convert_makes_values_per_serving():
    f = foodsource.convert(DIARY_FOOD)
    assert f["unit"] == "piece" and f["kcal"] == 120 and f["protein"] == 7.0
    assert "moong dal chilla" in f["aliases"] and "chilla" in f["aliases"]


def test_convert_skips_broken_rows():
    assert foodsource.convert({"id": "x", "name": "x"}) is None


def test_coach_finds_a_food_from_the_diary_list(monkeypatch):
    foodsource.set_foods(None)
    monkeypatch.setenv("DIARY_API_URL", "http://diary.test")
    rows = [DIARY_FOOD, {**DIARY_FOOD, "id": "custom-jowar", "name": "Jowar thalipeeth", "aliases": ["thalipeeth"], "custom": True}]
    monkeypatch.setattr(foodsource.urllib.request, "urlopen", lambda url, timeout: io.BytesIO(json.dumps(rows).encode()))
    hits = n.find_foods("2 thalipeeth khaya")
    assert hits and hits[0]["food"]["id"] == "custom-jowar" and hits[0]["qty"] == 2


def test_new_food_appears_after_the_refresh_interval(monkeypatch):
    foodsource.set_foods(None)
    monkeypatch.setenv("DIARY_API_URL", "http://diary.test")
    served = [[DIARY_FOOD]]
    monkeypatch.setattr(foodsource.urllib.request, "urlopen", lambda url, timeout: io.BytesIO(json.dumps(served[0]).encode()))
    assert not n.find_foods("thalipeeth")
    served[0] = [DIARY_FOOD, {**DIARY_FOOD, "id": "custom-jowar", "name": "Jowar thalipeeth", "aliases": ["thalipeeth"]}]
    assert not n.find_foods("thalipeeth")  # still the cached list
    foodsource._cache["at"] -= foodsource.TTL_S + 1
    assert n.find_foods("thalipeeth")


def test_diary_down_keeps_the_last_list(monkeypatch):
    foodsource.set_foods(None)
    monkeypatch.setenv("DIARY_API_URL", "http://diary.test")
    monkeypatch.setattr(foodsource.urllib.request, "urlopen", lambda url, timeout: io.BytesIO(json.dumps([DIARY_FOOD]).encode()))
    assert n.find_foods("chilla")
    def boom(url, timeout): raise OSError("down")
    monkeypatch.setattr(foodsource.urllib.request, "urlopen", boom)
    foodsource._cache["at"] -= foodsource.TTL_S + 1
    assert n.find_foods("chilla")


def test_no_diary_url_means_no_foods(monkeypatch):
    foodsource.set_foods(None)
    monkeypatch.delenv("DIARY_API_URL", raising=False)
    assert n.find_foods("roti") == []
