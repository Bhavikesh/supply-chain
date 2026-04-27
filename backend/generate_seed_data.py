"""
Synthetic data generator for Resilio Transit Logistics.
Generates: 60 hubs, 120+ routes, 500 shipments, 8 disruptions, 5000 historical records.
Run: python generate_seed_data.py
"""
import random
import hashlib
from datetime import datetime, timedelta, timezone
from database import SessionLocal, engine, Base
from models import (
    TransitHub, TransitRoute, Shipment, ShipmentCheckpoint,
    ActiveDisruption, HistoricalShipment, RouteTimeSeries
)

random.seed(42)

# ── Hub definitions ───────────────────────────────────────────────────────────

PORTS = [
    ("PORT_SHA", "Port of Shanghai", "China", "East Asia", 31.23, 121.47, 45000),
    ("PORT_SGP", "Port of Singapore", "Singapore", "Southeast Asia", 1.26, 103.84, 38000),
    ("PORT_RTD", "Port of Rotterdam", "Netherlands", "Northern Europe", 51.90, 4.50, 15000),
    ("PORT_LA", "Port of Los Angeles", "USA", "North America", 33.74, -118.27, 20000),
    ("PORT_SHZ", "Port of Shenzhen", "China", "East Asia", 22.54, 114.06, 28000),
    ("PORT_BSN", "Port of Busan", "South Korea", "East Asia", 35.10, 129.03, 22000),
    ("PORT_DUB", "Port of Jebel Ali", "UAE", "Middle East", 25.02, 55.06, 16000),
    ("PORT_HBG", "Port of Hamburg", "Germany", "Northern Europe", 53.55, 9.97, 9000),
    ("PORT_KAO", "Port of Kaohsiung", "Taiwan", "East Asia", 22.62, 120.30, 10000),
    ("PORT_ANT", "Port of Antwerp", "Belgium", "Northern Europe", 51.26, 4.40, 12000),
    ("PORT_TJN", "Port of Tianjin", "China", "East Asia", 38.98, 117.73, 20000),
    ("PORT_PIR", "Port of Piraeus", "Greece", "Southern Europe", 37.94, 23.64, 6000),
    ("PORT_JNP", "Port of Jawaharlal Nehru", "India", "South Asia", 18.95, 72.95, 6000),
    ("PORT_LZR", "Port of Lazaro Cardenas", "Mexico", "North America", 17.96, -102.18, 3500),
    ("PORT_COL", "Port of Colombo", "Sri Lanka", "South Asia", 6.94, 79.84, 7000),
    ("PORT_FEL", "Port of Felixstowe", "UK", "Northern Europe", 51.96, 1.30, 4000),
    ("PORT_JED", "Port of Jeddah", "Saudi Arabia", "Middle East", 21.49, 39.17, 5500),
    ("PORT_TKY", "Port of Tokyo", "Japan", "East Asia", 35.65, 139.77, 5000),
    ("PORT_SYD", "Port of Sydney", "Australia", "Oceania", -33.85, 151.21, 2800),
    ("PORT_SNT", "Port of Santos", "Brazil", "South America", -23.96, -46.30, 4500),
    ("PORT_MNL", "Port of Manila", "Philippines", "Southeast Asia", 14.59, 120.97, 5000),
    ("PORT_HCM", "Port of Ho Chi Minh", "Vietnam", "Southeast Asia", 10.77, 106.70, 7500),
    ("PORT_DKR", "Port of Dakar", "Senegal", "West Africa", 14.69, -17.45, 1500),
    ("PORT_DUR", "Port of Durban", "South Africa", "Southern Africa", -29.87, 31.03, 3000),
    ("PORT_VAN", "Port of Vancouver", "Canada", "North America", 49.29, -123.11, 3800),
    ("PORT_SEA", "Port of Seattle", "USA", "North America", 47.58, -122.35, 3800),
    ("PORT_SAV", "Port of Savannah", "USA", "North America", 32.08, -81.09, 5500),
    ("PORT_MRS", "Port of Marseille", "France", "Southern Europe", 43.35, 5.32, 1500),
    ("PORT_SUZ", "Suez Canal Transit", "Egypt", "Middle East", 30.58, 32.27, 50000),
    ("PORT_PAN", "Panama Canal Transit", "Panama", "Central America", 9.08, -79.68, 40000),
]

