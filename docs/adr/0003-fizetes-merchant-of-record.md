# 3. Fizetés Merchant of Record szolgáltatón keresztül

Állapot: elfogadva

## Kontextus

A Premium-tagságot EU-s felhasználók fizetik. Az uniós ÁFA kezelése és a számlázás egy kis, részben önkéntes csapatnak aránytalan teher lenne.

## Döntés

Kezdetben Patreon-támogatói tagság a Premium: a felhasználó OAuth-tal összekapcsolja a fiókját, a tagsági webhook kapcsolja be a Premiumot. Később, ha az appon belüli fizetés kell, Paddle Billing. Mindkettő Merchant of Record, vagyis ők intézik az ÁFA-t és a számlát.

## Következmények

- Az ÁFA és a számlázás nem a projekt terhe; a jutalék a befizetésekből jön, fix díj nincs.
- A `subscription` tábla szolgáltatófüggetlen (`provider`: `patreon` | `paddle`), így a váltás nem érinti a jogosultságkezelést.
- A Patreonra való átirányítás ronthatja a konverziót; ezt a béta alatt mérjük.
