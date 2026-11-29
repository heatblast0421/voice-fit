"""The coach has no food table of its own: it reads the diary's list. Tests use a fixed copy, never the network."""
import json
from pathlib import Path

import pytest

from app import foodsource

FIXTURE = Path(__file__).parent / "fixtures" / "foods.json"
SWEET = {"gulab_jamun", "jalebi", "ladoo", "cold_drink"}


@pytest.fixture(autouse=True)
def fixed_food_list():
    rows = json.loads(FIXTURE.read_text("utf-8"))["foods"]
    foodsource.set_foods([{**r, "sweet": r["id"] in SWEET} for r in rows])
    yield
    foodsource.set_foods(None)