DCS = [
    ("DC_CHI", "Chicago Distribution Hub", "USA", "North America", 41.88, -87.63, 8000),
    ("DC_FRA", "Frankfurt Logistics Center", "Germany", "Northern Europe", 50.11, 6.95, 6000),
    ("DC_MUM", "Mumbai Warehouse Complex", "India", "South Asia", 19.08, 72.88, 5000),
    ("DC_SHG", "Shanghai Inland DC", "China", "East Asia", 31.10, 121.30, 9000),
    ("DC_DFW", "Dallas-Fort Worth Hub", "USA", "North America", 32.90, -97.04, 7000),
    ("DC_DXB", "Dubai Logistics City", "UAE", "Middle East", 25.25, 55.36, 8000),
    ("DC_TYO", "Tokyo Metro DC", "Japan", "East Asia", 35.68, 139.69, 4500),
    ("DC_LON", "London Gateway DC", "UK", "Northern Europe", 51.49, 0.39, 5000),
    ("DC_SAO", "Sao Paulo Logistics Park", "Brazil", "South America", -23.55, -46.63, 4000),
    ("DC_JHB", "Johannesburg Hub", "South Africa", "Southern Africa", -26.20, 28.04, 3000),
    ("DC_MEL", "Melbourne DC", "Australia", "Oceania", -37.81, 144.96, 2500),
    ("DC_BKK", "Bangkok Logistics Center", "Thailand", "Southeast Asia", 13.76, 100.50, 5000),
    ("DC_IST", "Istanbul Crossroads DC", "Turkey", "Middle East", 41.01, 28.97, 4500),
    ("DC_WAR", "Warsaw Eastern Europe Hub", "Poland", "Northern Europe", 52.23, 21.01, 3500),
    ("DC_ATL", "Atlanta Southeast Hub", "USA", "North America", 33.75, -84.39, 6000),
    ("DC_HKG", "Hong Kong Logistics Hub", "China", "East Asia", 22.32, 114.17, 7000),
    ("DC_MOS", "Moscow Distribution DC", "Russia", "Eastern Europe", 55.76, 37.62, 3000),
    ("DC_CAN", "Guangzhou Inland Hub", "China", "East Asia", 23.13, 113.26, 8000),
    ("DC_MEX", "Mexico City Logistics", "Mexico", "North America", 19.43, -99.13, 4000),
    ("DC_SGN", "Saigon Inland Hub", "Vietnam", "Southeast Asia", 10.82, 106.63, 3500),
]

AIRPORTS = [
    ("AIR_HKG", "Hong Kong Intl Airport", "China", "East Asia", 22.31, 113.91, 5000),
    ("AIR_SIN", "Changi Airport", "Singapore", "Southeast Asia", 1.36, 103.99, 3000),
    ("AIR_DXB", "Dubai Intl Airport", "UAE", "Middle East", 25.25, 55.36, 4000),
    ("AIR_FRA", "Frankfurt Airport", "Germany", "Northern Europe", 50.03, 8.57, 2500),
    ("AIR_LAX", "LAX Air Cargo", "USA", "North America", 33.94, -118.41, 3000),
    ("AIR_PVG", "Shanghai Pudong Airport", "China", "East Asia", 31.14, 121.81, 4000),
    ("AIR_NRT", "Narita Airport", "Japan", "East Asia", 35.76, 140.39, 2500),
    ("AIR_LHR", "Heathrow Airport", "UK", "Northern Europe", 51.47, -0.46, 2000),
    ("AIR_ORD", "Chicago O'Hare", "USA", "North America", 41.98, -87.90, 2000),
    ("AIR_ICN", "Incheon Airport", "South Korea", "East Asia", 37.46, 126.44, 3000),
]

