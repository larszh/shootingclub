import type { Rows } from "../admin2/row";

/** Mitglied von Hand erfassen und Post an Mitglieder ohne E-Mail. */
const rows: Rows = {
  "club.newmem.title": ["Mitglied erfassen", "Saisir un membre", "Registrare un socio", "Add a member"],
  "club.newmem.button": ["Erfassen", "Saisir", "Registra", "Add"],
  "club.newmem.subtitle": ["Geht auch ohne E-Mail, zum Beispiel ab dem Anmeldeformular auf Papier.", "Possible aussi sans e-mail, par exemple d’après le formulaire papier.", "Possibile anche senza e-mail, ad esempio dal modulo cartaceo.", "Works without an email address too, for example from a paper form."],
  "club.newmem.submit": ["Mitglied speichern", "Enregistrer le membre", "Salva il socio", "Save member"],
  "club.newmem.emailHint": ["Leer lassen, wenn die Person keine hat.", "Laisser vide si la personne n’en a pas.", "Lascia vuoto se la persona non ce l’ha.", "Leave empty if the person has none."],
  "club.newmem.sendMail": ["Zugang per E-Mail schicken", "Envoyer l’accès par e-mail", "Invia l’accesso per e-mail", "Send access by email"],
  "club.newmem.sendMailHint": ["Mit einem Link, um das Passwort festzulegen. Geht auch später.", "Avec un lien pour définir le mot de passe. Possible aussi plus tard.", "Con un link per impostare la password. Possibile anche più tardi.", "With a link to set a password. You can also do this later."],
  "club.newmem.lastNumber": ["Höchste bisherige Nummer: {nr}", "Numéro le plus élevé jusqu’ici : {nr}", "Numero più alto finora: {nr}", "Highest number so far: {nr}"],
  "club.newmem.saved": ["{name} ist erfasst.", "{name} est enregistré(e).", "{name} è stato registrato.", "{name} has been added."],
  "club.newmem.savedMail": ["{name} ist erfasst und erhält eine E-Mail mit dem Zugang.", "{name} est enregistré(e) et reçoit un e-mail avec l’accès.", "{name} è stato registrato e riceve un’e-mail con l’accesso.", "{name} has been added and will get an email with access."],
  "club.newmem.savedMailFailed": ["{name} ist erfasst. Die E-Mail liess sich nicht verschicken, bitte auf der Mitgliederseite nochmals versuchen.", "{name} est enregistré(e). L’e-mail n’a pas pu être envoyé, réessaie sur la page du membre.", "{name} è stato registrato. L’e-mail non è stata inviata, riprova dalla pagina del socio.", "{name} has been added. The email could not be sent, please try again on the member page."],
  "club.newmem.open": ["Alle Angaben öffnen", "Ouvrir toutes les données", "Apri tutti i dati", "Open all details"],
  "club.newmem.invited": ["Zu dieser E-Mail gibt es schon ein Konto aus einem anderen Verein. Die Person hat eine Einladung erhalten und wird Mitglied, sobald sie annimmt. Ihre Angaben bringt sie selbst mit.", "Un compte d’une autre société existe déjà pour cet e-mail. La personne a reçu une invitation et devient membre dès qu’elle l’accepte. Elle apporte ses propres données.", "Per questa e-mail esiste già un conto di un’altra società. La persona ha ricevuto un invito e diventa socio appena accetta. I suoi dati li porta con sé.", "This email already has an account from another club. The person has received an invitation and becomes a member once they accept. They bring their own details."],
  "club.newmem.invitedNoMail": ["Zu dieser E-Mail gibt es schon ein Konto aus einem anderen Verein. Die Einladung ist angelegt, aber noch nicht verschickt. Du findest sie unter «Einladen».", "Un compte d’une autre société existe déjà pour cet e-mail. L’invitation est créée, mais pas encore envoyée. Tu la trouves sous «Inviter».", "Per questa e-mail esiste già un conto di un’altra società. L’invito è pronto ma non ancora inviato. Lo trovi in «Invita».", "This email already has an account from another club. The invitation is ready but has not been sent yet. You will find it under “Invite”."],
  "club.newmem.err.deleted": ["Zu dieser E-Mail gibt es ein gelöschtes Konto. Bitte ohne E-Mail erfassen oder eine andere Adresse verwenden.", "Un compte supprimé existe pour cet e-mail. Saisis le membre sans e-mail ou avec une autre adresse.", "Per questa e-mail esiste un conto eliminato. Registra senza e-mail o usa un altro indirizzo.", "There is a deleted account for this email. Please add the member without an email or use another address."],
  "club.newmem.similar.email": ["{name} ist mit dieser E-Mail schon erfasst", "{name} est déjà enregistré(e) avec cet e-mail", "{name} è già registrato con questa e-mail", "{name} is already on file with this email"],
  "club.newmem.similar.memberNumber": ["Diese Mitgliedernummer hat schon {name}", "Ce numéro de membre est déjà attribué à {name}", "Questo numero di socio appartiene già a {name}", "{name} already has this member number"],
  "club.newmem.similar.name": ["{name} gibt es schon im Verein", "{name} existe déjà dans la société", "{name} esiste già nella società", "{name} is already in the club"],
  "club.newmem.similar.open": ["{name} öffnen", "Ouvrir {name}", "Apri {name}", "Open {name}"],
  "club.newmem.similar.force": ["Trotzdem neu erfassen", "Saisir quand même", "Registra comunque", "Add anyway"],
  "club.newmem.many": ["Ganze Liste vorhanden?", "Tu as toute une liste ?", "Hai un elenco completo?", "Have a whole list?"],
  "club.newmem.toImport": ["Aus Excel oder CSV importieren", "Importer depuis Excel ou CSV", "Importa da Excel o CSV", "Import from Excel or CSV"],
  "club.newmem.noEmailLink": ["Jemand hat keine E-Mail? Von Hand erfassen.", "Quelqu’un n’a pas d’e-mail ? Saisir à la main.", "Qualcuno non ha un’e-mail? Registra a mano.", "Someone has no email? Add them by hand."],
  "club.post.tile": ["Nur Post: offen und ohne E-Mail ({n})", "Courrier : ouvertes et sans e-mail ({n})", "Solo posta: aperte e senza e-mail ({n})", "By post: open, no email ({n})"],
  "club.post.meta": ["Sammeldruck", "Impression groupée", "Stampa collettiva", "Print all"],
  "club.post.invoices": ["Rechnungen {run}", "Factures {run}", "Fatture {run}", "Invoices {run}"],
  "club.post.reminders": ["Zahlungserinnerungen {run}", "Rappels de paiement {run}", "Solleciti di pagamento {run}", "Payment reminders {run}"],
  "club.post.pages.one": ["{n} Seite · A4", "{n} page · A4", "{n} pagina · A4", "{n} page · A4"],
  "club.post.pages.other": ["{n} Seiten · A4", "{n} pages · A4", "{n} pagine · A4", "{n} pages · A4"],
  "club.post.none": ["Keine passenden Rechnungen.", "Aucune facture correspondante.", "Nessuna fattura corrispondente.", "No matching invoices."],
};

export default rows;
