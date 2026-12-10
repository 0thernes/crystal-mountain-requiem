import type { ApiError, HealthResponse } from '@cmr/core';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { VERSION } from './config.ts';
import { openDatabase } from './db.ts';
import { HttpError } from './errors.ts';
import { buildRoutes } from './routes/builds.ts';
import { journalRoutes } from './routes/journal.ts';
import { photoRoutes } from './routes/photos.ts';

export interface AppOptions {
  dataDir: string;
  staticDir?: string | null;
  logger?: FastifyServerOptions['logger'];
  /** Requests per minute per client. */
  rateLimit?: number;
}

export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false, bodyLimit: 256 * 1024 });
  const db = openDatabase(options.dataDir);
  app.addHook('onClose', () => db.close());

  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        // Tone.js loads its audio worklets from blob: URLs (fetched, then added as modules).
        scriptSrc: ["'self'", 'blob:'],
        workerSrc: ["'self'", 'blob:'],
        // Bootstrap positions overlays with inline style attributes.
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'", 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    // Plain HTTP on localhost or a LAN must keep working.
    strictTransportSecurity: false,
  });
  await app.register(rateLimit, { max: options.rateLimit ?? 600, timeWindow: '1 minute' });

  app.setErrorHandler((error: FastifyError | HttpError, request, reply) => {
    const status = error instanceof HttpError ? error.statusCode : (error.statusCode ?? 500);
    if (status >= 500) request.log.error(error);
    const body: ApiError = {
      // The rate limiter throws without a code of its own.
      error: status === 429 ? 'rate_limited' : (error.code ?? 'internal_error'),
      message: status >= 500 ? 'The server hit an error. Check its log.' : error.message,
    };
    return reply.code(status).send(body);
  });

  app.get('/api/health', (): HealthResponse => ({ status: 'ok', version: VERSION, uptimeSeconds: Math.round(process.uptime()) }));
  buildRoutes(app, db);
  photoRoutes(app, db, options.dataDir);
  journalRoutes(app, db);

  if (options.staticDir) {
    await app.register(fastifyStatic, { root: options.staticDir, wildcard: false });
  }
  app.setNotFoundHandler((request, reply) => {
    const wantsPage =
      request.method === 'GET' && !request.url.startsWith('/api/') && request.headers.accept?.includes('text/html');
    if (options.staticDir && wantsPage) return reply.sendFile('index.html');
    return reply.code(404).send({ error: 'not_found', message: 'Nothing lives at that address.' } satisfies ApiError);
  });

  return app;
}
