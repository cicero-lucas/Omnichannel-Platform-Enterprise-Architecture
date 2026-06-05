# 🌸 Omnichannel Platform — Enterprise Architecture

> Plataforma orientada a eventos para ecossistema omnichannel de varejo e beleza.
> Inspirada nas práticas de engenharia do Nubank, iFood, Mercado Livre e Amazon.

[![CI/CD](https://github.com/org/omnichannel-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/org/omnichannel-platform/actions)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=omnichannel&metric=coverage)](https://sonarcloud.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 📐 Visão Geral da Arquitetura

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          CLIENTS / CHANNELS                                  │
│   [Web/Next.js]  [Mobile App]  [PDV/Loja Física]  [Marketplace]  [B2B API] │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │ HTTPS/TLS
┌──────────────────────────────────▼──────────────────────────────────────────┐
│                    AWS WAF + CloudFront + Route53                            │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
┌──────────────────────────────────▼──────────────────────────────────────────┐
│                    API GATEWAY (Node.js / Fastify)                           │
│         Rate Limiting │ Auth JWT │ Circuit Breaker │ Load Balancing          │
└────┬──────────┬──────────┬──────────┬──────────┬──────────┬─────────────────┘
     │          │          │          │          │          │
┌────▼──┐ ┌────▼──┐ ┌─────▼─┐ ┌─────▼─┐ ┌─────▼─┐ ┌─────▼──────┐
│ Auth  │ │Cust.  │ │ Order │ │ Cart  │ │Notif. │ │  [outros]  │
│Service│ │Service│ │Service│ │Service│ │Service│ │            │
│Node.js│ │Node.js│ │Node.js│ │Node.js│ │Node.js│ │            │
└───────┘ └───────┘ └───┬───┘ └───────┘ └───────┘ └────────────┘
                         │
              ┌──────────▼──────────────────────────────────┐
              │           APACHE KAFKA (MSK)                  │
              │  order.created │ payment.approved │ ...       │
              │  customer.updated │ recommendation.generated  │
              └──────┬──────────────────────┬────────────────┘
                     │                      │
          ┌──────────▼──────┐    ┌──────────▼──────────────┐
          │  Recommendation │    │   Analytics Service      │
          │  Engine (Python)│    │   (Python / FastAPI)     │
          └─────────────────┘    └──────────────────────────┘
          ┌─────────────────┐    ┌──────────────────────────┐
          │ Fraud Detection │    │   ETL / Data Pipeline    │
          │    (Python)     │    │       (Python)           │
          └─────────────────┘    └──────────────────────────┘

PERSISTÊNCIA:
  PostgreSQL (RDS Multi-AZ) │ DynamoDB │ Redis (ElastiCache) │ S3 (Data Lake)

OBSERVABILIDADE:
  OpenTelemetry → CloudWatch │ New Relic │ Jaeger (Tracing)
```

---

## 🏗️ Stack Tecnológica

| Camada | Tecnologia | Justificativa |
|---|---|---|
| API / Transacional | Node.js + NestJS | I/O non-blocking, alta concorrência, ecossistema maduro |
| Analytics / ML | Python + FastAPI | Ecossistema científico (pandas, sklearn, torch), processamento vetorial |
| Mensageria | Apache Kafka (MSK) | Throughput >1M msg/s, replay, event sourcing |
| Cache | Redis (ElastiCache) | Sub-ms latency, estruturas de dados ricas |
| OLTP | PostgreSQL (RDS) | ACID, particionamento, extensões (pgvector) |
| NoSQL | DynamoDB | Escala infinita, single-digit ms, serverless |
| Object Storage | S3 | Data lake, artefatos, backups |
| Container Orchestration | EKS (Kubernetes) | Auto-scaling, self-healing, multi-AZ |
| IaC | Terraform | Reproducibilidade, state management, módulos |
| CI/CD | GitHub Actions | Native integration, matrix builds, OIDC AWS |
| Observabilidade | OpenTelemetry + New Relic | Vendor-agnostic, traces distribuídos |

---

## 📁 Estrutura do Monorepo

```
omnichannel-platform/
├── apps/
│   ├── api-gateway/              # Node.js — Fastify + rate limiting + circuit breaker
│   ├── auth-service/             # Node.js — JWT, OAuth2, refresh tokens
│   ├── customer-service/         # Node.js — DDD, CQRS, event sourcing
│   ├── order-service/            # Node.js — Saga pattern, transações distribuídas
│   ├── cart-service/             # Node.js — Redis-first, sessão distribuída
│   ├── notification-service/     # Node.js — SES, SNS, WebSocket
│   ├── recommendation-engine/    # Python — Collaborative filtering, embeddings
│   ├── analytics-service/        # Python — FastAPI, Athena, métricas de negócio
│   ├── fraud-detection/          # Python — ML real-time, feature store
│   ├── forecast-service/         # Python — Prophet, demanda e estoque
│   └── etl-pipeline/             # Python — Glue jobs, transformações S3→RDS
├── packages/
│   ├── shared-types/             # TypeScript types compartilhados
│   ├── kafka-client/             # Wrapper Kafka com retry/DLQ
│   └── observability/            # OpenTelemetry setup compartilhado
├── infra/
│   ├── terraform/                # IaC completo AWS
│   └── k8s/                      # Manifests Kubernetes (Kustomize)
├── docs/
│   ├── adr/                      # Architecture Decision Records
│   └── diagrams/                 # Diagramas textuais e C4
└── .github/workflows/            # CI/CD pipelines
```

---

## 🚀 Quick Start

```bash
# Pré-requisitos: Docker, Node.js 20+, Python 3.11+, AWS CLI

# 1. Clone e instale dependências
git clone https://github.com/org/omnichannel-platform
cd omnichannel-platform
npm install  # instala workspaces

# 2. Suba infraestrutura local
docker-compose up -d  # Kafka, PostgreSQL, Redis, Zookeeper

# 3. Rode migrations
npm run db:migrate --workspace=apps/customer-service

# 4. Inicie serviços Node.js
npm run dev --workspace=apps/api-gateway
npm run dev --workspace=apps/customer-service
npm run dev --workspace=apps/order-service

# 5. Inicie serviços Python
cd apps/recommendation-engine && uvicorn src.api.main:app --reload
cd apps/analytics-service && uvicorn src.api.main:app --reload
```

---

## 📊 KPIs Técnicos (SLOs de Produção)

| Métrica | Target | Crítico |
|---|---|---|
| API Gateway P99 Latency | < 200ms | > 500ms |
| Order Service P99 | < 500ms | > 1s |
| Kafka Consumer Lag | < 1000 msgs | > 10000 msgs |
| Recommendation Engine P95 | < 100ms | > 300ms |
| Availability (todos serviços) | 99.9% | < 99.5% |
| Error Rate | < 0.1% | > 1% |
| Throughput (eventos/dia) | 10M+ | — |
| RTO (Recovery Time Objective) | < 15min | — |
| RPO (Recovery Point Objective) | < 5min | — |

---

## 🔐 Segurança

- JWT RS256 com rotação de chaves via Secrets Manager
- mTLS entre microsserviços internos
- IAM Roles com least privilege por serviço
- Secrets nunca em variáveis de ambiente — sempre AWS Secrets Manager
- WAF com regras OWASP Top 10
- SAST/DAST no pipeline CI/CD (SonarQube + OWASP ZAP)
- Criptografia em repouso (KMS) e em trânsito (TLS 1.3)

---

## 📋 ADRs (Architecture Decision Records)

| # | Decisão | Status |
|---|---|---|
| ADR-001 | Node.js para serviços transacionais | Aceito |
| ADR-002 | Python para analytics e ML | Aceito |
| ADR-003 | Kafka como backbone de eventos | Aceito |
| ADR-004 | DynamoDB para sessões e carrinho | Aceito |
| ADR-005 | Hexagonal Architecture em todos os serviços | Aceito |
| ADR-006 | CQRS com Event Sourcing no Order Service | Aceito |
| ADR-007 | Terraform para IaC | Aceito |

Ver detalhes em [docs/adr/](docs/adr/)

---

## 👥 Times e Ownership

| Serviço | Time | Linguagem |
|---|---|---|
| api-gateway, auth-service | Platform Engineering | Node.js |
| customer-service, order-service | Commerce Core | Node.js |
| cart-service, notification-service | Customer Experience | Node.js |
| recommendation-engine, analytics-service | Data & AI | Python |
| fraud-detection, forecast-service | Risk & Intelligence | Python |
| etl-pipeline | Data Engineering | Python |
| infra/terraform, infra/k8s | SRE / DevOps | HCL / YAML |
