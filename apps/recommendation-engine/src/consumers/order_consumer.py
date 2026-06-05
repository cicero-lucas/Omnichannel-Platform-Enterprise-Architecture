import asyncio
import json
import logging
import os
from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from uuid import uuid4
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

KAFKA_BROKERS = os.getenv("KAFKA_BROKERS", "localhost:9092")
GROUP_ID = "recommendation-engine-group"


async def consume_order_events():
    """
    Consome order.created e payment.approved para atualizar
    o modelo de recomendação em near real-time.
    """
    consumer = AIOKafkaConsumer(
        "order.created",
        "payment.approved",
        bootstrap_servers=KAFKA_BROKERS,
        group_id=GROUP_ID,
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
            try:
                await _process_event(msg.value, producer)
                await consumer.commit()
            except Exception as e:
                logger.error(f"Failed to process event: {e}, sending to DLQ")
                await _send_to_dlq(producer, msg, str(e))
                await consumer.commit()
    finally:
        await consumer.stop()
        await producer.stop()


async def _process_event(event: dict, producer: AIOKafkaProducer):
    event_type = event.get("eventType")
    payload = event.get("payload", {})
    customer_id = payload.get("customerId")

    if not customer_id:
        return

    if event_type == "order.created":
        # Atualiza interaction matrix com novos itens comprados
        items = payload.get("items", [])
        logger.info(f"Updating interactions for customer {customer_id} with {len(items)} items")
        await _update_interaction_store(customer_id, items)

    # Publica recomendação gerada
    recommendation_event = {
        "eventId": str(uuid4()),
        "eventType": "recommendation.generated",
        "eventVersion": "1.0",
        "occurredAt": datetime.utcnow().isoformat(),
        "correlationId": event.get("correlationId", str(uuid4())),
        "source": "recommendation-engine",
        "payload": {
            "customerId": customer_id,
            "recommendations": [],  # preenchido pelo modelo real
            "model": "collaborative-filtering-v2",
            "generatedAt": datetime.utcnow().isoformat(),
            "expiresAt": (datetime.utcnow() + timedelta(hours=24)).isoformat(),
        },
    }

    await producer.send("recommendation.generated", recommendation_event)


async def _update_interaction_store(customer_id: str, items: list):
    # Em produção: atualiza feature store (DynamoDB ou Redis)
    logger.debug(f"Updating feature store for {customer_id}")


async def _send_to_dlq(producer: AIOKafkaProducer, msg, reason: str):
    dlq_event = {
        "originalTopic": msg.topic,
        "originalOffset": msg.offset,
        "originalPartition": msg.partition,
        "reason": reason,
        "timestamp": datetime.utcnow().isoformat(),
        "value": msg.value,
    }
    await producer.send(f"{msg.topic}.DLQ", dlq_event)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(consume_order_events())
