import type { Rows } from "../admin2/row";

/** Warteliste bei ausgebuchten Anlässen (Mitglieder und Personen ohne Konto). */
const rows: Rows = {
  "club.wait.title": ["Warteliste", "Liste d’attente", "Lista d’attesa", "Waiting list"],
  "club.wait.count.one": ["{n} Person auf der Warteliste", "{n} personne sur la liste d’attente", "{n} persona in lista d’attesa", "{n} person on the waiting list"],
  "club.wait.count.other": ["{n} Personen auf der Warteliste", "{n} personnes sur la liste d’attente", "{n} persone in lista d’attesa", "{n} people on the waiting list"],
  "club.wait.short": ["{n} warten", "{n} en attente", "{n} in attesa", "{n} waiting"],

  // --- Mitglied --------------------------------------------------------------------------
  "club.wait.join": ["Auf die Warteliste", "Sur la liste d’attente", "In lista d’attesa", "Join the waiting list"],
  "club.wait.full": ["Der Anlass ist ausgebucht. Setz dich auf die Warteliste: Wird ein Platz frei, bist du automatisch dabei und bekommst eine Nachricht.", "La manifestation est complète. Inscris-toi sur la liste d’attente: si une place se libère, tu es automatiquement inscrit et tu reçois un message.", "L’evento è al completo. Mettiti in lista d’attesa: se si libera un posto, sei iscritto automaticamente e ricevi un messaggio.", "The event is fully booked. Join the waiting list: if a place becomes free, you are in automatically and we let you know."],
  "club.wait.tooFew": ["Für so viele Personen reicht der Platz nicht. Nimm weniger Begleitpersonen mit oder setz dich auf die Warteliste.", "Il n’y a pas assez de places pour autant de personnes. Réduis le nombre d’accompagnants ou inscris-toi sur la liste d’attente.", "Non ci sono abbastanza posti per così tante persone. Riduci gli accompagnatori o mettiti in lista d’attesa.", "There are not enough places for that many people. Bring fewer companions or join the waiting list."],
  "club.wait.position": ["Du bist auf Platz {n} der Warteliste. Wird ein Platz frei, bist du automatisch dabei und bekommst eine Nachricht.", "Tu es au rang {n} de la liste d’attente. Si une place se libère, tu es automatiquement inscrit et tu reçois un message.", "Sei al posto {n} della lista d’attesa. Se si libera un posto, sei iscritto automaticamente e ricevi un messaggio.", "You are number {n} on the waiting list. If a place becomes free, you are in automatically and we let you know."],
  "club.wait.leave": ["Warteliste verlassen", "Quitter la liste d’attente", "Esci dalla lista d’attesa", "Leave the waiting list"],
  "club.wait.leaveAsk": ["Warteliste verlassen?", "Quitter la liste d’attente?", "Uscire dalla lista d’attesa?", "Leave the waiting list?"],
  "club.wait.leaveAskText": ["Du verlierst deinen Rang auf der Liste.", "Tu perds ton rang sur la liste.", "Perdi il tuo posto nella lista.", "You lose your spot on the list."],
  "club.wait.lateLeave": ["Die Anmeldefrist ist vorbei. Abmelden kannst du dich noch bis zum Beginn.", "Le délai d’inscription est passé. Tu peux encore te désinscrire jusqu’au début.", "Il termine d’iscrizione è scaduto. Puoi ancora disdire fino all’inizio.", "The sign-up deadline has passed. You can still cancel until the event starts."],
  "club.wait.lateLeaveBtn": ["Doch nicht dabei", "Finalement absent", "Alla fine non partecipo", "Can’t make it after all"],
  "club.wait.msg.joined": ["Du stehst auf der Warteliste.", "Tu es sur la liste d’attente.", "Sei in lista d’attesa.", "You are on the waiting list."],
  "club.wait.notify.title": ["Du bist dabei: {title}", "Tu participes: {title}", "Partecipi: {title}", "You’re in: {title}"],
  "club.wait.notify.body": ["Es ist ein Platz frei geworden, du bist von der Warteliste nachgerückt. {when}. Kannst du doch nicht? Dann melde dich bitte ab.", "Une place s’est libérée, tu passes de la liste d’attente à la liste des participants. {when}. Tu ne peux pas venir? Merci de te désinscrire.", "Si è liberato un posto e dalla lista d’attesa passi tra i partecipanti. {when}. Non puoi venire? Disdici per favore.", "A place became free and you moved up from the waiting list. {when}. Can’t make it? Please cancel."],

  // --- Öffentliche Anmeldung ---------------------------------------------------------------
  "club.wait.public.lead": ["Der Anlass ist ausgebucht. Du kannst dich auf die Warteliste setzen, auch ohne Konto. Wird ein Platz frei, bekommst du eine E-Mail.", "La manifestation est complète. Tu peux t’inscrire sur la liste d’attente, même sans compte. Si une place se libère, tu reçois un e-mail.", "L’evento è al completo. Puoi metterti in lista d’attesa, anche senza account. Se si libera un posto, ricevi un’e-mail.", "The event is fully booked. You can join the waiting list, no account needed. If a place becomes free, we email you."],
  "club.wait.public.option": ["Falls es zu wenig Platz hat, auf die Warteliste setzen", "S’il n’y a pas assez de places, m’inscrire sur la liste d’attente", "Se non ci sono abbastanza posti, mettimi in lista d’attesa", "If there is not enough space, put me on the waiting list"],
  "club.wait.public.youWait": ["Du bist auf der Warteliste, {name}", "Tu es sur la liste d’attente, {name}", "Sei in lista d’attesa, {name}", "You are on the waiting list, {name}"],
  "club.wait.public.position": ["Platz {n}. Wird ein Platz frei, bist du automatisch angemeldet und bekommst eine E-Mail.", "Rang {n}. Si une place se libère, tu es automatiquement inscrit et tu reçois un e-mail.", "Posto {n}. Se si libera un posto, sei iscritto automaticamente e ricevi un’e-mail.", "Number {n}. If a place becomes free, you are signed up automatically and we email you."],

  // --- Verwaltung --------------------------------------------------------------------------
  "club.wait.admin.text": ["Wird ein Platz frei, rückt automatisch nach, wer am längsten wartet und mit allen Personen hineinpasst. Mehr Plätze? Erhöhe die Anzahl beim Anlass.", "Si une place se libère, la personne qui attend depuis le plus longtemps et dont le groupe entre en entier est inscrite automatiquement. Plus de places? Augmente le nombre dans la manifestation.", "Se si libera un posto, passa automaticamente chi aspetta da più tempo e ci sta con tutte le persone. Più posti? Aumenta il numero nell’evento.", "When a place becomes free, whoever has waited longest and fits with their whole group moves up automatically. More places? Raise the number in the event."],
  "club.wait.admin.noAccount": ["ohne Konto", "sans compte", "senza account", "no account"],
  "club.wait.admin.added": ["{name} steht auf der Warteliste", "{name} est sur la liste d’attente", "{name} è in lista d’attesa", "{name} is on the waiting list"],

  // --- Mails an Personen ohne Konto ----------------------------------------------------------
  "club.guest.mail.waiting.subject": ["Warteliste: {title}", "Liste d’attente: {title}", "Lista d’attesa: {title}", "Waiting list: {title}"],
  "club.guest.mail.waiting.title": ["Du bist auf der Warteliste", "Tu es sur la liste d’attente", "Sei in lista d’attesa", "You are on the waiting list"],
  "club.guest.mail.waiting.text": ["Der Anlass von {club} ist im Moment ausgebucht. Wird ein Platz frei, bist du automatisch angemeldet und bekommst eine E-Mail.", "La manifestation de {club} est actuellement complète. Si une place se libère, tu es automatiquement inscrit et tu reçois un e-mail.", "L’evento di {club} è al momento al completo. Se si libera un posto, sei iscritto automaticamente e ricevi un’e-mail.", "The event by {club} is currently fully booked. If a place becomes free, you are signed up automatically and we email you."],
  "club.guest.mail.promoted.subject": ["Du bist dabei: {title}", "Tu participes: {title}", "Partecipi: {title}", "You’re in: {title}"],
  "club.guest.mail.promoted.title": ["Es ist ein Platz frei geworden", "Une place s’est libérée", "Si è liberato un posto", "A place became free"],
  "club.guest.mail.promoted.text": ["Du bist von der Warteliste nachgerückt und jetzt bei {club} angemeldet. Kannst du doch nicht kommen? Dann melde dich bitte ab, damit jemand anderes den Platz bekommt.", "Tu passes de la liste d’attente aux participants et tu es maintenant inscrit auprès de {club}. Tu ne peux pas venir? Merci de te désinscrire pour qu’une autre personne ait la place.", "Dalla lista d’attesa passi tra i partecipanti e ora sei iscritto presso {club}. Non puoi venire? Disdici per favore, così il posto va a qualcun altro.", "You moved up from the waiting list and are now signed up with {club}. Can’t make it? Please cancel so someone else can have the place."],
};

export default rows;