MODES = ["Ocean", "Air", "Rail", "Road"]
PRIORITIES = ["High", "Medium", "Low"]
CARGO_TYPES = ["Electronics", "Automotive Parts", "Pharmaceuticals", "Raw Materials",
               "Consumer Goods", "Machinery", "Chemicals", "Food & Beverage",
               "Textiles", "Energy Equipment"]

DISRUPTIONS = [
    ("Typhoon Gaemi", "weather", "Critical", "PORT_KAO",
     "Category 4 typhoon approaching Kaohsiung Port. Wind speeds 180km/h. Port operations suspended.",
     300, 7),
    ("Red Sea / Houthi Activity", "geopolitical", "Critical", "PORT_SUZ",
     "Ongoing Houthi attacks on commercial vessels near Bab el-Mandeb strait. Ships rerouting via Cape of Good Hope.",
     500, 30),
    ("LA Port Labor Action", "labor", "Moderate", "PORT_LA",
     "Dockworkers union initiating work slowdown over contract negotiations. Throughput reduced 40%.",
     50, 14),
    ("Snowstorm I-80 Corridor", "weather", "Watch", None,
     "Heavy snowfall disrupting rail and road freight along the I-80 corridor between Chicago and Salt Lake City.",
     200, 3),
    ("Panama Canal Drought", "infrastructure", "Moderate", "PORT_PAN",
     "Low water levels restricting daily transits to 24 ships (normal: 36). Queue buildup significant.",
     100, 60),
    ("Shanghai COVID Lockdown Residual", "infrastructure", "Watch", "PORT_SHA",
     "Intermittent customs processing delays at Shanghai port due to enhanced inspection protocols.",
     30, 10),
    ("Hamburg Elbe River Dredging", "infrastructure", "Watch", "PORT_HBG",
     "Scheduled maintenance dredging reducing navigable depth. Large vessels delayed 12-24 hours.",
     20, 5),
    ("Suez Canal Congestion", "infrastructure", "Moderate", "PORT_SUZ",
     "Backup of 45+ vessels waiting for transit due to rerouted Red Sea traffic.",
     100, 21),
]


