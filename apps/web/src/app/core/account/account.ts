import { HttpClient, httpResource } from '@angular/common/http';
import { Service, computed, inject } from '@angular/core';
import type {
  AccountMethodsResponse,
  Observation,
  ObservationInput,
  ObservationsResponse,
  PremiumStatus,
} from '@meteojoy/contracts';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../places/places';

/**
 * A fiókhoz tartozó kérések a web saját címén mennek (élesben a `worker/index.ts` továbbítja az
 * API-nak), így a munkamenet sütije első féltől jön, és szkriptből nem olvasható.
 */
const API = '/api/';

export interface User {
  id: string;
  name: string;
  email: string;
}

/** A bekapcsolt belépési módok. Üres, ha a fiókok nem élnek vagy az API nem elérhető. */
@Service()
export class SignInMethods {
  private readonly apiUrl = inject(API_URL);
  private readonly response = httpResource<AccountMethodsResponse>(
    () => `${this.apiUrl}account/methods`,
  );
  readonly list = computed(() => (this.response.hasValue() ? this.response.value().methods : []));
  /** Van-e Premium ezen a kiszolgálón. */
  readonly premium = computed(() => this.response.hasValue() && this.response.value().premium);
}

/**
 * A látogató Premiumja. A térkép indulásakor minden látogatónál egy kérés, mert a munkamenet
 * sütijét szkript nem látja.
 * ponytail: a worker napi 100 ezer kérésébe számít; ha szűk lesz, egy szkriptből olvasható süti
 * jelezheti, kinél érdemes megkérdezni
 */
@Service()
export class Premium {
  private readonly methods = inject(SignInMethods);
  private readonly status = httpResource<PremiumStatus>(() =>
    this.methods.premium() ? `${API}premium` : undefined,
  );
  /** Meddig él; `null`, ha nincs. */
  readonly until = computed(() => (this.status.hasValue() ? this.status.value().until : null));

  /** Belépés és kilépés után. */
  reload(): void {
    this.status.reload();
  }
}

/** A bejelentkezett felhasználó és az észlelései; az első használatkor tölt be. */
@Service()
export class Account {
  private readonly http = inject(HttpClient);
  private readonly premium = inject(Premium);

  readonly session = httpResource<{ user: User } | null>(() => `${API}auth/get-session`);
  readonly user = computed(() => (this.session.hasValue() ? this.session.value()?.user : null));
  private readonly observed = httpResource<ObservationsResponse>(() =>
    this.user() ? `${API}observations` : undefined,
  );
  readonly observations = computed(() =>
    this.observed.hasValue() ? this.observed.value().observations : undefined,
  );
  readonly observationsError = this.observed.error;
  readonly exportUrl = `${API}account/export`;

  sendCode(email: string): Promise<unknown> {
    return this.post('auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
  }

  async signIn(email: string, code: string): Promise<void> {
    await this.post('auth/sign-in/email-otp', { email, otp: code });
    this.session.reload();
    this.premium.reload();
  }

  /** A Google belépőoldalának címe; utána a `returnTo` útvonalra jön vissza. */
  async googleUrl(returnTo: string): Promise<string> {
    const body = { provider: 'google', callbackURL: returnTo, errorCallbackURL: returnTo };
    return (await this.post<{ url: string }>('auth/sign-in/social', body)).url;
  }

  async rename(name: string): Promise<void> {
    await this.post('auth/update-user', { name });
    this.session.reload();
  }

  async signOut(): Promise<void> {
    await this.post('auth/sign-out', {});
    this.session.set(null);
    this.premium.reload();
  }

  /** A fiókot és minden hozzá tartozó adatot töröl. */
  async remove(): Promise<void> {
    await this.post('auth/delete-user', {});
    this.session.set(null);
    this.premium.reload();
  }

  async observe(input: ObservationInput): Promise<void> {
    const saved = await this.post<Observation>('observations', input);
    this.change((all) => [saved, ...all]);
  }

  async forget(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${API}observations/${id}`));
    this.change((all) => all.filter((o) => o.id !== id));
  }

  /** A lista a már elmentett változás után; ha nincs betöltve, újra lekéri. */
  private change(apply: (all: Observation[]) => Observation[]): void {
    if (this.observed.hasValue()) {
      const { observations } = this.observed.value();
      this.observed.set({ observations: apply(observations) });
    } else {
      this.observed.set(undefined); // a folyamatban lévő kérés még a változás előtti listát hozná
      this.observed.reload();
    }
  }

  private post<T>(path: string, body: object): Promise<T> {
    return firstValueFrom(this.http.post<T>(API + path, body));
  }
}
