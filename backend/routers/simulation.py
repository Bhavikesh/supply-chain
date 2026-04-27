"""
Simulation router — cascade failure analysis, rerouting, and SPOF detection
for the transit logistics network.
"""
from collections import deque
import networkx as nx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from routers.hubs import _load_hubs, _load_routes

router = APIRouter()


class SimulationRequest(BaseModel):
    failed_node_id: str


class RerouteRequest(BaseModel):
    source_node: str
    target_node: str
    blocked_route: str  # e.g. "PORT_SHA-PORT_LA"


def _build_nx_graph():
    """Build a NetworkX graph from live hub/route data."""
    hubs = _load_hubs()
    routes = _load_routes()
    hub_map = {h["id"]: h for h in hubs}

    G = nx.DiGraph()
    for h in hubs:
        G.add_node(h["id"], name=h["name"], hub_type=h["hub_type"],
                   capacity=h["capacity"], utilization=h["current_utilization"],
                   country=h["country"])
    for r in routes:
        weight = r["cost_per_unit"] + r["transit_days"] * 100 + r["congestion"] * 500
        G.add_edge(r["source"], r["target"],
                   route_id=r["id"], mode=r["mode"],
                   transit_days=r["transit_days"], cost=r["cost_per_unit"],
                   congestion=r["congestion"], weather_risk=r["weather_risk"],
                   reliability=r["reliability"], weight=weight)
    return G, hubs, routes, hub_map


@router.get("/scenarios")
def list_scenarios():
    hubs = _load_hubs()
    routes = _load_routes()
    downstream = {}
    for r in routes:
        downstream.setdefault(r["source"], set()).add(r["target"])

    scenarios = []
    # Focus on ports and major hubs
    for hub in hubs:
        if hub["hub_type"] not in ("Port", "Airport"):
            continue
        impacted = sorted(list(downstream.get(hub["id"], set())))
        scenarios.append({
            "id": f"SIM_{hub['id']}",
            "name": f"{hub['name']} disruption",
            "hubId": hub["id"],
            "description": f"Simulate cascading disruption if {hub['name']} goes offline.",
            "affectedHubs": impacted,
            "hub_type": hub["hub_type"],
            "country": hub["country"],
            "duration": "1-3 weeks",
        })
    return {"scenarios": scenarios}


@router.get("/network")
def get_network():
    hubs = _load_hubs()
    routes = _load_routes()
    return {
        "nodes": [
            {"id": h["id"], "name": h["name"], "type": h["hub_type"],
             "country": h["country"], "lat": h["lat"], "lng": h["lng"],
             "capacity": h["capacity"], "utilization": h["current_utilization"],
             "status": h["status"]}
            for h in hubs
        ],
        "edges": [
            {"id": r["id"], "source_node": r["source"], "target_node": r["target"],
             "mode": r["mode"], "transit_days": r["transit_days"],
             "cost": r["cost_per_unit"], "congestion": r["congestion"],
             "weather_risk": r["weather_risk"], "transport_time": r["transit_days"]}
            for r in routes
        ],
    }


@router.post("/run")
def run_simulation(req: SimulationRequest):
    G, hubs, routes, hub_map = _build_nx_graph()

    if req.failed_node_id not in G:
        raise HTTPException(status_code=404, detail="Hub not found in network")

    affected_ids = list(nx.descendants(G, req.failed_node_id))
    delay_map = {req.failed_node_id: 0}
    wave_map = {req.failed_node_id: 0}

    queue = deque([req.failed_node_id])
    while queue:
        current = queue.popleft()
        for neighbor in G.successors(current):
            edge = G[current][neighbor]
            prop_delay = delay_map[current] + edge["transit_days"]
            if neighbor not in delay_map or prop_delay > delay_map[neighbor]:
                delay_map[neighbor] = prop_delay
            if neighbor not in wave_map:
                wave_map[neighbor] = wave_map[current] + 1
                queue.append(neighbor)

    affected_nodes = []
    total_capacity_at_risk = 0
    for nid in affected_ids:
        h = hub_map.get(nid, {})
        cap = h.get("capacity", 0)
        total_capacity_at_risk += cap
        affected_nodes.append({
            "id": nid, "name": h.get("name", nid), "type": h.get("hub_type", ""),
            "country": h.get("country", ""), "capacity": cap,
            "delay_days": delay_map.get(nid, 0), "wave": wave_map.get(nid, 0),
        })

    severity_score = min(100, int(total_capacity_at_risk / 500))
    severity = "High" if severity_score >= 70 else "Medium" if severity_score >= 40 else "Low"
    max_delay = max((delay_map.get(n, 0) for n in affected_ids), default=0)

    node_states = []
    for h in hubs:
        if h["id"] == req.failed_node_id:
            status = "failed"
        elif h["id"] in affected_ids:
            status = "affected" if wave_map.get(h["id"], 0) == 1 else "risk"
        else:
            status = "normal"
        node_states.append({"id": h["id"], "status": status,
                            "wave": wave_map.get(h["id"], 0),
                            "delay_days": delay_map.get(h["id"], 0)})

    max_wave = max((wave_map.get(n, 0) for n in affected_ids), default=0)
    ripple_waves = [
        {"step": w, "node_ids": [n for n in affected_ids if wave_map.get(n, 0) == w]}
        for w in range(1, max_wave + 1)
    ]

    failed = hub_map.get(req.failed_node_id, {})
    return {
        "failed_node": {"id": req.failed_node_id, "name": failed.get("name", ""),
                        "type": failed.get("hub_type", ""), "country": failed.get("country", "")},
        "affected_nodes": sorted(affected_nodes, key=lambda x: (x["wave"], x["name"])),
        "estimated_delay_days": max_delay,
        "severity_score": severity_score,
        "severity": severity,
        "capacity_at_risk": total_capacity_at_risk,
        "node_states": node_states,
        "ripple_waves": ripple_waves,
        "impact_summary": [
            f"Failed hub: {failed.get('name', req.failed_node_id)}",
            f"Affected hubs: {len(affected_ids)}",
            f"Capacity at risk: {total_capacity_at_risk:,} TEU",
            f"Max cascade delay: {max_delay} days",
            f"Severity: {severity}",
        ],
        "network": {
            "nodes": [{"id": h["id"], "name": h["name"], "type": h["hub_type"],
                       "country": h["country"], "lat": h["lat"], "lng": h["lng"],
                       "capacity": h["capacity"], "utilization": h["current_utilization"]}
                      for h in hubs],
            "edges": [{"id": r["id"], "source_node": r["source"], "target_node": r["target"],
                       "mode": r["mode"], "transit_days": r["transit_days"],
                       "cost": r["cost_per_unit"], "congestion": r["congestion"],
                       "transport_time": r["transit_days"]}
                      for r in routes],
        },
    }


