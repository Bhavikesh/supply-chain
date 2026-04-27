import random
from database import SessionLocal
from models import TransitHub, ActiveDisruption, TransitRoute, Shipment

def add_more_data():
    db = SessionLocal()
    try:
        # Add new high-risk hubs
        new_hubs = [
            ("PORT_NYNJ", "Port of New York & New Jersey", "Port", "USA", "North America", 40.67, -74.04, 30000, 0.95, 0.4, "congested"),
            ("PORT_MIA", "Port of Miami", "Port", "USA", "North America", 25.77, -80.17, 15000, 0.88, 0.25, "operational"),
            ("PORT_BAR", "Port of Barcelona", "Port", "Spain", "Southern Europe", 41.38, 2.17, 12000, 0.70, 0.15, "operational"),
            ("PORT_MUB", "Port of Mumbai", "Port", "India", "South Asia", 18.94, 72.84, 18000, 0.92, 0.35, "congested"),
            ("DC_TEX", "Texas Central Hub", "Distribution_Center", "USA", "North America", 31.96, -99.90, 8000, 0.85, 0.2, "operational"),
        ]
        
        for hid, name, htype, country, region, lat, lng, cap, util, bottle, status in new_hubs:
            hub = db.query(TransitHub).filter(TransitHub.id == hid).first()
            if not hub:
                db.add(TransitHub(
                    id=hid, name=name, hub_type=htype, country=country, region=region,
                    lat=lat, lng=lng, capacity=cap, current_utilization=util,
                    bottleneck_frequency=bottle, status=status
                ))
                print(f"Added hub: {name}")

        db.flush()

        # Update some existing critical hubs to high risk
        critical_hubs = ["PORT_SHA", "PORT_LA", "PORT_SGP", "PORT_SUZ", "DC_FRA"]
        for hid in critical_hubs:
            hub = db.query(TransitHub).filter(TransitHub.id == hid).first()
            if hub:
                hub.bottleneck_frequency = min(1.0, hub.bottleneck_frequency + 0.5)
                hub.current_utilization = min(1.0, hub.current_utilization + 0.3)
                hub.status = "disrupted"
                print(f"Elevated risk for hub: {hub.name}")

        # Add new critical disruptions
        new_disruptions = [
            ("Cyberattack on LA Port", "cyber", "Critical", "PORT_LA",
             "Ransomware attack on terminal operating system. Gate operations halted.",
             0, 5),
            ("Suez Canal Grounding", "infrastructure", "Critical", "PORT_SUZ",
             "Ultra-large container vessel grounded, blocking all traffic in both directions.",
             50, 14),
            ("European Rail Strike", "labor", "High", "DC_FRA",
             "Wildcat strike by rail workers halting inland distribution across Central Europe.",
             500, 7),
            ("East Coast Port Strike", "labor", "Critical", "PORT_NYNJ",
             "ILA dockworkers walk out. All East Coast operations suspended indefinitely.",
             800, 21),
            ("Mumbai Monsoon Floods", "weather", "High", "PORT_MUB",
             "Severe flooding has damaged warehouse goods and delayed last-mile delivery operations.",
             150, 10),
            ("South China Sea Tensions", "geopolitical", "Critical", "PORT_SHA",
             "Naval exercises restricting commercial shipping lanes. Massive vessels rerouting.",
             1000, 45)
        ]

        for name, etype, sev, hid, desc, rad, dur in new_disruptions:
            d = db.query(ActiveDisruption).filter(ActiveDisruption.name == name).first()
            if not d:
                db.add(ActiveDisruption(
                    name=name, event_type=etype, severity=sev, affected_hub_id=hid,
                    description=desc, impact_radius_km=rad, estimated_duration_days=dur
                ))
                print(f"Added disruption: {name}")

        db.commit()
        print("Successfully seeded additional critical risk data!")

    except Exception as e:
        print(f"Error seeding data: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == '__main__':
    add_more_data()
