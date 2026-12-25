import type { Rows } from "../admin2/row";

/** Beitragsregeln: Familienrabatt, anteilige Beiträge, Rechnung neu berechnen. */
const rows: Rows = {
  "club.fee.rules": ["Rabatte und anteilige Beiträge", "Rabais et cotisations au prorata", "Sconti e quote proporzionali", "Discounts and partial-year fees"],
  "club.fee.rulesHint": ["Gilt für neue Rechnungen. Bereits verschickte bleiben, wie sie sind.", "S’applique aux nouvelles factures. Celles déjà envoyées restent telles quelles.", "Vale per le nuove fatture. Quelle già inviate restano come sono.", "Applies to new invoices. Those already sent stay as they are."],
  "club.fee.percent": ["Familienrabatt in %", "Rabais famille en %", "Sconto famiglia in %", "Family discount in %"],
  "club.fee.percentHint": ["0 heisst kein Rabatt", "0 signifie aucun rabais", "0 significa nessuno sconto", "0 means no discount"],
  "club.fee.from": ["Gilt ab Person", "Dès la personne", "Dalla persona", "From person"],
  "club.fee.from.1": ["1 (alle)", "1 (toutes)", "1 (tutte)", "1 (everyone)"],
  "club.fee.max": ["Höchstbetrag pro Familie in {currency}", "Montant maximal par famille en {currency}", "Importo massimo per famiglia in {currency}", "Maximum per family in {currency}"],
  "club.fee.maxHint": ["Leer lassen für keine Obergrenze", "Laisser vide pour aucune limite", "Lasciare vuoto per nessun limite", "Leave empty for no limit"],
  "club.fee.familyHint": ["Als Familie zählt, wer im selben Haushalt eingetragen ist. Den vollen Beitrag zahlt, wer den höchsten hat.", "Forment une famille les membres du même ménage. La personne avec la cotisation la plus élevée paie le montant complet.", "Formano una famiglia i membri della stessa economia domestica. Chi ha la quota più alta paga l’importo intero.", "Members of the same household count as a family. The person with the highest fee pays the full amount."],
  "club.fee.households": ["Haushalte verwalten", "Gérer les ménages", "Gestisci le economie domestiche", "Manage households"],
  "club.fee.join": ["Eintritt im Lauf des Jahres anteilig", "Arrivée en cours d’année au prorata", "Entrata durante l’anno in proporzione", "Partial fee when joining during the year"],
  "club.fee.joinHint": ["Eintritt im März: 10 von 12 Monaten. Massgebend ist das Eintrittsdatum beim Mitglied.", "Arrivée en mars : 10 mois sur 12. La date d’entrée du membre fait foi.", "Entrata a marzo: 10 mesi su 12. Conta la data di entrata del membro.", "Joining in March: 10 of 12 months. The member’s joining date counts."],
  "club.fee.leave": ["Austritt im Lauf des Jahres anteilig", "Départ en cours d’année au prorata", "Uscita durante l’anno in proporzione", "Partial fee when leaving during the year"],
  "club.fee.leaveHint": ["Austritt im Juni: 6 von 12 Monaten. Eine schon verschickte Rechnung kannst du dann neu berechnen.", "Départ en juin : 6 mois sur 12. Tu peux alors recalculer une facture déjà envoyée.", "Uscita a giugno: 6 mesi su 12. Puoi poi ricalcolare una fattura già inviata.", "Leaving in June: 6 of 12 months. You can then recalculate an invoice that was already sent."],
  "club.fee.saved": ["Regeln gespeichert.", "Règles enregistrées.", "Regole salvate.", "Rules saved."],
  "club.fee.err.percent": ["Bitte einen Rabatt zwischen 0 und 100 angeben.", "Merci d’indiquer un rabais entre 0 et 100.", "Indica uno sconto tra 0 e 100.", "Please enter a discount between 0 and 100."],
  "club.fee.err.max": ["Bitte einen gültigen Höchstbetrag angeben oder das Feld leer lassen.", "Merci d’indiquer un montant maximal valable ou de laisser le champ vide.", "Indica un importo massimo valido o lascia il campo vuoto.", "Please enter a valid maximum or leave the field empty."],

  "club.fee.preview.discount": ["Familienrabatt insgesamt {amount}", "Rabais famille au total {amount}", "Sconto famiglia in totale {amount}", "Family discount in total {amount}"],
  "club.fee.preview.partial.one": ["{n} anteiliger Beitrag", "{n} cotisation au prorata", "{n} quota proporzionale", "{n} partial-year fee"],
  "club.fee.preview.partial.other": ["{n} anteilige Beiträge", "{n} cotisations au prorata", "{n} quote proporzionali", "{n} partial-year fees"],

  "club.fee.detail.discount": ["Familienrabatt {amount}", "Rabais famille {amount}", "Sconto famiglia {amount}", "Family discount {amount}"],
  "club.fee.detail.months.one": ["{n} von 12 Monaten", "{n} mois sur 12", "{n} mese su 12", "{n} of 12 months"],
  "club.fee.detail.months.other": ["{n} von 12 Monaten", "{n} mois sur 12", "{n} mesi su 12", "{n} of 12 months"],
  "club.fee.detail.replaces": ["Ersetzt Rechnung {number}", "Remplace la facture {number}", "Sostituisce la fattura {number}", "Replaces invoice {number}"],
  "club.fee.replaced": ["Neu berechnet, ersetzt durch {number}", "Recalculée, remplacée par {number}", "Ricalcolata, sostituita da {number}", "Recalculated, replaced by {number}"],
  "club.fee.dropped": ["Neu berechnet, kein Beitrag geschuldet", "Recalculée, aucune cotisation due", "Ricalcolata, nessuna quota dovuta", "Recalculated, no fee due"],

  "club.fee.recalc.title": ["Beitrag hat sich geändert", "La cotisation a changé", "La quota è cambiata", "The fee has changed"],
  "club.fee.recalc.text": ["Nach heutigem Stand wären es {amount} statt {old}.", "Selon l’état actuel, ce serait {amount} au lieu de {old}.", "Allo stato attuale sarebbero {amount} invece di {old}.", "As things stand now it would be {amount} instead of {old}."],
  "club.fee.recalc.over": ["{amount} sind zu viel bezahlt. Gib sie zurück, die Rechnung selbst bleibt bestehen.", "{amount} ont été payés en trop. Rembourse-les, la facture elle-même reste en place.", "{amount} sono stati pagati in più. Restituiscili, la fattura resta valida.", "{amount} was overpaid. Pay it back, the invoice itself stays."],
  "club.fee.recalc.button": ["Neu berechnen", "Recalculer", "Ricalcola", "Recalculate"],
  "club.fee.recalc.ask": ["Rechnung {number} ersetzen?", "Remplacer la facture {number}?", "Sostituire la fattura {number}?", "Replace invoice {number}?"],
  "club.fee.recalc.askText": ["Die alte Rechnung wird storniert und eine neue über {amount} verschickt.", "L’ancienne facture est annulée et une nouvelle de {amount} est envoyée.", "La vecchia fattura viene annullata e ne viene inviata una nuova di {amount}.", "The old invoice is cancelled and a new one for {amount} is sent."],
  "club.fee.recalc.askZero": ["Es ist kein Beitrag mehr geschuldet. Die Rechnung wird nur storniert.", "Plus aucune cotisation n’est due. La facture est simplement annulée.", "Non è più dovuta alcuna quota. La fattura viene solo annullata.", "No fee is due any more. The invoice is simply cancelled."],
  "club.fee.recalc.done": ["Neue Rechnung {number} erstellt.", "Nouvelle facture {number} créée.", "Nuova fattura {number} creata.", "New invoice {number} created."],
  "club.fee.recalc.cancelled": ["Rechnung storniert.", "Facture annulée.", "Fattura annullata.", "Invoice cancelled."],
  "club.fee.recalc.err": ["Diese Rechnung lässt sich nicht mehr neu berechnen. Bitte die Seite neu laden.", "Cette facture ne peut plus être recalculée. Merci de recharger la page.", "Questa fattura non può più essere ricalcolata. Ricarica la pagina.", "This invoice can no longer be recalculated. Please reload the page."],
  "club.fee.recalc.member": ["Für {year} gibt es schon eine Rechnung über {old}. Anteilig wären es {amount}.", "Pour {year}, il existe déjà une facture de {old}. Au prorata, ce serait {amount}.", "Per il {year} esiste già una fattura di {old}. In proporzione sarebbero {amount}.", "There is already an invoice for {year} over {old}. The partial fee would be {amount}."],
  "club.fee.recalc.open": ["Rechnung ansehen", "Voir la facture", "Vedi la fattura", "View invoice"],
};

export default rows;
