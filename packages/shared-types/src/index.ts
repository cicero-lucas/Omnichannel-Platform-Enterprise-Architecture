// ─── Kafka Event Contracts ────────────────────────────────────────────────────

export interface KafkaEvent<T = unknown> {
  eventId: string;          // UUID v4 — idempotency key
  eventType: string;        // e.g. "order.created"
  eventVersion: string;     // "1.0"
  occurredAt: string;       // ISO 8601
  correlationId: string;    // trace propagation
  source: string;           // service name
  payload: T;
}

// ─── Order Events ─────────────────────────────────────────────────────────────

export interface OrderCreatedPayload {
  orderId: string;
  customerId: string;
  channel: 'ecommerce' | 'store' | 'app' | 'marketplace';
  items: OrderItem[];
  totalAmount: number;
  currency: 'BRL';
  shippingAddress: Address;
  status: OrderStatus;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  brand: string;
  category: string;
}

export type OrderStatus =
  | 'PENDING'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_APPROVED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

// ─── Payment Events ───────────────────────────────────────────────────────────

export interface PaymentApprovedPayload {
  paymentId: string;
  orderId: string;
  customerId: string;
  amount: number;
  method: 'credit_card' | 'pix' | 'boleto' | 'wallet';
  gateway: string;
  approvedAt: string;
}

// ─── Customer Events ──────────────────────────────────────────────────────────

export interface CustomerCreatedPayload {
  customerId: string;
  email: string;
  name: string;
  cpf: string;
  phone: string;
  tier: CustomerTier;
  channel: string;
  createdAt: string;
}

export interface CustomerUpdatedPayload extends Partial<CustomerCreatedPayload> {
  customerId: string;
  updatedFields: string[];
  updatedAt: string;
}

export type CustomerTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND';

// ─── Recommendation Events ────────────────────────────────────────────────────

export interface RecommendationGeneratedPayload {
  customerId: string;
  recommendations: RecommendationItem[];
  model: string;
  score: number;
  generatedAt: string;
  expiresAt: string;
}

export interface RecommendationItem {
  productId: string;
  score: number;
  reason: 'collaborative' | 'content_based' | 'trending' | 'repurchase';
}

// ─── Address ──────────────────────────────────────────────────────────────────

export interface Address {
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
  country: 'BR';
}

// ─── API Response ─────────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
  meta?: { requestId: string; timestamp: string };
}
