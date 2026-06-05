import { Inject, Injectable, ConflictException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Customer } from '../../domain/entities/customer.entity';
import { CustomerRepository, CUSTOMER_REPOSITORY } from '../../domain/repositories/customer.repository';
import { OmnichannelKafkaClient } from '@omnichannel/kafka-client';
import { CustomerCreatedPayload } from '@omnichannel/shared-types';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

export interface CreateCustomerDto {
  email: string;
  name: string;
  cpf: string;
  phone: string;
  channel: string;
}

@Injectable()
export class CreateCustomerUseCase {
  constructor(
    @Inject(CUSTOMER_REPOSITORY) private readonly repo: CustomerRepository,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly kafka: OmnichannelKafkaClient,
  ) {}

  async execute(dto: CreateCustomerDto): Promise<Customer> {
    const existing = await this.repo.findByEmail(dto.email);
    if (existing) throw new ConflictException('Email already registered');

    const customer = Customer.create({
      email: dto.email,
      name: dto.name,
      cpfHash: createHash('sha256').update(dto.cpf).digest('hex'),
      phone: this.maskPhone(dto.phone),
    });

    await this.repo.save(customer);

    await this.cache.set(`customer:${customer.id}`, customer.toJSON(), 3600);

    const payload: CustomerCreatedPayload = {
      customerId: customer.id,
      email: customer.email,
      name: customer.name,
      cpf: customer.toJSON().cpfHash,
      phone: customer.toJSON().phone,
      tier: customer.tier,
      channel: dto.channel,
      createdAt: customer.createdAt.toISOString(),
    };

    await this.kafka.publish('customer.created', payload, 'customer.created');

    return customer;
  }

  private maskPhone(phone: string): string {
    return phone.replace(/(\d{2})(\d{5})(\d{4})/, '($1) *****-$3');
  }
}