def _generate_routes(hubs):
    """Generate realistic transit routes between hubs."""
    hub_ids = [h[0] for h in hubs]
    routes = []
    route_id = 1

    # Major ocean trade lanes
    ocean_pairs = [
        ("PORT_SHA", "PORT_LA", 14, 1200), ("PORT_SHA", "PORT_RTD", 28, 1800),
        ("PORT_SHA", "PORT_SGP", 5, 400), ("PORT_SGP", "PORT_RTD", 22, 1600),
        ("PORT_SGP", "PORT_DUB", 8, 700), ("PORT_BSN", "PORT_LA", 12, 1100),
        ("PORT_BSN", "PORT_SEA", 11, 1050), ("PORT_SHZ", "PORT_LA", 15, 1250),
        ("PORT_KAO", "PORT_LA", 13, 1150), ("PORT_RTD", "PORT_LA", 10, 900),
        ("PORT_HBG", "PORT_LA", 12, 950), ("PORT_SHA", "PORT_BSN", 2, 200),
        ("PORT_SHA", "PORT_TKY", 3, 300), ("PORT_DUB", "PORT_JNP", 4, 350),
        ("PORT_RTD", "PORT_FEL", 1, 100), ("PORT_RTD", "PORT_ANT", 1, 80),
        ("PORT_SHA", "PORT_HCM", 4, 350), ("PORT_SGP", "PORT_MNL", 3, 280),
        ("PORT_SGP", "PORT_COL", 3, 250), ("PORT_SNT", "PORT_RTD", 18, 1400),
        ("PORT_DUR", "PORT_SGP", 14, 1100), ("PORT_SHA", "PORT_SYD", 12, 1000),
        ("PORT_VAN", "PORT_SHA", 12, 1050), ("PORT_SAV", "PORT_RTD", 11, 950),
        ("PORT_SHA", "PORT_SUZ", 18, 1500), ("PORT_SUZ", "PORT_RTD", 8, 600),
        ("PORT_LA", "PORT_PAN", 5, 400), ("PORT_PAN", "PORT_RTD", 9, 700),
        ("PORT_JED", "PORT_SGP", 7, 550), ("PORT_PIR", "PORT_SUZ", 2, 150),
        ("PORT_MRS", "PORT_DKR", 6, 500), ("PORT_HCM", "PORT_SYD", 10, 850),
    ]
    for src, tgt, days, cost in ocean_pairs:
        cong = round(random.uniform(0.1, 0.6), 2)
        wr = round(random.uniform(0.05, 0.4), 2)
        rel = round(random.uniform(0.7, 0.95), 2)
        routes.append((route_id, src, tgt, "Ocean", days, cost, cong, wr, rel))
        route_id += 1

    # Air freight lanes
    air_pairs = [
        ("AIR_PVG", "AIR_LAX", 1, 8500), ("AIR_PVG", "AIR_FRA", 1, 7200),
        ("AIR_HKG", "AIR_LAX", 1, 8000), ("AIR_HKG", "AIR_LHR", 1, 7500),
        ("AIR_SIN", "AIR_DXB", 1, 4500), ("AIR_DXB", "AIR_FRA", 1, 5000),
        ("AIR_FRA", "AIR_ORD", 1, 6000), ("AIR_ICN", "AIR_LAX", 1, 7800),
        ("AIR_NRT", "AIR_LAX", 1, 7500), ("AIR_SIN", "AIR_LHR", 1, 6500),
        ("AIR_DXB", "AIR_LHR", 1, 5200), ("AIR_PVG", "AIR_NRT", 1, 3000),
        ("AIR_HKG", "AIR_SIN", 1, 2500), ("AIR_FRA", "AIR_LAX", 1, 6200),
        ("AIR_LHR", "AIR_ORD", 1, 5800),
    ]
    for src, tgt, days, cost in air_pairs:
        routes.append((route_id, src, tgt, "Air", days, cost,
                        round(random.uniform(0.05, 0.3), 2),
                        round(random.uniform(0.02, 0.2), 2),
                        round(random.uniform(0.85, 0.98), 2)))
        route_id += 1

    # Rail corridors
    rail_pairs = [
        ("PORT_SHA", "DC_SHG", 1, 150), ("DC_SHG", "DC_CAN", 2, 250),
        ("PORT_RTD", "DC_FRA", 1, 200), ("DC_FRA", "DC_WAR", 2, 300),
        ("PORT_LA", "DC_CHI", 3, 400), ("DC_CHI", "DC_DFW", 2, 300),
        ("DC_CHI", "DC_ATL", 2, 280), ("PORT_SEA", "DC_CHI", 3, 420),
        ("PORT_HBG", "DC_FRA", 1, 180), ("DC_FRA", "DC_MOS", 5, 600),
        ("PORT_JNP", "DC_MUM", 1, 100), ("DC_BKK", "DC_SGN", 2, 200),
        ("PORT_HCM", "DC_SGN", 1, 80), ("DC_IST", "DC_WAR", 3, 350),
    ]
    for src, tgt, days, cost in rail_pairs:
        routes.append((route_id, src, tgt, "Rail", days, cost,
                        round(random.uniform(0.1, 0.4), 2),
                        round(random.uniform(0.05, 0.25), 2),
                        round(random.uniform(0.8, 0.95), 2)))
        route_id += 1

    # Road (last mile)
    road_pairs = [
        ("DC_CHI", "DC_DFW", 2, 350), ("DC_FRA", "DC_LON", 1, 250),
        ("DC_MUM", "PORT_JNP", 1, 80), ("DC_DXB", "PORT_DUB", 1, 60),
        ("DC_TYO", "PORT_TKY", 1, 50), ("DC_HKG", "PORT_SHZ", 1, 70),
        ("DC_SAO", "PORT_SNT", 1, 90), ("DC_JHB", "PORT_DUR", 1, 100),
        ("DC_MEL", "PORT_SYD", 1, 120), ("DC_MEX", "PORT_LZR", 2, 200),
        ("DC_ATL", "PORT_SAV", 1, 100), ("DC_LON", "PORT_FEL", 1, 80),
    ]
    for src, tgt, days, cost in road_pairs:
        routes.append((route_id, src, tgt, "Road", days, cost,
                        round(random.uniform(0.1, 0.5), 2),
                        round(random.uniform(0.05, 0.3), 2),
                        round(random.uniform(0.8, 0.95), 2)))
        route_id += 1

    return routes


