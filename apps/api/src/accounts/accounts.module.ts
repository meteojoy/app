import { Module } from '@nestjs/common';
import { ObservationsController } from '../observations/observations.controller.js';
import { ObservationsService } from '../observations/observations.service.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';

/** Fiókok és a hozzájuk tartozó adat (észlelések); az adatexport mindkettőt adja. */
@Module({
  controllers: [AccountsController, ObservationsController],
  providers: [AccountsService, ObservationsService],
})
export class AccountsModule {}
