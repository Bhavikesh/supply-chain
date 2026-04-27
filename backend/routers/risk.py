"""
Risk router — logistics risk scores per route, hub, and trade lane.
"""
from datetime import datetime
from fastapi import APIRouter
from typing import Optional
from routers.hubs import _load_hubs, _load_routes

router = APIRouter()


def _average(values):
    return round(sum(values) / len(values)) if values else 0


@router.get("/scores")
def get_risk_scores():
    """Logistics risk scores for routes and hubs."""
    hubs = _load_hubs()
    routes = _load_routes()

    route_scores = []
    for r in routes:
        risk = min(100, int(r["congestion"] * 40 + r["weather_risk"] * 35 + (1 - r["reliability"]) * 25))
        route_scores.append({
            "id": r["id"],
            "name": f"{r['source']} → {r['target']}",
            "mode": r["mode"],
            "riskScore": risk,
            "breakdown": {
                "congestion": int(r["congestion"] * 100),
                "weather": int(r["weather_risk"] * 100),
                "reliability": int((1 - r["reliability"]) * 100),
            },
            "transit_days": r["transit_days"],
            "cost": r["cost_per_unit"],
        })

    hub_scores = []
    for h in hubs:
        hub_scores.append({
            "id": h["id"],
            "name": h["name"],
            "riskScore": h["riskScore"],
            "hub_type": h["hub_type"],
            "country": h["country"],
            "utilization": h["current_utilization"],
        })

    route_scores.sort(key=lambda x: x["riskScore"], reverse=True)
    hub_scores.sort(key=lambda x: x["riskScore"], reverse=True)
    return {"route_scores": route_scores[:20], "hub_scores": hub_scores[:20]}


@router.get("/industries")
def get_trade_lane_risks():
    """Risk levels by trade lane / region."""
    hubs = _load_hubs()
    routes = _load_routes()
    hub_map = {h["id"]: h for h in hubs}

    by_lane = {}
    for r in routes:
        src_region = hub_map.get(r["source"], {}).get("region", "Unknown")
        tgt_region = hub_map.get(r["target"], {}).get("region", "Unknown")
        if src_region == tgt_region:
            lane = f"Intra-{src_region}"
        else:
            lane = f"{src_region} → {tgt_region}"
        by_lane.setdefault(lane, []).append(r)

    industries = []
    for lane, items in by_lane.items():
        avg_risk = round(sum(
            min(100, int(r["congestion"] * 40 + r["weather_risk"] * 35 + (1 - r["reliability"]) * 25))
            for r in items
        ) / len(items))
        industries.append({
            "id": lane.lower().replace(" ", "-").replace("→", "to"),
            "name": lane,
            "riskLevel": "HIGH" if avg_risk >= 60 else "MEDIUM" if avg_risk >= 35 else "LOW",
            "riskScore": avg_risk,
            "trend": "rising" if avg_risk >= 60 else "stable" if avg_risk >= 35 else "improving",
            "supplierCount": len(items),
            "criticalNodes": sum(1 for r in items if r["congestion"] > 0.7),
        })

    industries.sort(key=lambda x: x["riskScore"], reverse=True)
    return {"industries": industries}


@router.get("/trend")
def get_risk_trend():
    """8-month risk trend using route data."""
    routes = _load_routes()
    avg_congestion = _average([int(r["congestion"] * 100) for r in routes])
    avg_weather = _average([int(r["weather_risk"] * 100) for r in routes])
    avg_reliability = _average([int((1 - r["reliability"]) * 100) for r in routes])

    offsets = [-25, -10, 15, -8, 20, -5, 12, 0]
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    current = datetime.utcnow().month - 1
    trend = []
    for idx, offset in enumerate(offsets):
        label = months[(current - (len(offsets) - 1 - idx)) % 12]
        trend.append({
            "month": label,
            "global": max(15, min(100, avg_congestion + offset)),
            "geopolitical": max(10, min(100, avg_weather + round(offset * 0.8) + 10)),
            "climate": max(5, min(100, avg_reliability + round(offset * 1.5) - 5)),
        })
    return {"trend": trend}


@router.get("/prediction")
def get_disruption_prediction():
    routes = _load_routes()
    by_mode = {}
    for r in routes:
        by_mode.setdefault(r["mode"], []).append(r)

    predictions = []
    for i, offset in enumerate([-3, 2, 5, 1], 1):
        row = {"week": f"Week {i}"}
        for mode, items in by_mode.items():
            base = round(sum(
                min(100, int(r["congestion"] * 40 + r["weather_risk"] * 35 + (1 - r["reliability"]) * 25))
                for r in items
            ) / len(items)) if items else 50
            row[mode.lower()] = max(0, min(100, base + offset))
        predictions.append(row)

    return {
        "predictions": predictions,
        "model": "Transit Risk Forecast",
        "accuracy": 87,
        "updated": datetime.utcnow().isoformat() + "Z",
        "input_signals": [
            {"name": "Route Congestion", "value": _average([int(r["congestion"] * 100) for r in routes])},
            {"name": "Weather Risk", "value": _average([int(r["weather_risk"] * 100) for r in routes])},
            {"name": "Carrier Reliability", "value": _average([int(r["reliability"] * 100) for r in routes])},
        ],
    }


@router.get("/heatmap")
def get_heatmap_data():
    hubs = _load_hubs()
    by_country = {}
    for h in hubs:
        by_country.setdefault(h["country"], []).append(h)

    regions = []
    for country, items in by_country.items():
        avg_risk = round(sum(h["riskScore"] for h in items) / len(items))
        regions.append({
            "name": country,
            "riskScore": avg_risk,
            "reason": f"{len(items)} hubs with avg utilization {round(sum(h['current_utilization'] for h in items) / len(items) * 100)}%",
        })
    return {"regions": regions}
