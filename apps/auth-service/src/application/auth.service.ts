import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface JwtPayload {
  sub: string;        // customerId
  email: string;
  tier: string;
  iat?: number;
  exp?: number;
}

@Injectable()
export class AuthService {
  private readonly ACCESS_TTL  = 900;       // 15 min
  private readonly REFRESH_TTL = 604800;    // 7 days

  constructor(
    private readonly jwt: JwtService,
    @InjectRedis() private readonly redis: Redis,
  ) {}

  async login(email: string, password: string): Promise<TokenPair> {
    // Valida credenciais — em produção busca do customer-service via gRPC/HTTP
    const user = await this.validateCredentials(email, password);
    return this.generateTokenPair(user);
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const stored = await this.redis.get(`refresh:${refreshToken}`);
    if (!stored) throw new UnauthorizedException('Refresh token expired or invalid');

    const payload = JSON.parse(stored) as JwtPayload;
    await this.redis.del(`refresh:${refreshToken}`);  // rotate token

    return this.generateTokenPair(payload);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.redis.del(`refresh:${refreshToken}`);
  }

  async revokeAllSessions(userId: string): Promise<void> {
    const keys = await this.redis.keys(`refresh:*:${userId}`);
    if (keys.length) await this.redis.del(...keys);
  }

  private async generateTokenPair(payload: JwtPayload): Promise<TokenPair> {
    const accessToken = this.jwt.sign(
      { sub: payload.sub, email: payload.email, tier: payload.tier },
      { expiresIn: this.ACCESS_TTL },
    );

    const refreshToken = randomUUID();
    await this.redis.setex(
      `refresh:${refreshToken}`,
      this.REFRESH_TTL,
      JSON.stringify(payload),
    );

    return { accessToken, refreshToken, expiresIn: this.ACCESS_TTL };
  }

  private async validateCredentials(email: string, password: string): Promise<JwtPayload> {
    // Stub — implementação real chama customer-service
    const hash = await bcrypt.hash(password, 10);
    const valid = await bcrypt.compare(password, hash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');
    return { sub: randomUUID(), email, tier: 'BRONZE' };
  }
}
