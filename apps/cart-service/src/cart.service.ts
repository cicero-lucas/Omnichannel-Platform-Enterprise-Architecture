import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface Cart {
  cartId: string;
  customerId: string;
  items: CartItem[];
  totalAmount: number;
  updatedAt: string;
  expiresAt: string;
}

@Injectable()
export class CartService {
  private readonly TTL = 86400 * 7;  // 7 days

  constructor(@InjectRedis() private readonly redis: Redis) {}

  async getOrCreate(customerId: string): Promise<Cart> {
    const key = this.key(customerId);
    const raw = await this.redis.get(key);

    if (raw) return JSON.parse(raw) as Cart;

    const cart: Cart = {
      cartId: randomUUID(),
      customerId,
      items: [],
      totalAmount: 0,
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + this.TTL * 1000).toISOString(),
    };

    await this.redis.setex(key, this.TTL, JSON.stringify(cart));
    return cart;
  }

  async addItem(customerId: string, item: CartItem): Promise<Cart> {
    const cart = await this.getOrCreate(customerId);
    const existing = cart.items.find(i => i.sku === item.sku);

    if (existing) {
      existing.quantity += item.quantity;
    } else {
      cart.items.push(item);
    }

    return this.persist(customerId, cart);
  }

  async removeItem(customerId: string, sku: string): Promise<Cart> {
    const cart = await this.getOrCreate(customerId);
    cart.items = cart.items.filter(i => i.sku !== sku);
    return this.persist(customerId, cart);
  }

  async updateQuantity(customerId: string, sku: string, quantity: number): Promise<Cart> {
    const cart = await this.getOrCreate(customerId);
    const item = cart.items.find(i => i.sku === sku);
    if (!item) throw new NotFoundException(`Item ${sku} not found in cart`);

    if (quantity <= 0) {
      cart.items = cart.items.filter(i => i.sku !== sku);
    } else {
      item.quantity = quantity;
    }

    return this.persist(customerId, cart);
  }

  async clear(customerId: string): Promise<void> {
    await this.redis.del(this.key(customerId));
  }

  private async persist(customerId: string, cart: Cart): Promise<Cart> {
    cart.totalAmount = cart.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    cart.updatedAt = new Date().toISOString();
    await this.redis.setex(this.key(customerId), this.TTL, JSON.stringify(cart));
    return cart;
  }

  private key(customerId: string): string {
    return `cart:${customerId}`;
  }
}
