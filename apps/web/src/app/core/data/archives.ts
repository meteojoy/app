import { PMTiles } from 'pmtiles';

const ATTEMPTS = 3;
const PAUSE_MS = 300;

/** A manifestben álló útvonal letölthető címe. */
export type UrlOf = (path: string) => string;

/**
 * PMTiles-archívumok csempéi. A kiszolgáló a részletkérésre ritkán a teljes fájlt küldi, mobilon
 * pedig egy-egy kérés elveszhet. A PMTiles a sikertelen fejléc- és könyvtárlekérést is megjegyzi,
 * és onnantól a térkép egy egész darabja hibás marad; ezért hiba után új példány próbálja újra. A
 * címet is újra kéri: egy Premium-fájl aláírt címe közben lejárhatott.
 */
export class Archives {
  private readonly open = new Map<string, PMTiles>();

  constructor(private readonly urlOf: UrlOf) {}

  /** `undefined`: nincs ilyen csempe az archívumban. */
  async tile(path: string, z: number, x: number, y: number): Promise<ArrayBuffer | undefined> {
    for (let attempt = 1; ; attempt++) {
      const archive = this.open.get(path) ?? new PMTiles(this.urlOf(path));
      this.open.set(path, archive);
      try {
        return (await archive.getZxy(z, x, y))?.data;
      } catch (error) {
        // egy párhuzamos kérés már kicserélhette
        if (this.open.get(path) === archive) this.open.delete(path);
        if (attempt === ATTEMPTS) throw error;
        await new Promise((done) => setTimeout(done, PAUSE_MS));
      }
    }
  }
}