def _generate_shipments(hubs, routes, count=500):
    """Generate active shipments."""
    hub_ids = [h[0] for h in hubs]
    port_ids = [h[0] for h in hubs if h[0].startswith("PORT_")]
    now = datetime.now(timezone.utc)
    shipments = []

    for i in range(count):
        sid = f"SHP_{i+1:04d}"
        origin = random.choice(port_ids)
        dest = random.choice([p for p in port_ids if p != origin])
        current = random.choice(hub_ids)
        pri_roll = random.random()
        priority = "High" if pri_roll < 0.2 else "Medium" if pri_roll < 0.7 else "Low"
        cargo = random.choice(CARGO_TYPES)
        value = round(random.uniform(10000, 500000), 2)
        days = random.randint(0, 30)
        eta = now + timedelta(days=random.randint(1, 30))
        status = random.choice(["in_transit"] * 7 + ["delayed"] * 2 + ["delivered"])

        shipments.append((sid, origin, dest, current, cargo, value, priority,
                          eta, days, status))
    return shipments


def _generate_checkpoints(shipments, hubs):
    """Generate hash-chained checkpoints for shipments."""
    checkpoints = []
    hub_ids = [h[0] for h in hubs]
    handlers = ["Port Authority", "Customs", "Carrier", "Warehouse Ops", "Terminal Operator"]
    events = ["arrival", "departure", "customs", "inspection"]

    for sid, origin, dest, current, *_ in shipments[:200]:
        num_events = random.randint(2, 6)
        prev_hash = "0"
        visited = [origin]
        for _ in range(num_events - 1):
            visited.append(random.choice(hub_ids))
        visited.append(current)

        for j, hub in enumerate(visited[:num_events]):
            handler = random.choice(handlers)
            event = events[min(j, len(events) - 1)]
            content = f"{sid}|{hub}|{handler}|{prev_hash}"
            curr_hash = hashlib.sha256(content.encode()).hexdigest()
            checkpoints.append((sid, hub, handler, event, prev_hash, curr_hash))
            prev_hash = curr_hash

    return checkpoints


def _generate_historical(routes, count=5000):
    """Generate historical shipment data for ML training."""
    records = []
    months = list(range(1, 13))
    seasons = {1: "winter", 2: "winter", 3: "spring", 4: "spring", 5: "spring",
               6: "summer", 7: "summer", 8: "summer", 9: "fall", 10: "fall",
               11: "fall", 12: "winter"}

    for i in range(count):
        route = random.choice(routes)
        route_id = route[0]
        month = random.choice(months)
        weather = round(random.uniform(0.0, 1.0), 3)
        congestion = round(random.uniform(0.0, 1.0), 3)
        reliability = round(random.uniform(0.5, 1.0), 3)
        value = round(random.uniform(10000, 500000), 2)
        priority = random.choice(PRIORITIES)

        # Delay model: higher weather + congestion + low reliability = more delay
        delay_score = weather * 0.35 + congestion * 0.35 + (1 - reliability) * 0.3
        if delay_score > 0.6:
            delay = random.randint(3, 14)
        elif delay_score > 0.4:
            delay = random.choice([0, 0, 1, 2, 3, 5])
        else:
            delay = random.choice([0, 0, 0, 0, 1])

        records.append((route_id, month, seasons[month], weather, congestion,
                        reliability, value, priority, delay, delay > 0))
    return records


