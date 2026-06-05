import { Entity, PrimaryColumn, Column, CreateDateColumn, UpdateDateColumn, DeleteDateColumn, Index } from 'typeorm';
import { CustomerTier } from '@omnichannel/shared-types';

@Entity('customers')
export class CustomerOrmEntity {
  @PrimaryColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ length: 255 })
  email: string;

  @Column({ length: 255 })
  name: string;

  @Column({ name: 'cpf_hash', length: 64 })
  cpfHash: string;

  @Column({ length: 20 })
  phone: string;

  @Column({ type: 'enum', enum: ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND'], default: 'BRONZE' })
  tier: CustomerTier;

  @Column({ name: 'loyalty_points', default: 0 })
  loyaltyPoints: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', nullable: true })
  deletedAt?: Date;
}
