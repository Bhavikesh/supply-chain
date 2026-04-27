from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional
from sqlalchemy import text
from database import SessionLocal

router = APIRouter()


@router.get("/{supplier_id}/mitigate")
def mitigate_supplier_failure(supplier_id: str):
    """
    PS6: Automated Mitigation Module
    Decision Matrix comparing the original supplier vs alternatives based on:
    Unit Cost, Lead Time, Reliability Score.
    Output: 'Recommended Alternative' and 'Switching vs Disruption Cost'
    """
    suppliers = _load_suppliers()
    original = next((s for s in suppliers if s["id"] == supplier_id), None)
    
    if not original:
        raise HTTPException(status_code=404, detail="Supplier not found")
        
    industry = original.get("industry")
    alternatives = [s for s in suppliers if s["id"] != supplier_id and s.get("industry") == industry]
    
    if not alternatives:
        return {
            "original_supplier": original.get("name"),
            "status": "No Alternatives",
            "message": "Critical Bottleneck: No alternative suppliers found in the same industry."
        }
    
    # Constants for calculation
    VOLUME = 100000 # Assume 100k units needed for calculations
    LOST_SALES_PER_DAY = 50000 # $50k per day of delay
    
    orig_unit_cost = original.get("costPerUnit", sum(s.get("costPerUnit", 10) for s in suppliers)/len(suppliers))
    orig_lead_time = original.get("leadTimeDays", 14)
    
    scored_alts = []
    for alt in alternatives:
        alt_unit_cost = alt.get("costPerUnit", orig_unit_cost * 1.05) # backup is usually more expensive
        alt_lead_time = alt.get("leadTimeDays", 21)
        alt_reliability = 100 - alt.get("riskScore", 50) # Invert risk score to get Reliability Score
        
        # Calculate Switching Cost (Cost Diff * Volume)
        cost_diff = alt_unit_cost - orig_unit_cost
        switching_cost = max(0, cost_diff * VOLUME)
        
        # Calculate Disruption Cost (Delay days * daily lost sales)
        # If alt takes longer than original, you lose sales for the gap. 
        # If the original completely failed, technically delay is infinite, but we compare against typical lead time.
        added_delay = max(0, alt_lead_time - orig_lead_time)
        disruption_cost = added_delay * LOST_SALES_PER_DAY
        
        total_impact = switching_cost + disruption_cost
        
        # We want the lowest impact & highest reliability. 
        # Create a combined score where lower is better
        decision_score = total_impact - (alt_reliability * 1000)
        
        scored_alts.append({
            "supplier_id": alt["id"],
            "name": alt["name"],
            "unit_cost": alt_unit_cost,
            "lead_time_days": alt_lead_time,
            "reliability_score": alt_reliability,
            "switching_cost": switching_cost,
            "disruption_cost": disruption_cost,
            "total_impact_cost": total_impact,
            "decision_score": decision_score
        })
        
    # Sort alternatives by decision score (lowest is best)
    scored_alts.sort(key=lambda x: x["decision_score"])
    
    recommended = scored_alts[0]
    
    return {
        "original_supplier": {
            "id": original["id"],
            "name": original["name"],
            "unit_cost": orig_unit_cost,
            "lead_time_days": orig_lead_time,
        },
        "recommended_alternative": recommended,
        "all_alternatives": scored_alts,
        "assumptions": {
            "volume_units": VOLUME,
            "lost_sales_per_day": LOST_SALES_PER_DAY
        }
    }


def _normalize_score(value, default=0):
    if value is None:
        return default
    try:
        score = float(value)
    except (TypeError, ValueError):
        return default
    if score <= 1:
        score *= 100
    return max(0, min(100, int(round(score))))


def _load_suppliers():
    db = SessionLocal()
    try:
        supplier_rows = db.execute(
            text(
                """
                SELECT supplier_id, supplier_name, country, reliability_score, risk_score, lead_time_days, cost_per_unit
                FROM suppliers
                ORDER BY supplier_name
                """
            )
        ).mappings().all()

        prediction_rows = [] # Obsolete in new schema
        
        latest_prediction = {}

        result = []
        for row in supplier_rows:
            sid = str(row["supplier_id"])
            pred = latest_prediction.get(sid, {})

            reliability = _normalize_score(row.get("reliability_score"), 70)
            weather = _normalize_score(pred.get("weather_risk"), 30)
            political = _normalize_score(pred.get("political_risk"), 30)
            base = _normalize_score(row.get("risk_score"), 40)
            predicted = _normalize_score(pred.get("disruption_probability"), base)

            result.append(
                {
                    "id": sid,
                    "name": row.get("supplier_name") or sid,
                    "country": row.get("country") or "Unknown",
                    "industry": f"{row.get('country') or 'Global'} Operations",
                    "tier": 1,
                    "riskScore": max(base, predicted),
                    "geopoliticalRisk": political,
                    "disasterRisk": weather,
                    "transportRisk": max(0, min(100, int(round((100 - reliability + weather) / 2)))),
                    "financialStability": reliability,
                    "concentration": "High" if (row.get("lead_time_days") or 0) >= 20 else "Medium",
                    "leadTimeDays": row.get("lead_time_days") or 0,
                    "cost": float(row.get("cost_per_unit") or 100.0),
                }
            )

        return result
    finally:
        db.close()


