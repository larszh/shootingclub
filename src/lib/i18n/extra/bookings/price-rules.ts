/**
 * «bookings.rules.»: Preisregeln der Reservationen (Verwaltung, Preistest) und die Anzeige der
 * angewendeten Regel beim Buchen, in der Reservation und auf der Rechnung.
 * Aufbau pro Schlüssel [de, fr, it, en]; wird in ../bookings.ts eingebunden.
 */
type Row = readonly [de: string, fr: string, it: string, en: string];

const rows: Record<string, Row> = {
  // Anzeige beim Buchen, in der Reservation und auf der Rechnung
  "bookings.rules.applied": ["Tarif: {name}", "Tarif : {name}", "Tariffa: {name}", "Rate: {name}"],
  "bookings.rules.dayHint": ["Das sind die Grundpreise. An diesem Tag gilt je nach Zeit: {names}.", "Ce sont les prix de base. Ce jour-là, selon l’heure : {names}.", "Questi sono i prezzi base. In questo giorno, secondo l’orario: {names}.", "These are the base prices. On this day, depending on the time: {names}."],
  "bookings.rules.changed": ["Der Preis hat sich gerade geändert: neu {price}. Bitte prüfen und nochmals buchen.", "Le prix vient de changer : {price} désormais. Merci de vérifier et de réserver à nouveau.", "Il prezzo è appena cambiato: ora {price}. Verifica e prenota di nuovo.", "The price has just changed: now {price}. Please check and book again."],

  // Liste
  "bookings.rules.tab": ["Preisregeln", "Règles de prix", "Regole di prezzo", "Price rules"],
  "bookings.rules.subtitle": ["Andere Preise je nach Person, Tag und Zeit", "Prix différents selon la personne, le jour et l’heure", "Prezzi diversi secondo persona, giorno e orario", "Different prices by person, day and time"],
  "bookings.rules.new": ["Neue Regel", "Nouvelle règle", "Nuova regola", "New rule"],
  "bookings.rules.intro": ["Von oben nach unten gilt die erste passende Regel. Passt keine, gilt der Grundpreis aus den Einstellungen. Spontan-Rabatt und Partnertarif kommen danach dazu.", "De haut en bas, la première règle qui convient s’applique. Si aucune ne convient, le prix de base des paramètres s’applique. La réduction de dernière minute et le tarif partenaire s’ajoutent ensuite.", "Dall’alto in basso vale la prima regola adatta. Se nessuna è adatta, vale il prezzo base delle impostazioni. Lo sconto last minute e la tariffa partner si aggiungono dopo.", "From top to bottom, the first matching rule applies. If none matches, the base price from the settings applies. The last-minute discount and partner rate are added afterwards."],
  "bookings.rules.existing": ["Änderungen gelten nur für neue Reservationen. Bestehende behalten ihren Preis. Serien bleiben kostenlos.", "Les changements ne concernent que les nouvelles réservations. Les réservations existantes gardent leur prix. Les séries restent gratuites.", "Le modifiche valgono solo per le nuove prenotazioni. Quelle esistenti mantengono il loro prezzo. Le serie restano gratuite.", "Changes only apply to new bookings. Existing bookings keep their price. Series remain free of charge."],
  "bookings.rules.emptyTitle": ["Noch keine Preisregeln", "Pas encore de règles de prix", "Ancora nessuna regola di prezzo", "No price rules yet"],
  "bookings.rules.emptyText": ["Es gilt überall der Grundpreis. Mit einer Regel schiessen zum Beispiel Junioren gratis oder alle werktags günstiger.", "Le prix de base s’applique partout. Avec une règle, les juniors tirent par exemple gratuitement ou tout le monde paie moins cher en semaine.", "Vale ovunque il prezzo base. Con una regola, per esempio, gli juniores sparano gratis o tutti pagano meno nei giorni feriali.", "The base price applies everywhere. With a rule, juniors can shoot for free, for example, or everyone can pay less on weekdays."],
  "bookings.rules.off": ["Aus", "Désactivée", "Disattivata", "Off"],
  "bookings.rules.turnOn": ["Einschalten", "Activer", "Attiva", "Turn on"],
  "bookings.rules.turnOff": ["Ausschalten", "Désactiver", "Disattiva", "Turn off"],
  "bookings.rules.edit": ["Bearbeiten", "Modifier", "Modifica", "Edit"],
  "bookings.rules.delete": ["Löschen", "Supprimer", "Elimina", "Delete"],
  "bookings.rules.moveUp": ["«{name}» nach oben", "Monter «{name}»", "Sposta «{name}» in su", "Move “{name}” up"],
  "bookings.rules.moveDown": ["«{name}» nach unten", "Descendre «{name}»", "Sposta «{name}» in giù", "Move “{name}” down"],
  "bookings.rules.deleteTitle": ["Preisregel «{name}» löschen?", "Supprimer la règle de prix «{name}» ?", "Eliminare la regola di prezzo «{name}»?", "Delete price rule “{name}”?"],
  "bookings.rules.deleteText": ["Bestehende Reservationen behalten ihren Preis.", "Les réservations existantes gardent leur prix.", "Le prenotazioni esistenti mantengono il loro prezzo.", "Existing bookings keep their price."],

  // Regel in Worten
  "bookings.rules.sentence": ["{subject}: {effect}", "{subject} : {effect}", "{subject}: {effect}", "{subject}: {effect}"],
  "bookings.rules.who.ALL": ["Alle", "Tout le monde", "Tutti", "Everyone"],
  "bookings.rules.who.MEMBERS": ["Eigene Mitglieder", "Membres de la société", "Soci della società", "Own members"],
  "bookings.rules.who.ACTIVE": ["Aktivmitglieder", "Membres actifs", "Soci attivi", "Active members"],
  "bookings.rules.who.JUNIOR": ["Junioren", "Juniors", "Juniores", "Juniors"],
  "bookings.rules.who.PASSIVE": ["Passivmitglieder", "Membres passifs", "Soci passivi", "Passive members"],
  "bookings.rules.who.HONORARY": ["Ehrenmitglieder", "Membres d’honneur", "Soci onorari", "Honorary members"],
  "bookings.rules.who.SUPPORTER": ["Gönner", "Donateurs", "Sostenitori", "Supporters"],
  "bookings.rules.who.PARTNERS": ["Mitglieder von Partnervereinen", "Membres de sociétés partenaires", "Soci di società partner", "Members of partner clubs"],
  "bookings.rules.who.GUESTS": ["Personen ohne Konto", "Personnes sans compte", "Persone senza account", "People without an account"],
  "bookings.rules.timeFrom": ["ab {time}", "dès {time}", "dalle {time}", "from {time}"],
  "bookings.rules.timeUntil": ["bis {time}", "jusqu’à {time}", "fino alle {time}", "until {time}"],
  "bookings.rules.effect.free": ["gratis", "gratuit", "gratis", "free"],
  "bookings.rules.effect.same": ["normaler Grundpreis", "prix de base normal", "prezzo base normale", "normal base price"],
  "bookings.rules.effect.percent": ["{percent} % des Grundpreises", "{percent} % du prix de base", "{percent} % del prezzo base", "{percent}% of the base price"],
  "bookings.rules.effect.fixed": ["{price} pro Buchung", "{price} par réservation", "{price} per prenotazione", "{price} per booking"],

  // Formular
  "bookings.rules.newTitle": ["Neue Preisregel", "Nouvelle règle de prix", "Nuova regola di prezzo", "New price rule"],
  "bookings.rules.editTitle": ["Preisregel bearbeiten", "Modifier la règle de prix", "Modifica regola di prezzo", "Edit price rule"],
  "bookings.rules.f.name": ["Name", "Nom", "Nome", "Name"],
  "bookings.rules.f.nameHint": ["Steht beim Buchen und auf der Rechnung.", "Affiché lors de la réservation et sur la facture.", "Compare alla prenotazione e sulla fattura.", "Shown when booking and on the invoice."],
  "bookings.rules.f.namePh": ["z.B. Junioren gratis", "p. ex. Juniors gratuits", "p. es. Juniores gratis", "e.g. Juniors free"],
  "bookings.rules.f.audience": ["Für wen?", "Pour qui ?", "Per chi?", "For whom?"],
  "bookings.rules.f.resource": ["Wofür?", "Pour quoi ?", "Per cosa?", "For what?"],
  "bookings.rules.f.allResources": ["Alle Ressourcen", "Toutes les ressources", "Tutte le risorse", "All resources"],
  "bookings.rules.f.weekdays": ["An welchen Tagen?", "Quels jours ?", "In quali giorni?", "On which days?"],
  "bookings.rules.f.weekdaysHint": ["Nichts gewählt = alle Tage", "Rien de choisi = tous les jours", "Nessuna scelta = tutti i giorni", "Nothing selected = every day"],
  "bookings.rules.f.timed": ["Nur zu bestimmten Zeiten", "Seulement à certaines heures", "Solo in certi orari", "Only at certain times"],
  "bookings.rules.f.timedHint": ["Es zählt der Beginn der Reservation. 00:00 als Ende bedeutet Mitternacht.", "C’est le début de la réservation qui compte. 00:00 comme fin signifie minuit.", "Conta l’inizio della prenotazione. 00:00 come fine significa mezzanotte.", "The start of the booking counts. 00:00 as the end means midnight."],
  "bookings.rules.f.start": ["Beginn ab", "Début dès", "Inizio dalle", "Starting from"],
  "bookings.rules.f.end": ["Beginn vor", "Début avant", "Inizio prima delle", "Starting before"],
  "bookings.rules.f.price": ["Was kostet es?", "Combien cela coûte-t-il ?", "Quanto costa?", "What does it cost?"],
  "bookings.rules.f.mode.FREE": ["Gratis", "Gratuit", "Gratis", "Free"],
  "bookings.rules.f.mode.PERCENT": ["Prozent", "Pour cent", "Percentuale", "Percent"],
  "bookings.rules.f.mode.FIXED": ["Fixpreis", "Prix fixe", "Prezzo fisso", "Fixed price"],
  "bookings.rules.f.percent": ["Prozent des Grundpreises", "Pour cent du prix de base", "Percentuale del prezzo base", "Percent of the base price"],
  "bookings.rules.f.percentHint": ["50 = halber Preis, 100 = normaler Preis, 150 = 50 % Zuschlag", "50 = moitié prix, 100 = prix normal, 150 = 50 % de supplément", "50 = metà prezzo, 100 = prezzo normale, 150 = 50 % di supplemento", "50 = half price, 100 = normal price, 150 = 50% surcharge"],
  "bookings.rules.f.amount": ["Preis pro Buchung ({currency})", "Prix par réservation ({currency})", "Prezzo per prenotazione ({currency})", "Price per booking ({currency})"],
  "bookings.rules.f.amountHint": ["Unabhängig von Dauer und Anzahl Personen", "Indépendamment de la durée et du nombre de personnes", "Indipendente dalla durata e dal numero di persone", "Regardless of duration and number of people"],
  "bookings.rules.f.active": ["Regel ist eingeschaltet", "La règle est activée", "La regola è attivata", "Rule is turned on"],
  "bookings.rules.f.preview": ["So gilt die Regel", "Voici comment la règle s’applique", "Così vale la regola", "How the rule applies"],
  "bookings.rules.f.save": ["Speichern", "Enregistrer", "Salva", "Save"],

  // Preistest
  "bookings.rules.test.title": ["Preis testen", "Tester un prix", "Prova un prezzo", "Test a price"],
  "bookings.rules.test.text": ["Zeigt, was eine Reservation jetzt kosten würde. Es wird nichts gebucht.", "Indique ce qu’une réservation coûterait maintenant. Rien n’est réservé.", "Mostra quanto costerebbe ora una prenotazione. Non viene prenotato nulla.", "Shows what a booking would cost now. Nothing is booked."],
  "bookings.rules.test.who": ["Wer bucht?", "Qui réserve ?", "Chi prenota?", "Who is booking?"],
  "bookings.rules.test.members": ["Eigene Mitglieder", "Membres de la société", "Soci della società", "Own members"],
  "bookings.rules.test.partners": ["Partnervereine", "Sociétés partenaires", "Società partner", "Partner clubs"],
  "bookings.rules.test.resource": ["Ressource", "Ressource", "Risorsa", "Resource"],
  "bookings.rules.test.date": ["Datum", "Date", "Data", "Date"],
  "bookings.rules.test.time": ["Beginn", "Début", "Inizio", "Start"],
  "bookings.rules.test.duration": ["Dauer", "Durée", "Durata", "Duration"],
  "bookings.rules.test.submit": ["Preis berechnen", "Calculer le prix", "Calcola il prezzo", "Calculate price"],
  "bookings.rules.test.rule": ["Angewendete Regel", "Règle appliquée", "Regola applicata", "Applied rule"],
  "bookings.rules.test.noRule": ["Keine, es gilt der Grundpreis", "Aucune, le prix de base s’applique", "Nessuna, vale il prezzo base", "None, the base price applies"],
  "bookings.rules.test.base": ["Grundpreis", "Prix de base", "Prezzo base", "Base price"],
  "bookings.rules.test.afterRule": ["Preis nach der Regel", "Prix après la règle", "Prezzo dopo la regola", "Price after the rule"],
  "bookings.rules.test.discount": ["Rabatt", "Réduction", "Sconto", "Discount"],
  "bookings.rules.test.total": ["Preis", "Prix", "Prezzo", "Price"],

  // Meldungen
  "bookings.rules.msg.on": ["«{name}» ist eingeschaltet.", "«{name}» est activée.", "«{name}» è attivata.", "“{name}” is on."],
  "bookings.rules.msg.off": ["«{name}» ist ausgeschaltet.", "«{name}» est désactivée.", "«{name}» è disattivata.", "“{name}” is off."],
  "bookings.rules.msg.deleted": ["«{name}» ist gelöscht.", "«{name}» est supprimée.", "«{name}» è eliminata.", "“{name}” has been deleted."],
  "bookings.rules.err.name": ["Bitte einen Namen mit 2 bis 80 Zeichen eingeben.", "Merci d’indiquer un nom de 2 à 80 caractères.", "Inserisci un nome da 2 a 80 caratteri.", "Please enter a name of 2 to 80 characters."],
  "bookings.rules.err.time": ["Bitte gültige Zeiten eingeben.", "Merci d’indiquer des heures valables.", "Inserisci orari validi.", "Please enter valid times."],
  "bookings.rules.err.timeOrder": ["Das Ende muss nach dem Beginn liegen. Für Zeiten über Mitternacht bitte zwei Regeln erfassen.", "La fin doit être après le début. Pour des heures au-delà de minuit, merci de créer deux règles.", "La fine deve essere dopo l’inizio. Per orari oltre la mezzanotte crea due regole.", "The end must be after the start. For times past midnight, please create two rules."],
  "bookings.rules.err.percent": ["Bitte eine ganze Zahl von 0 bis 500 als Prozentsatz eingeben.", "Merci d’indiquer un pourcentage entier de 0 à 500.", "Inserisci una percentuale intera da 0 a 500.", "Please enter a whole percentage from 0 to 500."],
  "bookings.rules.err.amount": ["Bitte einen gültigen Betrag eingeben, z.B. 15.50.", "Merci d’indiquer un montant valable, p. ex. 15.50.", "Inserisci un importo valido, p. es. 15.50.", "Please enter a valid amount, e.g. 15.50."],
  "bookings.rules.err.invalid": ["Ungültige Eingabe.", "Saisie non valable.", "Dati non validi.", "Invalid input."],
  "bookings.rules.err.resource": ["Ressource nicht gefunden.", "Ressource introuvable.", "Risorsa non trovata.", "Resource not found."],
  "bookings.rules.err.notFound": ["Preisregel nicht gefunden.", "Règle de prix introuvable.", "Regola di prezzo non trovata.", "Price rule not found."],
  "bookings.rules.err.test": ["Bitte Person, Ressource, Datum, Beginn und Dauer wählen.", "Merci de choisir la personne, la ressource, la date, le début et la durée.", "Scegli persona, risorsa, data, inizio e durata.", "Please choose person, resource, date, start and duration."],
  "bookings.rules.err.notShared": ["Diese Ressource ist nicht für diesen Partnerverein freigegeben.", "Cette ressource n’est pas partagée avec cette société partenaire.", "Questa risorsa non è condivisa con questa società partner.", "This resource is not shared with this partner club."],
};

export default rows;
