import { randomUUID } from 'crypto';
import { OrderStatus, OrderItem, Address } from '@omnichannel/shared-types';

// ─── Domain Events ────────────────────────────────────────────────────────────

export interface DomainEvent {
  eventId: string;
  eventType: string;
  aggregateId: string;
  occurredAt: Date;
  payload: unknown;
}

// ─── Order Aggregate ──────────────────────────────────────────────────────────

export interface OrderProps {
  id: string;
  customerId: string;
  channel: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  shippingAddress: Address;
  createdAt: Date;
  updatedAt: Date;
}

export class Order {
  private _domainEvents: DomainEvent[] = [];

  private constructor(private props: OrderProps) {}

  static create(input: Omit<OrderProps, 'id' | 'status' | 'createdAt' | 'updatedAt'>): Order {
    const order = new Order({
      ...input,
      id: randomUUID(),
      status: 'PENDING',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    order.addEvent('order.created', { ...order.props });
    return order;
  }

  static reconstitute(props: OrderProps): Order {
    return new Order(props);
  }

  approvePayment(): void {
    this.assertStatus(['PAYMENT_PENDING'], 'approvePayment');
    this.props.status = 'PAYMENT_APPROVED';
    this.props.updatedAt = new Date();
    this.addEvent('order.payment_approved', { orderId: this.props.id });
  }

  startProcessing(): void {
    this.assertStatus(['PAYMENT_APPROVED'], 'startProcessing');
    this.props.status = 'PROCESSING';
    this.props.updatedAt = new Date();
    this.addEvent('order.processing_started', { orderId: this.props.id });
  }

  ship(trackingCode: string): void {
    this.assertStatus(['PROCESSING'], 'ship');
    this.props.status = 'SHIPPED';
    this.props.updatedAt = new Date();
    this.addEvent('order.shipped', { orderId: this.props.id, trackingCode });
  }

  cancel(reason: string): void {
    const cancellable: OrderStatus[] = ['PENDING', 'PAYMENT_PENDING'];
    this.assertStatus(cancellable, 'cancel');
    this.props.status = 'CANCELLED';
    this.props.updatedAt = new Date();
    this.addEvent('order.cancelled', { orderId: this.props.id, reason });
  }

  private assertStatus(allowed: OrderStatus[], operation: string): void {
    if (!allowed.includes(this.props.status)) {
      throw new Error(`Cannot ${operation} order in status ${this.props.status}`);
    }
  }

  private addEvent(type: string, payload: unknown): void {
    this._domainEvents.push({
      eventId: randomUUID(),
      eventType: type,
      aggregateId: this.props.id,
      occurredAt: new Date(),
      payload,
    });
  }

  pullDomainEvents(): DomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents = [];
    return events;
  }

  get id()          { return this.props.id; }
  get customerId()  { return this.props.customerId; }
  get status()      { return this.props.status; }
  get totalAmount() { return this.props.totalAmount; }
  get items()       { return this.props.items; }

  toJSON(): OrderProps { return { ...this.props }; }
}
