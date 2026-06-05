from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List
import pandas as pd
from prophet import Prophet
import boto3
import json
import os
import logging
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)
app = FastAPI(title="Forecast Service", version="1.0.0")

S3_BUCKET = os.getenv("S3_MODELS_BUCKET", "omnichannel-ml-models")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
s3 = boto3.client("s3", region_name=AWS_REGION)


# ─── Schemas ──────────────────────────────────────────────────────────────────

class ForecastRequest(BaseModel):
    product_id: str
    horizon_days: int = 30

class ForecastPoint(BaseModel):
    date: str
    predicted_demand: float
    lower_bound: float
    upper_bound: float

class ForecastResponse(BaseModel):
    product_id: str
    forecast: List[ForecastPoint]
    model_version: str
    generated_at: str


# ─── Forecast Engine ──────────────────────────────────────────────────────────

class DemandForecaster:
    def __init__(self, product_id: str):
        self.product_id = product_id
        self.model = Prophet(
            yearly_seasonality=True,
            weekly_seasonality=True,
            daily_seasonality=False,
            changepoint_prior_scale=0.05,
        )

    def fit(self, historical_data: pd.DataFrame) -> None:
        """historical_data deve ter colunas 'ds' (date) e 'y' (demand)."""
        self.model.fit(historical_data)

    def predict(self, horizon_days: int) -> pd.DataFrame:
        future = self.model.make_future_dataframe(periods=horizon_days)
        forecast = self.model.predict(future)
        return forecast[["ds", "yhat", "yhat_lower", "yhat_upper"]].tail(horizon_days)

    @staticmethod
    def load_historical_data(product_id: str) -> pd.DataFrame:
        """Em produção: busca do S3 data lake ou Athena."""
        dates = pd.date_range(end=datetime.utcnow(), periods=365, freq="D")
        demand = (
            50
            + 20 * pd.Series(range(365)).apply(lambda x: abs((x % 7) - 3))  # weekly pattern
            + pd.Series([abs(hash(f"{product_id}{d}")) % 15 for d in dates])  # noise
        )
        return pd.DataFrame({"ds": dates, "y": demand.values})


# ─── Endpoints ────────────────────────────────────────────────────────────────

@app.post("/forecast", response_model=ForecastResponse)
async def generate_forecast(req: ForecastRequest):
    try:
        historical = DemandForecaster.load_historical_data(req.product_id)
        forecaster = DemandForecaster(req.product_id)
        forecaster.fit(historical)
        predictions = forecaster.predict(req.horizon_days)

        forecast_points = [
            ForecastPoint(
                date=row["ds"].strftime("%Y-%m-%d"),
                predicted_demand=max(0, round(row["yhat"], 2)),
                lower_bound=max(0, round(row["yhat_lower"], 2)),
                upper_bound=max(0, round(row["yhat_upper"], 2)),
            )
            for _, row in predictions.iterrows()
        ]

        return ForecastResponse(
            product_id=req.product_id,
            forecast=forecast_points,
            model_version="prophet-v1",
            generated_at=datetime.utcnow().isoformat(),
        )
    except Exception as e:
        logger.error(f"Forecast failed for {req.product_id}: {e}")
        raise HTTPException(500, f"Forecast generation failed: {str(e)}")


@app.get("/health")
async def health():
    return {"status": "ok"}