@router.get("/spof")
def get_single_points_of_failure():
    G, hubs, routes, hub_map = _build_nx_graph()
    if not hubs:
        return {"spof": [], "count": 0}

    downstream_counts = {}
    upstream_counts = {}
    for r in routes:
        downstream_counts[r["source"]] = downstream_counts.get(r["source"], 0) + 1
        upstream_counts[r["target"]] = upstream_counts.get(r["target"], 0) + 1

    spof = []
    for hub in hubs:
        dependency = min(100, 20 + downstream_counts.get(hub["id"], 0) * 12
                         + upstream_counts.get(hub["id"], 0) * 8)
        criticality = min(100, round(hub["riskScore"] * 0.5 + dependency * 0.5))
        affected = downstream_counts.get(hub["id"], 0) + upstream_counts.get(hub["id"], 0)
        spof.append({
            "id": f"SPOF-{hub['id']}",
            "component": hub["name"],
            "hub_type": hub["hub_type"],
            "country": hub["country"],
            "dependency": dependency,
            "criticalityScore": criticality,
            "affectedRoutes": affected,
            "capacity": hub["capacity"],
            "utilization": hub["current_utilization"],
            "estimatedLoss": f"${max(5, criticality) * max(1, affected)}M",
        })

    spof.sort(key=lambda x: x["criticalityScore"], reverse=True)
    return {"spof": spof[:15], "count": min(len(spof), 15)}


@router.post("/reroute")
def find_alternative_route(req: RerouteRequest):
    """Dynamic rerouting using Dijkstra — finds backup route with cost/time tradeoffs."""
    G, hubs, routes, hub_map = _build_nx_graph()

    try:
        orig_path = nx.shortest_path(G, req.source_node, req.target_node, weight="weight")
        orig_cost = sum(G[u][v]["cost"] for u, v in zip(orig_path[:-1], orig_path[1:]))
        orig_time = sum(G[u][v]["transit_days"] for u, v in zip(orig_path[:-1], orig_path[1:]))
    except nx.NetworkXNoPath:
        return {"error": "No original route exists.", "critical_bottleneck": True}

    blocked = req.blocked_route.split("-")
    if len(blocked) == 2 and G.has_edge(blocked[0], blocked[1]):
        G.remove_edge(blocked[0], blocked[1])

    # Find top 3 alternative paths
    alternatives = []
    temp_G = G.copy()
    for i in range(3):
        try:
            path = nx.dijkstra_path(temp_G, req.source_node, req.target_node, weight="weight")
            cost = sum(temp_G[u][v]["cost"] for u, v in zip(path[:-1], path[1:]))
            time = sum(temp_G[u][v]["transit_days"] for u, v in zip(path[:-1], path[1:]))
            modes = [temp_G[u][v].get("mode", "Unknown") for u, v in zip(path[:-1], path[1:])]
            delay = time - orig_time
            cost_pct = ((cost - orig_cost) / max(orig_cost, 1)) * 100
            meets = cost_pct <= 15 and delay < 7

            alternatives.append({
                "route": path,
                "cost": cost, "time": time,
                "modes": modes,
                "delay_days": delay,
                "cost_increase_pct": round(cost_pct, 1),
                "meets_conditions": meets,
            })
            # Remove an edge from this path to find next alternative
            if len(path) >= 2:
                mid = len(path) // 2
                if temp_G.has_edge(path[mid - 1], path[mid]):
                    temp_G.remove_edge(path[mid - 1], path[mid])
        except nx.NetworkXNoPath:
            break

    if not alternatives:
        return {"error": "No alternative route found.", "critical_bottleneck": True,
                "message": "CRITICAL BOTTLENECK: No path exists to bypass the blockage."}

    best = alternatives[0]
    return {
        "original_route": orig_path,
        "original_cost": orig_cost,
        "original_time": orig_time,
        "alternatives": alternatives,
        "recommended": best,
        "meets_conditions": best["meets_conditions"],
        "critical_bottleneck": not best["meets_conditions"],
        "message": "Alternative routes found." if best["meets_conditions"]
                   else "Best alternative exceeds cost/time constraints.",
    }
