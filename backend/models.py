from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey, Float, Text
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    company = Column(String, nullable=True)
    country = Column(String, nullable=True)
    role = Column(String, nullable=True)
    hashed_password = Column(String, nullable=True)   # nullable for OAuth users
    is_google = Column(Boolean, default=False)
    reset_token = Column(String, nullable=True)
    reset_token_expires = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())


class CompanySupplier(Base):
    """Maps a user's company to hubs they have added to their chain."""
    __tablename__ = "company_suppliers"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    supplier_id = Column(String, nullable=False)   # references hub id (e.g. "HUB_001")
    status = Column(String, default="active", nullable=False)
    added_at = Column(DateTime, server_default=func.now())


# ── Transit Network Models ────────────────────────────────────────────────────


class TransitHub(Base):
    """Node in the global transit network: ports, warehouses, DCs, airports."""
    __tablename__ = "transit_hubs"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False, index=True)
    hub_type = Column(String, nullable=False, index=True)  # Port | Warehouse | Distribution_Center | Airport
    country = Column(String, nullable=False, index=True)
    region = Column(String, nullable=True)                  # e.g. "East Asia", "Northern Europe"
    lat = Column(Float, nullable=False, default=0.0)
    lng = Column(Float, nullable=False, default=0.0)
    capacity = Column(Integer, nullable=False, default=10000)          # TEU or equivalent units
    current_utilization = Column(Float, nullable=False, default=0.5)   # 0.0–1.0
    bottleneck_frequency = Column(Float, nullable=False, default=0.1)  # historical 0.0–1.0
    status = Column(String, nullable=False, default="operational")     # operational | congested | disrupted


class TransitRoute(Base):
    """Directed edge between two transit hubs — the core of the logistics network."""
    __tablename__ = "transit_routes"

    id = Column(Integer, primary_key=True, index=True)
    source_hub = Column(String, ForeignKey("transit_hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    target_hub = Column(String, ForeignKey("transit_hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    mode = Column(String, nullable=False, default="Ocean")   # Ocean | Air | Rail | Road
    transit_days = Column(Integer, nullable=False, default=7)
    cost_per_unit = Column(Float, nullable=False, default=100.0)       # USD per TEU
    current_congestion = Column(Float, nullable=False, default=0.2)    # 0.0–1.0
    weather_risk = Column(Float, nullable=False, default=0.1)          # 0.0–1.0
    reliability_score = Column(Float, nullable=False, default=0.85)    # 0.0–1.0
    status = Column(String, nullable=False, default="active")          # active | congested | disrupted


# ── Shipment Tracking ─────────────────────────────────────────────────────────


class Shipment(Base):
    """An active or historical shipment moving through the transit network."""
    __tablename__ = "shipments"

    id = Column(String, primary_key=True, index=True)
    origin_hub = Column(String, ForeignKey("transit_hubs.id"), nullable=False, index=True)
    destination_hub = Column(String, ForeignKey("transit_hubs.id"), nullable=False, index=True)
    current_hub = Column(String, ForeignKey("transit_hubs.id"), nullable=True, index=True)
    cargo_type = Column(String, nullable=False, default="General")
    cargo_value = Column(Float, nullable=False, default=50000.0)       # USD
    priority = Column(String, nullable=False, default="Medium")        # High | Medium | Low
    expected_eta = Column(DateTime, nullable=True)
    actual_eta = Column(DateTime, nullable=True)
    days_in_transit = Column(Integer, nullable=False, default=0)
    status = Column(String, nullable=False, default="in_transit")      # in_transit | delivered | delayed | rerouted
    is_compromised = Column(Boolean, default=False)
    created_at = Column(DateTime, server_default=func.now())


class ShipmentCheckpoint(Base):
    """Immutable hash-chained checkpoint for shipment traceability."""
    __tablename__ = "shipment_checkpoints"

    id = Column(Integer, primary_key=True, index=True)
    shipment_id = Column(String, ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False, index=True)
    hub_id = Column(String, ForeignKey("transit_hubs.id"), nullable=False)
    handler = Column(String, nullable=False)
    event_type = Column(String, nullable=False, default="arrival")  # arrival | departure | customs | inspection
    timestamp = Column(DateTime, server_default=func.now())
    previous_hash = Column(String, nullable=False)
    current_hash = Column(String, nullable=False)


# ── Disruption & Risk Models ─────────────────────────────────────────────────


class ActiveDisruption(Base):
    """Currently active disruption events affecting the transit network."""
    __tablename__ = "active_disruptions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    event_type = Column(String, nullable=False)       # weather | geopolitical | labor | infrastructure
    severity = Column(String, nullable=False)          # Critical | Moderate | Watch
    affected_hub_id = Column(String, ForeignKey("transit_hubs.id"), nullable=True)
    affected_route_id = Column(Integer, ForeignKey("transit_routes.id"), nullable=True)
    description = Column(Text, nullable=False)
    impact_radius_km = Column(Float, nullable=True)
    estimated_duration_days = Column(Integer, nullable=True)
    started_at = Column(DateTime, server_default=func.now())
    resolved_at = Column(DateTime, nullable=True)
    status = Column(String, nullable=False, default="active")  # active | resolved


class RouteRiskSnapshot(Base):
    """Feature-engineered route risk snapshot used by the predictive module."""
    __tablename__ = "route_risk_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    route_id = Column(Integer, nullable=False, index=True)
    source_hub_name = Column(String, nullable=False)
    target_hub_name = Column(String, nullable=False)
    mode = Column(String, nullable=False)
    weather_risk_score = Column(Float, nullable=False, default=0)
    congestion_score = Column(Float, nullable=False, default=0)
    geopolitical_risk_score = Column(Float, nullable=False, default=0)
    economic_risk_score = Column(Float, nullable=False, default=0)
    delay_history_score = Column(Float, nullable=False, default=0)
    disruption_probability = Column(Float, nullable=False, default=0)
    expected_delay_days = Column(Float, nullable=False, default=0)
    model_name = Column(String, nullable=False)
    model_accuracy = Column(Float, nullable=False, default=0)
    top_risk_factors = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), index=True)


