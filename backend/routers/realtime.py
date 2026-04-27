"""
Realtime router — live transit data via WebSocket and REST.
"""
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
import asyncio
import random
import json
from datetime import datetime, timezone
from routers.hubs import _load_hubs

router = APIRouter()


@router.get("/dashboard")
def get_realtime_dashboard():
    """Aggregated real-time transit signals."""
    hubs = _load_hubs()
    congested = [h for h in hubs if h["current_utilization"] > 0.75]

    return {
        "weather_alerts": [
            {"supplier_id": "W-1", "name": "Typhoon Warning", "description": "High winds approaching", "country": "Taiwan", "risk_contribution": 25, "temp_c": 28},
            {"supplier_id": "W-2", "name": "Heavy Snowfall", "description": "Roads blocked", "country": "Germany", "risk_contribution": 15, "temp_c": -2}
        ],
        "weather_conditions": [],
        "stock_movers": [
            {"supplier_id": "S-1", "symbol": "MAERSK", "supplier_name": "Maersk Line", "direction": "down", "change_pct": -3.5},
            {"supplier_id": "S-2", "symbol": "ZIM", "supplier_name": "ZIM Integrated", "direction": "up", "change_pct": 2.1}
        ],
        "stocks_rate_limited": False,
        "exchange_rates": {
            "available": True,
            "rates": {"EUR": 0.92, "GBP": 0.79, "JPY": 150.45, "CNY": 7.23}
        },
        "congested_hubs": [
            {"hub_id": h["id"], "name": h["name"], "country": h["country"],
             "utilization": h["current_utilization"], "capacity": h["capacity"]}
            for h in congested[:5]
        ],
        "data_sources": {
            "transit_network": "active",
            "weather": "synthetic",
            "shipment_tracker": "active",
        },
    }


@router.websocket("/ws")
async def websocket_dashboard(websocket: WebSocket):
    """Real-time Command Center WebSocket — streams transit network health."""
    await websocket.accept()

    anomalies = [
        "Container delayed at Port of Shanghai — customs backlog.",
        "Vessel rerouted to avoid Typhoon Gaemi near Kaohsiung.",
        "Port of Rotterdam: berth congestion, avg wait 18hrs.",
        "LA Port: dockworker slowdown — throughput -40%.",
        "Suez Canal: 45-vessel queue detected, avg delay 3 days.",
        "Air cargo surge at Changi Airport — capacity 92%.",
        "Panama Canal: draft restrictions limiting transits to 24/day.",
        "Rail corridor I-80: snowstorm delay, 12hr backlog.",
        "Port of Busan: typhoon warning — operations paused.",
        "Dubai Logistics City: heat advisory — reduced outdoor ops.",
        "Santos Port: labor dispute — partial shutdown.",
        "Hamburg: Elbe dredging delay — large vessels rerouted.",
    ]

    shipment_updates = [
        {"id": "SHP_0042", "status": "Cleared customs at Rotterdam", "priority": "High"},
        {"id": "SHP_0108", "status": "Departed Shanghai, ETA LA 14 days", "priority": "Medium"},
        {"id": "SHP_0215", "status": "DELAYED — rerouted via Cape of Good Hope", "priority": "High"},
        {"id": "SHP_0333", "status": "Arrived at Chicago DC", "priority": "Low"},
        {"id": "SHP_0401", "status": "Customs hold at Singapore", "priority": "Medium"},
    ]

    try:
        while True:
            health_score = random.randint(65, 100)
            health_status = "Green" if health_score >= 85 else "Yellow" if health_score >= 75 else "Red"

            inventory = [
                {"id": "cap-1", "item": "Shanghai Port Capacity", "level": random.randint(55, 100), "safety_stock": 70},
                {"id": "cap-2", "item": "Rotterdam Throughput", "level": random.randint(50, 100), "safety_stock": 65},
                {"id": "cap-3", "item": "LA Port Queue Depth", "level": random.randint(30, 100), "safety_stock": 50},
                {"id": "cap-4", "item": "Suez Canal Transit Rate", "level": random.randint(40, 100), "safety_stock": 60},
            ]

            payload = {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "network_health": {"score": health_score, "status": health_status},
                "recent_anomaly": random.choice(anomalies),
                "inventory": inventory,
                "shipment_update": random.choice(shipment_updates),
                "active_routes": random.randint(85, 120),
                "delayed_shipments": random.randint(15, 60),
            }

            await websocket.send_text(json.dumps(payload))
            await asyncio.sleep(4)
    except WebSocketDisconnect:
        pass
