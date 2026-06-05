import boto3
import os
import time
import logging
from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel
from typing import List, Optional
from datetime import date

logger = logging.getLogger(__name__)
app = FastAPI(title="Analytics Service", version="1.0.0")

AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
ATHENA_DATABASE = os.getenv("ATHENA_DATABASE", "omnichannel_datalake")
ATHENA_OUTPUT = os.getenv("ATHENA_OUTPUT_BUCKET", "s3://omnichannel-athena-results/")

athena = boto3.client("athena", region_name=AWS_REGION)


# ─── Schemas ──────────────────────────────────────────────────────────────────

class SalesMetrics(BaseModel):
    date: str
    total_orders: int
    total_revenue: float
    avg_ticket: float
    channel: str

class TopProduct(BaseModel):
    product_id: str
    name: str
    units_sold: int
    revenue: float
    category: str

class CustomerMetrics(BaseModel):
    new_customers: int
    returning_customers: int
    churn_rate: float
    avg_ltv: float
    tier_distribution: dict


# ─── Athena Query Helper ──────────────────────────────────────────────────────

def run_athena_query(sql: str) -> List[dict]:
    response = athena.start_query_execution(
        QueryString=sql,
        QueryExecutionContext={"Database": ATHENA_DATABASE},
        ResultConfiguration={"OutputLocation": ATHENA_OUTPUT},
    )
    execution_id = response["QueryExecutionId"]

    # Poll até completar (em produção: usar async + SQS notification)
    for _ in range(30):
        status = athena.get_query_execution(QueryExecutionId=execution_id)
        state = status["QueryExecution"]["Status"]["State"]
        if state == "SUCCEEDED":
            break
        if state in ("FAILED", "CANCELLED"):
            raise HTTPException(500, f"Athena query {state}")
        time.sleep(2)

    results = athena.get_query_results(QueryExecutionId=execution_id)
    rows = results["ResultSet"]["Rows"]
    headers = [col["VarCharValue"] for col in rows[0]["Data"]]

    return [
        {headers[i]: col.get("VarCharValue", "") for i, col in enumerate(row["Data"])}
        for row in rows[1:]
    ]


# ─── Endpoints ────────────────────────────────────────────────────────────────

@app.get("/analytics/sales", response_model=List[SalesMetrics])
async def get_sales_metrics(
    start_date: date = Query(...),
    end_date: date = Query(...),
    channel: Optional[str] = None,
):
    channel_filter = f"AND channel = '{channel}'" if channel else ""
    sql = f"""
        SELECT
            DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
            COUNT(*) AS total_orders,
            SUM(total_amount) AS total_revenue,
            AVG(total_amount) AS avg_ticket,
            channel
        FROM orders
        WHERE created_at BETWEEN DATE '{start_date}' AND DATE '{end_date}'
          AND status NOT IN ('CANCELLED', 'REFUNDED')
          {channel_filter}
        GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d'), channel
        ORDER BY date DESC
    """
    rows = run_athena_query(sql)
    return [SalesMetrics(**r) for r in rows]


@app.get("/analytics/top-products", response_model=List[TopProduct])
async def get_top_products(
    start_date: date = Query(...),
    end_date: date = Query(...),
    limit: int = 10,
):
    sql = f"""
        SELECT
            oi.product_id,
            oi.name,
            SUM(oi.quantity) AS units_sold,
            SUM(oi.unit_price * oi.quantity) AS revenue,
            oi.category
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        WHERE o.created_at BETWEEN DATE '{start_date}' AND DATE '{end_date}'
          AND o.status NOT IN ('CANCELLED', 'REFUNDED')
        GROUP BY oi.product_id, oi.name, oi.category
        ORDER BY revenue DESC
        LIMIT {limit}
    """
    rows = run_athena_query(sql)
    return [TopProduct(**r) for r in rows]


@app.get("/analytics/customers", response_model=CustomerMetrics)
async def get_customer_metrics(
    start_date: date = Query(...),
    end_date: date = Query(...),
):
    # Stub — em produção executa queries Athena reais
    return CustomerMetrics(
        new_customers=1250,
        returning_customers=3800,
        churn_rate=0.042,
        avg_ltv=1850.00,
        tier_distribution={"BRONZE": 0.55, "SILVER": 0.28, "GOLD": 0.12, "DIAMOND": 0.05},
    )


@app.get("/health")
async def health():
    return {"status": "ok"}
