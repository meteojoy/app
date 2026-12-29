/**
 * Arany keresések: a teljes helylistán (2026-12-27) mért rangsor, a `fixtures/places.csv` ezekből
 * a keresésekből készült (minden keresés első 8 találata). Új keresésnél a fixture is újraépül.
 * `within`: a cél legfeljebb ennyiedik; `near`: a térkép közepe (alapból Budapest).
 */
export interface GoldenSearch {
  q: string;
  lang: 'en' | 'hu';
  near: { lat: number; lon: number };
  id: string;
  within: number;
  expected: string;
}

const BUDAPEST = { lat: 47.5, lon: 19.04 };
const SARAJEVO = { lat: 43.86, lon: 18.41 };

const search = (
  q: string,
  expected: string,
  id: string,
  { lang = 'hu', near = BUDAPEST, within = 1 }: Partial<GoldenSearch> = {},
): GoldenSearch => ({ q, lang, near, id, within, expected });

export const GOLDEN: GoldenSearch[] = [
  // elgépelés: betűcsere, hiányzó vagy fölös betű
  search('kkees', 'Kékes', 'N26863355'),
  search('balatno', 'Balaton', 'R1638031'),
  search('zermat', 'Zermatt', 'N80387968', { lang: 'en' }),
  search('krakko', 'Kraków', 'N1838666975'),
  search('dobogoko', 'Dobogó-kő', 'N269289980'),
  // ékezet nélkül és ékezettel, írásjellel
  search('kekes', 'Kékes', 'N26863355'),
  search('kékes-tető', 'Kékes (-tető)', 'N26863355'),
  search('gyor', 'Győr', 'N64624269'),
  search('grossglockner', 'Großglockner', 'N26863041', { lang: 'en' }),
  search('großglockner', 'Großglockner (ß)', 'N26863041', { lang: 'en' }),
  // előtag: gépelés közben
  search('bud', 'Budapest', 'N85788293'),
  search('mont bl', 'Mont Blanc', 'N281399025', { lang: 'en' }),
  search('zermatt swi', 'Zermatt (Switzerland)', 'N80387968', { lang: 'en' }),
  // több szó, földrajzi köznévvel
  search('balaton tó', 'Balaton (tó)', 'R1638031'),
  search('lago garda', 'Garda-tó (lago)', 'R8569'),
  search('lake of constance', 'Lake Constance', 'R1156846', { lang: 'en' }),
  search('mont blanc', 'Mont Blanc', 'N281399025', { lang: 'en' }),
  // nevek más nyelven: magyar, angol, helyi
  search('becs', 'Bécs', 'N17328659'),
  search('vienna', 'Vienna', 'N17328659', { lang: 'en' }),
  search('moscow', 'Moscow', 'N1686293227', { lang: 'en' }),
  search('krakow', 'Kraków', 'N1838666975', { lang: 'en' }),
  // fontosság: a nevezetes hely előbb, mint a névrokonai
  search('budapest', 'Budapest', 'N85788293'),
  search('matra', 'Mátra', 'W279583932'),
  search('garda', 'Garda-tó', 'R8569'),
  search('szentendre', 'Szentendre', 'N73993229'),
  search('tenerife', 'Tenerife', 'R2108882'),
  search('mallorca', 'Mallorca', 'R6803636'),
  search('hvar', 'Hvar (sziget)', 'R6114691'),
  search('london', 'London', 'N107775', { lang: 'en' }),
  // alternatív név (OSM `alt_name`)
  search('naranjo de bulnes', 'Picu Urriellu', 'N129959999'),
  // közelség: azonos név, a térkép közepéhez közelebbi előbb
  search('visegrad', 'Visegrád (Budapestről)', 'N243682125'),
  search('visegrad', 'Višegrad (Szarajevóból)', 'N170724373', { near: SARAJEVO }),
];
