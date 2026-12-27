import type { NestNodeApplication } from '@nestjs/platform-node';
import { HealthResponse } from '@meteojoy/contracts';
import request from 'supertest';
import { inject } from 'vitest';
import { createApp } from './app.js';

const databaseUrl = inject('databaseUrl');

describe.skipIf(!databaseUrl)('GET /health', () => {
  let app: NestNodeApplication;

  beforeAll(async () => {
    app = await createApp(databaseUrl);
  });

  afterAll(() => app.close());

  it('returns the contract response', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(HealthResponse.parse(res.body).status).toBe('ok');
  });
});
