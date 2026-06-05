import { randomUUID } from 'crypto';
import { CustomerTier } from '@omnichannel/shared-types';

export interface CustomerProps {
  id: string;
  email: string;
  name: string;
  cpfHash: string;
  phone: string;
  tier: CustomerTier;
  loyaltyPoints: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class Customer {
  private constructor(private props: CustomerProps) {}

  static create(input: Omit<CustomerProps, 'id' | 'tier' | 'loyaltyPoints' | 'isActive' | 'createdAt' | 'updatedAt'>): Customer {
    return new Customer({
      ...input,
      id: randomUUID(),
      tier: 'BRONZE',
      loyaltyPoints: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  static reconstitute(props: CustomerProps): Customer {
    return new Customer(props);
  }

  addLoyaltyPoints(points: number): void {
    if (points <= 0) throw new Error('Points must be positive');
    this.props.loyaltyPoints += points;
    this.props.tier = this.calculateTier();
    this.props.updatedAt = new Date();
  }

  deactivate(): void {
    this.props.isActive = false;
    this.props.updatedAt = new Date();
  }

  private calculateTier(): CustomerTier {
    const { loyaltyPoints } = this.props;
    if (loyaltyPoints >= 10000) return 'DIAMOND';
    if (loyaltyPoints >= 5000)  return 'GOLD';
    if (loyaltyPoints >= 1000)  return 'SILVER';
    return 'BRONZE';
  }

  get id()            { return this.props.id; }
  get email()         { return this.props.email; }
  get name()          { return this.props.name; }
  get tier()          { return this.props.tier; }
  get loyaltyPoints() { return this.props.loyaltyPoints; }
  get isActive()      { return this.props.isActive; }
  get createdAt()     { return this.props.createdAt; }

  toJSON(): CustomerProps { return { ...this.props }; }
}
