import pytest

from app import numparse, onboarding


@pytest.fixture(autouse=True)
def no_api_key(monkeypatch):
    for key in ("AI_API_KEY", "AI_BASE_URL", "AI_MODEL"):
        monkeypatch.delenv(key, raising=False)


# ------------------------------------------------------------ number parsing

@pytest.mark.parametrize("text,expected", [
    ("30", 30), ("main 30 saal ka hoon", 30), ("tees saal", 30), ("मेरी उम्र ३५ साल है", 35),
    ("thirty five", 35), ("I am 42 years old", 42), ("उम्र पचास", 50),
])
def test_parse_age(text, expected):
    assert numparse.parse_age(text) == expected


@pytest.mark.parametrize("text", ["", "pata nahi", "5", "150 saal"])
def test_parse_age_rejects(text):
    assert numparse.parse_age(text) is None


@pytest.mark.parametrize("text,expected", [
    ("175", 175), ("175 cm", 175), ("172 centimetre", 172), ("5 foot 9 inch", 175), ("5 feet 9", 175),
    ("5'9", 175), ("5'9\"", 175), ("paanch foot nau inch", 175), ("पांच फुट नौ इंच", 175), ("5 फुट 6 इंच", 168),
    ("5.9", 175), ("5 9", 175), ("6 feet", 183), ("1.75 meter", 175), ("5.5 feet", 168), ("five foot ten", 178),
    ("saade paanch foot", 168), ("साढ़े पांच फुट", 168), ("paune chhe foot", 175),
])
def test_parse_height(text, expected):
    assert numparse.parse_height(text) == expected


@pytest.mark.parametrize("text", ["", "lamba hoon", "9 foot", "300 cm"])
def test_parse_height_rejects(text):
    assert numparse.parse_height(text) is None


@pytest.mark.parametrize("text,expected", [
    ("85", 85), ("85 kilo", 85), ("mera weight 72.5 kg hai", 72.5), ("वजन ८० किलो", 80), ("assi kilo", 80),
    ("176 pounds", 79.8),
])
def test_parse_weight(text, expected):
    assert numparse.parse_weight(text) == expected


def test_yes_no():
    assert numparse.is_yes("haan sahi hai") and numparse.is_yes("हाँ") and numparse.is_yes("yes")
    assert not numparse.is_yes("nahi galat hai") and numparse.is_no("nahi galat hai")
    assert numparse.is_no("theek nahi hai") and not numparse.is_yes("theek nahi hai")


def test_mentioned_field():
    assert numparse.mentioned_field("weight galat hai") == "weight_kg"
    assert numparse.mentioned_field("target weight 70 karo") == "goal_weight_kg"
    assert numparse.mentioned_field("height galat") == "height_cm"
    assert numparse.mentioned_field("umar galat hai") == "age"


# ------------------------------------------------------------ the flow

def run(answers, lang="hi"):
    r = onboarding.step("start", "", {}, lang)
    steps = [r]
    for a in answers:
        r = onboarding.step(r["step"], a, r["profile"], lang)
        steps.append(r)
    return steps


def test_happy_path():
    s = run(["30 saal", "5 foot 9 inch", "85 kilo", "75 kilo", "haan"])
    assert s[0]["step"] == "age" and "4 sawaal" in s[0]["text"]
    assert s[1]["step"] == "height_cm" and "30 saal" in s[1]["text"]
    assert s[2]["step"] == "weight_kg" and "175" in s[2]["text"]
    assert s[3]["step"] == "goal_weight_kg"
    assert s[4]["step"] == "confirm" and "Sahi hai" in s[4]["text"]
    done = s[5]
    assert done["done"] and done["step"] == "done"
    assert done["profile"] == {"age": 30, "height_cm": 175, "weight_kg": 85, "goal_weight_kg": 75}
    assert str(done["targets"]["target_kcal"]) in done["text"]
    assert "protein" in done["text"]


def test_unclear_answer_repeats_question():
    s = run(["pata nahi"])
    assert s[1]["step"] == "age" and "samajh nahi" in s[1]["text"]


def test_confirm_no_then_fix_field():
    s = run(["30", "175", "85", "75", "nahi"])
    assert s[-1]["step"] == "fix"
    r = onboarding.step("fix", "weight galat hai", s[-1]["profile"])
    assert r["step"] == "weight_kg" and "weight_kg" not in r["profile"]
    r = onboarding.step(r["step"], "82", r["profile"])
    assert r["step"] == "confirm" and "82" in r["text"]


def test_confirm_direct_correction():
    s = run(["30", "175", "85", "75"])
    r = onboarding.step("confirm", "nahi, target 70 kilo hai", s[-1]["profile"])
    assert r["step"] == "confirm" and r["profile"]["goal_weight_kg"] == 70


def test_confirm_yes_with_field_word_still_confirms():
    s = run(["30", "175", "85", "75"])
    r = onboarding.step("confirm", "haan 30 saal sahi hai", s[-1]["profile"])
    assert r["done"]


def test_unhealthy_target_is_explained():
    s = run(["25", "170", "60", "40", "haan"])
    assert s[-1]["done"] and "healthy" in s[-1]["text"]


def test_english_flow():
    s = run(["I am 28", "180 cm", "90 kg", "80", "yes"], lang="en")
    assert s[1]["text"].startswith("Got it") and s[-1]["done"] and "daily target" in s[-1]["text"]


def test_off_topic_answer_repeats_question():
    r = onboarding.step("age", "python code likh do", {})
    assert r["step"] == "age" and r.get("guardrail") == "off_topic" and "umar" in r["text"].lower()


def test_emergency_during_onboarding():
    r = onboarding.step("weight_kg", "seene mein dard ho raha hai", {"age": 40})
    assert "112" in r["text"] and r["step"] == "weight_kg"
