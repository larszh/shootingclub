import type { Rows } from "../admin2/row";

/** Rückerstattung von Online-Zahlungen über den Zahlungsanbieter. */
const rows: Rows = {
  "club.refund.payment": ["Online-Zahlung", "Paiement en ligne", "Pagamento online", "Online payment"],
  "club.refund.amount": ["Bezahlt", "Payé", "Pagato", "Paid"],
  "club.refund.refunded": ["Zurückerstattet", "Remboursé", "Rimborsato", "Refunded"],
  "club.refund.provider": ["Anbieter", "Prestataire", "Fornitore", "Provider"],
  "club.refund.ref": ["Referenz beim Anbieter", "Référence chez le prestataire", "Riferimento presso il fornitore", "Provider reference"],
  "club.refund.date": ["Datum", "Date", "Data", "Date"],
  "club.refund.member": ["Person", "Personne", "Persona", "Person"],
  "club.refund.doc": ["Beleg", "Document", "Documento", "Document"],
  "club.refund.partly": ["Teilweise erstattet", "Remboursé en partie", "Rimborsato in parte", "Partly refunded"],

  "club.refund.title": ["Zurückerstatten", "Rembourser", "Rimborsa", "Refund"],
  "club.refund.lead": ["Das Geld geht über {provider} auf demselben Weg zurück, wie es bezahlt wurde. Je nach Zahlungsart dauert das ein paar Tage. Die Gebühr der ursprünglichen Zahlung behält der Anbieter meistens.", "L’argent est renvoyé via {provider} par le même moyen que le paiement. Selon le moyen, cela prend quelques jours. Le prestataire garde en général les frais du paiement d’origine.", "Il denaro torna tramite {provider} con lo stesso metodo usato per pagare. A seconda del metodo ci vuole qualche giorno. Di solito il fornitore trattiene la commissione del pagamento originale.", "The money goes back through {provider} the same way it was paid. Depending on the method this takes a few days. The provider usually keeps the fee for the original payment."],
  "club.refund.field": ["Betrag in {currency}", "Montant en {currency}", "Importo in {currency}", "Amount in {currency}"],
  "club.refund.max": ["Höchstens {amount}", "Au maximum {amount}", "Al massimo {amount}", "At most {amount}"],
  "club.refund.reason": ["Grund (freiwillig, nur für den Verein)", "Motif (facultatif, visible seulement par la société)", "Motivo (facoltativo, visibile solo alla società)", "Reason (optional, only visible to the club)"],
  "club.refund.ask": ["{amount} zurückerstatten?", "Rembourser {amount}?", "Rimborsare {amount}?", "Refund {amount}?"],
  "club.refund.askText": ["Das lässt sich nicht rückgängig machen. Die Person bekommt eine Nachricht.", "Cette opération est irréversible. La personne reçoit un message.", "L’operazione non si può annullare. La persona riceve un messaggio.", "This cannot be undone. The person gets a message."],
  "club.refund.send": ["Zurückerstatten", "Rembourser", "Rimborsa", "Refund"],
  "club.refund.sending": ["Wird beauftragt…", "Demande en cours…", "Richiesta in corso…", "Sending request…"],
  "club.refund.done": ["{amount} sind auf dem Weg zurück.", "Le remboursement de {amount} est en route.", "Il rimborso di {amount} è in arrivo.", "{amount} is on its way back."],
  "club.refund.keeps": ["Der Beleg selbst bleibt unverändert. Eine Rechnung, die nicht mehr gelten soll, stornierst du separat.", "Le document lui-même ne change pas. Si une facture ne doit plus être valable, annule-la séparément.", "Il documento non cambia. Se una fattura non deve più valere, annullala separatamente.", "The document itself stays as it is. If an invoice should no longer apply, cancel it separately."],

  "club.refund.open": ["Ausgang unklar", "Issue incertaine", "Esito incerto", "Outcome unclear"],
  "club.refund.openText": ["{provider} hat auf die Rückerstattung von {amount} nicht klar geantwortet. Schau im Konto bei {provider} nach, ob sie dort erscheint, und halte das Ergebnis hier fest. Vorher ist keine weitere Rückerstattung möglich, damit das Geld nicht zweimal zurückgeht.", "{provider} n’a pas répondu clairement au remboursement de {amount}. Vérifie dans le compte {provider} s’il y apparaît et note le résultat ici. En attendant, aucun autre remboursement n’est possible, pour que l’argent ne parte pas deux fois.", "{provider} non ha risposto chiaramente al rimborso di {amount}. Controlla nel conto {provider} se compare e registra qui il risultato. Prima non è possibile un altro rimborso, così il denaro non parte due volte.", "{provider} did not give a clear answer about the refund of {amount}. Check in your {provider} account whether it shows up there and record the result here. Until then no further refund is possible, so the money does not go out twice."],
  "club.refund.itWorked": ["Erscheint dort, erledigt", "Il y apparaît, c’est réglé", "Compare, è a posto", "It’s there, done"],
  "club.refund.itFailed": ["Erscheint dort nicht", "Il n’y apparaît pas", "Non compare", "It’s not there"],
  "club.refund.saved": ["Festgehalten.", "C’est noté.", "Registrato.", "Recorded."],
  "club.refund.history": ["Rückerstattungen", "Remboursements", "Rimborsi", "Refunds"],
  "club.refund.status.DONE": ["Erledigt", "Effectué", "Eseguito", "Done"],
  "club.refund.status.PENDING": ["Unklar", "Incertain", "Incerto", "Unclear"],
  "club.refund.status.FAILED": ["Nicht ausgeführt", "Non effectué", "Non eseguito", "Not carried out"],

  "club.refund.err.notFound": ["Diese Zahlung gibt es nicht mehr.", "Ce paiement n’existe plus.", "Questo pagamento non esiste più.", "This payment no longer exists."],
  "club.refund.err.notPaid": ["Hier gibt es nichts mehr zurückzuerstatten.", "Il n’y a plus rien à rembourser ici.", "Qui non c’è più nulla da rimborsare.", "There is nothing left to refund here."],
  "club.refund.err.manual": ["Die Reservation ist schon als erstattet vermerkt. Über den Anbieter geht nichts mehr zurück, sonst käme das Geld zweimal.", "La réservation est déjà notée comme remboursée. Plus rien n’est renvoyé via le prestataire, sinon l’argent partirait deux fois.", "La prenotazione è già segnata come rimborsata. Tramite il fornitore non parte più nulla, altrimenti il denaro partirebbe due volte.", "The booking is already marked as refunded. Nothing more goes back through the provider, otherwise the money would go out twice."],
  "club.refund.err.open": ["Bitte zuerst die offene Rückerstattung klären.", "Merci de clarifier d’abord le remboursement en suspens.", "Chiarisci prima il rimborso in sospeso.", "Please settle the open refund first."],
  "club.refund.err.amount": ["Bitte einen Betrag zwischen 0.01 und {max} angeben.", "Merci d’indiquer un montant entre 0.01 et {max}.", "Indica un importo tra 0.01 e {max}.", "Please enter an amount between 0.01 and {max}."],
  "club.refund.err.provider": ["Dieser Anbieter ist nicht mehr eingerichtet. Schalte ihn wieder ein oder erstatte direkt im Konto des Anbieters.", "Ce prestataire n’est plus configuré. Réactive-le ou rembourse directement depuis le compte du prestataire.", "Questo fornitore non è più configurato. Riattivalo o rimborsa direttamente dal conto del fornitore.", "This provider is no longer set up. Switch it back on or refund directly in the provider’s account."],
  "club.refund.err.rejected": ["Der Anbieter hat abgelehnt. {detail}", "Le prestataire a refusé. {detail}", "Il fornitore ha rifiutato. {detail}", "The provider refused. {detail}"],
  "club.refund.err.unreachable": ["Der Anbieter ist gerade nicht erreichbar. Es ging kein Geld zurück, bitte später nochmals versuchen.", "Le prestataire est injoignable pour le moment. Rien n’a été remboursé, réessaie plus tard.", "Il fornitore al momento non è raggiungibile. Non è stato rimborsato nulla, riprova più tardi.", "The provider cannot be reached right now. No money went back, please try again later."],
  "club.refund.err.unclear": ["Der Anbieter hat nicht klar geantwortet. Bitte dort nachsehen, ob das Geld zurückgeht.", "Le prestataire n’a pas répondu clairement. Vérifie chez lui si l’argent est renvoyé.", "Il fornitore non ha risposto chiaramente. Controlla lì se il denaro torna indietro.", "The provider did not give a clear answer. Please check there whether the money goes back."],
  "club.refund.err.tooEarly": ["Der Auftrag läuft vielleicht noch. Bitte in zwei Minuten nochmals versuchen.", "La demande est peut-être encore en cours. Réessaie dans deux minutes.", "La richiesta forse è ancora in corso. Riprova tra due minuti.", "The request may still be running. Please try again in two minutes."],

  "club.refund.notify.title": ["Rückerstattung unterwegs", "Remboursement en route", "Rimborso in arrivo", "Refund on its way"],
  "club.refund.notify.booking": ["Wir haben dir {amount} für deine Reservation zurückerstattet. Je nach Zahlungsart dauert es ein paar Tage, bis das Geld da ist.", "Nous t’avons remboursé {amount} pour ta réservation. Selon le moyen de paiement, il faut quelques jours pour que l’argent arrive.", "Ti abbiamo rimborsato {amount} per la tua prenotazione. A seconda del metodo di pagamento ci vuole qualche giorno.", "We refunded {amount} for your booking. Depending on the payment method it takes a few days to arrive."],
  "club.refund.notify.invoice": ["Wir haben dir {amount} zur Rechnung {number} zurückerstattet. Je nach Zahlungsart dauert es ein paar Tage, bis das Geld da ist.", "Nous t’avons remboursé {amount} pour la facture {number}. Selon le moyen de paiement, il faut quelques jours pour que l’argent arrive.", "Ti abbiamo rimborsato {amount} per la fattura {number}. A seconda del metodo di pagamento ci vuole qualche giorno.", "We refunded {amount} for invoice {number}. Depending on the payment method it takes a few days to arrive."],
};

export default rows;
