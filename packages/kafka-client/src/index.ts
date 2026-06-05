import { Kafka, Producer, Consumer, KafkaMessage, EachMessagePayload } from 'kafkajs';
import { KafkaEvent } from '@omnichannel/shared-types';
import { randomUUID } from 'crypto';

export interface KafkaClientConfig {
  brokers: string[];
  clientId: string;
  groupId: string;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface ConsumeOptions {
  topic: string;
  handler: (event: KafkaEvent) => Promise<void>;
  dlqTopic?: string;
}

export class OmnichannelKafkaClient {
  private kafka: Kafka;
  private producer: Producer;
  private consumer: Consumer;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;

  constructor(private readonly config: KafkaClientConfig) {
    this.maxRetries = config.maxRetries ?? 3;
    this.retryDelayMs = config.retryDelayMs ?? 1000;

    this.kafka = new Kafka({
      clientId: config.clientId,
      brokers: config.brokers,
      retry: { initialRetryTime: 300, retries: 10 },
    });

    this.producer = this.kafka.producer({
      idempotent: true,                    // exactly-once semantics
      transactionalId: config.clientId,
    });

    this.consumer = this.kafka.consumer({
      groupId: config.groupId,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  async connect(): Promise<void> {
    await this.producer.connect();
    await this.consumer.connect();
  }

  async disconnect(): Promise<void> {
    await this.producer.disconnect();
    await this.consumer.disconnect();
  }

  async publish<T>(topic: string, payload: T, eventType: string, correlationId?: string): Promise<void> {
    const event: KafkaEvent<T> = {
      eventId: randomUUID(),
      eventType,
      eventVersion: '1.0',
      occurredAt: new Date().toISOString(),
      correlationId: correlationId ?? randomUUID(),
      source: this.config.clientId,
      payload,
    };

    await this.producer.send({
      topic,
      messages: [{
        key: this.extractPartitionKey(payload),
        value: JSON.stringify(event),
        headers: {
          'correlation-id': event.correlationId,
          'event-type': eventType,
          'source': this.config.clientId,
        },
      }],
    });
  }

  async consume({ topic, handler, dlqTopic }: ConsumeOptions): Promise<void> {
    await this.consumer.subscribe({ topic, fromBeginning: false });

    await this.consumer.run({
      eachMessage: async (payload: EachMessagePayload) => {
        await this.processWithRetry(payload.message, handler, dlqTopic ?? `${topic}.DLQ`);
      },
    });
  }

  private async processWithRetry(
    message: KafkaMessage,
    handler: (event: KafkaEvent) => Promise<void>,
    dlqTopic: string,
    attempt = 1,
  ): Promise<void> {
    try {
      const event = JSON.parse(message.value!.toString()) as KafkaEvent;
      await handler(event);
    } catch (error) {
      if (attempt >= this.maxRetries) {
        await this.sendToDLQ(message, dlqTopic, error as Error);
        return;
      }
      await this.sleep(this.retryDelayMs * attempt);  // exponential backoff
      await this.processWithRetry(message, handler, dlqTopic, attempt + 1);
    }
  }

  private async sendToDLQ(message: KafkaMessage, dlqTopic: string, error: Error): Promise<void> {
    await this.producer.send({
      topic: dlqTopic,
      messages: [{
        value: message.value,
        headers: {
          ...message.headers,
          'dlq-reason': error.message,
          'dlq-timestamp': new Date().toISOString(),
        },
      }],
    });
  }

  private extractPartitionKey(payload: unknown): string {
    const p = payload as Record<string, unknown>;
    return String(p['customerId'] ?? p['orderId'] ?? p['userId'] ?? randomUUID());
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