class PredictiveRiskAlert(Base):
    """Early warning alerts generated by the predictive risk model."""
    __tablename__ = "predictive_risk_alerts"

    id = Column(Integer, primary_key=True, index=True)
    alert_type = Column(String, nullable=False, default="route")  # route | hub | shipment
    entity_id = Column(String, nullable=False, index=True)        # route_id or hub_id
    entity_name = Column(String, nullable=False)
    location = Column(String, nullable=False)
    severity = Column(String, nullable=False)
    disruption_probability = Column(Float, nullable=False)
    expected_delay_days = Column(Float, nullable=True)
    risk_factors = Column(Text, nullable=True)
    message = Column(Text, nullable=False)
    status = Column(String, nullable=False, default="active")
    created_at = Column(DateTime, server_default=func.now(), index=True)


# ── Historical Data for ML Training ──────────────────────────────────────────


class HistoricalShipment(Base):
    """Historical shipment data with actual delay labels for model training."""
    __tablename__ = "historical_shipments"

    id = Column(Integer, primary_key=True, index=True)
    route_id = Column(Integer, nullable=False, index=True)
    month = Column(Integer, nullable=False)          # 1–12
    season = Column(String, nullable=False)           # spring | summer | fall | winter
    weather_risk_score = Column(Float, nullable=False, default=0)
    hub_congestion = Column(Float, nullable=False, default=0)
    carrier_reliability = Column(Float, nullable=False, default=0.85)
    cargo_value = Column(Float, nullable=False, default=50000)
    priority = Column(String, nullable=False, default="Medium")
    actual_delay_days = Column(Integer, nullable=False, default=0)       # 0 = on-time
    is_delayed = Column(Boolean, nullable=False, default=False)          # delay > 0


class RouteTimeSeries(Base):
    """Daily congestion and weather readings per route for trend analysis."""
    __tablename__ = "route_time_series"

    id = Column(Integer, primary_key=True, index=True)
    route_id = Column(Integer, nullable=False, index=True)
    date = Column(DateTime, nullable=False, index=True)
    congestion_index = Column(Float, nullable=False, default=0.2)
    weather_risk_index = Column(Float, nullable=False, default=0.1)
    throughput_pct = Column(Float, nullable=False, default=0.8)   # actual vs capacity
