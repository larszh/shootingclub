/**
 * Zusatz-Wörterbuch «exchange» (Welle F): Programm-Austausch (JSON), Gäste zuordnen, Website-Widgets,
 * Meldungen des Mitglieder-Imports und der Dateiablage, Limiten-Formular Feldschiessen,
 * CSV-Kopfzeilen des Verbands und Vorschläge für Kategorien und Einheiten.
 *
 * Aufbau: pro Schlüssel ein Tupel [de, fr, it, en], Platzhalter {name} usw. in allen Sprachen
 * identisch. Im Französischen setzt frSpacing() die schmalen geschützten Leerzeichen.
 * Mehrzahl über `<basis>.one`/`<basis>.other` (Platzhalter {n}).
 *
 * Meldungen aus reinen Funktionen (exchange.mimp., exchange.award.) entstehen auf Deutsch und werden
 * mit exchangeMsgKey() über ihren deutschen Text gefunden: Deutsche Texte hier und im Code gleich halten.
 */
import type { TFunction } from "../core";
import type { Rows } from "./admin2/row";
import { frSpacing } from "./admin2";

export const ROWS: Rows = {
  // --- Programm exportieren / importieren -------------------------------------------------
  "exchange.prog.export": ["Als Datei exportieren", "Exporter dans un fichier", "Esporta in un file", "Export as file"],
  "exchange.prog.exportHint": ["Datei zum Weitergeben an andere Vereine. Enthält nur das Programm, keine Vereinsdaten und keine Resultate.", "Fichier à transmettre à d’autres sociétés. Contient uniquement le programme, sans données de la société ni résultats.", "File da passare ad altre società. Contiene solo il programma, senza dati della società né risultati.", "File to pass on to other clubs. Contains only the programme, no club data and no results."],
  "exchange.prog.title": ["Programm importieren", "Importer un programme", "Importa un programma", "Import programme"],
  "exchange.prog.subtitle": ["Aus einer Datei, die ein anderer Verein exportiert hat", "À partir d’un fichier exporté par une autre société", "Da un file esportato da un’altra società", "From a file another club has exported"],
  "exchange.prog.link": ["Importieren", "Importer", "Importa", "Import"],
  "exchange.prog.back": ["Programme", "Programmes", "Programmi", "Programmes"],
  "exchange.prog.choose": ["Programm-Datei wählen (.json)", "Choisir le fichier du programme (.json)", "Scegli il file del programma (.json)", "Choose programme file (.json)"],
  "exchange.prog.limit": ["Höchstens {kb} KB. Ein Programm pro Datei.", "{kb} Ko au maximum. Un programme par fichier.", "Al massimo {kb} KB. Un programma per file.", "At most {kb} KB. One programme per file."],
  "exchange.prog.how": ["So geht’s: Der andere Verein öffnet das Programm unter Schiessen → Programme und tippt auf «Als Datei exportieren». Diese Datei wählst du hier. Übernommen wird erst nach der Vorschau.", "Marche à suivre : l’autre société ouvre le programme sous Tir → Programmes et touche «Exporter dans un fichier». Choisis ce fichier ici. Rien n’est repris avant l’aperçu.", "Come funziona: l’altra società apre il programma in Tiro → Programmi e tocca «Esporta in un file». Scegli qui quel file. Nulla viene ripreso prima dell’anteprima.", "How it works: the other club opens the programme under Shooting → Programmes and taps “Export as file”. Choose that file here. Nothing is imported before the preview."],
  "exchange.prog.reading": ["Datei wird geprüft…", "Vérification du fichier…", "Verifica del file…", "Checking file…"],
  "exchange.prog.preview": ["Vorschau", "Aperçu", "Anteprima", "Preview"],
  "exchange.prog.name": ["Name des Programms", "Nom du programme", "Nome del programma", "Programme name"],
  "exchange.prog.nameHint": ["Unter diesem Namen erscheint es in deinem Verein.", "Il apparaît sous ce nom dans ta société.", "Appare con questo nome nella tua società.", "It appears under this name in your club."],
  "exchange.prog.duplicate": ["Ein Programm mit dem Namen «{name}» gibt es in deinem Verein schon. Bitte den Namen anpassen oder bewusst ein zweites anlegen.", "Un programme nommé «{name}» existe déjà dans ta société. Modifie le nom ou crée volontairement un second programme.", "Nella tua società esiste già un programma con il nome «{name}». Modifica il nome o creane consapevolmente un secondo.", "Your club already has a programme called “{name}”. Change the name or deliberately create a second one."],
  "exchange.prog.officialTitle": ["Bitte prüfen: amtliche Angaben aus der Datei", "À vérifier : indications officielles du fichier", "Da verificare: indicazioni ufficiali del file", "Please check: official details from the file"],
  "exchange.prog.officialText": ["Diese Werte stammen vom anderen Verein. Bitte vor der Verwendung mit den aktuellen Vorgaben (VBS/SSV/Kanton) vergleichen.", "Ces valeurs proviennent de l’autre société. Compare-les avec les prescriptions actuelles (DDPS/FST/canton) avant l’utilisation.", "Questi valori provengono dall’altra società. Prima dell’uso confrontali con le prescrizioni attuali (DDPS/FST/Cantone).", "These values come from the other club. Compare them with the current requirements (DDPS/SSV/canton) before use."],
  "exchange.prog.kind": ["Amtliches Programm: {kind}", "Programme officiel : {kind}", "Programma ufficiale: {kind}", "Official programme: {kind}"],
  "exchange.prog.passMin": ["Bestanden ab {n} Punkten", "Réussi dès {n} points", "Superato da {n} punti", "Pass from {n} points"],
  "exchange.prog.passZeros": ["Bestanden mit höchstens {n} Nullern", "Réussi avec {n} zéros au maximum", "Superato con al massimo {n} zeri", "Pass with at most {n} zeros"],
  "exchange.prog.stages": ["Ablauf", "Déroulement", "Svolgimento", "Course of fire"],
  "exchange.prog.max": ["max. {max}", "max. {max}", "max. {max}", "max. {max}"],
  "exchange.prog.save": ["In den Verein übernehmen", "Reprendre dans la société", "Riprendi nella società", "Add to the club"],
  "exchange.prog.saving": ["Wird übernommen…", "Reprise en cours…", "Ripresa in corso…", "Adding…"],
  "exchange.prog.other": ["Andere Datei", "Autre fichier", "Altro file", "Other file"],
  "exchange.prog.saved": ["Programm importiert", "Programme importé", "Programma importato", "Programme imported"],
  "exchange.prog.err.noFile": ["Bitte eine Datei auswählen.", "Merci de choisir un fichier.", "Scegli un file.", "Please choose a file."],
  "exchange.prog.err.tooLarge": ["Die Datei ist zu gross (höchstens {kb} KB).", "Le fichier est trop volumineux ({kb} Ko au maximum).", "Il file è troppo grande (al massimo {kb} KB).", "The file is too large (at most {kb} KB)."],
  "exchange.prog.err.notJson": ["Das ist keine gültige JSON-Datei.", "Ce n’est pas un fichier JSON valable.", "Non è un file JSON valido.", "This is not a valid JSON file."],
  "exchange.prog.err.notProgram": ["Das ist keine Programm-Datei aus Standchef.", "Ce n’est pas un fichier de programme Standchef.", "Non è un file di programma Standchef.", "This is not a programme file from Standchef."],
  "exchange.prog.err.version": ["Diese Datei stammt aus einer neueren Version von Standchef und kann hier nicht gelesen werden.", "Ce fichier provient d’une version plus récente de Standchef et ne peut pas être lu ici.", "Questo file proviene da una versione più recente di Standchef e non può essere letto qui.", "This file comes from a newer version of Standchef and can’t be read here."],
  "exchange.prog.err.invalid": ["Das Programm in der Datei ist nicht vollständig oder ungültig: {fields}.", "Le programme du fichier est incomplet ou non valable : {fields}.", "Il programma nel file è incompleto o non valido: {fields}.", "The programme in the file is incomplete or invalid: {fields}."],
  "exchange.prog.err.name": ["Der Name braucht 2 bis 80 Zeichen.", "Le nom doit compter de 2 à 80 caractères.", "Il nome deve avere da 2 a 80 caratteri.", "The name needs 2 to 80 characters."],
  "exchange.prog.err.moduleOff": ["Die Punkteerfassung ist in diesem Verein nicht aktiv.", "La saisie des points n’est pas active dans cette société.", "La registrazione punti non è attiva in questa società.", "Scoring is not enabled for this club."],
  "exchange.prog.err.notSignedIn": ["Bitte zuerst anmelden.", "Merci de te connecter d’abord.", "Prima effettua l’accesso.", "Please sign in first."],
  "exchange.prog.err.noRight": ["Keine Berechtigung.", "Pas d’autorisation.", "Nessuna autorizzazione.", "No permission."],
  "exchange.prog.err.notFound": ["Programm nicht gefunden.", "Programme introuvable.", "Programma non trovato.", "Programme not found."],
  "exchange.prog.err.broken": ["Dieses Programm hat keine gültigen Serien und kann nicht exportiert werden.", "Ce programme n’a pas de séries valables et ne peut pas être exporté.", "Questo programma non ha serie valide e non può essere esportato.", "This programme has no valid series and can’t be exported."],
  "exchange.prog.f.name": ["Name", "nom", "nome", "name"],
  "exchange.prog.f.description": ["Beschreibung", "description", "descrizione", "description"],
  "exchange.prog.f.discipline": ["Disziplin", "discipline", "disciplina", "discipline"],
  "exchange.prog.f.weaponNote": ["Waffe", "arme", "arma", "weapon"],
  "exchange.prog.f.scoringMode": ["Wertung", "évaluation", "valutazione", "scoring"],
  "exchange.prog.f.stages": ["Serien", "séries", "serie", "series"],
  "exchange.prog.f.officialKind": ["Art des amtlichen Programms", "type de programme officiel", "tipo di programma ufficiale", "type of official programme"],
  "exchange.prog.f.passMinScore": ["Mindestpunkte", "points minimaux", "punti minimi", "minimum points"],
  "exchange.prog.f.passMaxZeros": ["Höchstzahl Nuller", "nombre maximal de zéros", "numero massimo di zeri", "maximum zeros"],
  "exchange.prog.f.stage": ["Serie {n} ({field})", "série {n} ({field})", "serie {n} ({field})", "series {n} ({field})"],
  "exchange.prog.f.distanceM": ["Distanz", "distance", "distanza", "distance"],
  "exchange.prog.f.shots": ["Schusszahl", "nombre de coups", "numero di colpi", "number of shots"],
  "exchange.prog.f.maxPerShot": ["Maximalring", "point maximal", "punto massimo", "maximum ring"],
  "exchange.prog.f.timeLimitSec": ["Zeitlimite", "limite de temps", "limite di tempo", "time limit"],
  "exchange.prog.f.position": ["Stellung", "position", "posizione", "position"],
  "exchange.prog.f.targetName": ["Scheibe", "cible", "bersaglio", "target"],
  "exchange.prog.f.note": ["Hinweis", "remarque", "osservazione", "note"],
  "exchange.prog.f.zones": ["Trefferzonen", "zones de touché", "zone di colpo", "hit zones"],
  "exchange.prog.f.program": ["Programm", "programme", "programma", "programme data"],

  // --- Gäste zuordnen -------------------------------------------------------------------------
  "exchange.guest.title": ["Gäste zuordnen", "Attribuer les invités", "Attribuisci gli ospiti", "Assign guests"],
  "exchange.guest.subtitle": ["Resultate von Gästen nachträglich einem Mitglied geben", "Donner après coup les résultats d’invités à un membre", "Assegnare a posteriori i risultati degli ospiti a un membro", "Give guest results to a member afterwards"],
  "exchange.guest.back": ["Schiessen", "Tir", "Tiro", "Shooting"],
  "exchange.guest.open": ["Gäste mit Resultaten", "Invités avec résultats", "Ospiti con risultati", "Guests with results"],
  "exchange.guest.search": ["Gast suchen", "Chercher un invité", "Cerca un ospite", "Search guest"],
  "exchange.guest.none": ["Keine Gäste", "Aucun invité", "Nessun ospite", "No guests"],
  "exchange.guest.noneText": ["Sobald in einem Durchgang ein Gast erfasst ist, kannst du sein Resultat hier einem Mitglied zuordnen.", "Dès qu’un invité est saisi dans une passe, tu peux attribuer ici son résultat à un membre.", "Non appena un ospite è registrato in una passata, qui puoi assegnare il suo risultato a un membro.", "As soon as a guest is recorded in a pass, you can assign the result to a member here."],
  "exchange.guest.noHit": ["Kein Gast mit diesem Namen.", "Aucun invité de ce nom.", "Nessun ospite con questo nome.", "No guest with this name."],
  "exchange.guest.results.one": ["{n} Resultat", "{n} résultat", "{n} risultato", "{n} result"],
  "exchange.guest.results.other": ["{n} Resultate", "{n} résultats", "{n} risultati", "{n} results"],
  "exchange.guest.truncated": ["Gezeigt werden die neuesten {n} Resultate von Gästen.", "Seuls les {n} résultats d’invités les plus récents sont affichés.", "Sono mostrati i {n} risultati più recenti di ospiti.", "Only the latest {n} guest results are shown."],
  "exchange.guest.assign": ["Zuordnen", "Attribuer", "Assegna", "Assign"],
  "exchange.guest.assignTitle": ["«{name}» zuordnen", "Attribuer «{name}»", "Assegna «{name}»", "Assign “{name}”"],
  "exchange.guest.scope": ["Welche Resultate?", "Quels résultats ?", "Quali risultati?", "Which results?"],
  "exchange.guest.scope.all": ["Alle mit diesem Namen ({n})", "Tous ceux de ce nom ({n})", "Tutti con questo nome ({n})", "All with this name ({n})"],
  "exchange.guest.scope.allHint": ["Alle Resultate, die im Verein unter «{name}» als Gast erfasst sind", "Tous les résultats saisis dans la société au nom de l’invité «{name}»", "Tutti i risultati registrati nella società come ospite «{name}»", "All results recorded in the club for the guest “{name}”"],
  "exchange.guest.placeholderNote": ["«{name}» ist kein eindeutiger Name. Solche Resultate lassen sich nur einzeln zuordnen.", "«{name}» n’est pas un nom univoque. Ces résultats ne peuvent être attribués qu’un par un.", "«{name}» non è un nome univoco. Questi risultati si possono assegnare solo singolarmente.", "“{name}” is not a distinct name. Such results can only be assigned one at a time."],
  "exchange.guest.member": ["Mitglied", "Membre", "Membro", "Member"],
  "exchange.guest.chooseMember": ["Mitglied wählen", "Choisir un membre", "Scegli un membro", "Choose member"],
  "exchange.guest.check": ["Prüfen", "Vérifier", "Verifica", "Check"],
  "exchange.guest.checking": ["Wird geprüft…", "Vérification…", "Verifica in corso…", "Checking…"],
  "exchange.guest.previewTitle.one": ["{n} Resultat von «{guest}» wird {member} zugeordnet", "{n} résultat de «{guest}» sera attribué à {member}", "{n} risultato di «{guest}» sarà assegnato a {member}", "{n} result of “{guest}” will be assigned to {member}"],
  "exchange.guest.previewTitle.other": ["{n} Resultate von «{guest}» werden {member} zugeordnet", "{n} résultats de «{guest}» seront attribués à {member}", "{n} risultati di «{guest}» saranno assegnati a {member}", "{n} results of “{guest}” will be assigned to {member}"],
  "exchange.guest.previewNone": ["Nichts zuzuordnen", "Rien à attribuer", "Niente da assegnare", "Nothing to assign"],
  "exchange.guest.period": ["{from} bis {to}", "du {from} au {to}", "dal {from} al {to}", "{from} to {to}"],
  "exchange.guest.previewHint": ["Die Resultate zählen danach in Statistik, Ranglisten und Jahresmeisterschaft des Mitglieds. Das lässt sich unten rückgängig machen.", "Les résultats comptent ensuite dans les statistiques, les classements et le championnat annuel du membre. L’attribution peut être annulée plus bas.", "I risultati contano poi nelle statistiche, nelle classifiche e nel campionato annuale del membro. L’assegnazione si può annullare più sotto.", "The results then count towards the member’s statistics, rankings and annual championship. This can be undone below."],
  "exchange.guest.skipped": ["Nicht zuordenbar", "Non attribuables", "Non assegnabili", "Can’t be assigned"],
  "exchange.guest.skip.member": ["Das Mitglied nimmt an diesem Durchgang schon teil", "Le membre participe déjà à cette passe", "Il membro partecipa già a questa passata", "The member already takes part in this pass"],
  "exchange.guest.skip.official": ["Amtlich bestätigt: nur durch den Schützenmeister", "Confirmé officiellement : uniquement par le chef de tir", "Confermato ufficialmente: solo dal capo tiro", "Officially confirmed: only by the range officer"],
  "exchange.guest.skip.ambiguous": ["Mehrere Gäste mit diesem Namen im gleichen Durchgang: bitte einzeln zuordnen", "Plusieurs invités de ce nom dans la même passe : à attribuer un par un", "Più ospiti con questo nome nella stessa passata: assegnare singolarmente", "Several guests with this name in the same pass: please assign one at a time"],
  "exchange.guest.confirm.one": ["{n} Resultat zuordnen", "Attribuer {n} résultat", "Assegna {n} risultato", "Assign {n} result"],
  "exchange.guest.confirm.other": ["{n} Resultate zuordnen", "Attribuer {n} résultats", "Assegna {n} risultati", "Assign {n} results"],
  "exchange.guest.close": ["Abbrechen", "Annuler", "Annulla", "Cancel"],
  "exchange.guest.official": ["Amtlich", "Officiel", "Ufficiale", "Official"],
  "exchange.guest.done": ["Zugeordnete Gäste", "Invités attribués", "Ospiti assegnati", "Assigned guests"],
  "exchange.guest.doneNone": ["Noch keine Gäste zugeordnet.", "Aucun invité attribué pour l’instant.", "Ancora nessun ospite assegnato.", "No guests assigned yet."],
  "exchange.guest.doneRow": ["{guest} → {member}", "{guest} → {member}", "{guest} → {member}", "{guest} → {member}"],
  "exchange.guest.doneTruncated": ["Gezeigt werden die neuesten {n} zugeordneten Resultate.", "Seuls les {n} résultats attribués les plus récents sont affichés.", "Sono mostrati i {n} risultati assegnati più recenti.", "Only the latest {n} assigned results are shown."],
  "exchange.guest.undo": ["Rückgängig", "Annuler l’attribution", "Annulla assegnazione", "Undo"],
  "exchange.guest.undoAll": ["Alle rückgängig", "Tout annuler", "Annulla tutto", "Undo all"],
  "exchange.guest.undoQ": ["Zuordnung rückgängig machen?", "Annuler l’attribution ?", "Annullare l’assegnazione?", "Undo assignment?"],
  "exchange.guest.undoText.one": ["{n} Resultat gehört danach wieder dem Gast «{guest}» und zählt nicht mehr für {member}.", "{n} résultat appartiendra de nouveau à l’invité «{guest}» et ne comptera plus pour {member}.", "{n} risultato apparterrà di nuovo all’ospite «{guest}» e non conterà più per {member}.", "{n} result will belong to the guest “{guest}” again and no longer count for {member}."],
  "exchange.guest.undoText.other": ["{n} Resultate gehören danach wieder dem Gast «{guest}» und zählen nicht mehr für {member}.", "{n} résultats appartiendront de nouveau à l’invité «{guest}» et ne compteront plus pour {member}.", "{n} risultati apparterranno di nuovo all’ospite «{guest}» e non conteranno più per {member}.", "{n} results will belong to the guest “{guest}” again and no longer count for {member}."],
  "exchange.guest.undoOfficial": ["Achtung: Amtliche Bestätigungen werden dabei aufgehoben.", "Attention : les confirmations officielles seront annulées.", "Attenzione: le conferme ufficiali verranno revocate.", "Note: official confirmations will be revoked."],
  "exchange.guest.msg.assigned.one": ["{n} Resultat zugeordnet", "{n} résultat attribué", "{n} risultato assegnato", "{n} result assigned"],
  "exchange.guest.msg.assigned.other": ["{n} Resultate zugeordnet", "{n} résultats attribués", "{n} risultati assegnati", "{n} results assigned"],
  "exchange.guest.msg.undone.one": ["{n} Resultat gehört wieder dem Gast", "{n} résultat appartient de nouveau à l’invité", "{n} risultato appartiene di nuovo all’ospite", "{n} result belongs to the guest again"],
  "exchange.guest.msg.undone.other": ["{n} Resultate gehören wieder dem Gast", "{n} résultats appartiennent de nouveau à l’invité", "{n} risultati appartengono di nuovo all’ospite", "{n} results belong to the guest again"],
  "exchange.guest.err.noRight": ["Nur Trainer und Vorstand können Gäste zuordnen.", "Seuls les entraîneurs et le comité peuvent attribuer des invités.", "Solo allenatori e comitato possono assegnare gli ospiti.", "Only trainers and the committee can assign guests."],
  "exchange.guest.err.invalid": ["Ungültige Eingabe.", "Saisie non valable.", "Dati non validi.", "Invalid input."],
  "exchange.guest.err.member": ["Dieses Mitglied gibt es im Verein nicht (mehr).", "Ce membre n’existe pas (plus) dans la société.", "Questo membro non esiste (più) nella società.", "This member is not (or no longer) in the club."],
  "exchange.guest.err.gone": ["Dieses Resultat gehört nicht mehr einem Gast. Bitte die Seite neu laden.", "Ce résultat n’appartient plus à un invité. Merci de recharger la page.", "Questo risultato non appartiene più a un ospite. Ricarica la pagina.", "This result no longer belongs to a guest. Please reload the page."],
  "exchange.guest.err.changed": ["Die Angaben haben sich inzwischen geändert. Bitte nochmals prüfen.", "Les données ont changé entre-temps. Merci de vérifier à nouveau.", "Nel frattempo i dati sono cambiati. Verifica di nuovo.", "The data has changed in the meantime. Please check again."],
  "exchange.guest.err.undoGone": ["Diese Zuordnung gibt es nicht mehr. Bitte die Seite neu laden.", "Cette attribution n’existe plus. Merci de recharger la page.", "Questa assegnazione non esiste più. Ricarica la pagina.", "This assignment no longer exists. Please reload the page."],
  "exchange.guest.err.undoOfficial": ["Amtlich bestätigte Resultate kann nur der Schützenmeister zurückgeben.", "Seul le chef de tir peut rendre des résultats confirmés officiellement.", "Solo il capo tiro può restituire risultati confermati ufficialmente.", "Only the range officer can return officially confirmed results."],
  "exchange.guest.err.undoLinked": ["Auf diesem Resultat beruht eine Qualifikation oder ein Kursresultat. Bitte zuerst dort entfernen.", "Une qualification ou un résultat de cours repose sur ce résultat. Merci de les supprimer d’abord.", "Su questo risultato si basa una qualifica o un risultato di corso. Rimuovili prima.", "A qualification or course result is based on this result. Please remove it there first."],

  // --- Website-Widgets --------------------------------------------------------------------------
  "exchange.embed.lang": ["Sprache", "Langue", "Lingua", "Language"],
  "exchange.embed.langHint": ["Sprache des Widgets auf der Website. Namen von Anlässen und eigenen Programmen bleiben, wie sie erfasst sind.", "Langue du widget sur le site web. Les noms des manifestations et de vos programmes restent tels que saisis.", "Lingua del widget sul sito web. I nomi degli eventi e dei vostri programmi restano come inseriti.", "Language of the widget on the website. Names of events and your own programmes stay as entered."],
  "exchange.embed.langAuto": ["Sprache des Vereins ({lang})", "Langue de la société ({lang})", "Lingua della società ({lang})", "Club language ({lang})"],
  "exchange.embed.badLink.title": ["Link nicht gültig", "Lien non valable", "Link non valido", "Link not valid"],
  "exchange.embed.badLink.text": ["Dieses Widget gibt es nicht (mehr). Bitte beim Verein den aktuellen Code verlangen.", "Ce widget n’existe pas (plus). Merci de demander le code actuel à la société.", "Questo widget non esiste (più). Chiedi alla società il codice attuale.", "This widget does not (or no longer) exist. Please ask the club for the current code."],
  "exchange.embed.w.calendar": ["Kalender", "Calendrier", "Calendario", "Calendar"],
  "exchange.embed.w.ranking": ["Rangliste", "Classement", "Classifica", "Ranking"],
  "exchange.embed.w.championship": ["Jahresmeisterschaft", "Championnat annuel", "Campionato annuale", "Annual championship"],
  "exchange.embed.w.times": ["Schiesszeiten", "Heures de tir", "Orari di tiro", "Shooting times"],
  "exchange.embed.moduleOff": ["Dieses Widget ist beim Verein nicht aktiviert.", "Ce widget n’est pas activé dans la société.", "Questo widget non è attivato presso la società.", "This widget is not enabled for the club."],
  "exchange.embed.notReleased": ["Dieser Code ist nicht freigegeben. Bitte in Standchef unter Verwaltung → Website-Widgets neu erzeugen.", "Ce code n’est pas autorisé. Merci de le générer à nouveau dans Standchef sous Administration → Widgets pour site web.", "Questo codice non è autorizzato. Generalo di nuovo in Standchef in Amministrazione → Widget per il sito web.", "This code has not been released. Please generate it again in Standchef under Administration → Website widgets."],
  "exchange.embed.cal.title": ["Nächste Anlässe", "Prochaines manifestations", "Prossimi eventi", "Upcoming events"],
  "exchange.embed.cal.empty": ["Zurzeit sind keine Anlässe geplant.", "Aucune manifestation n’est prévue pour le moment.", "Al momento non sono previsti eventi.", "There are currently no events planned."],
  "exchange.embed.cal.allDay": ["ganztägig", "toute la journée", "tutto il giorno", "all day"],
  "exchange.embed.cal.time": ["{time} Uhr", "{time}", "{time}", "{time}"],
  "exchange.embed.cal.cancelled": ["Abgesagt", "Annulé", "Annullato", "Cancelled"],
  "exchange.embed.cal.subscribe": ["In Kalender übernehmen", "Ajouter au calendrier", "Aggiungi al calendario", "Add to calendar"],
  "exchange.embed.times.empty": ["Es sind keine Schiesszeiten hinterlegt.", "Aucune heure de tir n’est enregistrée.", "Non sono registrati orari di tiro.", "No shooting times are recorded."],
  "exchange.embed.times.note": ["Bewilligte Schiesszeiten der Anlage. Ausnahmen (z.B. Anlässe, Feiertage) sind möglich.", "Heures de tir autorisées de l’installation. Des exceptions (p. ex. manifestations, jours fériés) sont possibles.", "Orari di tiro autorizzati dell’impianto. Sono possibili eccezioni (p. es. eventi, giorni festivi).", "Approved shooting times of the facility. Exceptions (e.g. events, public holidays) are possible."],
  "exchange.embed.times.wholeRange": ["Ganze Anlage", "Toute l’installation", "Tutto l’impianto", "Whole range"],
  "exchange.embed.times.closed": ["kein Schiessbetrieb", "pas de tir", "nessun tiro", "no shooting"],
  "exchange.embed.rank.title": ["Rangliste {program}", "Classement {program}", "Classifica {program}", "Ranking {program}"],
  "exchange.embed.rank.sub": ["{period} · bestes Resultat pro Mitglied", "{period} · meilleur résultat par membre", "{period} · miglior risultato per membro", "{period} · best result per member"],
  "exchange.embed.rank.empty": ["Im gewählten Zeitraum gibt es noch keine abgeschlossenen Durchgänge.", "Il n’y a pas encore de passes terminées pour la période choisie.", "Nel periodo scelto non ci sono ancora passate concluse.", "There are no finished passes in the chosen period yet."],
  "exchange.embed.rank.shown": ["Gezeigt werden die besten {n} von {total}.", "Les {n} meilleurs sur {total} sont affichés.", "Sono mostrati i migliori {n} su {total}.", "Showing the best {n} of {total}."],
  "exchange.embed.rank.max": ["Maximum: {max}", "Maximum : {max}", "Massimo: {max}", "Maximum: {max}"],
  "exchange.embed.rank.gone": ["Das Programm gibt es nicht mehr.", "Le programme n’existe plus.", "Il programma non esiste più.", "The programme no longer exists."],
  "exchange.embed.ch.sub": ["Jahresmeisterschaft {year}", "Championnat annuel {year}", "Campionato annuale {year}", "Annual championship {year}"],
  "exchange.embed.ch.gone": ["Diese Meisterschaft ist nicht (mehr) veröffentlicht.", "Ce championnat n’est pas (plus) publié.", "Questo campionato non è (più) pubblicato.", "This championship is not (or no longer) published."],
  "exchange.embed.ch.empty": ["Noch niemand ist klassiert.", "Personne n’est encore classé.", "Nessuno è ancora classificato.", "Nobody is ranked yet."],
  "exchange.embed.ch.unclassified": ["{n} weitere noch nicht klassiert (Pflichtprogramme fehlen).", "Encore {n} non classé(s) (programmes obligatoires manquants).", "Altri {n} non ancora classificati (mancano programmi obbligatori).", "{n} more not ranked yet (mandatory programmes missing)."],
  "exchange.embed.shooter": ["Schütze/in", "Tireur/tireuse", "Tiratore/tiratrice", "Shooter"],

  // --- Mitglieder-Import: Meldungen (deutscher Text = Text im Code) ------------------------------
  "exchange.mimp.empty": ["Die Datei ist leer.", "Le fichier est vide.", "Il file è vuoto.", "The file is empty."],
  "exchange.mimp.tooLarge": ["Die Datei ist grösser als 2 MB. Bitte in mehrere Dateien aufteilen.", "Le fichier dépasse 2 Mo. Merci de le répartir en plusieurs fichiers.", "Il file supera i 2 MB. Suddividilo in più file.", "The file is larger than 2 MB. Please split it into several files."],
  "exchange.mimp.notCsv": ["Das sieht nicht nach einer CSV-Datei aus. Bitte in Excel «Speichern unter → CSV (Trennzeichen-getrennt)» wählen.", "Cela ne ressemble pas à un fichier CSV. Dans Excel, choisis «Enregistrer sous → CSV (séparateur : point-virgule)».", "Non sembra un file CSV. In Excel scegli «Salva con nome → CSV (delimitato dal separatore di elenco)».", "This doesn’t look like a CSV file. In Excel, choose “Save as → CSV (comma delimited)”."],
  "exchange.mimp.noData": ["Die Datei enthält keine Datenzeilen (erste Zeile = Spaltennamen).", "Le fichier ne contient aucune ligne de données (première ligne = noms des colonnes).", "Il file non contiene righe di dati (prima riga = nomi delle colonne).", "The file contains no data rows (first row = column names)."],
  "exchange.mimp.tooManyRows": ["Zu viele Zeilen ({n}). Höchstens {max} pro Import.", "Trop de lignes ({n}). {max} au maximum par import.", "Troppe righe ({n}). Al massimo {max} per importazione.", "Too many rows ({n}). At most {max} per import."],
  "exchange.mimp.tooManyRowsX": ["Zu viele Zeilen. Höchstens {max} pro Import.", "Trop de lignes. {max} au maximum par import.", "Troppe righe. Al massimo {max} per importazione.", "Too many rows. At most {max} per import."],
  "exchange.mimp.column": ["Spalte {n}", "Colonne {n}", "Colonna {n}", "Column {n}"],
  "exchange.mimp.xlsxUnreadable": ["Die Excel-Datei konnte nicht gelesen werden. Bitte als CSV speichern und erneut hochladen.", "Le fichier Excel n’a pas pu être lu. Merci de l’enregistrer au format CSV et de le charger à nouveau.", "Il file Excel non ha potuto essere letto. Salvalo come CSV e ricaricalo.", "The Excel file could not be read. Please save it as CSV and upload it again."],
  "exchange.mimp.xlsxNoSheet": ["Kein Tabellenblatt in der Excel-Datei gefunden.", "Aucune feuille de calcul trouvée dans le fichier Excel.", "Nessun foglio di lavoro trovato nel file Excel.", "No worksheet found in the Excel file."],
  "exchange.mimp.xlsxNoData": ["Die Excel-Datei enthält keine Datenzeilen (erste Zeile = Spaltennamen).", "Le fichier Excel ne contient aucune ligne de données (première ligne = noms des colonnes).", "Il file Excel non contiene righe di dati (prima riga = nomi delle colonne).", "The Excel file contains no data rows (first row = column names)."],
  "exchange.mimp.chooseFile": ["Bitte eine Datei auswählen.", "Merci de choisir un fichier.", "Scegli un file.", "Please choose a file."],
  "exchange.mimp.format": ["Dieses Format wird nicht unterstützt. Bitte als CSV oder .xlsx speichern.", "Ce format n’est pas pris en charge. Merci d’enregistrer au format CSV ou .xlsx.", "Questo formato non è supportato. Salva come CSV o .xlsx.", "This format is not supported. Please save as CSV or .xlsx."],
  "exchange.mimp.unreadable": ["Die Datei konnte nicht gelesen werden.", "Le fichier n’a pas pu être lu.", "Il file non ha potuto essere letto.", "The file could not be read."],
  "exchange.mimp.invalidInput": ["Ungültige Eingabe", "Saisie non valable", "Dati non validi", "Invalid input"],
  "exchange.mimp.invalidData": ["Ungültige Daten", "Données non valables", "Dati non validi", "Invalid data"],
  "exchange.mimp.noRows": ["Keine Zeilen", "Aucune ligne", "Nessuna riga", "No rows"],
  "exchange.mimp.maxRows": ["Höchstens {max} Zeilen pro Import", "{max} lignes au maximum par import", "Al massimo {max} righe per importazione", "At most {max} rows per import"],
  "exchange.mimp.needName": ["Bitte mindestens eine Spalte als Name, Vorname oder Nachname zuordnen.", "Merci d’attribuer au moins une colonne au nom, au prénom ou au nom de famille.", "Assegna almeno una colonna a nome completo, nome o cognome.", "Please map at least one column to name, first name or last name."],
  "exchange.mimp.selection": ["Die Auswahl passt nicht zu den Zeilen. Bitte die Vorschau neu laden.", "La sélection ne correspond pas aux lignes. Merci de recharger l’aperçu.", "La selezione non corrisponde alle righe. Ricarica l’anteprima.", "The selection doesn’t match the rows. Please reload the preview."],
  "exchange.mimp.pending": ["Beitrittsanfrage offen – bitte unter Mitglieder → Anfragen freigeben.", "Demande d’adhésion en suspens – merci de l’approuver sous Membres → Demandes.", "Richiesta di adesione in sospeso – approvala in Membri → Richieste.", "Membership request pending – please approve it under Members → Requests."],
  "exchange.mimp.nameMissing": ["Name fehlt", "Nom manquant", "Nome mancante", "Name missing"],
  "exchange.mimp.noName": ["(ohne Name)", "(sans nom)", "(senza nome)", "(no name)"],
  "exchange.mimp.number": ["Nr. {number}", "N° {number}", "N. {number}", "No. {number}"],
  "exchange.mimp.emailInvalid": ["E-Mail «{value}» ungültig – ohne E-Mail übernommen", "E-mail «{value}» non valable – repris sans e-mail", "E-mail «{value}» non valida – ripreso senza e-mail", "Email “{value}” invalid – imported without email"],
  "exchange.mimp.emailTwice": ["E-Mail doppelt in der Datei (auch Zeile {line})", "E-mail en double dans le fichier (aussi ligne {line})", "E-mail doppia nel file (anche riga {line})", "Email appears twice in the file (also row {line})"],
  "exchange.mimp.dateUnknown": ["{field} «{value}» nicht erkannt – leer gelassen", "{field} «{value}» non reconnu – laissé vide", "{field} «{value}» non riconosciuto – lasciato vuoto", "{field} “{value}” not recognised – left empty"],
  "exchange.mimp.birthImplausible": ["Geburtsdatum {date} unplausibel – leer gelassen", "Date de naissance {date} peu plausible – laissée vide", "Data di nascita {date} non plausibile – lasciata vuota", "Date of birth {date} implausible – left empty"],
  "exchange.mimp.statusUnknown": ["Status «{value}» unbekannt – als «Aktiv» übernommen", "Statut «{value}» inconnu – repris comme «Actif»", "Stato «{value}» sconosciuto – ripreso come «Attivo»", "Status “{value}” unknown – imported as “Active”"],
  "exchange.mimp.numberTwice": ["Mitgliedernummer doppelt in der Datei (auch Zeile {line})", "Numéro de membre en double dans le fichier (aussi ligne {line})", "Numero di socio doppio nel file (anche riga {line})", "Member number appears twice in the file (also row {line})"],
  "exchange.mimp.sameName": ["Gleicher Name wie Zeile {line} (ohne E-Mail und Geburtsdatum) – bitte prüfen", "Même nom qu’à la ligne {line} (sans e-mail ni date de naissance) – à vérifier", "Stesso nome della riga {line} (senza e-mail e data di nascita) – da verificare", "Same name as row {line} (no email or date of birth) – please check"],
  "exchange.mimp.shortened": ["{field} gekürzt (max. {max} Zeichen)", "{field} : texte raccourci (max. {max} caractères)", "{field}: testo abbreviato (max. {max} caratteri)", "{field} shortened (max. {max} characters)"],
  "exchange.mimp.categoryUnknown": ["Kategorie «{value}» gibt es nicht – keine Kategorie zugeordnet", "La catégorie «{value}» n’existe pas – aucune catégorie attribuée", "La categoria «{value}» non esiste – nessuna categoria assegnata", "Category “{value}” doesn’t exist – no category assigned"],
  "exchange.mimp.accountDeleted": ["Zu dieser E-Mail gibt es ein gelöschtes Konto – ohne E-Mail erfassen oder andere Adresse verwenden", "Un compte supprimé existe pour cet e-mail – saisir sans e-mail ou utiliser une autre adresse", "Per questa e-mail esiste un account eliminato – registrare senza e-mail o usare un altro indirizzo", "There is a deleted account for this email – record without email or use another address"],
  "exchange.mimp.leftOther": ["Ausgetreten und hat ein Konto aus einem anderen Verein – wird nicht übernommen", "A quitté la société et a un compte d’une autre société – n’est pas repris", "Dimissionario con un account di un’altra società – non viene ripreso", "Has left and has an account from another club – will not be imported"],

  // --- Dateiablage: Meldungen der Speicher-Adapter -------------------------------------------------
  "exchange.storage.s3Missing": ["Für diese Datei fehlen die S3-Zugangsdaten. Bitte unter Verwaltung → Dateiablage wieder eintragen.", "Les données d’accès S3 manquent pour ce fichier. Merci de les saisir à nouveau sous Administration → Classement des fichiers.", "Per questo file mancano i dati di accesso S3. Reinseriscili in Amministrazione → Archivio file.", "The S3 credentials for this file are missing. Please enter them again under Administration → File storage."],
  "exchange.storage.davMissing": ["Für diese Datei fehlen die Nextcloud-Zugangsdaten. Bitte unter Verwaltung → Dateiablage wieder eintragen.", "Les données d’accès Nextcloud manquent pour ce fichier. Merci de les saisir à nouveau sous Administration → Classement des fichiers.", "Per questo file mancano i dati di accesso Nextcloud. Reinseriscili in Amministrazione → Archivio file.", "The Nextcloud credentials for this file are missing. Please enter them again under Administration → File storage."],
  "exchange.storage.unknownProvider": ["Unbekannter Speicher «{name}».", "Stockage inconnu «{name}».", "Archivio sconosciuto «{name}».", "Unknown storage “{name}”."],
  "exchange.storage.broken": ["Die gespeicherten Zugangsdaten lassen sich nicht mehr entschlüsseln. Bitte unter Verwaltung → Dateiablage neu eintragen.", "Les données d’accès enregistrées ne peuvent plus être déchiffrées. Merci de les saisir à nouveau sous Administration → Classement des fichiers.", "I dati di accesso salvati non si possono più decifrare. Reinseriscili in Amministrazione → Archivio file.", "The saved credentials can no longer be decrypted. Please enter them again under Administration → File storage."],
  "exchange.storage.badTenant": ["Ungültige Vereins-ID", "ID de société non valable", "ID della società non valido", "Invalid club ID"],
  "exchange.storage.badPath": ["Ungültiger Speicherpfad", "Chemin de stockage non valable", "Percorso di archiviazione non valido", "Invalid storage path"],
  "exchange.storage.needUrl": ["{label}: Bitte eine vollständige Adresse mit https:// angeben.", "{label} : merci d’indiquer une adresse complète avec https://.", "{label}: indica un indirizzo completo con https://.", "{label}: please enter a full address with https://."],
  "exchange.storage.onlyHttps": ["{label}: Nur verschlüsselte Verbindungen (https://) sind erlaubt.", "{label} : seules les connexions chiffrées (https://) sont autorisées.", "{label}: sono ammesse solo connessioni cifrate (https://).", "{label}: only encrypted connections (https://) are allowed."],
  "exchange.storage.noCredsInUrl": ["{label}: Benutzername und Passwort bitte in den separaten Feldern angeben.", "{label} : merci d’indiquer le nom d’utilisateur et le mot de passe dans les champs prévus.", "{label}: inserisci nome utente e password negli appositi campi.", "{label}: please enter username and password in the separate fields."],
  "exchange.storage.privateHost": ["{label}: Interne Adressen sind nicht erlaubt.", "{label} : les adresses internes ne sont pas autorisées.", "{label}: gli indirizzi interni non sono ammessi.", "{label}: internal addresses are not allowed."],
  "exchange.storage.hostNotFound": ["{label}: Der Server «{host}» wurde nicht gefunden. Adresse prüfen.", "{label} : le serveur «{host}» est introuvable. Vérifie l’adresse.", "{label}: il server «{host}» non è stato trovato. Verifica l’indirizzo.", "{label}: the server “{host}” was not found. Check the address."],
  "exchange.storage.label.webdav": ["WebDAV-Adresse", "Adresse WebDAV", "Indirizzo WebDAV", "WebDAV address"],
  "exchange.storage.label.endpoint": ["Endpoint", "Endpoint", "Endpoint", "Endpoint"],
  "exchange.storage.noCode": ["Fehler", "erreur", "errore", "error"],
  "exchange.storage.localSave": ["Datei konnte auf dem Server nicht gespeichert werden ({code}).", "Le fichier n’a pas pu être enregistré sur le serveur ({code}).", "Il file non ha potuto essere salvato sul server ({code}).", "The file could not be saved on the server ({code})."],
  "exchange.storage.localNotFound": ["Die Datei wurde auf dem Server nicht gefunden.", "Le fichier est introuvable sur le serveur.", "Il file non è stato trovato sul server.", "The file was not found on the server."],
  "exchange.storage.localDelete": ["Datei konnte nicht gelöscht werden.", "Le fichier n’a pas pu être supprimé.", "Il file non ha potuto essere eliminato.", "The file could not be deleted."],
  "exchange.storage.localTestRead": ["Die Testdatei wurde nicht korrekt gelesen.", "Le fichier de test n’a pas été lu correctement.", "Il file di prova non è stato letto correttamente.", "The test file was not read correctly."],
  "exchange.storage.localNotWritable": ["Der Upload-Ordner auf dem Server ist nicht beschreibbar ({code}).", "Le dossier de téléversement du serveur n’est pas accessible en écriture ({code}).", "La cartella di caricamento sul server non è scrivibile ({code}).", "The upload folder on the server is not writable ({code})."],
  "exchange.storage.testBack": ["Die Testdatei wurde nicht korrekt zurückgelesen.", "Le fichier de test n’a pas été relu correctement.", "Il file di prova non è stato riletto correttamente.", "The test file was not read back correctly."],
  "exchange.storage.dav.auth": ["Benutzername oder App-Passwort ist falsch.", "Le nom d’utilisateur ou le mot de passe d’application est incorrect.", "Il nome utente o la password per l’app non è corretto.", "Username or app password is wrong."],
  "exchange.storage.dav.forbidden": ["Zugriff verweigert. Hat das Konto Schreibrechte auf den Ordner?", "Accès refusé. Le compte a-t-il les droits d’écriture sur le dossier ?", "Accesso negato. L’account ha i diritti di scrittura sulla cartella?", "Access denied. Does the account have write access to the folder?"],
  "exchange.storage.dav.notFound": ["{what}: nicht gefunden. Stimmt die WebDAV-Adresse?", "{what} : introuvable. L’adresse WebDAV est-elle correcte ?", "{what}: non trovato. L’indirizzo WebDAV è corretto?", "{what}: not found. Is the WebDAV address correct?"],
  "exchange.storage.dav.notFolder": ["Diese Adresse ist kein WebDAV-Ordner. Bitte die WebDAV-Adresse aus Nextcloud verwenden.", "Cette adresse n’est pas un dossier WebDAV. Merci d’utiliser l’adresse WebDAV indiquée dans Nextcloud.", "Questo indirizzo non è una cartella WebDAV. Usa l’indirizzo WebDAV indicato in Nextcloud.", "This address is not a WebDAV folder. Please use the WebDAV address from Nextcloud."],
  "exchange.storage.dav.full": ["Der Speicher in der Nextcloud ist voll.", "L’espace de stockage Nextcloud est plein.", "Lo spazio di archiviazione Nextcloud è pieno.", "The Nextcloud storage is full."],
  "exchange.storage.dav.redirect": ["Der Server leitet um. Bitte die genaue WebDAV-Adresse (mit https://) eintragen.", "Le serveur redirige la requête. Merci de saisir l’adresse WebDAV exacte (avec https://).", "Il server reindirizza. Inserisci l’indirizzo WebDAV esatto (con https://).", "The server redirects. Please enter the exact WebDAV address (with https://)."],
  "exchange.storage.dav.status": ["{what}: Der WebDAV-Server antwortet mit Status {status}.", "{what} : le serveur WebDAV répond avec le statut {status}.", "{what}: il server WebDAV risponde con lo stato {status}.", "{what}: the WebDAV server responds with status {status}."],
  "exchange.storage.dav.incomplete": ["WebDAV-Zugangsdaten sind unvollständig. Bitte in der Verwaltung ergänzen.", "Les données d’accès WebDAV sont incomplètes. Merci de les compléter dans l’administration.", "I dati di accesso WebDAV sono incompleti. Completali nell’amministrazione.", "The WebDAV credentials are incomplete. Please complete them in the administration."],
  "exchange.storage.dav.timeout": ["Der WebDAV-Server antwortet nicht (Zeitüberschreitung).", "Le serveur WebDAV ne répond pas (délai dépassé).", "Il server WebDAV non risponde (tempo scaduto).", "The WebDAV server is not responding (timeout)."],
  "exchange.storage.dav.unreachable": ["Der WebDAV-Server ist nicht erreichbar. Adresse prüfen.", "Le serveur WebDAV est inaccessible. Vérifie l’adresse.", "Il server WebDAV non è raggiungibile. Verifica l’indirizzo.", "The WebDAV server can’t be reached. Check the address."],
  "exchange.storage.dav.fileNotFound": ["Die Datei wurde in der Nextcloud nicht gefunden.", "Le fichier est introuvable dans Nextcloud.", "Il file non è stato trovato in Nextcloud.", "The file was not found in Nextcloud."],
  "exchange.storage.dav.what.mkdir": ["Ordner anlegen", "Création du dossier", "Creazione della cartella", "Creating the folder"],
  "exchange.storage.dav.what.upload": ["Hochladen", "Téléversement", "Caricamento", "Uploading"],
  "exchange.storage.dav.what.download": ["Herunterladen", "Téléchargement", "Scaricamento", "Downloading"],
  "exchange.storage.dav.what.delete": ["Löschen", "Suppression", "Eliminazione", "Deleting"],
  "exchange.storage.dav.what.check": ["Ordner prüfen", "Vérification du dossier", "Verifica della cartella", "Checking the folder"],
  "exchange.storage.s3.prefix": ["Präfix: nur Buchstaben, Ziffern, Punkt, Bindestrich und / verwenden.", "Préfixe : n’utiliser que des lettres, chiffres, points, tirets et /.", "Prefisso: usare solo lettere, cifre, punti, trattini e /.", "Prefix: use only letters, digits, full stops, hyphens and /."],
  "exchange.storage.s3.notFound": ["Die Datei wurde im S3-Speicher nicht gefunden.", "Le fichier est introuvable dans le stockage S3.", "Il file non è stato trovato nell’archivio S3.", "The file was not found in the S3 storage."],
  "exchange.storage.s3.noBucket": ["Der Bucket «{bucket}» existiert nicht. Name und Region prüfen.", "Le bucket «{bucket}» n’existe pas. Vérifie le nom et la région.", "Il bucket «{bucket}» non esiste. Verifica nome e regione.", "The bucket “{bucket}” does not exist. Check the name and region."],
  "exchange.storage.s3.badKey": ["Zugangsschlüssel oder Secret Key ist falsch.", "La clé d’accès ou la clé secrète est incorrecte.", "La chiave di accesso o la chiave segreta non è corretta.", "Access key or secret key is wrong."],
  "exchange.storage.s3.denied": ["Zugriff verweigert. Hat der Schlüssel Lese- und Schreibrechte auf den Bucket?", "Accès refusé. La clé a-t-elle les droits de lecture et d’écriture sur le bucket ?", "Accesso negato. La chiave ha i diritti di lettura e scrittura sul bucket?", "Access denied. Does the key have read and write access to the bucket?"],
  "exchange.storage.s3.region": ["Falsche Region für diesen Bucket.", "Région incorrecte pour ce bucket.", "Regione errata per questo bucket.", "Wrong region for this bucket."],
  "exchange.storage.s3.error": ["S3-Speicher meldet einen Fehler ({name}).", "Le stockage S3 signale une erreur ({name}).", "L’archivio S3 segnala un errore ({name}).", "The S3 storage reports an error ({name})."],
  "exchange.storage.s3.unreachable": ["Der S3-Speicher ist nicht erreichbar. Endpoint prüfen.", "Le stockage S3 est inaccessible. Vérifie l’endpoint.", "L’archivio S3 non è raggiungibile. Verifica l’endpoint.", "The S3 storage can’t be reached. Check the endpoint."],
  "exchange.storage.s3.unknown": ["Unbekannter Fehler beim S3-Speicher.", "Erreur inconnue du stockage S3.", "Errore sconosciuto dell’archivio S3.", "Unknown error with the S3 storage."],
  "exchange.storage.s3.incomplete": ["S3-Zugangsdaten sind unvollständig. Bitte in der Verwaltung ergänzen.", "Les données d’accès S3 sont incomplètes. Merci de les compléter dans l’administration.", "I dati di accesso S3 sono incompleti. Completali nell’amministrazione.", "The S3 credentials are incomplete. Please complete them in the administration."],
  "exchange.storage.s3.empty": ["Die Datei ist leer oder fehlt.", "Le fichier est vide ou manquant.", "Il file è vuoto o mancante.", "The file is empty or missing."],

  // --- Feldschiessen: Limiten-Formular (deutscher Text = Text im Code) -------------------------------
  "exchange.awardForm.label": ["Limiten {year}", "Limites {year}", "Limiti {year}", "Limits {year}"],
  "exchange.awardForm.format": ["Eine Zeile pro Limite: Kategorie;Alter von;Alter bis;Limite;Auszeichnung, optional ;Waffenkategorie (z.B. D). Alter leer = ohne Grenze, ohne Waffenkategorie = für alle. Zeilen mit # werden ignoriert.", "Une ligne par limite : catégorie;âge dès;âge jusqu’à;limite;distinction, facultatif ;catégorie d’arme (p. ex. D). Âge vide = sans restriction, sans catégorie d’arme = pour tous. Les lignes commençant par # sont ignorées.", "Una riga per limite: categoria;età da;età a;limite;distinzione, facoltativo ;categoria d’arma (p. es. D). Età vuota = senza restrizione, senza categoria d’arma = per tutti. Le righe che iniziano con # sono ignorate.", "One line per limit: category;age from;age to;limit;award, optionally ;weapon category (e.g. D). Empty age = no restriction, no weapon category = for everyone. Lines starting with # are ignored."],
  "exchange.awardForm.max": ["Maximum des Programms: {max}.", "Maximum du programme : {max}.", "Massimo del programma: {max}.", "Programme maximum: {max}."],
  "exchange.awardForm.placeholder1": ["Elite;21;59;…;Kranz", "Élite;21;59;…;Couronne", "Élite;21;59;…;Corona", "Elite;21;59;…;Wreath"],
  "exchange.awardForm.placeholder2": ["Elite;21;59;…;Anerkennungskarte", "Élite;21;59;…;Carte de reconnaissance", "Élite;21;59;…;Carta di riconoscimento", "Elite;21;59;…;Recognition card"],
  "exchange.awardForm.note": ["Limiten gemäss Ausschreibung eintragen. Die App hinterlegt keine offiziellen Werte. Alter nach Jahrgang (Jahr minus Geburtsjahr); ohne Alter gilt die Kategorie für alle.", "Saisir les limites selon le plan de tir. L’app ne contient pas de valeurs officielles. Âge selon l’année de naissance (année moins année de naissance) ; sans âge, la catégorie vaut pour tous.", "Inserire i limiti secondo il bando. L’app non contiene valori ufficiali. Età secondo la classe (anno meno anno di nascita); senza età la categoria vale per tutti.", "Enter the limits according to the shooting plan. The app does not contain any official values. Age by year of birth (year minus birth year); without an age the category applies to everyone."],
  "exchange.awardForm.save": ["Limiten speichern", "Enregistrer les limites", "Salva i limiti", "Save limits"],
  "exchange.awardForm.saving": ["Speichern…", "Enregistrement…", "Salvataggio…", "Saving…"],
  "exchange.awardForm.saved": ["Gespeichert.", "Enregistré.", "Salvato.", "Saved."],
  "exchange.award.saved.one": ["{n} Limite gespeichert", "{n} limite enregistrée", "{n} limite salvato", "{n} limit saved"],
  "exchange.award.saved.other": ["{n} Limiten gespeichert", "{n} limites enregistrées", "{n} limiti salvati", "{n} limits saved"],
  "exchange.award.removed": ["Limiten entfernt", "Limites supprimées", "Limiti rimossi", "Limits removed"],
  "exchange.award.noRight": ["Keine Berechtigung", "Pas d’autorisation", "Nessuna autorizzazione", "No permission"],
  "exchange.award.invalid": ["Ungültige Eingabe", "Saisie non valable", "Dati non validi", "Invalid input"],
  "exchange.award.programMissing": ["Programm fehlt", "Programme manquant", "Programma mancante", "Programme missing"],
  "exchange.award.badYear": ["Ungültiges Jahr", "Année non valable", "Anno non valido", "Invalid year"],
  "exchange.award.textTooLong": ["Text zu lang", "Texte trop long", "Testo troppo lungo", "Text too long"],
  "exchange.award.noProgram": ["Programm nicht verfügbar (Feldschiessen-Programm wählen).", "Programme non disponible (choisir un programme de tir en campagne).", "Programma non disponibile (scegliere un programma di tiro in campagna).", "Programme not available (choose a field shooting programme)."],
  "exchange.award.line.fields": ["Zeile {line}: fünf oder sechs Felder angeben (Kategorie;Alter von;Alter bis;Limite;Auszeichnung;Waffenkategorie).", "Ligne {line} : indiquer cinq ou six champs (catégorie;âge dès;âge jusqu’à;limite;distinction;catégorie d’arme).", "Riga {line}: indicare cinque o sei campi (categoria;età da;età a;limite;distinzione;categoria d’arma).", "Line {line}: enter five or six fields (category;age from;age to;limit;award;weapon category)."],
  "exchange.award.line.noCategory": ["Zeile {line}: Kategorie fehlt.", "Ligne {line} : catégorie manquante.", "Riga {line}: categoria mancante.", "Line {line}: category missing."],
  "exchange.award.line.categoryLong": ["Zeile {line}: Kategorie höchstens {max} Zeichen.", "Ligne {line} : catégorie de {max} caractères au maximum.", "Riga {line}: categoria di al massimo {max} caratteri.", "Line {line}: category at most {max} characters."],
  "exchange.award.line.brackets": ["Zeile {line}: Kategorie ohne Klammern angeben (das Alter gehört in die eigenen Felder).", "Ligne {line} : indiquer la catégorie sans parenthèses (l’âge a ses propres champs).", "Riga {line}: indicare la categoria senza parentesi (l’età ha i propri campi).", "Line {line}: enter the category without brackets (the age has its own fields)."],
  "exchange.award.line.ageInt": ["Zeile {line}: Alter als ganze Zahl angeben.", "Ligne {line} : indiquer l’âge en nombre entier.", "Riga {line}: indicare l’età come numero intero.", "Line {line}: enter the age as a whole number."],
  "exchange.award.line.ageRange": ["Zeile {line}: Alter zwischen 0 und 120.", "Ligne {line} : âge entre 0 et 120.", "Riga {line}: età tra 0 e 120.", "Line {line}: age between 0 and 120."],
  "exchange.award.line.ageOrder": ["Zeile {line}: «Alter von» ist grösser als «Alter bis».", "Ligne {line} : «âge dès» est supérieur à «âge jusqu’à».", "Riga {line}: «età da» è maggiore di «età a».", "Line {line}: “age from” is greater than “age to”."],
  "exchange.award.line.limitNumber": ["Zeile {line}: Limite als Zahl angeben.", "Ligne {line} : indiquer la limite sous forme de nombre.", "Riga {line}: indicare il limite come numero.", "Line {line}: enter the limit as a number."],
  "exchange.award.line.limitNegative": ["Zeile {line}: Limite nicht negativ.", "Ligne {line} : la limite ne peut pas être négative.", "Riga {line}: il limite non può essere negativo.", "Line {line}: the limit can’t be negative."],
  "exchange.award.line.limitMax": ["Zeile {line}: Limite {value} ist höher als das Maximum des Programms ({limit}).", "Ligne {line} : la limite {value} dépasse le maximum du programme ({limit}).", "Riga {line}: il limite {value} supera il massimo del programma ({limit}).", "Line {line}: limit {value} is higher than the programme maximum ({limit})."],
  "exchange.award.line.noAward": ["Zeile {line}: Auszeichnung fehlt (z.B. Kranz).", "Ligne {line} : distinction manquante (p. ex. couronne).", "Riga {line}: distinzione mancante (p. es. corona).", "Line {line}: award missing (e.g. wreath)."],
  "exchange.award.line.awardLong": ["Zeile {line}: Auszeichnung höchstens {max} Zeichen.", "Ligne {line} : distinction de {max} caractères au maximum.", "Riga {line}: distinzione di al massimo {max} caratteri.", "Line {line}: award at most {max} characters."],
  "exchange.award.line.weaponLong": ["Zeile {line}: Waffenkategorie höchstens {max} Zeichen.", "Ligne {line} : catégorie d’arme de {max} caractères au maximum.", "Riga {line}: categoria d’arma di al massimo {max} caratteri.", "Line {line}: weapon category at most {max} characters."],
  "exchange.award.line.otherAge": ["Zeile {line}: Kategorie «{name}» ist schon mit einem anderen Alter erfasst.", "Ligne {line} : la catégorie «{name}» est déjà saisie avec un autre âge.", "Riga {line}: la categoria «{name}» è già inserita con un’altra età.", "Line {line}: category “{name}” is already entered with a different age."],
  "exchange.award.line.twiceWeapon": ["Zeile {line}: «{award}» in der Kategorie «{name}» (Waffenkategorie {weapon}) doppelt.", "Ligne {line} : «{award}» en double dans la catégorie «{name}» (catégorie d’arme {weapon}).", "Riga {line}: «{award}» doppio nella categoria «{name}» (categoria d’arma {weapon}).", "Line {line}: “{award}” appears twice in category “{name}” (weapon category {weapon})."],
  "exchange.award.line.twice": ["Zeile {line}: «{award}» in der Kategorie «{name}» doppelt.", "Ligne {line} : «{award}» en double dans la catégorie «{name}».", "Riga {line}: «{award}» doppio nella categoria «{name}».", "Line {line}: “{award}” appears twice in category “{name}”."],
  "exchange.award.line.tooMany": ["Zeile {line}: höchstens {max} Limiten.", "Ligne {line} : {max} limites au maximum.", "Riga {line}: al massimo {max} limiti.", "Line {line}: at most {max} limits."],

  // --- Verband: CSV-Kopfzeilen ---------------------------------------------------------------------
  "exchange.assoc.club": ["Verein", "Société", "Società", "Club"],
  "exchange.assoc.members": ["Mitglieder", "Membres", "Soci", "Members"],
  "exchange.assoc.active": ["Aktive", "Actifs", "Attivi", "Active members"],
  "exchange.assoc.juniors": ["Junioren", "Juniors", "Juniori", "Juniors"],
  "exchange.assoc.opShooters": ["OP Schützen", "Tireurs OP", "Tiratori OB", "OP shooters"],
  "exchange.assoc.opPassed": ["OP bestanden", "OP réussis", "OB superati", "OP passed"],
  "exchange.assoc.opFailed": ["OP nicht bestandene Versuche", "OP tentatives non réussies", "OB tentativi non superati", "OP failed attempts"],
  "exchange.assoc.opRemaining": ["OP verblieben", "OP restés", "OB rimasti", "OP remaining"],
  "exchange.assoc.opNoRule": ["OP ohne Regel", "OP sans règle", "OB senza regola", "OP without rule"],
  "exchange.assoc.fsParticipants": ["FS Teilnahmen", "TC participations", "TC partecipazioni", "FS participations"],
  "exchange.assoc.fsMembers": ["FS Mitglieder", "TC membres", "TC soci", "FS members"],
  "exchange.assoc.fsGuests": ["FS Gäste", "TC invités", "TC ospiti", "FS guests"],
  "exchange.assoc.fsConfirmed": ["FS bestätigt", "TC confirmés", "TC confermati", "FS confirmed"],
  "exchange.assoc.unconfirmed": ["Unbestätigte Resultate", "Résultats non confirmés", "Risultati non confermati", "Unconfirmed results"],
  "exchange.assoc.nextDeadline": ["Nächste Frist", "Prochain délai", "Prossimo termine", "Next deadline"],
  "exchange.assoc.deadline": ["Frist", "Date du délai", "Data del termine", "Deadline date"],
  "exchange.assoc.rank": ["Rang", "Rang", "Rango", "Rank"],
  "exchange.assoc.name": ["Name", "Nom", "Nome", "Name"],
  "exchange.assoc.total": ["Total", "Total", "Totale", "Total"],
  "exchange.assoc.zeros": ["Nuller", "Zéros", "Zeri", "Zeros"],
  "exchange.assoc.results": ["Resultate", "Résultats", "Risultati", "Results"],
  "exchange.assoc.shooters": ["Schützen", "Tireurs", "Tiratori", "Shooters"],
  "exchange.assoc.anonymous": ["Vereine ohne Namensfreigabe", "Sociétés sans autorisation de publier les noms", "Società senza autorizzazione per i nomi", "Clubs not sharing names"],

  // --- Vorschläge (Schützenstube, Munition) -----------------------------------------------------------
  "exchange.sug.kiosk.drinks": ["Getränke", "Boissons", "Bevande", "Drinks"],
  "exchange.sug.kiosk.hotDrinks": ["Warme Getränke", "Boissons chaudes", "Bevande calde", "Hot drinks"],
  "exchange.sug.kiosk.food": ["Essen", "Repas", "Pasti", "Food"],
  "exchange.sug.kiosk.snacks": ["Snacks", "Snacks", "Snack", "Snacks"],
  "exchange.sug.kiosk.targets": ["Scheiben & Material", "Cibles et matériel", "Bersagli e materiale", "Targets & equipment"],
  "exchange.sug.unit.box": ["Schachtel", "Boîte", "Scatola", "Box"],
  "exchange.sug.unit.pack": ["Packung", "Paquet", "Pacchetto", "Pack"],
  "exchange.sug.unit.piece": ["Stück", "Pièce", "Pezzo", "Piece"],
  "exchange.sug.unit.magazine": ["Magazin", "Magasin", "Caricatore", "Magazine"],
  "exchange.sug.unit.tin": ["Dose", "Bidon", "Barattolo", "Tin"],
};

