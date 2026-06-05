import { Inject, Injectable } from '@nestjs/common';
import { Order } from '../../domain/entities/order.entity';
import { OrderRepository, ORDER_REPOSITORY } from '../../domain/repositories/order.repository';
import { OmnichannelKafkaClient } from '@omnichannel/kafka-client';
import { OrderCreatedPayload, OrderItem, Address } from '@omnichannel/shared-types';

export interface CreateOrderDto {
  customerId: string;
  channel: 'ecommerce' | 'store' | 'app' | 'marketplace';
  items: OrderItem[];
  shippingAddress: Address;
  correlationId?: string;
}

@Injectable()
export class CreateOrderUseCase {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly repo: OrderRepository,
    private readonly kafka: OmnichannelKafkaClient,
  ) {}

  async execute(dto: CreateOrderDto): Promise<Order> {
    const totalAmount = dto.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

    const order = Order.create({
      customerId: dto.customerId,
      channel: dto.channel,
      items: dto.items,
      totalAmount,
      shippingAddress: dto.shippingAddress,
    });

    await this.repo.save(order);

    // Publica evento — downstream: fraud-detection, recommendation-engine, analytics
    const payload: OrderCreatedPayload = {
      orderId: order.id,
      customerId: order.customerId,
      channel: dto.channel,
      items: order.items,
      totalAmount: order.totalAmount,
      currency: 'BRL',
      shippingAddress: dto.shippingAddress,
      status: order.status,
    };

    await this.kafka.publish('order.created', payload, 'order.created', dto.correlationId);

    // Publica domain events acumulados no aggregate
    for (const event of order.pullDomainEvents()) {
      await this.kafka.publish(event.eventType, event.payload, event.eventType, dto.correlationId);
    }

    return order;
  }
}
