FROM python:3.11-slim AS builder
WORKDIR /app
RUN pip install --upgrade pip
COPY apps/fraud-detection/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

FROM python:3.11-slim AS production
WORKDIR /app
RUN groupadd -r appuser && useradd -r -g appuser appuser
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --chown=appuser:appuser apps/fraud-detection/src ./src
USER appuser
EXPOSE 8002
HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8002/health')"
CMD ["uvicorn", "src.api.main:app", "--host", "0.0.0.0", "--port", "8002", "--workers", "2"]
