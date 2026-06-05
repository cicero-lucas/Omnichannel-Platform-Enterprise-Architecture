import Fastify from 'fastify';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyJwt from '@fastify/jwt';
import fastifyHelmet from '@fastify/helmet';
import httpProxy from '@fastify/http-proxy';
import CircuitBreaker from 'opossum';

const app = Fastify({ logger: true, requestIdHeader: 'x-request-id' });

// ─── Security ─────────────────────────────────────────────────────────────────
await app.register(fastifyHelmet);
await app.register(fastifyJwt, { secret: process.env.JWT_PUBLIC_KEY! });
await app.register(fastifyRateLimit, {
  global: true,
  max: 1000,
  timeWindow: '1 minute',
  keyGenerator: (req) => req.headers['x-customer-id'] as string ?? req.ip,
});

// ─── Auth Hook ────────────────────────────────────────────────────────────────
const PUBLIC_ROUTES = ['/health', '/auth/login', '/auth/refresh'];

app.addHook('onRequest', async (req, reply) => {
  if (PUBLIC_ROUTES.some(r => req.url.startsWith(r))) return;
  try {
    await req.jwtVerify();
  } catch {
    reply.code(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid token' } });
  }
});

// ─── Circuit Breaker Factory ──────────────────────────────────────────────────
function createBreaker(name: string, fn: (...args: unknown[]) => Promise<unknown>) {
  const breaker = new CircuitBreaker(fn, {
    timeout: 5000,
    errorThresholdPercentage: 50,
    resetTimeout: 30000,
    name,
  });
  breaker.on('open', () => app.log.warn({ circuit: name }, 'Circuit breaker OPEN'));
  breaker.on('halfOpen', () => app.log.info({ circuit: name }, 'Circuit breaker HALF-OPEN'));
  return breaker;
}

// ─── Service Routes ───────────────────────────────────────────────────────────
const services: Record<string, string> = {
  '/customers': process.env.CUSTOMER_SERVICE_URL ?? 'http://customer-service:3001',
  '/orders':    process.env.ORDER_SERVICE_URL    ?? 'http://order-service:3002',
  '/cart':      process.env.CART_SERVICE_URL     ?? 'http://cart-service:3003',
  '/auth':      process.env.AUTH_SERVICE_URL     ?? 'http://auth-service:3004',
};

for (const [prefix, upstream] of Object.entries(services)) {
  await app.register(httpProxy, {
    upstream,
    prefix,
    rewritePrefix: prefix,
    httpMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
}

// ─── Health ───────────────────────────────────────────────────────────────────
app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

// ─── Start ────────────────────────────────────────────────────────────────────
try {
  await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
