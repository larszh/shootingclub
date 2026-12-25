import type { Rows } from "../admin2/row";

/** Teilzahlungen an Beitragsrechnungen. */
const rows: Rows = {
  "club.part.title": ["Zahlungen", "Paiements", "Pagamenti", "Payments"],
  "club.part.button": ["Teilzahlung", "Acompte", "Acconto", "Part payment"],
  "club.part.open": ["Noch offen", "Encore dû", "Ancora da pagare", "Still open"],
  "club.part.of": ["{paid} von {total} bezahlt", "{paid} payés sur {total}", "Pagati {paid} su {total}", "{paid} of {total} paid"],
  "club.part.invoice": ["Rechnungsbetrag", "Montant de la facture", "Importo della fattura", "Invoice amount"],
  "club.part.already": ["Schon bezahlt", "Déjà payé", "Già pagato", "Already paid"],
  "club.part.received": ["Eingegangen", "Reçu", "Ricevuto", "Received"],
  "club.part.none": ["Noch keine Teilzahlung erfasst.", "Aucun acompte saisi.", "Nessun acconto registrato.", "No part payments recorded yet."],

  "club.part.add": ["Teilzahlung erfassen", "Saisir un acompte", "Registra un acconto", "Record a part payment"],
  "club.part.lead": ["Sobald der ganze Betrag da ist, gilt die Rechnung als bezahlt. Bis dahin zeigen QR-Rechnung, Mahnung und Online-Zahlung nur noch den offenen Rest.", "Dès que tout le montant est arrivé, la facture est considérée comme payée. D’ici là, la QR-facture, le rappel et le paiement en ligne n’affichent que le solde.", "Quando è arrivato tutto l’importo, la fattura risulta pagata. Fino ad allora QR-fattura, sollecito e pagamento online mostrano solo il resto.", "Once the full amount has arrived, the invoice counts as paid. Until then the QR bill, reminder and online payment only show the rest."],
  "club.part.amount": ["Betrag", "Montant", "Importo", "Amount"],
  "club.part.date": ["Eingegangen am", "Reçu le", "Ricevuto il", "Received on"],
  "club.part.method": ["Zahlungsart", "Moyen de paiement", "Metodo di pagamento", "Payment method"],
  "club.part.method.BANK": ["Bank", "Banque", "Banca", "Bank"],
  "club.part.method.CASH": ["Bar", "Espèces", "Contanti", "Cash"],
  "club.part.method.OTHER": ["Anderes", "Autre", "Altro", "Other"],
  "club.part.method.ONLINE": ["Online", "En ligne", "Online", "Online"],
  "club.part.note": ["Notiz (freiwillig)", "Note (facultatif)", "Nota (facoltativa)", "Note (optional)"],
  "club.part.save": ["Erfassen", "Enregistrer", "Registra", "Record"],
  "club.part.added": ["Teilzahlung erfasst.", "Acompte enregistré.", "Acconto registrato.", "Part payment recorded."],
  "club.part.closed": ["Erfasst. Die Rechnung ist damit bezahlt.", "Enregistré. La facture est maintenant payée.", "Registrato. La fattura è ora pagata.", "Recorded. The invoice is now paid."],
  "club.part.remove": ["Entfernen", "Supprimer", "Rimuovi", "Remove"],
  "club.part.removeAsk": ["Teilzahlung über {amount} entfernen?", "Supprimer l’acompte de {amount} ?", "Rimuovere l’acconto di {amount}?", "Remove the part payment of {amount}?"],
  "club.part.removeText": ["Der Betrag ist danach wieder offen. In der Buchhaltung verschwindet die Zahlung.", "Le montant sera de nouveau dû. Le paiement disparaît de la comptabilité.", "L’importo tornerà da pagare. Il pagamento sparisce dalla contabilità.", "The amount will be open again. The payment disappears from the accounts."],
  "club.part.removed": ["Teilzahlung entfernt.", "Acompte supprimé.", "Acconto rimosso.", "Part payment removed."],
  "club.part.refund": ["Zurückerstatten", "Rembourser", "Rimborsa", "Refund"],

  "club.part.err.notFound": ["Nicht gefunden.", "Introuvable.", "Non trovato.", "Not found."],
  "club.part.err.notOpen": ["Diese Rechnung ist nicht mehr offen.", "Cette facture n’est plus ouverte.", "Questa fattura non è più aperta.", "This invoice is no longer open."],
  "club.part.err.input": ["Bitte die Angaben prüfen.", "Merci de vérifier les données.", "Controlla i dati.", "Please check your entries."],
  "club.part.err.amountFormat": ["Bitte einen Betrag angeben, zum Beispiel 50.00.", "Merci d’indiquer un montant, par exemple 50.00.", "Indica un importo, per esempio 50.00.", "Please enter an amount, for example 50.00."],
  "club.part.err.amount": ["Der Betrag muss zwischen 0.01 und {max} liegen.", "Le montant doit être compris entre 0.01 et {max}.", "L’importo deve essere tra 0.01 e {max}.", "The amount must be between 0.01 and {max}."],
  "club.part.err.date": ["Bitte ein gültiges Datum bis heute wählen.", "Merci de choisir une date valable, au plus tard aujourd’hui.", "Scegli una data valida, al massimo oggi.", "Please choose a valid date up to today."],
  "club.part.err.reopenFirst": ["Bitte die Rechnung zuerst wieder auf «offen» setzen.", "Merci de remettre d’abord la facture sur « ouverte ».", "Rimetti prima la fattura su «aperta».", "Please set the invoice back to “open” first."],
  "club.part.err.online": ["Online bezahltes Geld gibst du über «Zurückerstatten» zurück.", "L’argent payé en ligne se rembourse avec « Rembourser ».", "Il denaro pagato online si restituisce con «Rimborsa».", "Give back money paid online with “Refund”."],
  "club.part.err.cancel": ["Es ist schon Geld eingegangen. Entferne oder erstatte zuerst die Teilzahlungen, dann lässt sich die Rechnung stornieren.", "De l’argent est déjà arrivé. Supprime ou rembourse d’abord les acomptes, ensuite la facture pourra être annulée.", "È già arrivato del denaro. Rimuovi o rimborsa prima gli acconti, poi potrai annullare la fattura.", "Money has already come in. Remove or refund the part payments first, then you can cancel the invoice."],
  "club.part.err.reopen": ["Die Teilzahlungen decken den ganzen Betrag. Entferne zuerst eine davon, dann ist die Rechnung wieder offen.", "Les acomptes couvrent tout le montant. Supprime d’abord l’un d’eux, la facture sera alors de nouveau ouverte.", "Gli acconti coprono l’intero importo. Rimuovine prima uno, poi la fattura sarà di nuovo aperta.", "The part payments cover the full amount. Remove one of them first and the invoice is open again."],

  "club.part.import": ["Wird als Teilzahlung verbucht. Danach noch offen: {amount}", "Sera enregistré comme acompte. Solde ensuite : {amount}", "Sarà registrato come acconto. Resto dopo: {amount}", "Will be booked as a part payment. Still open afterwards: {amount}"],
  "club.part.importMaybe": ["Dieser Betrag ist schon von Hand erfasst. Nur wählen, wenn es eine weitere Zahlung ist.", "Ce montant est déjà saisi à la main. Ne le choisis que s’il s’agit d’un autre paiement.", "Questo importo è già registrato a mano. Sceglilo solo se è un altro pagamento.", "This amount is already recorded by hand. Only select it if it is another payment."],
  "club.part.importStatus": ["Teilzahlung", "Acompte", "Acconto", "Part payment"],
};

export default rows;
