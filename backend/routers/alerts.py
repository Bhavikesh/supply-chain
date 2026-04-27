"""
Alerts router — transit-focused disruption and predictive alerts.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional
from sqlalchemy import text
from sqlalchemy.orm import Session

from database import get_db
from models import PredictiveRiskAlert, ActiveDisruption

router = APIRouter()


def _disruption_alerts(db: Session):
    """Load active disruption events as alerts."""
    rows = db.query(ActiveDisruption).filter(ActiveDisruption.status == "active").order_by(
        ActiveDisruption.started_at.desc()
    ).all()
    return [
        {
            "id": f"DISR-{row.id}",
            "type": row.severity.upper() if row.severity else "MODERATE",
            "title": row.name,
            "description": row.description,
            "supplier": row.affected_hub_id or "Network-wide",
            "supplierId": row.affected_hub_id,
            "industry": row.event_type.title(),
            "timestamp": row.started_at.isoformat() if row.started_at else None,
            "status": row.status,
            "affectedVolume": f"{row.impact_radius_km}km radius" if row.impact_radius_km else "N/A",
            "probability": 100,
            "riskFactors": [row.event_type],
            "estimated_duration": f"{row.estimated_duration_days} days" if row.estimated_duration_days else "Unknown",
        }
        for row in rows
    ]


def _predictive_alerts(db: Session):
    """Load predictive risk alerts."""
    rows = db.query(PredictiveRiskAlert).filter(
        PredictiveRiskAlert.status == "active"
    ).order_by(PredictiveRiskAlert.created_at.desc()).all()
    return [
        {
            "id": f"PRED-{row.id}",
            "type": row.severity,
            "title": f"{row.severity} Risk: {row.entity_name}",
            "description": row.message,
            "supplier": row.entity_name,
            "supplierId": row.entity_id,
            "industry": row.alert_type.title(),
            "timestamp": row.created_at.isoformat() if row.created_at else None,
            "status": row.status,
            "affectedVolume": "N/A",
            "probability": round(row.disruption_probability * 100) if row.disruption_probability else None,
            "riskFactors": row.risk_factors.split("|") if row.risk_factors else [],
            "expected_delay": f"{row.expected_delay_days:.1f} days" if row.expected_delay_days else None,
        }
        for row in rows
    ]


@router.get("/")
def list_alerts(
    status: Optional[str] = None,
    alert_type: Optional[str] = None,
    db: Session = Depends(get_db),
):
    result = _disruption_alerts(db) + _predictive_alerts(db)
    if status:
        result = [a for a in result if a["status"] == status]
    if alert_type:
        result = [a for a in result if a["type"] == alert_type]
    return {
        "alerts": result,
        "total": len(result),
        "critical": sum(1 for a in result if a["type"] == "CRITICAL"),
        "active": sum(1 for a in result if a["status"] == "active"),
    }


@router.get("/active")
def get_active_alerts(db: Session = Depends(get_db)):
    active = [a for a in (_disruption_alerts(db) + _predictive_alerts(db)) if a["status"] == "active"]
    return {"alerts": active, "count": len(active)}


@router.get("/{alert_id}")
def get_alert(alert_id: str, db: Session = Depends(get_db)):
    alerts = _disruption_alerts(db) + _predictive_alerts(db)
    alert = next((a for a in alerts if str(a["id"]) == str(alert_id)), None)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    return alert
