"""
Transit Hubs router — replaces suppliers.py.
Serves hub data, route links, and alternative hub recommendations.
"""
from fastapi import APIRouter, HTTPException
from typing import Optional
from sqlalchemy import text
from database import SessionLocal

router = APIRouter()


def _load_hubs():
    """Load all transit hubs from the database."""
    db = SessionLocal()
    try:
        rows = db.execute(
            text("SELECT * FROM transit_hubs ORDER BY name")
        ).mappings().all()
        return [
            {
                "id": row["id"],
                "name": row["name"],
                "hub_type": row["hub_type"],
                "country": row["country"],
                "region": row.get("region", ""),
                "lat": float(row.get("lat", 0)),
                "lng": float(row.get("lng", 0)),
                "capacity": int(row.get("capacity", 0)),
                "current_utilization": float(row.get("current_utilization", 0)),
                "bottleneck_frequency": float(row.get("bottleneck_frequency", 0)),
                "status": row.get("status", "operational"),
                "riskScore": min(100, int(
                    float(row.get("current_utilization", 0.5)) * 40 +
                    float(row.get("bottleneck_frequency", 0.1)) * 60
                )),
                "geopoliticalRisk": min(100, 20 + (hash(row["country"]) % 60) + int(float(row.get("bottleneck_frequency", 0))*20)),
                "disasterRisk": min(100, 15 + (hash(row.get("region", "Asia")) % 50) + int(float(row.get("bottleneck_frequency", 0))*30)),
                "transportRisk": min(100, int(float(row.get("current_utilization", 0.5)) * 80) + 10),
                "financialStability": max(40, min(100, 95 - int(float(row.get("bottleneck_frequency", 0))*50))),
                "tier": 1 if int(row.get("capacity", 0)) > 500000 else 2 if int(row.get("capacity", 0)) > 100000 else 3,
                "industry": f"{row.get('hub_type', 'Hub')} Operations",
            }
            for row in rows
        ]
    finally:
        db.close()


def _load_routes(hubs=None):
    """Load all transit routes from the database."""
    db = SessionLocal()
    try:
        rows = db.execute(
            text("SELECT * FROM transit_routes ORDER BY id")
        ).mappings().all()
        return [
            {
                "id": int(row["id"]),
                "source": row["source_hub"],
                "target": row["target_hub"],
                "mode": row.get("mode", "Ocean"),
                "transit_days": int(row.get("transit_days", 7)),
                "cost_per_unit": float(row.get("cost_per_unit", 100)),
                "congestion": float(row.get("current_congestion", 0.2)),
                "weather_risk": float(row.get("weather_risk", 0.1)),
                "reliability": float(row.get("reliability_score", 0.85)),
                "status": row.get("status", "active"),
                "strength": max(0.1, float(row.get("reliability_score", 0.85))),
            }
            for row in rows
        ]
    finally:
        db.close()


@router.get("/")
def list_hubs(
    hub_type: Optional[str] = None,
    country: Optional[str] = None,
    min_utilization: Optional[float] = None,
):
    result = _load_hubs()
    if hub_type:
        result = [h for h in result if h["hub_type"].lower() == hub_type.lower()]
    if country:
        result = [h for h in result if h["country"].lower() == country.lower()]
    if min_utilization is not None:
        result = [h for h in result if h["current_utilization"] >= min_utilization]
    return {"hubs": result, "total": len(result)}


@router.get("/routes")
def list_routes():
    routes = _load_routes()
    return {"routes": routes, "total": len(routes)}


@router.get("/stats/summary")
def hub_stats():
    hubs = _load_hubs()
    total = len(hubs)
    ports = sum(1 for h in hubs if h["hub_type"] == "Port")
    dcs = sum(1 for h in hubs if h["hub_type"] == "Distribution_Center")
    airports = sum(1 for h in hubs if h["hub_type"] == "Airport")
    congested = sum(1 for h in hubs if h["current_utilization"] > 0.8)
    avg_util = sum(h["current_utilization"] for h in hubs) / total if total else 0
    return {
        "total": total,
        "ports": ports,
        "distribution_centers": dcs,
        "airports": airports,
        "congested_hubs": congested,
        "avg_utilization": round(avg_util * 100, 1),
        "by_region": {
            region: len([h for h in hubs if h.get("region") == region])
            for region in set(h.get("region", "") for h in hubs)
        }
    }


@router.get("/{hub_id}")
def get_hub(hub_id: str):
    hubs = _load_hubs()
    routes = _load_routes()
    hub = next((h for h in hubs if h["id"] == hub_id), None)
    if not hub:
        raise HTTPException(status_code=404, detail="Hub not found")
    connected = [r for r in routes if r["source"] == hub_id or r["target"] == hub_id]
    return {"hub": hub, "routes": connected}


