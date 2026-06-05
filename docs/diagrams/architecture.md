# Diagramas de Arquitetura

## 1. Fluxo Completo: Criação de Pedido

```
Cliente (App/Web)
    │
    │ POST /orders  (HTTPS/TLS 1.3)
    ▼
[AWS WAF + CloudFront]
    │
    ▼
[API Gateway — Node.js/Fastify]
    │  JWT validation
    │  Rate limiting (1000 req/min/customer)
    │  Circuit breaker
    ▼
[Order Service — Node.js/NestJS]
    │
    ├─1─► [Fraud Detection — Python/FastAPI]  ◄── síncrono (< 100ms)
    │         │ IsolationForest model
    │         └─► APPROVE / REVIEW / BLOCK
    │
    ├─2─► [PostgreSQL RDS]  ◄── persiste pedido
    │
    └─3─► [Kafka: order.created]
              │
              ├─► [Recommendation Engine — Python]
              │       │ Atualiza interaction matrix
              │       └─► [Kafka: recommendation.generated]
              │                   │
              │                   └─► [Notification Service — Node.js]
              │                               └─► SES (email) / SNS (SMS)
              │
              ├─► [Analytics Service — Python]
              │       └─► S3 Data Lake → Athena → Dashboard
              │
              └─► [Notification Service — Node.js]
                      └─► "Pedido recebido!" (email + push)
```

---

## 2. Fluxo de Autenticação

```
Cliente
    │ POST /auth/login {email, password}
    ▼
[API Gateway]
    │ (rota pública — sem JWT)
    ▼
[Auth Service — Node.js]
    │
    ├─► [Customer Service] ◄── valida credenciais via gRPC
    │
    ├─► [Redis] ◄── armazena refresh token (TTL 7 dias)
    │
    └─► Response: { accessToken (JWT RS256, 15min), refreshToken (UUID, httpOnly cookie) }

Requisições subsequentes:
    │ Authorization: Bearer <accessToken>
    ▼
[API Gateway]
    │ Verifica JWT (chave pública RS256 do Secrets Manager)
    │ Extrai: { sub, email, tier }
    ▼
[Microsserviço destino]
```

---

## 3. Arquitetura Hexagonal (Customer Service)

```
┌─────────────────────────────────────────────────────────┐
│                    PRESENTATION LAYER                    │
│  CustomerController (REST)  │  KafkaConsumer (events)   │
└──────────────────┬──────────────────────────────────────┘
                   │ DTOs
┌──────────────────▼──────────────────────────────────────┐
│                   APPLICATION LAYER                      │
│  CreateCustomerUseCase  │  GetCustomerUseCase            │
│  AddLoyaltyPointsUseCase │  UpdateCustomerUseCase        │
└──────────────────┬──────────────────────────────────────┘
                   │ Domain interfaces (ports)
┌──────────────────▼──────────────────────────────────────┐
│                     DOMAIN LAYER                         │
│  Customer (Aggregate Root)  │  CustomerRepository (port) │
│  CustomerTier (Value Object) │  Domain Events            │
└──────────────────┬──────────────────────────────────────┘
                   │ Implementations (adapters)
┌──────────────────▼──────────────────────────────────────┐
│                 INFRASTRUCTURE LAYER                     │
│  PostgresCustomerRepository  │  RedisCache               │
│  KafkaPublisher              │  SESEmailAdapter          │
└─────────────────────────────────────────────────────────┘
```

---

## 4. CQRS + Event Sourcing (Order Service)

```
COMMAND SIDE (Write)                    QUERY SIDE (Read)
─────────────────────                   ─────────────────
CreateOrderCommand                      GetOrderQuery
    │                                       │
    ▼                                       ▼
OrderCommandHandler                     OrderQueryHandler
    │                                       │
    ▼                                       ▼
Order Aggregate                         OrderReadModel
    │ domain events                         │
    ▼                                       ▼
EventStore (PostgreSQL)             ReadDB (PostgreSQL replica)
    │                                       ▲
    └─► Kafka: order.created ───────────────┘
              order.updated              (projection)
              order.cancelled
```

---

## 5. AWS Cloud Architecture

```
                    ┌─────────────────────────────────────────┐
                    │              AWS Account                  │
                    │                                           │
  Internet ──► WAF ──► CloudFront ──► ALB                     │
                    │                  │                        │
                    │    ┌─────────────▼──────────────────┐    │
                    │    │         EKS Cluster             │    │
                    │    │  ┌──────┐ ┌──────┐ ┌──────┐   │    │
                    │    │  │ AZ-a │ │ AZ-b │ │ AZ-c │   │    │
                    │    │  │ Node │ │ Node │ │ Node │   │    │
                    │    │  └──────┘ └──────┘ └──────┘   │    │
                    │    └────────────────────────────────┘    │
                    │              │          │                 │
                    │    ┌─────────▼──┐  ┌───▼──────────┐     │
                    │    │  MSK Kafka │  │  RDS Multi-AZ│     │
                    │    │  3 brokers │  │  PostgreSQL  │     │
                    │    └────────────┘  └──────────────┘     │
                    │              │          │                 │
                    │    ┌─────────▼──┐  ┌───▼──────────┐     │
                    │    │ElastiCache │  │   DynamoDB   │     │
                    │    │  Redis 3x  │  │  (sessions)  │     │
                    │    └────────────┘  └──────────────┘     │
                    │                                           │
                    │    S3 (Data Lake) ──► Glue ──► Athena    │
                    │                                           │
                    └─────────────────────────────────────────┘
```

---

## 6. Observabilidade Stack

```
Serviços (Node.js + Python)
    │ OpenTelemetry SDK
    │
    ├─► Traces ──► OTLP Collector ──► Jaeger (local) / New Relic (prod)
    │
    ├─► Metrics ──► Prometheus ──► Grafana
    │                           └─► CloudWatch Metrics
    │
    └─► Logs ──► stdout (JSON structured) ──► CloudWatch Logs
                                           └─► New Relic Logs

Alertas:
    CloudWatch Alarms ──► SNS ──► PagerDuty / Slack
    New Relic Alerts  ──► PagerDuty
```
