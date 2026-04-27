"""
Shipments router — tracks active shipments, ETAs, and rerouting.
"""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from database import SessionLocal, get_db
from models import Shipment, ShipmentCheckpoint
import hashlib

router = APIRouter()


def _load_shipments(limit=500):
    db = SessionLocal()
    try:
        rows = db.execute(
            text("SELECT * FROM shipments ORDER BY created_at DESC LIMIT :lim"),
            {"lim": limit}
        ).mappings().all()
        return [
            {
                "id": row["id"],
                "origin_hub": row["origin_hub"],
                "destination_hub": row["destination_hub"],
                "current_hub": row.get("current_hub"),
                "cargo_type": row.get("cargo_type", "General"),
                "cargo_value": float(row.get("cargo_value", 0)),
                "priority": row.get("priority", "Medium"),
                "expected_eta": str(row["expected_eta"]) if row.get("expected_eta") else None,
                "days_in_transit": int(row.get("days_in_transit", 0)),
                "status": row.get("status", "in_transit"),
            }
            for row in rows
        ]
    finally:
        db.close()


@router.get("/")
def list_shipments(
    priority: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 100,
):
    result = _load_shipments(limit)
    if priority:
        result = [s for s in result if s["priority"].lower() == priority.lower()]
    if status:
        result = [s for s in result if s["status"].lower() == status.lower()]

    total = len(result)
    in_transit = sum(1 for s in result if s["status"] == "in_transit")
    delayed = sum(1 for s in result if s["status"] == "delayed")
    delivered = sum(1 for s in result if s["status"] == "delivered")
    on_time_rate = round((1 - delayed / max(total, 1)) * 100, 1)

    return {
        "shipments": result,
        "total": total,
        "in_transit": in_transit,
        "delayed": delayed,
        "delivered": delivered,
        "on_time_rate": on_time_rate,
    }


@router.get("/stats")
def shipment_stats():
    shipments = _load_shipments(500)
    total = len(shipments)
    by_priority = {}
    by_status = {}
    by_cargo = {}
    total_value = 0

    for s in shipments:
        by_priority[s["priority"]] = by_priority.get(s["priority"], 0) + 1
        by_status[s["status"]] = by_status.get(s["status"], 0) + 1
        by_cargo[s["cargo_type"]] = by_cargo.get(s["cargo_type"], 0) + 1
        total_value += s["cargo_value"]

    delayed = by_status.get("delayed", 0)
    return {
        "total": total,
        "on_time_rate": round((1 - delayed / max(total, 1)) * 100, 1),
        "total_cargo_value": round(total_value, 2),
        "by_priority": by_priority,
        "by_status": by_status,
        "by_cargo_type": by_cargo,
    }


@router.get("/{shipment_id}")
def get_shipment(shipment_id: str, db: Session = Depends(get_db)):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    checkpoints = (
        db.query(ShipmentCheckpoint)
        .filter(ShipmentCheckpoint.shipment_id == shipment_id)
        .order_by(ShipmentCheckpoint.id.asc())
        .all()
    )

    return {
        "shipment": {
            "id": shipment.id,
            "origin_hub": shipment.origin_hub,
            "destination_hub": shipment.destination_hub,
            "current_hub": shipment.current_hub,
            "cargo_type": shipment.cargo_type,
            "cargo_value": shipment.cargo_value,
            "priority": shipment.priority,
            "expected_eta": shipment.expected_eta.isoformat() if shipment.expected_eta else None,
            "days_in_transit": shipment.days_in_transit,
            "status": shipment.status,
        },
        "checkpoints": [
            {
                "hub_id": c.hub_id,
                "handler": c.handler,
                "event_type": c.event_type,
                "timestamp": c.timestamp.isoformat() if c.timestamp else None,
                "hash": c.current_hash,
            }
            for c in checkpoints
        ],
        "is_authentic": _verify_chain(checkpoints, shipment_id),
    }


def _verify_chain(checkpoints, shipment_id):
    if len(checkpoints) < 2:
        return True
    for i in range(1, len(checkpoints)):
        prev = checkpoints[i - 1]
        curr = checkpoints[i]
        if curr.previous_hash != prev.current_hash:
            return False
        expected = f"{shipment_id}|{curr.hub_id}|{curr.handler}|{curr.previous_hash}"
        if curr.current_hash != hashlib.sha256(expected.encode()).hexdigest():
            return False
    return True


class AddCheckpointRequest(BaseModel):
    hub_id: str
    handler: str
    event_type: str = "arrival"


@router.post("/{shipment_id}/checkpoint")
def add_checkpoint(shipment_id: str, req: AddCheckpointRequest, db: Session = Depends(get_db)):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    last = (
        db.query(ShipmentCheckpoint)
        .filter(ShipmentCheckpoint.shipment_id == shipment_id)
        .order_by(ShipmentCheckpoint.id.desc())
        .first()
    )
    prev_hash = last.current_hash if last else "0"
    content = f"{shipment_id}|{req.hub_id}|{req.handler}|{prev_hash}"
    curr_hash = hashlib.sha256(content.encode()).hexdigest()

    db.add(ShipmentCheckpoint(
        shipment_id=shipment_id, hub_id=req.hub_id, handler=req.handler,
        event_type=req.event_type, previous_hash=prev_hash, current_hash=curr_hash,
    ))
    shipment.current_hub = req.hub_id
    db.commit()
    return {"message": "Checkpoint recorded", "hash": curr_hash}
