from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import ProductBatch, BatchEvent
from pydantic import BaseModel
import hashlib

router = APIRouter()

class CreateBatchRequest(BaseModel):
    batch_id: str
    product_name: str

class AddEventRequest(BaseModel):
    location: str
    handler: str

@router.post("/batch")
def create_batch(req: CreateBatchRequest, db: Session = Depends(get_db)):
    batch = db.query(ProductBatch).filter(ProductBatch.id == req.batch_id).first()
    if batch:
        raise HTTPException(status_code=400, detail="Batch already exists")
    
    new_batch = ProductBatch(id=req.batch_id, product_name=req.product_name)
    db.add(new_batch)
    db.commit()
    
    # Create genesis block
    genesis_str = f"{req.batch_id}|genesis"
    gen_hash = hashlib.sha256(genesis_str.encode()).hexdigest()
    
    db.add(BatchEvent(
        batch_id=req.batch_id,
        location="Origin",
        handler="Manufacturer",
        previous_hash="0",
        current_hash=gen_hash
    ))
    db.commit()
    return {"message": "Batch created", "batch_id": req.batch_id}


@router.post("/batch/{batch_id}/event")
def add_event(batch_id: str, req: AddEventRequest, db: Session = Depends(get_db)):
    batch = db.query(ProductBatch).filter(ProductBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
        
    last_event = db.query(BatchEvent).filter(BatchEvent.batch_id == batch_id).order_by(BatchEvent.id.desc()).first()
    
    prev_hash = last_event.current_hash if last_event else "0"
    content_str = f"{batch_id}|{req.location}|{req.handler}|{prev_hash}"
    curr_hash = hashlib.sha256(content_str.encode()).hexdigest()
    
    new_event = BatchEvent(
        batch_id=batch_id,
        location=req.location,
        handler=req.handler,
        previous_hash=prev_hash,
        current_hash=curr_hash
    )
    db.add(new_event)
    db.commit()
    
    return {"message": "Event recorded", "hash": curr_hash}


@router.get("/batch/{batch_id}/verify")
def verify_batch(batch_id: str, db: Session = Depends(get_db)):
    events = db.query(BatchEvent).filter(BatchEvent.batch_id == batch_id).order_by(BatchEvent.id.asc()).all()
    if not events:
        raise HTTPException(status_code=404, detail="Batch not found")
        
    is_valid = True
    for i in range(1, len(events)):
        prev_event = events[i-1]
        curr_event = events[i]
        
        # Verify previous hash link
        if curr_event.previous_hash != prev_event.current_hash:
            is_valid = False
            break
            
        # Recompute current hash
        expected_content = f"{batch_id}|{curr_event.location}|{curr_event.handler}|{curr_event.previous_hash}"
        expected_hash = hashlib.sha256(expected_content.encode()).hexdigest()
        if curr_event.current_hash != expected_hash:
            is_valid = False
            break
            
    return {
        "batch_id": batch_id,
        "is_authentic": is_valid,
        "events_count": len(events),
        "events": [
            {
                "location": e.location, 
                "handler": e.handler, 
                "timestamp": e.timestamp.isoformat() if e.timestamp else None,
                "hash": e.current_hash
            } for e in events
        ]
    }
