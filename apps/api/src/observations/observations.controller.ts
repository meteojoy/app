import type { IncomingHttpHeaders } from 'node:http';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import {
  type NewObservation,
  type Observation,
  ObservationId,
  ObservationInput,
  type ObservationsResponse,
} from '@meteojoy/contracts';
import { AccountsService } from '../accounts/accounts.service.js';
import { ObservationsService } from './observations.service.js';

/** A bejelentkezett felhasználó saját észlelései; mást senki nem lát belőlük. */
@Controller('observations')
export class ObservationsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly observations: ObservationsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Headers() headers: IncomingHttpHeaders): Promise<ObservationsResponse> {
    const userId = await this.accounts.userId(headers);
    return { observations: await this.observations.list(userId) };
  }

  @Post()
  async create(
    @Headers() headers: IncomingHttpHeaders,
    @Body({ schema: ObservationInput }) input: NewObservation,
  ): Promise<Observation> {
    return this.observations.create(await this.accounts.userId(headers), input);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Headers() headers: IncomingHttpHeaders,
    @Param('id', { schema: ObservationId }) id: string,
  ): Promise<void> {
    await this.observations.remove(await this.accounts.userId(headers), id);
  }
}