def _generate_time_series(routes, days=90):
    """Generate daily time series for routes."""
    records = []
    now = datetime.now(timezone.utc)
    for route in routes[:40]:  # top 40 routes
        route_id = route[0]
        base_cong = route[6]
        base_wr = route[7]
        for d in range(days):
            date = now - timedelta(days=days - d)
            cong = round(max(0, min(1, base_cong + random.gauss(0, 0.08))), 3)
            wr = round(max(0, min(1, base_wr + random.gauss(0, 0.05))), 3)
            tp = round(max(0.3, min(1.0, 0.85 - cong * 0.3 + random.gauss(0, 0.05))), 3)
            records.append((route_id, date, cong, wr, tp))
    return records


def seed():
    print("Creating tables...")
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        # Hubs
        all_hubs = PORTS + DCS + AIRPORTS
        hub_type_map = {}
        for h in PORTS:
            hub_type_map[h[0]] = "Port"
        for h in DCS:
            hub_type_map[h[0]] = "Distribution_Center"
        for h in AIRPORTS:
            hub_type_map[h[0]] = "Airport"

        print(f"Seeding {len(all_hubs)} transit hubs...")
        for hid, name, country, region, lat, lng, cap in all_hubs:
            db.add(TransitHub(
                id=hid, name=name, hub_type=hub_type_map[hid],
                country=country, region=region, lat=lat, lng=lng,
                capacity=cap, current_utilization=round(random.uniform(0.3, 0.9), 2),
                bottleneck_frequency=round(random.uniform(0.02, 0.3), 2),
                status="operational"
            ))
        db.commit()

        # Routes
        routes = _generate_routes(all_hubs)
        print(f"Seeding {len(routes)} transit routes...")
        for rid, src, tgt, mode, days, cost, cong, wr, rel in routes:
            db.add(TransitRoute(
                id=rid, source_hub=src, target_hub=tgt, mode=mode,
                transit_days=days, cost_per_unit=cost,
                current_congestion=cong, weather_risk=wr,
                reliability_score=rel, status="active"
            ))
        db.commit()

        # Shipments
        shipments = _generate_shipments(all_hubs, routes, 500)
        print(f"Seeding {len(shipments)} shipments...")
        for sid, orig, dest, curr, cargo, val, pri, eta, dit, st in shipments:
            db.add(Shipment(
                id=sid, origin_hub=orig, destination_hub=dest, current_hub=curr,
                cargo_type=cargo, cargo_value=val, priority=pri,
                expected_eta=eta, days_in_transit=dit, status=st
            ))
        db.commit()

        # Checkpoints
        checkpoints = _generate_checkpoints(shipments, all_hubs)
        print(f"Seeding {len(checkpoints)} shipment checkpoints...")
        for sid, hub, handler, event, ph, ch in checkpoints:
            db.add(ShipmentCheckpoint(
                shipment_id=sid, hub_id=hub, handler=handler,
                event_type=event, previous_hash=ph, current_hash=ch
            ))
        db.commit()

        # Disruptions
        print(f"Seeding {len(DISRUPTIONS)} active disruptions...")
        for name, etype, sev, hub_id, desc, radius, dur in DISRUPTIONS:
            db.add(ActiveDisruption(
                name=name, event_type=etype, severity=sev,
                affected_hub_id=hub_id, description=desc,
                impact_radius_km=radius, estimated_duration_days=dur
            ))
        db.commit()

        # Historical
        historical = _generate_historical(routes, 5000)
        print(f"Seeding {len(historical)} historical records...")
        for rid, mo, se, wr, cg, rel, val, pri, delay, is_d in historical:
            db.add(HistoricalShipment(
                route_id=rid, month=mo, season=se,
                weather_risk_score=wr, hub_congestion=cg,
                carrier_reliability=rel, cargo_value=val,
                priority=pri, actual_delay_days=delay, is_delayed=is_d
            ))
        db.commit()

        # Time series
        ts = _generate_time_series(routes, 90)
        print(f"Seeding {len(ts)} time series records...")
        for rid, date, cong, wr, tp in ts:
            db.add(RouteTimeSeries(
                route_id=rid, date=date,
                congestion_index=cong, weather_risk_index=wr,
                throughput_pct=tp
            ))
        db.commit()

        print("Done! All data seeded successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
