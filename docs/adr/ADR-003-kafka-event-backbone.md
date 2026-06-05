# ADR-003: Apache Kafka como Event Backbone

**Status:** Aceito
**Data:** 2024-01-15
**Autores:** Platform Engineering Team

---

## Contexto

A plataforma precisa de comunicação assíncrona confiável entre 10+ microsserviços,
com capacidade de replay de eventos, garantia de entrega e throughput de milhões de mensagens/dia.

## Decisão

Utilizar **Apache Kafka (AWS MSK)** como backbone de eventos da plataforma.

## Topologia de Tópicos

| Tópico | Partições | Retenção | Produtores | Consumidores |
|---|---|---|---|---|
| `order.created` | 12 | 7 dias | order-service | fraud-detection, recommendation-engine, analytics, notification |
| `order.updated` | 12 | 7 dias | order-service | analytics, notification |
| `payment.approved` | 6 | 7 dias | payment-service | order-service, notification, analytics |
| `payment.failed` | 6 | 7 dias | payment-service | order-service, notification |
| `customer.created` | 6 | 30 dias | customer-service | recommendation-engine, analytics, campaign |
| `customer.updated` | 6 | 30 dias | customer-service | recommendation-engine, analytics |
| `recommendation.generated` | 3 | 1 dia | recommendation-engine | notification, campaign |
| `fraud.alert` | 3 | 30 dias | fraud-detection | order-service, analytics |
| `campaign.triggered` | 3 | 7 dias | campaign-service | notification |
| `*.DLQ` | 3 | 30 dias | todos | ops-team |

## Estratégia de Particionamento

- **Chave de partição**: `customerId` para eventos de cliente/pedido — garante ordering por cliente
- **Chave de partição**: `productId` para eventos de produto — garante ordering por produto
- **Sem chave**: eventos de sistema (health, metrics) — round-robin

## Garantias

- **Idempotência**: `enable.idempotence=true` no producer
- **Exactly-once**: transactional producer para operações críticas (pagamento)
- **At-least-once**: consumer com commit manual após processamento bem-sucedido
- **DLQ**: após 3 tentativas com backoff exponencial, mensagem vai para `{topic}.DLQ`

## Consequências

- **Positivas**: desacoplamento total, replay, auditoria, fan-out eficiente
- **Negativas**: complexidade operacional, eventual consistency
- **Custo**: MSK ~$500-2000/mês dependendo do tier (mitigado com MSK Serverless para dev)
