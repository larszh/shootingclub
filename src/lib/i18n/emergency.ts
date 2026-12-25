/**
 * Notvorrat an Texten, fest im JavaScript: für die Fehlerseite, falls die Wörterbuch-Datei gar nicht
 * geladen werden konnte (siehe dictionaries.tsx). Gleicher Wortlaut wie im Wörterbuch (emergency.test.ts).
 */
import { LOCALES, type Locale } from "./locales";

/** Schlüssel → [de, fr, it, en] */
export const EMERGENCY_TEXTS: Record<string, readonly [string, string, string, string]> = {
  "shell.common.toHome": ["Zur Startseite","Vers l’accueil","Alla pagina iniziale","Go to home page"],
  "shell.error.code": ["Fehlercode:","Code d’erreur :","Codice di errore:","Error code:"],
  "shell.error.metaTitle": ["Fehler","Erreur","Errore","Error"],
  "shell.error.offlineContent": ["Offline-Inhalte","Contenus hors ligne","Contenuti offline","Offline content"],
  "shell.error.offlineText": ["Keine Verbindung – Inhalte, die du schon geöffnet hast, sind offline verfügbar. Resultate, die du jetzt erfasst, werden übertragen, sobald du wieder online bist.","Pas de connexion – les contenus que tu as déjà ouverts restent disponibles hors ligne. Les résultats que tu saisis maintenant seront transmis dès que tu seras de nouveau en ligne.","Nessuna connessione – i contenuti che hai già aperto sono disponibili offline. I risultati che registri ora verranno trasmessi non appena sarai di nuovo online.","No connection – content you have already opened is available offline. Results you record now will be transferred as soon as you are back online."],
  "shell.error.offlineTitle": ["Keine Verbindung","Pas de connexion","Nessuna connessione","No connection"],
  "shell.error.retry": ["Nochmals versuchen","Réessayer","Riprova","Try again"],
  "shell.error.text": ["Diese Seite konnte nicht geladen werden. Versuch es bitte nochmals. Wenn es wieder passiert, hilft oft ein Neuladen der App.","Cette page n’a pas pu être chargée. Merci de réessayer. Si cela se reproduit, recharger l’app aide souvent.","Non è stato possibile caricare questa pagina. Riprova. Se succede di nuovo, spesso aiuta ricaricare l’app.","This page could not be loaded. Please try again. If it happens again, reloading the app often helps."],
  "shell.error.title": ["Da ging etwas daneben","Raté, quelque chose a mal tourné","Qualcosa è andato storto","Something went wrong"],
};

export function emergencyText(locale: Locale, key: string): string | undefined {
  return EMERGENCY_TEXTS[key]?.[LOCALES.indexOf(locale)];
}
