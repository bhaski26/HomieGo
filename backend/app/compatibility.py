WEIGHTS = {
    "lifestyle": 20,
    "cleanliness": 15,
    "sleeping": 15,
    "financial": 15,
    "food": 10,
    "social": 10,
    "work": 10,
    "boundaries": 5,
}

CATEGORY_LABELS = {
    "lifestyle": "Lifestyle",
    "cleanliness": "Cleanliness",
    "sleeping": "Sleeping schedule",
    "financial": "Financial & expenses",
    "food": "Food preferences",
    "social": "Social & guests",
    "work": "Work-from-home habits",
    "boundaries": "Personal boundaries",
}

# Soft/adjacent value pairings that deserve partial higher compatibility
ADJACENT_PAIRS = {
    ("early", "flexible"),
    ("late", "flexible"),
    ("very_tidy", "tidy"),
    ("tidy", "relaxed"),
    ("vegetarian", "vegan"),
    ("vegetarian", "eggetarian"),
    ("eggetarian", "non-vegetarian"),
    ("hybrid", "remote"),
    ("hybrid", "office"),
    ("quiet", "balanced"),
    ("social", "balanced"),
    ("occasional", "rarely"),
    ("occasional", "frequent"),
}


def _norm(val) -> str | None:
    if val is None:
        return None
    text = str(val).strip().lower().replace(" ", "_")
    return text or None


def _is_adjacent(a: str, b: str) -> bool:
    return (a, b) in ADJACENT_PAIRS or (b, a) in ADJACENT_PAIRS


def score_preferences(a: dict | None, b: dict | None) -> dict:
    """
    Deterministic, explainable weighted roommate compatibility scoring.
    - Missing preferences are not penalized and not treated as perfect matches.
    - Dealbreakers on either side yield 0 for that category and are flagged explicitly.
    - Flexible priority softens non-matching differences.
    - Confidence reflects coverage so sparse profiles never masquerade as guaranteed 100% matches.
    """
    a = a or {}
    b = b or {}

    categories: dict[str, int | None] = {}
    conflicts: list[str] = []
    shared_preferences: list[str] = []
    potential_differences: list[str] = []

    available_weight = 0
    weighted_score = 0
    comparable_categories = 0

    for key, weight in WEIGHTS.items():
        raw_a = a.get(key)
        raw_b = b.get(key)
        value_a = _norm(raw_a)
        value_b = _norm(raw_b)

        if value_a is None or value_b is None:
            categories[key] = None
            continue

        comparable_categories += 1
        available_weight += weight
        label = CATEGORY_LABELS[key]

        prio_a = _norm(a.get(f"{key}_priority")) or "preferred"
        prio_b = _norm(b.get(f"{key}_priority")) or "preferred"

        if value_a == value_b:
            score = 100
            shared_preferences.append(f"Both prefer {raw_a} ({label.lower()}).")
        else:
            a_strict = prio_a == "dealbreaker"
            b_strict = prio_b == "dealbreaker"

            if a_strict or b_strict:
                score = 0
                conflicts.append(f"{key.title()} is a dealbreaker conflict.")
            elif prio_a == "flexible" and prio_b == "flexible":
                score = 80
                potential_differences.append(
                    f"{label}: {raw_a} vs {raw_b} (both marked flexible)."
                )
            elif _is_adjacent(value_a, value_b) or prio_a == "flexible" or prio_b == "flexible":
                score = 72 if _is_adjacent(value_a, value_b) else 65
                potential_differences.append(
                    f"{label}: {raw_a} vs {raw_b} — worth aligning on early."
                )
            else:
                score = 65
                potential_differences.append(
                    f"{label}: {raw_a} vs {raw_b} — discuss expectations."
                )

        categories[key] = score
        weighted_score += score * weight

    if available_weight > 0:
        overall = round(weighted_score / available_weight)
    else:
        overall = None

    completeness = round(comparable_categories / len(WEIGHTS) * 100)

    if completeness == 0:
        confidence = "insufficient"
    elif completeness < 50:
        confidence = "low"
    elif completeness < 75:
        confidence = "medium"
    else:
        confidence = "high"

    # Never report a misleading 100% display score when fewer than half the categories are comparable
    if overall is None:
        display_score = None
    elif completeness < 50 and overall > 85:
        display_score = min(overall, 85)
    else:
        display_score = overall

    positives = [
        key for key, value in categories.items() if value is not None and value >= 90
    ]

    if overall is None:
        explanation = "Not enough shared preferences filled in yet to calculate compatibility."
    elif positives:
        explanation = "Strong alignment in " + ", ".join(positives[:3]) + "."
    else:
        explanation = "Some preferences need a conversation."

    if conflicts:
        explanation += " " + " ".join(conflicts)
    elif completeness < 50 and overall is not None:
        explanation += " Limited data available — complete more preferences for higher confidence."

    return {
        "overall": overall,
        "display_score": display_score,
        "completeness": completeness,
        "confidence": confidence,
        "comparable_categories": comparable_categories,
        "total_categories": len(WEIGHTS),
        "categories": categories,
        "shared_preferences": shared_preferences,
        "potential_differences": potential_differences,
        "dealbreakers": conflicts,
        "explanation": explanation,
    }


def calculate_profile_completeness(profile) -> dict:
    """Compute profile completeness percentage and missing sections."""
    checks = [
        ("first_name", bool(profile.first_name), "First name"),
        ("age", profile.age is not None, "Age"),
        ("occupation", bool(profile.occupation), "Occupation"),
        ("city", bool(profile.city), "City"),
        ("neighbourhood", bool(profile.neighbourhood), "Preferred neighbourhood"),
        ("budget", profile.budget is not None, "Monthly budget"),
        ("bio", bool(profile.bio and len(profile.bio.strip()) >= 15), "Short biography"),
        ("looking_for", bool(profile.looking_for), "Accommodation goal"),
    ]
    prefs = profile.preferences or {}
    for key in WEIGHTS:
        checks.append((f"pref_{key}", bool(prefs.get(key)), CATEGORY_LABELS[key]))

    completed = sum(1 for _, ok, _ in checks if ok)
    missing = [label for _, ok, label in checks if not ok]
    percentage = round(completed / len(checks) * 100)
    return {
        "percentage": percentage,
        "completed_fields": completed,
        "total_fields": len(checks),
        "missing_fields": missing,
    }
