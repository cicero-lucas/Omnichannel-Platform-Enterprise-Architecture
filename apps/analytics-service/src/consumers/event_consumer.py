import asyncio
import json
import logging
import os
import boto3
from aiokafka import AIOKafkaConsumer
from datetime import datetime

logger = logging.getLogger(__name__)

KAFKA_BROKERS = os.getenv("KAFKA_BROKERS", "localhost:9092")
S3_BUCKET = os.getenv("S3_RAW_BUCKET", "omnichannel-raw-events")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")

s3 = boto3.client("s3", region_name=AWS_REGION)

TOPICS = [
    "order.created",
    "order.updated",
    "payment.approved",
    "customer.created",
    "customer.updated",
]


async def consume_and_persist():
    """
    Consome todos os eventos de negócio e persiste no S3 Data Lake
    em formato particionado por data para consulta via Athena.
    """
    consumer = AIOKafkaConsumer(
        *TOPICS,
        bootstrap_servers=KAFKA_BROKERS,
        group_id="analytics-service-group",
        auto_offset_reset="earliest",
        enable_auto_commit=False,
        value_deserializer=lambda v: json.loads(v.decode("utf-8")),
    )

    await consumer.start()
    buffer: list[dict] = []
    FLUSH_SIZE = 100

    try:
        async for msg in consumer:
            event = msg.value
            event["_topic"] = msg.topic
            event["_partition"] = msg.partition
            event["_offset"] = msg.offset
            buffer.append(event)

            if len(buffer) >= FLUSH_SIZE:
                await _flush_to_s3(buffer, msg.topic)
                buffer.clear()
                await consumer.commit()
    finally:
        if buffer:
            await _flush_to_s3(buffer, "mixed")
        await consumer.stop()


async def _flush_to_s3(events: list[dict], topic: str):
    now = datetime.utcnow()
    key = f"{topic}/{now.strftime('%Y/%m/%d/%H')}/{now.timestamp()}.ndjson"
    body = "\n".join(json.dumps(e) for e in events)

    s3.put_object(
        Bucket=S3_BUCKET,
        Key=key,
        Body=body.encode("utf-8"),
        ContentType="application/x-ndjson",
    )
    logger.info(f"Flushed {len(events)} events to s3://{S3_BUCKET}/{key}")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(consume_and_persist())
