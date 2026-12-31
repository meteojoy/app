/** A zivatar esélye ettől (%) látszik a térképen és a buborékban. */
export const THUNDER_FROM = 5;

/** Az érték (%), ahonnan a térkép csíkoz, és ahol a csíkozás a legerősebb. */
export const THUNDER_DOMAIN: [number, number] = [THUNDER_FROM, 50];
/** A figyelmeztetés 0 vagy 100: vékony csík elég, mert télen akár a fél térképen ott lehet. */
export const WARNING_DOMAIN: [number, number] = [50, 250];
