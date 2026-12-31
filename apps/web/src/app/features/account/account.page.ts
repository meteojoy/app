import {
  DOCUMENT,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { clockFormat } from '../../core/time/local-day';
import type { Observation } from '@meteojoy/contracts';
import { Account, Premium } from '../../core/account/account';
import { MapHost, type MapPanel } from '../map/map-host';
import { SignIn } from './sign-in';

/** A felhasználó profilja: név, saját észlelések, adatexport, kilépés, fióktörlés. Más nem látja. */
@Component({
  selector: 'mj-account-page',
  imports: [RouterLink, SignIn, TranslocoDirective],
  templateUrl: './account.page.html',
  styleUrls: ['../../core/ui/panel.scss', '../../core/ui/form.scss', './account.page.scss'],
})
export default class AccountPage implements MapPanel {
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly account = inject(Account);
  private readonly premium = inject(Premium);
  private readonly map = inject(MapHost);
  private readonly transloco = inject(TranslocoService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly name = linkedSignal(() => this.account.user()?.name ?? '');
  protected readonly failed = signal(false);
  private readonly range = computed(() =>
    clockFormat(this.map.lang(), { dateStyle: 'medium', timeStyle: 'short' }),
  );

  /** A Premium utolsó napja; `null`, ha nincs. */
  protected readonly premiumUntil = computed(() => {
    const until = this.premium.until();
    return (
      until &&
      new Intl.DateTimeFormat(this.map.lang(), { dateStyle: 'long' }).format(new Date(until))
    );
  });

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
  }

  protected activityName(id: string): string {
    return this.map.activities().find((a) => a.id === id)?.name ?? id;
  }

  protected when({ start, end }: Observation): string {
    return this.range().formatRange(new Date(start), new Date(end));
  }

  protected rename(event: Event): void {
    event.preventDefault();
    void this.run(this.account.rename(this.name().trim()));
  }

  protected forget(id: string): void {
    if (this.confirmed('account.removeConfirm')) void this.run(this.account.forget(id));
  }

  protected remove(): void {
    if (this.confirmed('account.deleteConfirm')) void this.run(this.account.remove());
  }

  protected async run(action: Promise<void>): Promise<void> {
    this.failed.set(false);
    try {
      await action;
    } catch {
      this.failed.set(true);
    }
  }

  private confirmed(key: string): boolean {
    return !!this.window?.confirm(this.transloco.translate(key));
  }
}
