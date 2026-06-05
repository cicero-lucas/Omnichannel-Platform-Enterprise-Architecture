import boto3
import pandas as pd
import psycopg2
import logging
import os
import json
from io import StringIO
from datetime import datetime, timedelta
from typing import Iterator

logger = logging.getLogger(__name__)

AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
S3_BUCKET = os.getenv("S3_RAW_BUCKET", "omnichannel-raw-events")
DB_URL = os.getenv("DATABASE_URL", "postgresql://platform:platform_secret@localhost:5432/omnichannel")


# ─── Extractor ────────────────────────────────────────────────────────────────

class S3EventExtractor:
    def __init__(self):
        self.s3 = boto3.client("s3", region_name=AWS_REGION)

    def extract(self, prefix: str, date: datetime) -> Iterator[pd.DataFrame]:
        """Extrai eventos do S3 em chunks para evitar OOM."""
        date_prefix = f"{prefix}/{date.strftime('%Y/%m/%d')}/"
        paginator = self.s3.get_paginator("list_objects_v2")

        for page in paginator.paginate(Bucket=S3_BUCKET, Prefix=date_prefix):
            for obj in page.get("Contents", []):
                response = self.s3.get_object(Bucket=S3_BUCKET, Key=obj["Key"])
                content = response["Body"].read().decode("utf-8")

                records = [json.loads(line) for line in content.strip().split("\n") if line]
                if records:
                    yield pd.DataFrame(records)


# ─── Transformer ──────────────────────────────────────────────────────────────

class OrderEventTransformer:
    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df[df["eventType"] == "order.created"].copy()
        if df.empty:
            return df

        payload_df = pd.json_normalize(df["payload"])
        df = pd.concat([df[["eventId", "occurredAt", "correlationId"]], payload_df], axis=1)

        df["occurred_at"] = pd.to_datetime(df["occurredAt"])
        df["total_amount"] = pd.to_numeric(df["totalAmount"], errors="coerce").fillna(0)
        df["item_count"] = df["items"].apply(lambda x: len(x) if isinstance(x, list) else 0)

        return df[[
            "eventId", "orderId", "customerId", "channel",
            "total_amount", "item_count", "status", "occurred_at",
        ]].rename(columns={
            "eventId": "event_id",
            "orderId": "order_id",
            "customerId": "customer_id",
            "occurred_at": "created_at",
        })


# ─── Loader ───────────────────────────────────────────────────────────────────

class PostgresLoader:
    def __init__(self):
        self.conn = psycopg2.connect(DB_URL)

    def load(self, df: pd.DataFrame, table: str) -> int:
        if df.empty:
            return 0

        cursor = self.conn.cursor()
        buffer = StringIO()
        df.to_csv(buffer, index=False, header=False)
        buffer.seek(0)

        cursor.copy_expert(
            f"COPY {table} ({','.join(df.columns)}) FROM STDIN WITH CSV",
            buffer,
        )
        self.conn.commit()
        rows = cursor.rowcount
        cursor.close()
        return rows

    def close(self):
        self.conn.close()


# ─── Orchestration ────────────────────────────────────────────────────────────

def run_orders_etl(target_date: datetime = None):
    if target_date is None:
        target_date = datetime.utcnow() - timedelta(days=1)

    logger.info(f"Starting orders ETL for {target_date.date()}")

    extractor = S3EventExtractor()
    transformer = OrderEventTransformer()
    loader = PostgresLoader()

    total_loaded = 0
    try:
        for chunk in extractor.extract("order-events", target_date):
            transformed = transformer.transform(chunk)
            rows = loader.load(transformed, "analytics.orders_fact")
            total_loaded += rows
            logger.info(f"Loaded {rows} rows (total: {total_loaded})")
    finally:
        loader.close()

    logger.info(f"ETL completed. Total rows loaded: {total_loaded}")
    return total_loaded


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_orders_etl()
