# 2. NestJS 12 moduláris monolit, NodeAdapterrel

Állapot: elfogadva

## Kontextus

Egy fejlesztő dolgozik az appon, Angular-háttérrel. A backend felhasználókat, előfizetéseket, helykeresést és utazáskeresést szolgál ki; a nehéz számítás a pipeline-ban van. A rendszerterv NestJS 11-et és Fastify-adaptert írt. Azóta megjelent a NestJS 12, amely a 12.3-as verziótól a saját `NodeAdapter`-ét ajánlja (`@nestjs/platform-node`). A mérésük szerint ez kb. 5%-kal gyorsabb a Fastify-nál és kb. 50%-kal az Expressnél, és a v13-ban ez lesz az alapértelmezett.

## Döntés

Egyetlen NestJS 12 alkalmazás (`apps/api`), funkciónként egy modullal (`src/<funkció>/`), a `NodeAdapter`-en. A modul ESM, a tesztek Vitesttel futnak, a validáció Zod-sémákkal (`StandardSchemaValidationPipe`) történik a közös `packages/contracts` csomagból.

## Következmények

- Egy deploy, egy image; a modulhatárok mentén később szétválasztható.
- A felépítés (modulok, DI, dekorátorok) az Angularéval azonos, ezért a két oldal ugyanúgy olvasható.
- Fastify-pluginokat nem használhatunk. Az Express-middleware-ek (helmet, compression, cookie-parser) a dokumentáció szerint működnek.
- A v13-ra való átállás nem igényel adapterváltást.
