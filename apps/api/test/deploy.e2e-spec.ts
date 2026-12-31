import { readFileSync } from 'node:fs';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { inject } from 'vitest';

/**
 * A deploy-szkript konténerben, mint a mentésé (backup.e2e-spec.ts); a `docker` itt csak feljegyzi,
 * mit futtatna, és a „broken” tartalmú Caddyfile-t hibásnak mondja.
 */
const infra = (name: string) =>
  readFileSync(new URL(`../../../infra/${name}`, import.meta.url), 'utf8');
const FILES = [
  { target: '/opt/meteojoy/deploy.sh', content: infra('deploy.sh') },
  { target: '/opt/meteojoy/.env', content: 'STAGING_TAG=old\nPROD_TAG=old\n' },
  {
    target: '/usr/local/bin/docker',
    content:
      '#!/bin/bash\necho "$CADDYFILE_HASH $*" >> /tmp/docker.log\n' +
      'if [[ "$*" == *"caddy validate"* ]]; then ! grep -q broken Caddyfile; fi\n',
  },
].map((file) => ({ ...file, mode: 0o755 }));

describe.skipIf(!inject('databaseUrl'))('deploy', { timeout: 60_000 }, () => {
  let server: StartedPostgreSqlContainer;
  const run = (line: string) => server.exec(['bash', '-c', `cd /opt/meteojoy && ${line}`]);
  /** Deploy a megadott Caddyfile-lal; `caddy`: a lenyomat, amellyel a Caddy elindulna. */
  async function deploy(env: string, tag: string, caddyfile: string) {
    const { exitCode } = await run(
      `rm -f /tmp/docker.log; echo '${caddyfile}' > Caddyfile; ./deploy.sh ${env} ${tag}`,
    );
    const { stdout } = await run('cat /tmp/docker.log .env');
    const caddy = /^(\w+) compose up .*\bcaddy\b/m.exec(stdout)?.[1];
    return { exitCode, caddy, tag: /PROD_TAG=(.*)/.exec(stdout)?.[1] };
  }

  beforeAll(async () => {
    server = await new PostgreSqlContainer('postgres:18-alpine')
      .withCopyContentToContainer(FILES)
      .start();
  });
  afterAll(() => server?.stop());

  it('replaces Caddy exactly when the Caddyfile has changed', async () => {
    // a Compose attól cseréli a konténert, hogy a lenyomat a címkéje
    expect(infra('compose.yml')).toMatch(/labels:\n\s+caddyfile-hash: \$\{CADDYFILE_HASH:-\}/);
    const first = await deploy('prod', 'v1', 'one');
    expect(first).toEqual({ exitCode: 0, caddy: expect.stringMatching(/^\w{16}$/), tag: 'v1' });
    expect((await deploy('prod', 'v2', 'one')).caddy).toBe(first.caddy);
    expect((await deploy('prod', 'v3', 'two')).caddy).not.toBe(first.caddy);
    expect((await deploy('staging', 'v4', 'three')).caddy).toBeUndefined();
  });

  it('changes nothing in production when the Caddyfile is invalid', async () => {
    const before = await deploy('prod', 'v5', 'one');
    const broken = await deploy('prod', 'v6', 'broken');
    expect(broken).toEqual({ exitCode: 1, caddy: undefined, tag: before.tag });
  });
});
