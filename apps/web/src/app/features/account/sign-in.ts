import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT, Component, inject, input, signal } from '@angular/core';
import { FormField, email, form, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Account, SignInMethods } from '../../core/account/account';

type Problem = 'code' | 'tooMany' | 'failed';

/** Belépés Google-fiókkal vagy e-mailben kapott kóddal; az első belépés a regisztráció. */
@Component({
  selector: 'mj-sign-in',
  imports: [FormField, RouterLink, TranslocoDirective],
  template: `
    <ng-container *transloco="let t; prefix: 'account'">
      <p class="lead">{{ lead() }}</p>
      <!-- új lapon nyílnak, hogy a beírt cím és a kiküldött kód ne vesszen el -->
      <p>
        {{ t('consent.accept') }}
        <a routerLink="/terms" [queryParamsHandling]="'preserve'" target="_blank">{{
          t('consent.terms')
        }}</a>{{ t('consent.about') }}
        <a routerLink="/privacy" [queryParamsHandling]="'preserve'" target="_blank">{{
          t('consent.privacy')
        }}</a>{{ t('consent.end') }}
      </p>
      @if (methods().includes('google') && !sent()) {
        <button type="button" class="primary" [disabled]="busy()" (click)="google()">
          {{ t('google') }}
        </button>
      }
      @if (methods().includes('email')) {
        @if (!sent()) {
          <form novalidate (submit)="send($event)">
            <label>
              <span>{{ t('email') }}</span>
              <input type="email" autocomplete="email" [formField]="emailForm.address" />
            </label>
            @if (emailForm.address().touched() && emailForm().invalid()) {
              <p role="alert">{{ t('emailInvalid') }}</p>
            }
            <button type="submit" class="primary" [disabled]="busy()">{{ t('sendCode') }}</button>
          </form>
        } @else {
          <form novalidate (submit)="signIn($event)">
            <p role="status">{{ t('codeSent', { email: address().address }) }}</p>
            <label>
              <span>{{ t('code') }}</span>
              <input
                class="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="6"
                [value]="code()"
                (input)="code.set($any($event.target).value)"
              />
            </label>
            <button type="submit" class="primary" [disabled]="busy()">{{ t('signIn') }}</button>
            <button type="button" class="quiet" (click)="sent.set(false)">
              {{ t('otherEmail') }}
            </button>
          </form>
        }
      } @else if (!methods().length) {
        <p role="status">{{ t('unavailable') }}</p>
      }
      @if (problem(); as problem) {
        <p role="alert">{{ t('problem.' + problem) }}</p>
      }
      <p class="lead">{{ t('privacy') }}</p>
    </ng-container>
  `,
  styleUrls: ['../../core/ui/form.scss'],
  styles: `
    :host {
      display: grid;
      gap: var(--mj-space-3);
    }
    p {
      margin: 0;
    }
    .lead {
      color: var(--mj-text-muted);
    }
    a {
      color: inherit;
    }
    .code {
      font: var(--mj-font-title);
      letter-spacing: 0.4em;
    }
  `,
})
export class SignIn {
  /** Miért érdemes belépni (a panel mondja meg). */
  readonly lead = input.required<string>();

  private readonly account = inject(Account);
  private readonly document = inject(DOCUMENT);
  protected readonly methods = inject(SignInMethods).list;

  protected readonly address = signal({ address: '' });
  protected readonly emailForm = form(this.address, (p) => {
    required(p.address);
    email(p.address);
  });
  protected readonly code = signal('');
  protected readonly sent = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<Problem | null>(
    // a sikertelen Google-belépés `?error=`-ral jön vissza
    new URLSearchParams(this.document.location.search).has('error') ? 'failed' : null,
  );

  protected send(event: Event): void {
    event.preventDefault();
    this.emailForm.address().markAsTouched();
    if (this.emailForm().invalid()) return;
    void this.run(async () => {
      await this.account.sendCode(this.address().address);
      this.code.set('');
      this.sent.set(true);
    });
  }

  protected signIn(event: Event): void {
    event.preventDefault();
    void this.run(() => this.account.signIn(this.address().address, this.code().trim()));
  }

  protected google(): void {
    void this.run(async () => {
      const { location } = this.document;
      const params = new URLSearchParams(location.search);
      params.delete('error');
      // az URLSearchParams a vesszőt is kódolja (`p=47.8,20.0`), nyersen az API elutasítaná a címet
      location.assign(await this.account.googleUrl(`${location.pathname}?${params}`));
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await action();
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 429) this.problem.set('tooMany');
      else this.problem.set(this.sent() && status >= 400 && status < 500 ? 'code' : 'failed');
    } finally {
      this.busy.set(false);
    }
  }
}
