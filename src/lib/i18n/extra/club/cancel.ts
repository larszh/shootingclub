import type { Rows } from "../admin2/row";

/** Rückerstattung beim Stornieren einer Reservation. */
const rows: Rows = {
  "club.cancel.back": ["Du bekommst {amount} auf demselben Weg zurück, wie du bezahlt hast.", "Tu recevras {amount} par le même moyen que ton paiement.", "Riceverai {amount} con lo stesso metodo che hai usato per pagare.", "You will get {amount} back the same way you paid."],
  "club.cancel.clubDecides": ["Du hast schon bezahlt. Der Verein wird benachrichtigt und kümmert sich um die Rückerstattung.", "Tu as déjà payé. La société est avertie et s’occupe du remboursement.", "Hai già pagato. La società viene avvisata e si occupa del rimborso.", "You have already paid. The club will be notified and takes care of the refund."],
  "club.cancel.refund": ["{amount} gleich zurückerstatten", "Rembourser tout de suite {amount}", "Rimborsare subito {amount}", "Refund {amount} right away"],
  "club.cancel.refundHint": ["Das Geld geht über den Zahlungsanbieter zurück. Das lässt sich nicht rückgängig machen.", "L’argent repart via le prestataire de paiement. Cette opération est irréversible.", "Il denaro torna tramite il fornitore di pagamento. L’operazione è irreversibile.", "The money goes back through the payment provider. This cannot be undone."],
  "club.cancel.byHand": ["Die Reservation ist bezahlt, aber nicht online. Das Geld gibst du von Hand zurück.", "La réservation est payée, mais pas en ligne. Tu rends l’argent toi-même.", "La prenotazione è pagata, ma non online. Restituisci il denaro a mano.", "The booking is paid, but not online. You return the money yourself."],
  "club.cancel.done": ["Storniert. {amount} sind auf dem Weg zurück.", "Annulé. Le remboursement de {amount} est en route.", "Annullata. Il rimborso di {amount} è in arrivo.", "Cancelled. {amount} is on its way back."],
  "club.cancel.open": ["Storniert. Der Verein kümmert sich um die Rückerstattung.", "Annulé. La société s’occupe du remboursement.", "Annullata. La società si occupa del rimborso.", "Cancelled. The club takes care of the refund."],
  "club.cancel.failed": ["Storniert, aber die Rückerstattung hat nicht geklappt. Bitte über «Zurückerstatten» nachsehen.", "Annulé, mais le remboursement n’a pas abouti. Vérifie sous « Rembourser ».", "Annullata, ma il rimborso non è riuscito. Controlla in «Rimborsa».", "Cancelled, but the refund did not go through. Please check under “Refund”."],

  "club.cancel.auto": ["Beim Stornieren automatisch zurückerstatten", "Rembourser automatiquement lors de l’annulation", "Rimborsare automaticamente in caso di annullamento", "Refund automatically on cancellation"],
  "club.cancel.autoOn": ["Storniert ein Mitglied innerhalb der Frist, geht der ganze online bezahlte Betrag sofort zurück. Die Gebühr des Anbieters trägt meist der Verein.", "Si un membre annule dans le délai, tout le montant payé en ligne est remboursé tout de suite. Les frais du prestataire restent en général à la charge de la société.", "Se un membro annulla entro il termine, l’intero importo pagato online viene rimborsato subito. La commissione del fornitore resta di solito a carico della società.", "If a member cancels in time, the full amount paid online is refunded right away. The provider’s fee is usually borne by the club."],
  "club.cancel.autoOff": ["Die Verwaltung bekommt eine Nachricht und entscheidet selbst über die Rückerstattung.", "L’administration reçoit un message et décide elle-même du remboursement.", "L’amministrazione riceve un messaggio e decide sul rimborso.", "The administrators get a message and decide on the refund themselves."],

  "club.cancel.notify.title": ["Rückerstattung offen", "Remboursement en attente", "Rimborso in sospeso", "Refund pending"],
  "club.cancel.notify.body": ["{name}: Die bezahlte Reservation {resource} am {date} ({amount}) wurde storniert. Bitte über die Rückerstattung entscheiden.", "{name} : la réservation payée {resource} du {date} ({amount}) a été annulée. Merci de décider du remboursement.", "{name}: la prenotazione pagata {resource} del {date} ({amount}) è stata annullata. Decidi sul rimborso.", "{name}: the paid booking {resource} on {date} ({amount}) was cancelled. Please decide on the refund."],
};

export default rows;
