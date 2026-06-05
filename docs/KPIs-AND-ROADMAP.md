# KPIs Técnicos & Roadmap Evolutivo

## SLOs de Produção

### Disponibilidade
| Serviço | SLO | SLA Contratual |
|---|---|---|
| API Gateway | 99.95% | 99.9% |
| Order Service | 99.9% | 99.5% |
| Customer Service | 99.9% | 99.5% |
| Recommendation Engine | 99.5% | 99.0% |
| Analytics Service | 99.0% | 98.0% |

### Latência (P99)
| Endpoint | Target | Alerta | Crítico |
|---|---|---|---|
| GET /customers/:id | 50ms | 150ms | 300ms |
| POST /orders | 300ms | 700ms | 1500ms |
| GET /cart | 20ms | 50ms | 100ms |
| POST /auth/login | 200ms | 500ms | 1000ms |
| GET /recommendations/:id | 80ms | 200ms | 500ms |
| POST /fraud/check | 80ms | 150ms | 300ms |

### Throughput
| Métrica | Baseline | Peak | Capacidade Máxima |
|---|---|---|---|
| Requisições/segundo (API GW) | 500 | 5000 | 50000 |
| Eventos Kafka/dia | 5M | 20M | 100M |
| Pedidos/hora | 1000 | 10000 | 50000 |
| Recomendações geradas/hora | 50000 | 200000 | 1M |

### Qualidade de Código
| Métrica | Target |
|---|---|
| Cobertura de testes (Node.js) | ≥ 80% |
| Cobertura de testes (Python) | ≥ 75% |
| SonarQube Quality Gate | Passed |
| Vulnerabilidades críticas | 0 |
| Code Duplication | < 3% |

---

## Roadmap Evolutivo

### Q1 2024 — Foundation (MVP)
- [x] Microsserviços core: Customer, Order, Cart, Auth
- [x] Kafka backbone com tópicos principais
- [x] Infraestrutura EKS + RDS + ElastiCache
- [x] CI/CD pipeline básico
- [x] Observabilidade: logs + métricas básicas

### Q2 2024 — Intelligence
- [ ] Recommendation Engine v1 (collaborative filtering)
- [ ] Fraud Detection v1 (IsolationForest)
- [ ] Analytics Service com Athena
- [ ] ETL Pipeline S3 → RDS
- [ ] Tracing distribuído (Jaeger/New Relic)

### Q3 2024 — Scale & Resilience
- [ ] Forecast Service (Prophet)
- [ ] Event Sourcing completo no Order Service
- [ ] Chaos Engineering (AWS Fault Injection Simulator)
- [ ] Multi-region (us-east-1 + sa-east-1)
- [ ] Feature Flags (AWS AppConfig)

### Q4 2024 — Advanced AI
- [ ] Recommendation Engine v2 (Neural CF com SageMaker)
- [ ] Fraud Detection v2 (Graph Neural Networks)
- [ ] LLM para atendimento ao cliente (Bedrock)
- [ ] Real-time personalization (< 50ms)
- [ ] A/B testing framework

### 2025 — Platform Maturity
- [ ] Service Mesh (Istio/AWS App Mesh)
- [ ] GraphQL Federation
- [ ] Data Mesh architecture
- [ ] FinOps dashboard
- [ ] Self-service developer portal

---

## Estratégia de Custos AWS (Estimativa Mensal)

| Serviço | Ambiente Dev | Staging | Produção |
|---|---|---|---|
| EKS (nodes) | $150 | $400 | $2000 |
| RDS PostgreSQL | $50 | $200 | $800 |
| MSK Kafka | $100 | $300 | $1500 |
| ElastiCache Redis | $30 | $100 | $500 |
| S3 + Athena | $20 | $50 | $300 |
| CloudFront + WAF | $10 | $30 | $200 |
| **Total estimado** | **~$360** | **~$1080** | **~$5300** |

Otimizações:
- Spot Instances para workloads ML (economia de 70%)
- Reserved Instances para RDS/ElastiCache (economia de 40%)
- S3 Intelligent-Tiering para data lake
- MSK Serverless para ambientes não-produção

---

## Versão Resumida para Entrevista Técnica

### "Me fale sobre a arquitetura"

> Projetei uma plataforma omnichannel event-driven para varejo e beleza, processando
> 10M+ eventos/dia. A arquitetura usa Node.js/NestJS para serviços transacionais
> (I/O-bound, alta concorrência) e Python/FastAPI para analytics e ML (CPU-bound,
> ecossistema científico). O backbone é Apache Kafka no AWS MSK com 12 tópicos,
> particionamento por customerId para garantir ordering, retry com backoff exponencial
> e DLQ. Infraestrutura cloud-native na AWS: EKS para orquestração, RDS Multi-AZ,
> ElastiCache Redis e S3 como data lake. Cada serviço segue Hexagonal Architecture
> com DDD, CQRS e Event Sourcing no Order Service. Observabilidade com OpenTelemetry
> (traces, métricas, logs) integrado ao New Relic. CI/CD com GitHub Actions, deploy
> Blue/Green no EKS, SonarQube e Trivy no pipeline. SLO de 99.9% de disponibilidade
> com P99 < 200ms no API Gateway.

### Perguntas frequentes

**Por que Node.js e Python juntos?**
> Node.js é superior para I/O-bound (APIs, proxies, event streaming). Python é
> superior para CPU-bound (ML, analytics, ETL). Usar cada um no seu domínio
> maximiza eficiência. A comunicação é via Kafka (assíncrono) e REST (síncrono).

**Como garante consistência distribuída?**
> Saga pattern no Order Service: cada etapa publica evento, falha dispara compensação.
> Idempotência via eventId UUID no header Kafka. Event Sourcing como fonte da verdade.

**Como escala para picos?**
> HPA no Kubernetes (CPU/memória), Kafka consumer groups com rebalanceamento automático,
> Redis para cache de sessão e recomendações, read replicas no RDS para queries analíticas.

**Como detecta fraude em tempo real?**
> Dois caminhos: síncrono (HTTP < 100ms) para decisão imediata no checkout,
> assíncrono (Kafka) para análise profunda pós-pedido. Modelo IsolationForest
> treinado com dados históricos, features: valor, horário, frequência, device.
