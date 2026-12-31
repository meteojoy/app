import { Module } from '@nestjs/common';
import { ObservationsController } from '../observations/observations.controller.js';
import { ObservationsService } from '../observations/observations.service.js';
import { PremiumController } from '../premium/premium.controller.js';
import { PremiumService } from '../premium/premium.service.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';

/** Fiókok és a hozzájuk tartozó adat (észlelések, Premium); az adatexport mindet adja. */
@Module({
  controllers: [AccountsController, ObservationsController, PremiumController],
  providers: [AccountsService, ObservationsService, PremiumService],
})
export class AccountsModule {}
