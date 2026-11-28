import json
import re

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

URGENT_TERMS = ("fire", "gas leak", "live wire", "exposed wire", "sinkhole", "flooding", "sewage")
HIGH_TERMS = ("blocked road", "fallen tree", "no water", "burst pipe", "dangerous", "injury")
CATEGORY_TAGS = {
    "ROADS": ("roadway", "pavement"),
    "LIGHTING": ("streetlight", "visibility"),
    "WATER": ("water", "drainage"),
    "WASTE": ("sanitation", "cleanup"),
    "PARKS": ("public-space", "grounds"),
    "OTHER": ("community", "needs-review"),
}


def _payload(request):
    if len(request.body) > 64_000:
        raise ValueError("Request body is too large")
    return json.loads(request.body or b"{}")


@require_GET
def health(_request):
    return JsonResponse({"status": "ok", "service": "civic-triage"})


@csrf_exempt
@require_POST
def classify(request):
    try:
        payload = _payload(request)
    except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
        return JsonResponse({"error": str(exc) or "Invalid JSON"}, status=400)

    title = str(payload.get("title", "")).strip()
    description = str(payload.get("description", "")).strip()
    category = str(payload.get("category", "OTHER")).upper()
    if not title or not description:
        return JsonResponse({"error": "title and description are required"}, status=400)

    text = re.sub(r"\s+", " ", f"{title} {description}".lower())
    if any(term in text for term in URGENT_TERMS):
        priority = "URGENT"
    elif any(term in text for term in HIGH_TERMS):
        priority = "HIGH"
    elif any(term in text for term in ("cosmetic", "minor", "small")):
        priority = "LOW"
    else:
        priority = "MEDIUM"

    tags = list(CATEGORY_TAGS.get(category, CATEGORY_TAGS["OTHER"]))
    if priority in ("HIGH", "URGENT"):
        tags.insert(0, "safety-review")
    return JsonResponse({
        "priority": priority,
        "tags": tags,
        "summary": f"{category.title()} report near {str(payload.get('location', 'unspecified location')).strip()}",
    })


@csrf_exempt
@require_POST
def analytics_summary(request):
    try:
        payload = _payload(request)
    except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
        return JsonResponse({"error": str(exc) or "Invalid JSON"}, status=400)

    incidents = payload.get("incidents")
    if not isinstance(incidents, list):
        return JsonResponse({"error": "incidents must be an array"}, status=400)

    by_priority = {}
    by_category = {}
    status_counts = {"REPORTED": 0, "ACKNOWLEDGED": 0, "IN_PROGRESS": 0, "RESOLVED": 0}
    for incident in incidents:
        if not isinstance(incident, dict):
            continue
        priority = str(incident.get("priority", "MEDIUM")).upper()
        category = str(incident.get("category", "OTHER")).upper()
        status = str(incident.get("status", "REPORTED")).upper()
        by_priority[priority] = by_priority.get(priority, 0) + 1
        by_category[category] = by_category.get(category, 0) + 1
        if status in status_counts:
            status_counts[status] += 1

    return JsonResponse({
        "total": len(incidents),
        "open": status_counts["REPORTED"] + status_counts["ACKNOWLEDGED"],
        "inProgress": status_counts["IN_PROGRESS"],
        "resolved": status_counts["RESOLVED"],
        "byPriority": by_priority,
        "byCategory": by_category,
    })
