from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import hubs, risk, alerts, simulation, copilot, auth, realtime, my_chain, predictive, shipments
from database import engine
import models

import logging

logger = logging.getLogger("resilio")

try:
    models.Base.metadata.create_all(bind=engine)
except Exception as exc:
    logger.warning("Could not run create_all at startup (will retry on first request): %s", exc)

app = FastAPI(
    title="Resilio — Smart Supply Chain Logistics API",
    description="Backend API for transit network risk analysis, shipment tracking, disruption prediction, and dynamic rerouting",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://supply-chain-01.vercel.app",
        "https://supply-chain-01.vercel.app/",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_origin_regex="https://.*\.vercel\.app",  # 🔥 VERY IMPORTANT
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(hubs.router, prefix="/api/hubs", tags=["Transit Hubs"])
app.include_router(shipments.router, prefix="/api/shipments", tags=["Shipments"])
app.include_router(risk.router, prefix="/api/risk", tags=["Risk Analysis"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["Alerts"])
app.include_router(simulation.router, prefix="/api/simulation", tags=["Simulation"])
app.include_router(copilot.router, prefix="/api/copilot", tags=["AI Copilot"])
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(realtime.router, prefix="/api/realtime", tags=["Real-Time Data"])
app.include_router(my_chain.router, prefix="/api/my", tags=["My Fleet"])
app.include_router(predictive.router, prefix="/api/predictive", tags=["Predictive Risk"])

# Keep backward-compatible /api/suppliers alias pointing to hubs
app.include_router(hubs.router, prefix="/api/suppliers", tags=["Suppliers (Legacy)"])


@app.get("/")
def root():
    return {
        "app": "Resilio Smart Supply Chain Logistics",
        "version": "2.0.0",
        "status": "operational",
    }


@app.get("/health")
def health():
    return {"status": "healthy", "service": "resilio-logistics-api"}


if __name__ == "__main__":
    import uvicorn
    import os
    port = int(os.environ.get("PORT", 10000))
    uvicorn.run(app, host="0.0.0.0", port=port)
