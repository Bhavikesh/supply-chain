import sqlite3
import re

def init_db():
    conn = sqlite3.connect('resilio.db')
    cursor = conn.cursor()
    cursor.executescript("""
    CREATE TABLE IF NOT EXISTS suppliers (
        supplier_id TEXT PRIMARY KEY,
        supplier_name TEXT,
        country TEXT,
        reliability_score REAL,
        risk_score REAL,
        lead_time_days INTEGER,
        cost_per_unit REAL,
        industry TEXT,
        supplier_tier TEXT,
        risk_level TEXT,
        created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS products (
        product_id TEXT PRIMARY KEY,
        product_name TEXT,
        industry TEXT,
        tier TEXT,
        risk_level TEXT,
        category TEXT,
        supplier_id TEXT,
        unit_cost REAL,
        created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS warehouses (
        warehouse_id TEXT PRIMARY KEY,
        warehouse_name TEXT,
        country TEXT,
        city TEXT,
        tier TEXT,
        risk_level TEXT,
        capacity INTEGER,
        industry_supported TEXT,
        created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS routes (
        route_id TEXT PRIMARY KEY,
        origin_warehouse_id TEXT,
        destination_warehouse_id TEXT,
        transport_mode TEXT,
        distance_km INTEGER,
        transit_time_days INTEGER,
        cost REAL,
        risk_level TEXT,
        route_status TEXT,
        created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS shipments (
        shipment_id TEXT PRIMARY KEY,
        product_id TEXT,
        origin_warehouse_id TEXT,
        destination_warehouse_id TEXT,
        route_id TEXT,
        quantity INTEGER,
        shipment_status TEXT,
        delay_days INTEGER,
        risk_level TEXT,
        created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS traceability_records (
        trace_id TEXT PRIMARY KEY,
        product_id TEXT,
        supplier_id TEXT,
        shipment_id TEXT,
        warehouse_id TEXT,
        trace_stage TEXT,
        status TEXT,
        event_time DATETIME,
        location TEXT,
        created_at DATETIME
    );
    """)
    conn.commit()

    # Apply seed data
    with open('real_world_seed_data.sql', 'r') as f:
        sql = f.read()

    # sqlite doesn't know NOW(), replace with 'now'
    sql = re.sub(r'\bNOW\(\)', r"datetime('now')", sql)
    
    # Just split by semicolons and execute inserts
    statements = sql.split(';')
    for stmt in statements:
        if stmt.strip():
            try:
                cursor.execute(stmt)
            except Exception as e:
                print(f"Error on: {stmt[:100]}... {e}")
                
    conn.commit()
    conn.close()

if __name__ == '__main__':
    init_db()
    print("Database setup complete.")
