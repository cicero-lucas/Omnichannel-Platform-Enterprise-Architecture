import asyncio
import json
import logging
import os
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional
import numpy as np
from sklearn.ensemble import IsolationForest
import joblib
from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from uuid import uuid4
from datetime import datetime

logger = logging.getLogger(__name__)
app = FastAPI(title="Fraud Detection Service", version="1.0.0")

KAFKA_BROKERS = os.getenv("KAFKA_BROKERS", "localhost:9092")
MODEL_PATH = os.getenv("MODEL_PATH", "/models/fraud_model.joblib")


# ─── Feature Engineering ──────────────────────────────────────────────────────

def extract_features(payload: dict) -> np.ndarray:
    """
    Extrai features do evento de pedido para o modelo de detecção de fraude.
    Em produção: enriquece com feature store (histórico do cliente, device fingerprint).
    """
    items = payload.get("items", [])
    total = payload.get("totalAmount", 0)
    num_items = len(items)
    avg_price = total / num_items if num_items > 0 else 0
    hour_of_day = datetime.utcnow().hour
    is_night = 1 if hour_of_day < 6 or hour_of_day > 22 else 0

    return np.array([[
        total,
        num_items,
        avg_price,
        is_night,
        hour_of_day,
    ]])


# ─── Model ────────────────────────────────────────────────────────────────────

class FraudModel:
    def __init__(self):
        try:
            self.model = joblib.load(MODEL_PATH)
        except FileNotFoundError:
            logger.warning("Model not found, using default IsolationForest")
            self.model = IsolationForest(contamination=0.05, random_state=42)
            # Em produção: treina com dados históricos do S3

    def predict(self, features: np.ndarray) -> tuple[bool, float]:
        score = self.model.decision_function(features)[0]
        is_fraud = self.model.predict(features)[0] == -1
        confidence = float(1 - (score + 0.5))  # normaliza para [0,1]
        return is_fraud, round(confidence, 4)


fraud_model = FraudModel()


# ─── Schemas ──────────────────────────────────────────────────────────────────

class FraudCheckRequest(BaseModel):
    order_id: str
    customer_id: str
    total_amount: float
    items: List[dict]
    channel: str

class FraudCheckResponse(BaseModel):
    order_id: str
    is_fraud: bool
    confidence: float
    action: str  # APPROVE | REVIEW | BLOCK


# ─── REST Endpoint (síncrono — chamado pelo order-service) ────────────────────

@app.post("/fraud/check", response_model=FraudCheckResponse)
async def check_fraud(req: FraudCheckRequest):
    features = extract_features(req.model_dump())
    is_fraud, confidence = fraud_model.predict(features)

    action = "APPROVE"
    if is_fraud and confidence > 0.8:
        action = "BLOCK"
    elif is_fraud or confidence > 0.5:
        action = "REVIEW"

    return FraudCheckResponse(
        order_id=req.order_id,
        is_fraud=is_fraud,
        confidence=confidence,
        action=action,
    )


@app.get("/health")
async def health():
    return {"status": "ok"}


# ─── Kafka Consumer (assíncrono — processa order.created) ─────────────────────

async def consume_orders():
    consumer = AIOKafkaConsumer(
        "order.created",
        bootstrap_servers=KAFKA_BROKERS,
        group_id="fraud-detection-group",
        auto_offset_reset="latest",
        enable_auto_commit=False,
        value_deserializer=lambda v: json.loads(v.decode("utf-8")),
    )
    producer = AIOKafkaProducer(
        bootstrap_servers=KAFKA_BROKERS,
        value_serializer=lambda v: json.dumps(v).encode("utf-8"),
        enable_idempotence=True,
    )

    await consumer.start()
    await producer.start()

    try:
        async for msg in consumer:
            payload = msg.value.get("payload", {})
            features = extract_features(payload)
            is_fraud, confidence = fraud_model.predict(features)

            if is_fraud and confidence > 0.7:
                alert = {
                    "eventId": str(uuid4()),
                    "eventType": "fraud.alert",
                    "occurredAt": datetime.utcnow().isoformat(),
                    "source": "fraud-detection",
                    "payload": {
                        "orderId": payload.get("orderId"),
                        "customerId": payload.get("customerId"),
                        "confidence": confidence,
                        "action": "BLOCK" if confidence > 0.8 else "REVIEW",
                    },
                }
                await producer.send("fraud.alert", alert)
                logger.warning(f"Fraud alert sent for order {payload.get('orderId')}")

            await consumer.commit()
    finally:
        await consumer.stop()
        await producer.stop()
