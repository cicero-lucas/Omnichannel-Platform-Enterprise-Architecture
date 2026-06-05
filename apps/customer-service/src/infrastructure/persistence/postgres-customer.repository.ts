import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from '../../domain/entities/customer.entity';
import { CustomerRepository } from '../../domain/repositories/customer.repository';
import { CustomerOrmEntity } from './customer.orm-entity';

@Injectable()
export class PostgresCustomerRepository implements CustomerRepository {
  constructor(
    @InjectRepository(CustomerOrmEntity)
    private readonly orm: Repository<CustomerOrmEntity>,
  ) {}

  async findById(id: string): Promise<Customer | null> {
    const row = await this.orm.findOne({ where: { id } });
    return row ? this.toDomain(row) : null;
  }

  async findByEmail(email: string): Promise<Customer | null> {
    const row = await this.orm.findOne({ where: { email } });
    return row ? this.toDomain(row) : null;
  }

  async save(customer: Customer): Promise<void> {
    await this.orm.save(this.toOrm(customer));
  }

  async update(customer: Customer): Promise<void> {
    await this.orm.update({ id: customer.id }, this.toOrm(customer));
  }

  async delete(id: string): Promise<void> {
    await this.orm.softDelete({ id });
  }

  private toDomain(row: CustomerOrmEntity): Customer {
    return Customer.reconstitute({
      id: row.id,
      email: row.email,
      name: row.name,
      cpfHash: row.cpfHash,
      phone: row.phone,
      tier: row.tier,
      loyaltyPoints: row.loyaltyPoints,
      isActive: row.isActive,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  private toOrm(customer: Customer): CustomerOrmEntity {
    const props = customer.toJSON();
    return Object.assign(new CustomerOrmEntity(), props);
  }
}
