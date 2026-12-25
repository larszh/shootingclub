import type { Rows } from "../admin2/row";

/** Papierkorb für gelöschte Durchgänge. */
const rows: Rows = {
  "club.trash.title": ["Papierkorb", "Corbeille", "Cestino", "Trash"],
  "club.trash.sub": ["Gelöschte Durchgänge kannst du 30 Tage lang zurückholen.", "Tu peux récupérer les passes supprimées pendant 30 jours.", "Puoi recuperare le passate eliminate per 30 giorni.", "You can bring back deleted passes for 30 days."],
  "club.trash.empty": ["Der Papierkorb ist leer", "La corbeille est vide", "Il cestino è vuoto", "The trash is empty"],
  "club.trash.emptyText": ["Wenn du einen Durchgang löschst, landet er zuerst hier.", "Quand tu supprimes une passe, elle arrive d’abord ici.", "Quando elimini una passata, finisce prima qui.", "When you delete a pass, it ends up here first."],
  "club.trash.deleted": ["Gelöscht am {date} von {name}", "Supprimé le {date} par {name}", "Eliminato il {date} da {name}", "Deleted on {date} by {name}"],
  "club.trash.left.one": ["noch {n} Tag", "encore {n} jour", "ancora {n} giorno", "{n} day left"],
  "club.trash.left.other": ["noch {n} Tage", "encore {n} jours", "ancora {n} giorni", "{n} days left"],
  "club.trash.shooters.one": ["{n} Schütze", "{n} tireur", "{n} tiratore", "{n} shooter"],
  "club.trash.shooters.other": ["{n} Schützen", "{n} tireurs", "{n} tiratori", "{n} shooters"],
  "club.trash.restore": ["Zurückholen", "Récupérer", "Recupera", "Restore"],
  "club.trash.restored": ["Der Durchgang ist wieder da.", "La passe est de retour.", "La passata è di nuovo disponibile.", "The pass is back."],
  "club.trash.purge": ["Endgültig löschen", "Supprimer définitivement", "Elimina definitivamente", "Delete for good"],
  "club.trash.purgeAsk": ["Endgültig löschen?", "Supprimer définitivement?", "Eliminare definitivamente?", "Delete for good?"],
  "club.trash.purgeText": ["Der Durchgang und alle Resultate darin sind danach weg.", "La passe et tous ses résultats seront perdus.", "La passata e tutti i risultati andranno persi.", "The pass and all its results will be gone."],
  "club.trash.purged": ["Endgültig gelöscht.", "Supprimé définitivement.", "Eliminato definitivamente.", "Deleted for good."],
  "club.trash.err.gone": ["Dieser Eintrag ist nicht mehr im Papierkorb.", "Cette entrée n’est plus dans la corbeille.", "Questa voce non è più nel cestino.", "This item is no longer in the trash."],
  "club.trash.err.program": ["Das Programm dazu gibt es nicht mehr, deshalb lässt sich der Durchgang nicht zurückholen.", "Le programme correspondant n’existe plus, la passe ne peut donc pas être récupérée.", "Il programma relativo non esiste più, quindi la passata non può essere recuperata.", "The programme no longer exists, so the pass cannot be restored."],
  "club.trash.err.exists": ["Dieser Durchgang ist schon wieder vorhanden.", "Cette passe existe déjà à nouveau.", "Questa passata esiste già di nuovo.", "This pass already exists again."],
  "club.trash.hint": ["Der Durchgang kommt in den Papierkorb. Du kannst ihn 30 Tage lang zurückholen.", "La passe va dans la corbeille. Tu peux la récupérer pendant 30 jours.", "La passata va nel cestino. Puoi recuperarla per 30 giorni.", "The pass goes to the trash. You can bring it back for 30 days."],
};

export default rows;