@router.get("/{hub_id}/dependencies")
def get_dependencies(hub_id: str, depth: int = 2):
    hubs = _load_hubs()
    routes = _load_routes()
    visited = set()
    result = []

    def traverse(hid, current_depth):
        if current_depth > depth or hid in visited:
            return
        visited.add(hid)
        hub = next((h for h in hubs if h["id"] == hid), None)
        if hub:
            result.append({**hub, "depth": current_depth})
        downstream = [r["target"] for r in routes if r["source"] == hid]
        for next_hid in downstream:
            traverse(next_hid, current_depth + 1)

    traverse(hub_id, 0)
    return {"hub_id": hub_id, "dependencies": result, "depth": depth}


@router.get("/stats/alternatives")
def list_alternative_hubs(target_hub_id: Optional[str] = None):
    hubs = _load_hubs()
    routes = _load_routes()
    hub_map = {h["id"]: h for h in hubs}
    
    by_region = {}
    for hub in hubs:
        by_region.setdefault(hub.get("region", ""), []).append(hub)

    def get_downstream(alt_id):
        down = []
        for r in routes:
            if r["source"] == alt_id:
                thub = hub_map.get(r["target"])
                if thub:
                    down.append({
                        "name": thub["name"],
                        "lat": thub["lat"],
                        "lng": thub["lng"]
                    })
        return down[:4]

    def get_upstream(alt_id):
        up = []
        for r in routes:
            if r["target"] == alt_id:
                thub = hub_map.get(r["source"])
                if thub:
                    up.append({
                        "name": thub["name"],
                        "lat": thub["lat"],
                        "lng": thub["lng"]
                    })
        return up[:4]

    groups = []
    for hub in hubs:
        if hub["hub_type"] != "Port":
            continue
            
        alternatives = []
        for alt in by_region.get(hub.get("region", ""), []):
            if alt["id"] != hub["id"] and alt["hub_type"] == "Port":
                cost_index = int(100 + (alt["current_utilization"] - hub["current_utilization"]) * 40)
                reliability = int((1 - alt["bottleneck_frequency"]) * 100)
                transit_risk = "HIGH" if alt["riskScore"] > 70 else "MEDIUM" if alt["riskScore"] > 40 else "LOW"
                
                alternatives.append({
                    "id": alt["id"], "name": alt["name"], "country": alt["country"],
                    "hub_type": alt["hub_type"],
                    "utilization": alt["current_utilization"],
                    "capacity": alt["capacity"],
                    "riskScore": alt["riskScore"],
                    "lat": alt["lat"],
                    "lng": alt["lng"],
                    "costIndex": max(50, min(200, cost_index)),
                    "deliveryWeeks": 2 + int(alt["current_utilization"] * 4),
                    "reliabilityScore": max(10, reliability),
                    "transitRisk": transit_risk,
                    "notes": f"High reliability alternative." if reliability > 80 else f"Capacity constrained ({int(alt['current_utilization']*100)}%).",
                    "downstream_nodes": get_downstream(alt["id"]),
                    "upstream_nodes": get_upstream(alt["id"])
                })
        
        # Sort alternatives by AI score logic proxy (risk score)
        alternatives.sort(key=lambda x: x["riskScore"])
        
        if alternatives:
            groups.append({
                "targetSupplierId": hub["id"],
                "targetSupplierName": hub["name"],
                "targetHubLat": hub["lat"],
                "targetHubLng": hub["lng"],
                "alternatives": alternatives[:5],
            })

    if target_hub_id:
        groups = [g for g in groups if g["targetHubId"] == target_hub_id]

    return {"alternatives": groups, "total": len(groups)}


@router.get("/{hub_id}/mitigate")
def mitigate_hub_failure(hub_id: str):
    """Alternative hub recommendation when a hub is disrupted."""
    hubs = _load_hubs()
    original = next((h for h in hubs if h["id"] == hub_id), None)
    if not original:
        raise HTTPException(status_code=404, detail="Hub not found")

    region = original.get("region")
    hub_type = original.get("hub_type")
    alternatives = [h for h in hubs if h["id"] != hub_id
                    and h.get("region") == region and h.get("hub_type") == hub_type]

    if not alternatives:
        alternatives = [h for h in hubs if h["id"] != hub_id and h.get("hub_type") == hub_type]

    scored = []
    for alt in alternatives[:10]:
        spare_capacity = alt["capacity"] * (1 - alt["current_utilization"])
        switching_cost = abs(original["capacity"] - alt["capacity"]) * 0.5
        score = spare_capacity - switching_cost - alt["riskScore"] * 100
        scored.append({
            "hub_id": alt["id"], "name": alt["name"], "country": alt["country"],
            "spare_capacity": int(spare_capacity),
            "utilization": alt["current_utilization"],
            "switching_cost": round(switching_cost),
            "riskScore": alt["riskScore"],
            "decision_score": round(score),
        })

    scored.sort(key=lambda x: x["decision_score"], reverse=True)
    return {
        "original_hub": {"id": original["id"], "name": original["name"],
                         "capacity": original["capacity"]},
        "recommended_alternative": scored[0] if scored else None,
        "all_alternatives": scored[:5],
    }
