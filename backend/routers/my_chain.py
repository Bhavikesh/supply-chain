"""
/api/my/* — per-user supply chain management.

Endpoints:
  GET    /api/my/chain            – full recursive multi-tier chain for the user
  POST   /api/my/chain/suppliers  – add a hub to user's chain
  PATCH  /api/my/chain/suppliers/{supplier_id} – pause / resume a hub
  DELETE /api/my/chain/suppliers/{supplier_id} – remove a hub
  GET    /api/my/catalog          – search global hub catalog
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from models import CompanySupplier, User
from routers.hubs import _load_hubs, _load_routes

router = APIRouter()


class AddSupplierRequest(BaseModel):
    email: str
    name: str = ""
    company: str = ""
    supplier_id: str


class UpdateStatusRequest(BaseModel):
    email: str
    status: str


def _resolve_or_create_user(db: Session, email: str, name: str = "", company: str = "") -> User:
    email_normalized = (email or "").strip().lower()
    if not email_normalized:
        raise HTTPException(status_code=400, detail="email is required")

    user = db.query(User).filter(User.email == email_normalized).first()
    if user:
        changed = False
        if name and (user.name or "") != name:
            user.name = name
            changed = True
        if company and (user.company or "") != company:
            user.company = company
            changed = True
        if changed:
            db.commit()
            db.refresh(user)
        return user

    user = User(
        name=name or email_normalized.split("@")[0],
        email=email_normalized,
        company=company or "",
        is_google=True,
        hashed_password=None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _load_hub_catalog() -> dict[str, dict]:
    """Load hub catalog from transit_hubs table."""
    hubs = _load_hubs()
    return {h["id"]: h for h in hubs}


def _recursive_chain(user: User, db: Session) -> dict:
    rows = (
        db.query(CompanySupplier)
        .filter(CompanySupplier.user_id == user.id, CompanySupplier.status != "removed")
        .all()
    )
    if not rows:
        return {"suppliers": [], "links": [], "direct_supplier_ids": [], "total": 0}

    catalog = _load_hub_catalog()
    routes = _load_routes()

    direct_map = {r.supplier_id: r.status for r in rows}
    direct_map = {sid: st for sid, st in direct_map.items() if sid in catalog}
    if not direct_map:
        return {"suppliers": [], "links": [], "direct_supplier_ids": [], "total": 0}

    links = [{"source": r["source"], "target": r["target"],
              "strength": r["reliability"]} for r in routes]

    tier_map = {sid: 1 for sid in direct_map}
    visited = {}
    queue = list(direct_map.keys())

    while queue:
        sid = queue.pop(0)
        if sid in visited:
            continue
        hub = catalog.get(sid)
        if hub:
            visited[sid] = {
                **hub,
                "user_tier": tier_map.get(sid, 99),
                "chain_status": direct_map.get(sid, "inherited"),
            }
        for link in links:
            if link["target"] == sid:
                source = link["source"]
                if source not in visited and source not in queue:
                    tier_map[source] = tier_map.get(sid, 1) + 1
                    queue.append(source)

    result_ids = set(visited.keys())
    visible_links = [lnk for lnk in links if lnk["source"] in result_ids and lnk["target"] in result_ids]

    user_node_id = f"user_company_{user.id}"
    visited[user_node_id] = {
        "id": user_node_id,
        "name": user.company or f"{user.name}'s Company",
        "country": "Local",
        "industry": "Your Company",
        "tier": 0, "riskScore": 0,
        "user_tier": 0, "chain_status": "active",
    }
    for sid in direct_map:
        visible_links.append({"source": sid, "target": user_node_id, "strength": 1.0})

    return {
        "suppliers": list(visited.values()),
        "links": visible_links,
        "direct_supplier_ids": list(direct_map.keys()),
        "total": len(visited),
    }


@router.get("/chain")
def get_my_chain(email: str = Query(...), name: str = Query(""), company: str = Query(""), db: Session = Depends(get_db)):
    user = _resolve_or_create_user(db, email=email, name=name, company=company)
    return _recursive_chain(user, db)


@router.post("/chain/suppliers")
def add_supplier(body: AddSupplierRequest, db: Session = Depends(get_db)):
    user = _resolve_or_create_user(db, email=body.email, name=body.name, company=body.company)
    catalog = _load_hub_catalog()
    if body.supplier_id not in catalog:
        raise HTTPException(status_code=404, detail="Hub not found in catalog")

    existing = db.query(CompanySupplier).filter(
        CompanySupplier.user_id == user.id,
        CompanySupplier.supplier_id == body.supplier_id,
    ).first()
    if existing:
        if existing.status == "removed":
            existing.status = "active"
            db.commit()
            return {"message": "Hub re-added", "supplier": catalog[body.supplier_id]}
        return {"message": "Already in chain", "supplier": catalog[body.supplier_id]}

    db.add(CompanySupplier(user_id=user.id, supplier_id=body.supplier_id, status="active"))
    db.commit()
    return {"message": "Hub added", "supplier": catalog[body.supplier_id]}


@router.patch("/chain/suppliers/{supplier_id}")
def update_supplier_status(supplier_id: str, body: UpdateStatusRequest, db: Session = Depends(get_db)):
    if body.status not in ("active", "paused"):
        raise HTTPException(status_code=400, detail="Status must be 'active' or 'paused'")
    user = _resolve_or_create_user(db, email=body.email)
    row = db.query(CompanySupplier).filter(
        CompanySupplier.user_id == user.id,
        CompanySupplier.supplier_id == supplier_id,
        CompanySupplier.status != "removed",
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Hub not in chain")
    row.status = body.status
    db.commit()
    return {"message": f"Hub {body.status}", "supplier_id": supplier_id}


@router.delete("/chain/suppliers/{supplier_id}")
def remove_supplier(supplier_id: str, email: str = Query(...), db: Session = Depends(get_db)):
    user = _resolve_or_create_user(db, email=email)
    row = db.query(CompanySupplier).filter(
        CompanySupplier.user_id == user.id,
        CompanySupplier.supplier_id == supplier_id,
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Hub not in chain")
    row.status = "removed"
    db.commit()
    return {"message": "Hub removed", "supplier_id": supplier_id}


@router.get("/catalog")
def search_catalog(
    email: str = Query(...), name: str = Query(""), company: str = Query(""),
    q: Optional[str] = None, db: Session = Depends(get_db),
):
    user = _resolve_or_create_user(db, email=email, name=name, company=company)
    existing = {
        r.supplier_id for r in db.query(CompanySupplier).filter(
            CompanySupplier.user_id == user.id, CompanySupplier.status != "removed",
        )
    }
    catalog = list(_load_hub_catalog().values())
    results = catalog
    if q:
        ql = q.lower()
        results = [h for h in results if ql in h["name"].lower() or ql in h["country"].lower()]
    return {
        "suppliers": [{**h, "already_added": h["id"] in existing} for h in results],
        "total": len(results),
    }
