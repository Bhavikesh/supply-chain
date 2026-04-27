import sqlite3
import re

def init_db():
    conn = sqlite3.connect('resilio.db')
    cursor = conn.cursor()
    cursor.executescript("""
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

    CREATE TABLE IF NOT EXISTS inventories (
        inventory_id TEXT PRIMARY KEY,
        warehouse_id TEXT,
        product_id TEXT,
        stock_level INTEGER,
        reorder_point INTEGER,
        inventory_status TEXT,
        risk_level TEXT,
        last_updated DATETIME
    );

    CREATE TABLE IF NOT EXISTS factories (
        factory_id TEXT PRIMARY KEY,
        factory_name TEXT,
        country TEXT,
        city TEXT,
        tier TEXT,
        risk_level TEXT,
        production_capacity INTEGER,
        industry TEXT,
        created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS disruption_alerts (
        alert_id TEXT PRIMARY KEY,
        warehouse_id TEXT,
        alert_type TEXT,
        severity TEXT,
        affected_industry TEXT,
        description TEXT,
        created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS risk_predictions (
        prediction_id TEXT PRIMARY KEY,
        shipment_id TEXT,
        predicted_risk TEXT,
        risk_score REAL,
        prediction_model TEXT,
        predicted_delay_days INTEGER,
        recommendation TEXT,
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
                # ignore duplicate errors if data was already inserted
                if "UNIQUE constraint failed" not in str(e):
                    print(f"Error on: {stmt[:100]}... {e}")
                
    conn.commit()
    conn.close()

if __name__ == '__main__':
    init_db()
    print("Database setup complete.")
