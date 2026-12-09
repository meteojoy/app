import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@theweatheronmaps/contracts';

/** Az UptimeRobot és a deploy utáni smoke teszt ezt hívja. */
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok', version: process.env.APP_VERSION ?? 'dev' };
  }
}