const de: Record<string, string> = {};
const fr: Record<string, string> = {};
const it: Record<string, string> = {};
const en: Record<string, string> = {};
for (const [key, [d, f, i, e]] of Object.entries(ROWS)) {
  de[key] = d;
  fr[key] = frSpacing(f);
  it[key] = i;
  en[key] = e;
}

const dict: { de: Record<string, string>; fr: Record<string, string>; it: Record<string, string>; en: Record<string, string> } = { de, fr, it, en };

export default dict;

// ---------------------------------------------------------------------------
// Deutsche Meldungen aus reinen Funktionen nachträglich übersetzen
// ---------------------------------------------------------------------------

type Pattern = { key: string; re: RegExp; names: string[]; literal: number };

/** Platzhalter, die immer Zahlen sind (alle anderen treffen beliebigen Text). */
const NUMERIC = new Set(["n", "max", "line"]);
const patternCache = new Map<string, Pattern[]>();

function patternsFor(prefix: string): Pattern[] {
  let list = patternCache.get(prefix);
  if (!list) {
    list = Object.entries(de)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, text]) => {
        const names: string[] = [];
        const src = text.split(/(\{\w+\})/).map((part) => {
          const m = /^\{(\w+)\}$/.exec(part);
          if (!m) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          names.push(m[1]!);
          return NUMERIC.has(m[1]!) ? "(\\d+)" : "(.+?)";
        }).join("");
        return { key, re: new RegExp(`^${src}$`, "s"), names, literal: text.replace(/\{\w+\}/g, "").length };
      })
      // Meldungen mit mehr festem Text zuerst (genauere Muster)
      .sort((a, b) => b.literal - a.literal);
    patternCache.set(prefix, list);
  }
  return list;
}

/** Schlüssel und Platzhalterwerte zu einer deutschen Meldung mit diesem Schlüssel-Präfix, sonst null. */
export function exchangeMsgKey(prefix: string, msg: string): { key: string; vars: Record<string, string> } | null {
  for (const p of patternsFor(prefix)) {
    const m = p.re.exec(msg);
    if (m) return { key: p.key, vars: Object.fromEntries(p.names.map((n, i) => [n, m[i + 1] ?? ""])) };
  }
  return null;
}

/** Übersetzt eine deutsche Meldung; unbekannte Meldungen bleiben unverändert. */
export function translateExchangeMsg(t: TFunction, prefix: string, msg: string): string {
  const hit = exchangeMsgKey(prefix, msg);
  return hit ? t(hit.key, hit.vars) : msg;
}
