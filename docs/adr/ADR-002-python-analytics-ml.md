# ADR-002: Python para Analytics, ML e Data Engineering

**Status:** Aceito
**Data:** 2024-01-15
**Autores:** Data & AI Team

---

## Contexto

A plataforma precisa de capacidades analíticas avançadas: recomendações personalizadas,
detecção de fraude em tempo real, previsão de demanda e pipelines ETL de alto volume.
Essas workloads são CPU-bound e dependem de bibliotecas científicas especializadas.

## Decisão

Utilizar **Python 3.11 com FastAPI** para todos os serviços analíticos e de ML:
Recommendation Engine, Analytics Service, Fraud Detection, Forecast Service e ETL Pipeline.

## Justificativa

- **Ecossistema científico**: NumPy, Pandas, Scikit-learn, Prophet, PyTorch — sem equivalente em outras linguagens
- **ML/AI**: integração nativa com SageMaker SDK, Hugging Face, LangChain
- **FastAPI**: performance comparável ao Node.js para APIs, async nativo, OpenAPI automático
- **Data Engineering**: AWS Glue usa Python (PySpark), awswrangler para S3/Athena
- **Velocidade de experimentação**: notebooks Jupyter, iteração rápida de modelos
- **Comunidade**: maior comunidade de data science e ML do mundo

## Alternativas Consideradas

| Alternativa | Motivo da Rejeição |
|---|---|
| Node.js para ML | Ecossistema ML imaturo (tensorflow.js limitado) |
| Java/Spark | Overhead para serviços de baixa latência, verbosidade |
| R | Não adequado para APIs de produção |

## Consequências

- **Positivas**: acesso ao melhor ecossistema de ML, velocidade de experimentação
- **Negativas**: GIL limita paralelismo CPU (mitigado com múltiplos workers uvicorn)
- **Integração**: comunicação com Node.js via Kafka (assíncrono) e REST (síncrono)
- **Deploy**: containers Python são maiores — mitigado com multi-stage Dockerfile

## Padrão de Integração Node.js ↔ Python

```
Node.js (Order Service)
    │
    ├─── Kafka: order.created ──────────► Python (Fraud Detection) — assíncrono
    │                                          │
    │                                          └─► Kafka: fraud.alert ──► Node.js (Order Service)
    │
    └─── HTTP: POST /fraud/check ───────► Python (Fraud Detection) — síncrono (crítico)
```
