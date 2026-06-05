import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { redisStore } from 'cache-manager-ioredis-yet';
import { CustomerController } from './presentation/controllers/customer.controller';
import { CreateCustomerUseCase } from './application/use-cases/create-customer.use-case';
import { PostgresCustomerRepository } from './infrastructure/persistence/postgres-customer.repository';
import { CustomerOrmEntity } from './infrastructure/persistence/customer.orm-entity';
import { CUSTOMER_REPOSITORY } from './domain/repositories/customer.repository';
import { OmnichannelKafkaClient } from '@omnichannel/kafka-client';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get('DATABASE_URL'),
        entities: [CustomerOrmEntity],
        synchronize: false,
        ssl: config.get('NODE_ENV') === 'production' ? { rejectUnauthorized: true } : false,
      }),
    }),

    TypeOrmModule.forFeature([CustomerOrmEntity]),

    CacheModule.registerAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => ({
        store: await redisStore({
          socket: { host: config.get('REDIS_HOST', 'localhost'), port: 6379 },
          password: config.get('REDIS_PASSWORD'),
        }),
        ttl: 3600,
      }),
    }),

    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        publicKey: config.get('JWT_PUBLIC_KEY'),
        signOptions: { algorithm: 'RS256' },
      }),
    }),
  ],
  controllers: [CustomerController],
  providers: [
    CreateCustomerUseCase,
    { provide: CUSTOMER_REPOSITORY, useClass: PostgresCustomerRepository },
    {
      provide: OmnichannelKafkaClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new OmnichannelKafkaClient({
          brokers: config.get<string>('KAFKA_BROKERS', 'localhost:9092').split(','),
          clientId: 'customer-service',
          groupId: 'customer-service-group',
        }),
    },
  ],
})
export class CustomerModule {}
