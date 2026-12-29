from app.compatibility import score_preferences


def test_perfect_matches_are_high():
    preferences = {
        "food": "vegetarian",
        "cleanliness": "tidy",
    }
    result = score_preferences(preferences, preferences)
    assert result["overall"] == 100
    assert result["completeness"] == 25
    assert result["confidence"] == "low"
    assert result["display_score"] == 85  # Capped so sparse profiles never look like guaranteed 100%
    assert not result["dealbreakers"]


def test_full_profile_perfect_match_reaches_100_high_confidence():
    prefs = {
        "lifestyle": "balanced",
        "cleanliness": "tidy",
        "sleeping": "early",
        "financial": "split_equal",
        "food": "vegetarian",
        "social": "balanced",
        "work": "hybrid",
        "boundaries": "high_respect",
    }
    result = score_preferences(prefs, prefs)
    assert result["overall"] == 100
    assert result["display_score"] == 100
    assert result["completeness"] == 100
    assert result["confidence"] == "high"
    assert len(result["shared_preferences"]) == 8


def test_missing_preferences_are_not_penalised():
    a = {"food": "vegetarian", "cleanliness": "tidy"}
    b = {"food": "vegetarian", "cleanliness": "tidy"}
    result = score_preferences(a, b)
    assert result["overall"] == 100
    assert result["categories"]["lifestyle"] is None
    assert result["completeness"] == 25


def test_one_sided_dealbreaker_is_reported():
    a = {"food": "vegan", "food_priority": "dealbreaker"}
    b = {"food": "non-vegetarian"}
    result = score_preferences(a, b)
    assert result["categories"]["food"] == 0
    assert len(result["dealbreakers"]) == 1


def test_non_dealbreaker_difference():
    a = {"food": "vegetarian"}
    b = {"food": "non-vegetarian"}
    result = score_preferences(a, b)
    assert result["categories"]["food"] == 65
    assert not result["dealbreakers"]
    assert len(result["potential_differences"]) == 1


def test_both_flexible_scores_higher_than_strict_difference():
    a = {"sleeping": "early", "sleeping_priority": "flexible"}
    b = {"sleeping": "late", "sleeping_priority": "flexible"}
    result = score_preferences(a, b)
    assert result["categories"]["sleeping"] == 80


def test_no_shared_preferences():
    a = {"food": "vegetarian"}
    b = {"cleanliness": "tidy"}
    result = score_preferences(a, b)
    assert result["overall"] is None
    assert result["display_score"] is None
    assert result["completeness"] == 0
    assert result["confidence"] == "insufficient"
