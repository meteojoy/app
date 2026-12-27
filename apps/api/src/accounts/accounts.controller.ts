import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http';
import { All, Controller, Get, Header, Headers, Req, Res } from '@nestjs/common';
import type { AccountExport, AccountMethodsResponse } from '@meteojoy/contracts';
import { ObservationsService } from '../observations/observations.service.js';
import { AccountsService } from './accounts.service.js';

@Controller()
export class AccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly observations: ObservationsService,
  ) {}

  /** A web ebből tudja, hogy mutassa-e a fiókgombot; nyilvános és gyorsítótárazható. */
  @Get('account/methods')
  @Header('Cache-Control', 'public, max-age=300')
  @Header('Access-Control-Allow-Origin', '*')
  methods(): AccountMethodsResponse {
    return { methods: this.accounts.methods };
  }

  @Get('account/export')
  @Header('Cache-Control', 'no-store')
  @Header('Content-Disposition', 'attachment; filename="meteojoy-data.json"')
  async export(@Headers() headers: IncomingHttpHeaders): Promise<AccountExport> {
    const userId = await this.accounts.userId(headers);
    const [data, observations] = await Promise.all([
      this.accounts.export(userId),
      this.observations.list(userId),
    ]);
    return { ...data, observations };
  }

  /** Belépés, kilépés, munkamenet, név, fióktörlés: a Better Auth végpontjai. */
  @All('auth/*path')
  auth(@Req() req: IncomingMessage, @Res() res: ServerResponse): Promise<void> {
    return this.accounts.handler(req, res);
  }
}
