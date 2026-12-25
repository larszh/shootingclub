import type { Rows } from "../admin2/row";

/** Bezahlen bei der Anmeldung ohne Konto (Anlässe). */
const rows: Rows = {
  "club.gpay.event": ["Anlass", "Manifestation", "Evento", "Event"],

  // --- Anlass-Formular ----------------------------------------------------------------------
  "club.gpay.form.price": ["Preis pro Person ohne Konto", "Prix par personne sans compte", "Prezzo a persona senza account", "Price per person without an account"],
  "club.gpay.form.hint": ["Leer lassen, wenn es nichts kostet. Ein neuer Preis gilt nur für neue Anmeldungen. Munition gehört nicht in diesen Preis, sie darf nicht online bezahlt werden.", "Laisse vide si c’est gratuit. Un nouveau prix ne vaut que pour les nouvelles inscriptions. Les munitions ne doivent pas être comprises dans ce prix, elles ne peuvent pas être payées en ligne.", "Lascia vuoto se è gratuito. Un nuovo prezzo vale solo per le nuove iscrizioni. Le munizioni non vanno incluse in questo prezzo, non si possono pagare online.", "Leave empty if it is free. A new price only applies to new sign-ups. Do not include ammunition in this price, it must not be paid online."],
  "club.gpay.form.ph": ["z.B. 20.00", "p. ex. 20.00", "ad es. 20.00", "e.g. 20.00"],

  // --- Öffentliche Seiten --------------------------------------------------------------------
  "club.gpay.price": ["{price} pro Person", "{price} par personne", "{price} a persona", "{price} per person"],
  "club.gpay.priceOnline": ["Nach der Anmeldung kannst du online bezahlen.", "Après l’inscription, tu peux payer en ligne.", "Dopo l’iscrizione puoi pagare online.", "You can pay online after signing up."],
  "club.gpay.priceOnsite": ["Du bezahlst vor Ort.", "Tu paies sur place.", "Paghi sul posto.", "You pay on site."],
  "club.gpay.title": ["Bezahlung", "Paiement", "Pagamento", "Payment"],
  "club.gpay.open": ["Offen", "À payer", "Da pagare", "To pay"],
  "club.gpay.calc": ["{n} × {price}", "{n} × {price}", "{n} × {price}", "{n} × {price}"],
  "club.gpay.already": ["Schon bezahlt: {amount}", "Déjà payé: {amount}", "Già pagato: {amount}", "Already paid: {amount}"],
  "club.gpay.pay": ["Jetzt online bezahlen", "Payer en ligne maintenant", "Paga ora online", "Pay online now"],
  "club.gpay.starting": ["Einen Moment…", "Un instant…", "Un momento…", "One moment…"],
  "club.gpay.via": ["Du bezahlst auf der Seite von {provider}. Der Verein sieht keine Kartendaten.", "Tu paies sur la page de {provider}. La société ne voit pas les données de ta carte.", "Paghi sulla pagina di {provider}. La società non vede i dati della carta.", "You pay on the page of {provider}. The club does not see any card details."],
  "club.gpay.orOnsite": ["Dein Platz ist reserviert, auch wenn du erst vor Ort bezahlst.", "Ta place est réservée, même si tu ne paies que sur place.", "Il tuo posto è riservato, anche se paghi solo sul posto.", "Your place is reserved even if you only pay on site."],
  "club.gpay.onsite": ["Bitte bezahle vor Ort.", "Merci de payer sur place.", "Paga sul posto.", "Please pay on site."],
  "club.gpay.paid": ["{amount} bezahlt, danke!", "{amount} payés, merci!", "{amount} pagati, grazie!", "{amount} paid, thank you!"],
  "club.gpay.checking": ["Deine Zahlung wird geprüft…", "Ton paiement est en cours de vérification…", "Il tuo pagamento è in corso di verifica…", "We are checking your payment…"],
  "club.gpay.failed": ["Die Zahlung hat nicht geklappt. Du bist trotzdem angemeldet und kannst es nochmals versuchen.", "Le paiement n’a pas abouti. Tu restes inscrit et tu peux réessayer.", "Il pagamento non è riuscito. Resti comunque iscritto e puoi riprovare.", "The payment did not go through. You are still signed up and can try again."],
  "club.gpay.review": ["Der gemeldete Betrag stimmt nicht mit dem offenen überein. Bitte nicht nochmals bezahlen, der Verein prüft die Zahlung.", "Le montant annoncé ne correspond pas au montant dû. Merci de ne pas payer une deuxième fois, la société vérifie le paiement.", "L’importo segnalato non corrisponde a quello dovuto. Non pagare una seconda volta, la società verifica il pagamento.", "The reported amount does not match what is due. Please don’t pay again, the club is checking the payment."],
  "club.gpay.cancelled": ["Du hast die Zahlung abgebrochen. Angemeldet bist du trotzdem.", "Tu as interrompu le paiement. Tu restes inscrit.", "Hai interrotto il pagamento. Resti comunque iscritto.", "You stopped the payment. You are still signed up."],
  "club.gpay.waiting": ["Der Anlass kostet {price} pro Person. Du bezahlst erst, wenn du einen Platz bekommst.", "La manifestation coûte {price} par personne. Tu ne paies que si tu obtiens une place.", "L’evento costa {price} a persona. Paghi solo quando ottieni un posto.", "The event costs {price} per person. You only pay once you get a place."],
  "club.gpay.surplus": ["Du bekommst {amount} zurück. Der Verein ist informiert und meldet sich.", "{amount} te seront remboursés. La société est informée et te contactera.", "Ricevi indietro {amount}. La società è informata e ti contatterà.", "You get {amount} back. The club knows and will be in touch."],

  // --- Fehler ---------------------------------------------------------------------------------
  "club.gpay.err.nothingOpen": ["Hier ist nichts offen.", "Il n’y a rien à payer ici.", "Qui non c’è nulla da pagare.", "There is nothing to pay here."],
  "club.gpay.err.alreadyPaid": ["Deine Zahlung ist schon angekommen.", "Ton paiement est déjà arrivé.", "Il tuo pagamento è già arrivato.", "Your payment has already arrived."],
  "club.gpay.err.notAvailable": ["Online bezahlen geht hier gerade nicht. Bitte bezahle vor Ort.", "Le paiement en ligne n’est pas possible pour le moment. Merci de payer sur place.", "Il pagamento online al momento non è possibile. Paga sul posto.", "Paying online is not possible right now. Please pay on site."],
  "club.gpay.err.provider": ["Die Zahlung konnte nicht gestartet werden. Versuche es später nochmals oder bezahle vor Ort.", "Le paiement n’a pas pu démarrer. Réessaie plus tard ou paie sur place.", "Non è stato possibile avviare il pagamento. Riprova più tardi o paga sul posto.", "The payment could not be started. Try again later or pay on site."],
  "club.gpay.err.delete": ["Für diesen Anlass wurde schon bezahlt oder es läuft gerade eine Zahlung, darum lässt er sich nicht löschen. Sage ihn stattdessen ab.", "Quelqu’un a déjà payé pour cette manifestation ou un paiement est en cours, elle ne peut donc pas être supprimée. Annule-la plutôt.", "Per questo evento qualcuno ha già pagato o un pagamento è in corso, quindi non si può eliminare. Annullalo invece.", "Someone has already paid for this event or a payment is in progress, so it cannot be deleted. Cancel it instead."],

  // --- Verwaltung ------------------------------------------------------------------------------
  "club.gpay.admin.sum": ["Bezahlt {paid} von {due}", "Payé {paid} sur {due}", "Pagato {paid} su {due}", "Paid {paid} of {due}"],
  "club.gpay.admin.paid": ["Bezahlt", "Payé", "Pagato", "Paid"],
  "club.gpay.admin.open": ["{amount} offen", "{amount} à payer", "{amount} da pagare", "{amount} due"],
  "club.gpay.admin.cash": ["Bar bezahlt", "Payé au comptant", "Pagato in contanti", "Paid in cash"],
  "club.gpay.admin.cashAria": ["{name}: bar bezahlt", "{name}: payé au comptant", "{name}: pagato in contanti", "{name}: paid in cash"],
  "club.gpay.admin.cashAsk": ["{amount} bar erhalten?", "{amount} reçus au comptant?", "{amount} ricevuti in contanti?", "Received {amount} in cash?"],
  "club.gpay.admin.cashDone": ["{amount} bar verbucht.", "{amount} comptabilisés au comptant.", "{amount} registrati in contanti.", "{amount} recorded as cash."],
  "club.gpay.admin.undo": ["Bargeld rückgängig", "Annuler le comptant", "Annulla contanti", "Undo cash"],
  "club.gpay.admin.undoAria": ["{name}: Bargeld rückgängig", "{name}: annuler le paiement au comptant", "{name}: annulla i contanti", "{name}: undo cash"],
  "club.gpay.admin.undoAsk": ["{amount} bar wieder austragen?", "Retirer les {amount} au comptant?", "Togliere i {amount} in contanti?", "Take the {amount} in cash back out?"],
  "club.gpay.admin.undoText": ["In der Buchhaltung steht danach eine Gegenbuchung.", "Une contre-écriture figurera ensuite dans la comptabilité.", "In contabilità comparirà poi una controregistrazione.", "The accounts will then show a reversing entry."],
  "club.gpay.admin.backTitle": ["Noch zurückzuzahlen", "Encore à rembourser", "Ancora da rimborsare", "Still to be paid back"],
  "club.gpay.admin.backText": ["Diese Personen haben bezahlt und sind nicht mehr dabei, oder sie haben zu viel bezahlt.", "Ces personnes ont payé et ne participent plus, ou elles ont payé trop.", "Queste persone hanno pagato e non partecipano più, oppure hanno pagato troppo.", "These people paid and are no longer coming, or they paid too much."],
  "club.gpay.admin.backOnline": ["{amount} online", "{amount} en ligne", "{amount} online", "{amount} online"],
  "club.gpay.admin.backCash": ["{amount} bar", "{amount} au comptant", "{amount} in contanti", "{amount} cash"],
  "club.gpay.admin.refund": ["Zurückerstatten", "Rembourser", "Rimborsa", "Refund"],
  "club.gpay.admin.refundAria": ["{name}: zurückerstatten", "{name}: rembourser", "{name}: rimborsa", "{name}: refund"],
  "club.gpay.admin.returned": ["Bar zurückgegeben", "Rendu au comptant", "Restituito in contanti", "Returned in cash"],
  "club.gpay.admin.returnedAria": ["{name}: bar zurückgegeben", "{name}: rendu au comptant", "{name}: restituito in contanti", "{name}: returned in cash"],
  "club.gpay.admin.returnedAsk": ["{amount} bar zurückgegeben?", "{amount} rendus au comptant?", "{amount} restituiti in contanti?", "Returned {amount} in cash?"],
  "club.gpay.admin.returnedDone": ["{amount} bar zurückgegeben.", "{amount} rendus au comptant.", "{amount} restituiti in contanti.", "{amount} returned in cash."],
  "club.gpay.admin.all": ["Alle online zurückerstatten", "Tout rembourser en ligne", "Rimborsa tutti online", "Refund all online"],
  "club.gpay.admin.allAsk": ["{amount} an {n} Personen zurückerstatten?", "Rembourser {amount} à {n} personnes?", "Rimborsare {amount} a {n} persone?", "Refund {amount} to {n} people?"],
  "club.gpay.admin.allRun": ["{i} von {n}…", "{i} sur {n}…", "{i} di {n}…", "{i} of {n}…"],
  "club.gpay.admin.allDone": ["Alles ist auf dem Weg zurück.", "Tous les remboursements sont en route.", "Tutti i rimborsi sono in arrivo.", "Everything is on its way back."],
  "club.gpay.admin.allPart": ["Bei {n} hat es nicht geklappt: {error}", "Échec pour {n}: {error}", "Non riuscito per {n}: {error}", "It did not work for {n}: {error}"],
  "club.gpay.admin.adminOnly": ["Online zurückerstatten können nur Administratoren.", "Seuls les administrateurs peuvent rembourser en ligne.", "Solo gli amministratori possono rimborsare online.", "Only administrators can refund online."],
  "club.gpay.admin.nothing": ["Hier ist nichts mehr zu tun. Bitte die Seite neu laden.", "Il n’y a plus rien à faire ici. Merci de recharger la page.", "Qui non c’è più nulla da fare. Ricarica la pagina.", "There is nothing left to do here. Please reload the page."],

  // --- Mitteilung an die Verwaltung ------------------------------------------------------------
  "club.gpay.notify.title": ["Rückzahlung offen", "Remboursement en suspens", "Rimborso in sospeso", "Refund due"],
  "club.gpay.notify.body": ["{name} bekommt für «{title}» noch {amount} zurück.", "{name} doit encore recevoir un remboursement de {amount} pour « {title} ».", "{name} deve ancora ricevere un rimborso di {amount} per «{title}».", "{name} still gets {amount} back for “{title}”."],

  // --- Mails ------------------------------------------------------------------------------------
  "club.gpay.mail.openOnline": ["Offen: {amount}. Über den Link kannst du online bezahlen.", "À payer: {amount}. Tu peux payer en ligne avec le lien.", "Da pagare: {amount}. Tramite il link puoi pagare online.", "To pay: {amount}. You can pay online using the link."],
  "club.gpay.mail.openOnsite": ["Offen: {amount}. Bitte bezahle vor Ort.", "À payer: {amount}. Merci de payer sur place.", "Da pagare: {amount}. Paga sul posto.", "To pay: {amount}. Please pay on site."],
  "club.gpay.mail.paid": ["{amount} sind bezahlt.", "{amount} sont payés.", "{amount} sono pagati.", "{amount} is paid."],
  "club.gpay.mail.back": ["Du bekommst {amount} zurück. {club} kümmert sich darum.", "{amount} te seront remboursés. {club} s’en occupe.", "Ricevi indietro {amount}. {club} se ne occupa.", "You get {amount} back. {club} will take care of it."],
  "club.gpay.mail.waiting": ["Der Anlass kostet {price} pro Person. Du bezahlst erst, wenn du einen Platz bekommst.", "La manifestation coûte {price} par personne. Tu ne paies que si tu obtiens une place.", "L’evento costa {price} a persona. Paghi solo quando ottieni un posto.", "The event costs {price} per person. You only pay once you get a place."],
  "club.guest.mail.paid.subject": ["Bezahlt: {title}", "Payé: {title}", "Pagato: {title}", "Paid: {title}"],
  "club.guest.mail.paid.title": ["Danke für deine Zahlung", "Merci pour ton paiement", "Grazie per il pagamento", "Thank you for your payment"],
  "club.guest.mail.paid.text": ["{club} hat {amount} von dir erhalten.", "{club} a reçu {amount} de ta part.", "{club} ha ricevuto {amount} da te.", "{club} has received {amount} from you."],
  "club.guest.mail.refunded.subject": ["Rückzahlung: {title}", "Remboursement: {title}", "Rimborso: {title}", "Refund: {title}"],
  "club.guest.mail.refunded.title": ["Dein Geld kommt zurück", "Ton argent t’est rendu", "Il tuo denaro torna indietro", "Your money is on its way back"],
  "club.guest.mail.refunded.text": ["{club} hat dir {amount} zurückerstattet. Das Geld geht denselben Weg zurück, wie du bezahlt hast. Das kann ein paar Tage dauern.", "{club} t’a remboursé {amount}. L’argent est renvoyé par le même moyen que ton paiement. Cela peut prendre quelques jours.", "{club} ti ha rimborsato {amount}. Il denaro torna con lo stesso metodo usato per pagare. Può richiedere qualche giorno.", "{club} has refunded you {amount}. The money goes back the same way you paid. This can take a few days."],

  // --- Buchhaltung -------------------------------------------------------------------------------
  "club.gpay.acc": ["Anlässe, Anmeldungen ohne Konto: online bezahlt Soll Bank ({bank}), bar bezahlt Soll Kasse ({cash}), je Haben Anlässe ({event}). Rückzahlungen umgekehrt.", "Manifestations, inscriptions sans compte: payé en ligne débit banque ({bank}), au comptant débit caisse ({cash}), crédit manifestations ({event}). Remboursements à l’inverse.", "Eventi, iscrizioni senza account: pagato online dare banca ({bank}), in contanti dare cassa ({cash}), avere eventi ({event}). Rimborsi al contrario.", "Events, sign-ups without an account: paid online debit bank ({bank}), in cash debit cash ({cash}), credit events ({event}). Refunds the other way round."],
};
export default rows;
