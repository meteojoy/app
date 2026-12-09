import { Test } from '@nestjs/testing';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { HealthResponse } from '@theweatheronmaps/contracts';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

describe('GET /health', () => {
  let app: NestNodeApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
    app.setGlobalPrefix('api', { exclude: ['health'] });
    await app.init();
  });

  afterAll(() => app.close());

  it('a szerződés szerinti választ adja', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(HealthResponse.parse(res.body).status).toBe('ok');
  });
});