def _load_links(suppliers):
    name_to_id = {str(s["name"]).strip().lower(): str(s["id"]) for s in suppliers if s.get("name")}
    if not name_to_id:
        return []

    db = SessionLocal()
    try:
        routes = db.execute(
            text("""
            SELECT 
                w_orig.warehouse_name as source_name, 
                w_dest.warehouse_name as target_name, 
                r.risk_level
            FROM routes r
            JOIN warehouses w_orig ON r.origin_warehouse_id = w_orig.warehouse_id
            JOIN warehouses w_dest ON r.destination_warehouse_id = w_dest.warehouse_id
            """)
        ).mappings().all()
    finally:
        db.close()

    links = []
    seen = set()
    for row in routes:
        orig = str(row.get("source_name", ""))
        dest = str(row.get("target_name", ""))
        
        orig_clean = orig.replace(" Primary Facility", "").replace(" Assembly", "").strip().lower()
        dest_clean = dest.replace(" Primary Facility", "").replace(" Assembly", "").strip().lower()
        
        source = name_to_id.get(orig_clean)
        target = name_to_id.get(dest_clean)
        
        if not source or not target or source == target:
            continue

        edge = (source, target)
        if edge in seen:
            continue
        seen.add(edge)

        risk_level = str(row.get("risk_level") or "Low").lower()
        if risk_level == "high":
            reliability = 30
        elif risk_level == "medium":
            reliability = 60
        else:
            reliability = 90
        links.append({"source": source, "target": target, "strength": max(0.1, min(1.0, reliability / 100.0))})

    return links


@router.get("/")
def list_suppliers(
    industry: Optional[str] = None,
    min_risk: Optional[int] = None,
    max_risk: Optional[int] = None,
    tier: Optional[int] = None,
):
    result = _load_suppliers()
    if industry:
        result = [s for s in result if s["industry"].lower() == industry.lower()]
    if min_risk is not None:
        result = [s for s in result if s["riskScore"] >= min_risk]
    if max_risk is not None:
        result = [s for s in result if s["riskScore"] <= max_risk]
    if tier is not None:
        result = [s for s in result if s["tier"] == tier]
    return {"suppliers": result, "total": len(result)}


@router.get("/{supplier_id}")
def get_supplier(supplier_id: str):
    suppliers = _load_suppliers()
    links = _load_links(suppliers)
    supplier = next((s for s in suppliers if s["id"] == supplier_id), None)
    if not supplier:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Supplier not found")
    links = [l for l in links if l["source"] == supplier_id or l["target"] == supplier_id]
    return {"supplier": supplier, "links": links}


@router.get("/{supplier_id}/dependencies")
def get_dependencies(supplier_id: str, depth: int = 2):
    suppliers = _load_suppliers()
    links = _load_links(suppliers)
    visited = set()
    result = []

    def traverse(sid, current_depth):
        if current_depth > depth or sid in visited:
            return
        visited.add(sid)
        supplier = next((s for s in suppliers if s["id"] == sid), None)
        if supplier:
            result.append({**supplier, "depth": current_depth})
        downstream = [l["target"] for l in links if l["source"] == sid]
        for next_sid in downstream:
            traverse(next_sid, current_depth + 1)

    traverse(supplier_id, 0)
    return {"supplier_id": supplier_id, "dependencies": result, "depth": depth}


@router.get("/stats/summary")
def supplier_stats():
    suppliers = _load_suppliers()
    total = len(suppliers)
    high_risk = sum(1 for s in suppliers if s["riskScore"] >= 70)
    medium_risk = sum(1 for s in suppliers if 40 <= s["riskScore"] < 70)
    low_risk = sum(1 for s in suppliers if s["riskScore"] < 40)
    avg_risk = sum(s["riskScore"] for s in suppliers) / total if total > 0 else 0
    return {
        "total": total,
        "high_risk": high_risk,
        "medium_risk": medium_risk,
        "low_risk": low_risk,
        "avg_risk": round(avg_risk, 1),
        "by_industry": {
            ind: len([s for s in suppliers if s["industry"] == ind])
            for ind in set(s["industry"] for s in suppliers)
        }
    }


@router.get("/stats/alternatives")
def list_alternative_suppliers(
    target_supplier_id: Optional[str] = None,
    industry: Optional[str] = None,
):
    suppliers = _load_suppliers()
    by_country = {}
    for supplier in suppliers:
        by_country.setdefault(supplier["country"], []).append(supplier)

    groups = []
    for supplier in suppliers:
        alternatives = [
            {
                "id": alt["id"],
                "name": alt["name"],
                "country": alt["country"],
                "riskScore": alt["riskScore"],
                "reliabilityScore": alt["financialStability"],
                "costIndex": int((alt["cost"] / max(supplier.get("cost", 100), 1)) * 100),
                "deliveryWeeks": max(1, int(alt.get("leadTimeDays", 7) / 7)),
                "transitRisk": "LOW" if alt["transportRisk"] < 30 else ("MEDIUM" if alt["transportRisk"] < 60 else "HIGH"),
                "notes": f"Lead time approx {alt.get('leadTimeDays', 7)} days.",
            }
            for alt in by_country.get(supplier["country"], [])
            if alt["id"] != supplier["id"]
        ]

        if not alternatives:
            continue

        groups.append(
            {
                "targetSupplierId": supplier["id"],
                "targetSupplierName": supplier["name"],
                "alternatives": alternatives[:5],
            }
        )

    if target_supplier_id:
        groups = [g for g in groups if g["targetSupplierId"] == target_supplier_id]

    if industry:
        industry_map = {s["id"]: s["industry"] for s in suppliers}
        groups = [
            g for g in groups
            if industry_map.get(g["targetSupplierId"], "").lower() == industry.lower()
        ]

    return {"alternatives": groups, "total": len(groups)}
