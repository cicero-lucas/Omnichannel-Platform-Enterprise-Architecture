# ─── Stage 1: Build ───────────────────────────────────────────────────────────
FROM python:3.11-slim AS builder
WORKDIR /app

RUN pip install --upgrade pip && pip install poetry
COPY apps/recommendation-engine/pyproject.toml apps/recommendation-engine/poetry.lock ./
RUN poetry export -f requirements.txt --output requirements.txt --without-hashes

# ─── Stage 2: Production ──────────────────────────────────────────────────────
FROM python:3.11-slim AS production
WORKDIR /app

# Security: non-root user
RUN groupadd -r appuser && useradd -r -g appuser appuser

COPY --from=builder /app/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=appuser:appuser apps/recommendation-engine/src ./src

USER appuser

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8001/health')"

CMD ["uvicorn", "src.api.main:app", "--host", "0.0.0.0", "--port", "8001", "--workers", "4"]
