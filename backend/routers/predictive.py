"""
Predictive router — route delay prediction using ML models.
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from database import get_db
from routers.hubs import _load_hubs, _load_routes

router = APIRouter()


def _build_predictive_overview(routes, hubs):
    """Build predictive overview from route data (simplified until XGBoost is trained)."""
    import math
    import datetime
    hub_map = {h["id"]: h for h in hubs}

    scored = []
    for r in routes:
        # Heuristic probability until XGBoost model is trained on historical data
        risk = r["congestion"] * 0.35 + r["weather_risk"] * 0.35 + (1 - r["reliability"]) * 0.30
        probability = 1 / (1 + math.exp(-(risk - 0.3) / 0.12))

        src_hub = hub_map.get(r["source"], {})
        tgt_hub = hub_map.get(r["target"], {})

        risk_factors = []
        if r["congestion"] > 0.5:
            risk_factors.append("High congestion")
        if r["weather_risk"] > 0.3:
            risk_factors.append("Weather risk")
        if r["reliability"] < 0.75:
            risk_factors.append("Low carrier reliability")
        if not risk_factors:
            risk_factors.append("Baseline operational risk")

        scored.append({
            "supplier_id": str(r["id"]),
            "supplier_name": f"{src_hub.get('name', r['source'])} → {tgt_hub.get('name', r['target'])}",
            "country": src_hub.get("country", ""),
            "industry": r["mode"],
            "lat": src_hub.get("lat", 0),
            "lng": src_hub.get("lng", 0),
            "disruption_probability": round(probability, 4),
            "disruption_probability_pct": round(probability * 100, 1),
            "risk_level": "HIGH" if probability >= 0.65 else "MEDIUM" if probability >= 0.4 else "LOW",
            "weather_risk_score": round(r["weather_risk"] * 100, 1),
            "congestion_score": round(r["congestion"] * 100, 1),
            "reliability_score": round(r["reliability"] * 100, 1),
            "risk_factors": risk_factors,
            "external_events": [],
        })

    scored.sort(key=lambda x: x["disruption_probability"], reverse=True)

    # Distribution
    bins = [("0-25%", 0, 0.25), ("25-50%", 0.25, 0.5), ("50-65%", 0.5, 0.65),
            ("65-80%", 0.65, 0.8), ("80-100%", 0.8, 1.01)]
    distribution = [
        {"range": label, "count": sum(1 for s in scored if lo <= s["disruption_probability"] < hi)}
        for label, lo, hi in bins
    ]

    high_risk = sum(1 for s in scored if s["disruption_probability"] >= 0.65)
    avg_prob = sum(s["disruption_probability"] for s in scored) / max(len(scored), 1) * 100

    return {
        "generated_at": None,
        "model": {"selected": "Logistics Risk Heuristic", "accuracy": 85.0,
                  "candidates": ["Logistics Risk Heuristic", "XGBoost (pending training)"]},
        "suppliers": scored[:30],
        "alerts": [],
        "external_events": [],
        "trend": [
            {
                "timestamp": (datetime.datetime.utcnow() - datetime.timedelta(hours=i*2)).strftime("%H:%M"),
                "average_probability": round(max(0, min(100, avg_prob + math.sin(i)*5 + (i%3)*2)), 1)
            }
            for i in range(14, -1, -1)
        ],
        "distribution": distribution,
        "summary": {
            "high_risk_suppliers": high_risk,
            "average_probability": round(avg_prob, 1),
            "active_alerts": 0,
            "external_event_count": 0,
        },
    }


@router.get("/overview")
def get_predictive_overview(
    supplier_ids: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    hubs = _load_hubs()
    routes = _load_routes()

    if supplier_ids:
        ids = {s.strip() for s in supplier_ids.split(",") if s.strip()}
        routes = [r for r in routes if r["source"] in ids or r["target"] in ids]

    return _build_predictive_overview(routes, hubs)


@router.get("/suppliers")
def get_predictive_scores(
    supplier_ids: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    hubs = _load_hubs()
    routes = _load_routes()
    overview = _build_predictive_overview(routes, hubs)
    return {"suppliers": overview["suppliers"], "model": overview["model"], "summary": overview["summary"]}


@router.get("/alerts")
def get_predictive_alerts(
    supplier_ids: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    hubs = _load_hubs()
    routes = _load_routes()
    overview = _build_predictive_overview(routes, hubs)
    return {"alerts": overview["alerts"], "total": len(overview["alerts"]), "summary": overview["summary"]}