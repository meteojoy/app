import type { IncomingHttpHeaders } from 'node:http';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
} from '@nestjs/common';
import {
  type PremiumStatus,
  PremiumUrlsRequest,
  type PremiumUrlsResponse,
} from '@meteojoy/contracts';
import { AccountsService } from '../accounts/accounts.service.js';
import { PremiumService } from './premium.service.js';

@Controller('premium')
export class PremiumController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly premium: PremiumService,
  ) {}

  /** Belépés nélkül is válaszol: a térkép minden látogatónál megkérdezi. */
  @Get()
  @Header('Cache-Control', 'no-store')
  async status(@Headers() headers: IncomingHttpHeaders): Promise<PremiumStatus> {
    const userId = await this.accounts.findUserId(headers);
    const until = userId ? await this.premium.until(userId) : null;
    return { until: until?.toISOString() ?? null };
  }

  @Post('urls')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async urls(
    @Headers() headers: IncomingHttpHeaders,
    @Body({ schema: PremiumUrlsRequest }) { paths }: PremiumUrlsRequest,
  ): Promise<PremiumUrlsResponse> {
    const userId = await this.accounts.userId(headers);
    if (!(await this.premium.until(userId))) throw new ForbiddenException();
    return this.premium.sign(paths);
  }
}
