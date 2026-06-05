# ADR-001: Node.js para Serviços Transacionais

**Status:** Aceito
**Data:** 2024-01-15
**Autores:** Platform Engineering Team

---

## Contexto

A plataforma precisa processar milhões de requisições HTTP por dia com baixa latência,
alta concorrência e integração com múltiplos sistemas externos (Kafka, Redis, PostgreSQL, APIs de terceiros).

## Decisão

Utilizar **Node.js 20 LTS com NestJS** para todos os microsserviços transacionais:
API Gateway, Auth Service, Customer Service, Order Service, Cart Service e Notification Service.

## Justificativa

- **Event loop não-bloqueante**: ideal para I/O-bound workloads (chamadas HTTP, DB, cache)
- **Throughput**: benchmarks mostram Node.js superando Java/Spring em cenários de alta concorrência I/O
- **Ecossistema**: kafkajs, ioredis, typeorm, @nestjs/* — bibliotecas maduras e mantidas
- **NestJS**: arquitetura modular, DI nativa, decorators, suporte a CQRS e microservices out-of-the-box
- **TypeScript**: type safety, melhor DX, contratos explícitos entre serviços
- **Time**: maior disponibilidade de engenheiros Node.js no mercado brasileiro

## Alternativas Consideradas

| Alternativa | Motivo da Rejeição |
|---|---|
| Java/Spring Boot | Maior consumo de memória, startup lento, overhead para I/O-bound |
| Go | Curva de aprendizado, ecossistema menor para web APIs |
| Python/FastAPI | Reservado para workloads analíticos e ML (ADR-002) |

## Consequências

- **Positivas**: alta concorrência, baixo footprint de memória, DX excelente
- **Negativas**: não ideal para CPU-bound (mitigado usando Python para ML/analytics)
- **Riscos**: callback hell mitigado com async/await e TypeScript strict mode
