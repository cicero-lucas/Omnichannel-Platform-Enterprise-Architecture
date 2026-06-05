from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
import redis.asyncio as aioredis
import json
import os

app = FastAPI(title="Recommendation Engine", version="1.0.0")

redis_client: aioredis.Redis = None

@app.on_event("startup")
async def startup():
    global redis_client
    redis_client = aioredis.from_url(
        os.getenv("REDIS_URL", "redis://localhost:6379"),
        password=os.getenv("REDIS_PASSWORD"),
        decode_responses=True,
    )

@app.on_event("shutdown")
async def shutdown():
    await redis_client.close()


# ─── Schemas ──────────────────────────────────────────────────────────────────

class RecommendationItem(BaseModel):
    product_id: str
    score: float
    reason: str

class RecommendationResponse(BaseModel):
    customer_id: str
    recommendations: List[RecommendationItem]
    model: str
    cached: bool


# ─── Collaborative Filtering ──────────────────────────────────────────────────

class CollaborativeFilteringModel:
    """
    Simplified user-item matrix collaborative filtering.
    Em produção: substituir por modelo treinado com SageMaker (ALS, Neural CF).
    """

    def __init__(self, interaction_matrix: np.ndarray, product_ids: List[str]):
        self.matrix = interaction_matrix
        self.product_ids = product_ids
        self.similarity = cosine_similarity(interaction_matrix)

    def recommend(self, user_idx: int, top_k: int = 10) -> List[tuple]:
        similar_users = np.argsort(self.similarity[user_idx])[::-1][1:11]
        scores = np.zeros(len(self.product_ids))

        for similar_user in similar_users:
            weight = self.similarity[user_idx][similar_user]
            scores += weight * self.matrix[similar_user]

        # Zera produtos já comprados pelo usuário
        scores[self.matrix[user_idx] > 0] = 0

        top_indices = np.argsort(scores)[::-1][:top_k]
        return [(self.product_ids[i], float(scores[i])) for i in top_indices if scores[i] > 0]


# ─── Endpoints ────────────────────────────────────────────────────────────────

@app.get("/recommendations/{customer_id}", response_model=RecommendationResponse)
async def get_recommendations(customer_id: str, top_k: int = 10):
    cache_key = f"recommendations:{customer_id}"
    cached = await redis_client.get(cache_key)

    if cached:
        data = json.loads(cached)
        return RecommendationResponse(**data, cached=True)

    # Em produção: busca embedding do customer no feature store
    recommendations = await _generate_recommendations(customer_id, top_k)

    response = RecommendationResponse(
        customer_id=customer_id,
        recommendations=recommendations,
        model="collaborative-filtering-v2",
        cached=False,
    )

    await redis_client.setex(cache_key, 3600, response.model_dump_json())
    return response


@app.post("/recommendations/invalidate/{customer_id}")
async def invalidate_cache(customer_id: str):
    await redis_client.delete(f"recommendations:{customer_id}")
    return {"invalidated": True}


@app.get("/health")
async def health():
    return {"status": "ok"}


async def _generate_recommendations(customer_id: str, top_k: int) -> List[RecommendationItem]:
    # Stub — em produção carrega modelo do S3/SageMaker endpoint
    mock_products = [f"prod_{i:04d}" for i in range(1, 101)]
    scores = np.random.dirichlet(np.ones(len(mock_products))) * 10

    top_indices = np.argsort(scores)[::-1][:top_k]
    return [
        RecommendationItem(
            product_id=mock_products[i],
            score=round(float(scores[i]), 4),
            reason="collaborative",
        )
        for i in top_indices
    ]
