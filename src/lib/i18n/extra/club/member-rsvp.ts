import type { Rows } from "../admin2/row";

/** Verantwortliche melden ein Mitglied an oder ab. */
const rows: Rows = {
  "club.forrsvp.button": ["Für jemanden antworten", "Répondre pour quelqu’un", "Rispondi per qualcuno", "Reply for someone"],
  "club.forrsvp.title": ["Für wen?", "Pour qui ?", "Per chi?", "For whom?"],
  "club.forrsvp.text": ["Zum Beispiel, wenn sich jemand telefonisch meldet. Das geht auch nach der Anmeldefrist.", "Par exemple si quelqu’un s’annonce par téléphone. Possible aussi après le délai d’inscription.", "Ad esempio se qualcuno si annuncia per telefono. Possibile anche dopo il termine d’iscrizione.", "For example when someone calls. This also works after the sign-up deadline."],
  "club.forrsvp.search": ["Name suchen", "Chercher un nom", "Cerca un nome", "Search by name"],
  "club.forrsvp.nobody": ["Niemand gefunden.", "Personne trouvée.", "Nessuno trovato.", "Nobody found."],
  "club.forrsvp.more": ["Noch {n} weitere. Tippe einen Namen, um sie zu finden.", "Encore {n}. Tape un nom pour les trouver.", "Altri {n}. Digita un nome per trovarli.", "{n} more. Type a name to find them."],
  "club.forrsvp.current": ["Bisherige Antwort:", "Réponse actuelle :", "Risposta attuale:", "Current reply:"],
  "club.forrsvp.yes": ["Kommt", "Vient", "Viene", "Coming"],
  "club.forrsvp.no": ["Kommt nicht", "Ne vient pas", "Non viene", "Not coming"],
  "club.forrsvp.other": ["Andere Person", "Autre personne", "Altra persona", "Someone else"],
  "club.forrsvp.clear": ["Antwort löschen", "Supprimer la réponse", "Elimina la risposta", "Delete reply"],
  "club.forrsvp.done.YES": ["{name} ist angemeldet.", "{name} : inscription enregistrée.", "{name}: iscrizione registrata.", "{name} is signed up."],
  "club.forrsvp.done.MAYBE": ["{name}: als «vielleicht» eingetragen.", "{name} : noté «peut-être».", "{name}: segnato come «forse».", "{name}: noted as “maybe”."],
  "club.forrsvp.done.NO": ["{name} ist abgemeldet.", "{name} : absence enregistrée.", "{name}: assenza registrata.", "{name} is marked as not coming."],
  "club.forrsvp.done.WAIT": ["Ausgebucht: {name} steht jetzt auf der Warteliste.", "Complet : {name} est maintenant sur la liste d’attente.", "Al completo: {name} è ora in lista d’attesa.", "Fully booked: {name} is now on the waiting list."],
  "club.forrsvp.done.none": ["Die Antwort von {name} ist gelöscht.", "La réponse de {name} est supprimée.", "La risposta di {name} è eliminata.", "The reply from {name} has been deleted."],
  "club.forrsvp.err.member": ["Diese Person ist kein aktives Mitglied.", "Cette personne n’est pas membre actif.", "Questa persona non è un socio attivo.", "This person is not an active member."],
  "club.forrsvp.notify.YES": ["Du bist angemeldet: {title}", "Tu es inscrit(e) : {title}", "Sei iscritto: {title}", "You are signed up: {title}"],
  "club.forrsvp.notify.MAYBE": ["Als «vielleicht» eingetragen: {title}", "Noté «peut-être» : {title}", "Segnato come «forse»: {title}", "Noted as “maybe”: {title}"],
  "club.forrsvp.notify.NO": ["Du bist abgemeldet: {title}", "Tu es désinscrit(e) : {title}", "Non parteciperai: {title}", "You are marked as not coming: {title}"],
  "club.forrsvp.notify.WAIT": ["Du stehst auf der Warteliste: {title}", "Tu es sur la liste d’attente : {title}", "Sei in lista d’attesa: {title}", "You are on the waiting list: {title}"],
  "club.forrsvp.notify.body": ["{when}. Dein Verein hat das für dich eingetragen. Du kannst es im Anlass ändern.", "{when}. Ta société l’a saisi pour toi. Tu peux le modifier dans la manifestation.", "{when}. L’ha registrato la tua società. Puoi modificarlo nell’evento.", "{when}. Your club entered this for you. You can change it on the event page."],
};

export default rows;
