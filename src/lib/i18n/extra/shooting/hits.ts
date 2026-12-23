/**
 * «shooting.hits.» und «shooting.weapon.»: Trefferbild (Eingabe auf der Scheibe, Auswertung, Import),
 * laufende Aktualisierung und Waffenkategorie auf der Durchgangsseite.
 * Aufbau pro Schlüssel [de, fr, it, en]; wird in ../shooting.ts eingebunden.
 */
type Row = readonly [de: string, fr: string, it: string, en: string];

const rows: Record<string, Row> = {
  // Eingabe
  "shooting.hits.modeLabel": ["Eingabe", "Saisie", "Inserimento", "Input"],
  "shooting.hits.modeKeypad": ["Tasten", "Touches", "Tasti", "Keypad"],
  "shooting.hits.modeTarget": ["Scheibe", "Cible", "Bersaglio", "Target"],
  "shooting.hits.targetAria": ["Scheibe, {n} Schüsse mit Lage. Eingabe mit Tastatur: «Tasten» wählen.", "Cible, {n} coups avec position. Saisie au clavier : choisis « Touches ».", "Bersaglio, {n} colpi con posizione. Inserimento da tastiera: scegli «Tasti».", "Target, {n} shots with position. For keyboard input choose “Keypad”."],
  "shooting.hits.help": ["Finger auflegen, hinschieben, loslassen. Ausserhalb der Scheibe loslassen bricht ab.", "Pose le doigt, glisse jusqu’à l’impact, relâche. Relâcher hors de la cible annule.", "Appoggia il dito, spostalo sul colpo, rilascia. Rilasciare fuori dal bersaglio annulla.", "Put your finger down, slide to the hit, release. Releasing outside the target cancels."],
  "shooting.hits.generic": ["Der Wert gilt für die Schussmitte auf gleich breiten Ringen. Bei Randschüssen den Schuss oben antippen und den Wert korrigieren.", "La valeur se base sur le centre de l’impact et des anneaux de même largeur. Pour un coup sur la ligne, touche le coup ci-dessus et corrige la valeur.", "Il valore si basa sul centro del colpo e su anelli di uguale larghezza. Per i colpi sulla linea tocca il colpo qui sopra e correggi il valore.", "The value is based on the centre of the shot and equally wide rings. For shots on a line, tap the shot above and correct the value."],
  "shooting.hits.full": ["Alle Schüsse dieser Serie sind erfasst.", "Tous les coups de cette série sont saisis.", "Tutti i colpi di questa serie sono registrati.", "All shots of this series are recorded."],
  "shooting.hits.editHint": ["Schuss antippen, um den Wert zu korrigieren.", "Touche un coup pour corriger la valeur.", "Tocca un colpo per correggere il valore.", "Tap a shot to correct its value."],
  "shooting.hits.editAria": ["Schuss {n}: {value}, Wert korrigieren", "Coup {n} : {value}, corriger la valeur", "Colpo {n}: {value}, correggi il valore", "Shot {n}: {value}, correct value"],
  "shooting.hits.editing": ["Schuss {n} ({value}): neuen Wert eingeben.", "Coup {n} ({value}) : saisis la nouvelle valeur.", "Colpo {n} ({value}): inserisci il nuovo valore.", "Shot {n} ({value}): enter the new value."],
  "shooting.hits.editingWithPosition": ["Schuss {n} ({value}): neuen Wert eingeben. Die Lage bleibt.", "Coup {n} ({value}) : saisis la nouvelle valeur. La position reste.", "Colpo {n} ({value}): inserisci il nuovo valore. La posizione resta.", "Shot {n} ({value}): enter the new value. The position stays."],
  "shooting.hits.cancel": ["Abbrechen", "Annuler", "Annulla", "Cancel"],
  "shooting.hits.live": ["Neue Resultate der anderen erscheinen automatisch.", "Les nouveaux résultats des autres s’affichent automatiquement.", "I nuovi risultati degli altri appaiono automaticamente.", "New results from the others appear automatically."],

  "shooting.hits.editChanged": ["Diese Serie wurde gerade geändert. Bitte den Schuss nochmals antippen.", "Cette série vient d’être modifiée. Touche à nouveau le coup à corriger.", "Questa serie è appena stata modificata. Tocca di nuovo il colpo da correggere.", "This series has just been changed. Please tap the shot again."],
  "shooting.hits.ok": ["Verstanden", "Compris", "Capito", "Got it"],

  // Konflikt: dieselbe Serie auf zwei Geräten geändert
  "shooting.conflict.title": ["Auf einem anderen Gerät wurde diese Serie geändert.", "Cette série a été modifiée sur un autre appareil.", "Questa serie è stata modificata su un altro dispositivo.", "This series was changed on another device."],
  "shooting.conflict.stored": ["Gespeicherter Stand", "État enregistré", "Stato salvato", "Saved version"],
  "shooting.conflict.mine": ["Deine Eingabe (noch nicht gespeichert)", "Ta saisie (pas encore enregistrée)", "Il tuo inserimento (non ancora salvato)", "Your entry (not saved yet)"],
  "shooting.conflict.total": ["Total {total}", "Total {total}", "Totale {total}", "{total} in total"],
  "shooting.conflict.empty": ["keine Schüsse", "aucun coup", "nessun colpo", "no shots"],
  "shooting.conflict.positions.one": ["{n} mit Lage", "{n} avec position", "{n} con posizione", "{n} with position"],
  "shooting.conflict.positions.other": ["{n} mit Lage", "{n} avec position", "{n} con posizione", "{n} with position"],
  "shooting.conflict.hint": ["Es gilt nur einer der beiden Stände. Fehlende Schüsse danach von Hand ergänzen.", "Un seul des deux états est retenu. Ajoute ensuite les coups manquants à la main.", "Vale solo uno dei due stati. Aggiungi poi a mano i colpi mancanti.", "Only one of the two versions is kept. Add missing shots by hand afterwards."],
  "shooting.conflict.useStored": ["Gespeicherten Stand übernehmen", "Reprendre l’état enregistré", "Riprendi lo stato salvato", "Use the saved version"],
  "shooting.conflict.useMine": ["Meine Eingabe übernehmen", "Reprendre ma saisie", "Riprendi il mio inserimento", "Use my entry"],
  "shooting.conflict.jump": ["Entscheidung nötig: {name}, {stage}", "Décision nécessaire : {name}, {stage}", "Decisione necessaria: {name}, {stage}", "Decision needed: {name}, {stage}"],
  "shooting.err.stageConflict": ["Auf einem anderen Gerät wurde diese Serie geändert.", "Cette série a été modifiée sur un autre appareil.", "Questa serie è stata modificata su un altro dispositivo.", "This series was changed on another device."],

  // Auswertung
  "shooting.hits.title": ["Trefferbild", "Groupement", "Rosata", "Shot pattern"],
  "shooting.hits.titleOf": ["Trefferbild · {name}", "Groupement · {name}", "Rosata · {name}", "Shot pattern · {name}"],
  "shooting.hits.withPosition": ["{n} von {total} Schüssen mit Lage", "{n} coups sur {total} avec position", "{n} colpi su {total} con posizione", "{n} of {total} shots with position"],
  "shooting.hits.patternAria": ["Trefferbild: {n} Schüsse, Treffpunktlage {offset}", "Groupement : {n} coups, point moyen {offset}", "Rosata: {n} colpi, punto medio {offset}", "Shot pattern: {n} shots, mean point of impact {offset}"],
  "shooting.hits.center": ["Mittlerer Treffpunkt", "Point moyen", "Punto medio", "Mean point of impact"],
  "shooting.hits.centered": ["in der Mitte", "au centre", "al centro", "centred"],
  "shooting.hits.clock": ["{h} Uhr", "{h} h", "ore {h}", "{h} o’clock"],
  "shooting.hits.offsetValue": ["{clock}, {rings} Ringe daneben", "à {clock}, écart de {rings} anneaux", "{clock}, scarto di {rings} anelli", "{clock}, {rings} rings off"],
  "shooting.hits.ringsN": ["{n} Ringe", "{n} anneaux", "{n} anelli", "{n} rings"],
  "shooting.hits.spread": ["Grösster Abstand", "Écart maximal", "Distanza massima", "Extreme spread"],
  "shooting.hits.meanRadius": ["Mittlerer Radius", "Rayon moyen", "Raggio medio", "Mean radius"],
  "shooting.hits.legend": ["Grün: mittlerer Treffpunkt und mittlerer Radius. Angaben in Ringbreiten.", "En vert : point moyen et rayon moyen. Valeurs en largeurs d’anneau.", "In verde: punto medio e raggio medio. Valori in larghezze di anello.", "Green: mean point of impact and mean radius. Values in ring widths."],
  "shooting.hits.oneShot": ["Die Streuung wird ab zwei Schüssen mit Lage berechnet.", "La dispersion est calculée dès deux coups avec position.", "La dispersione si calcola da due colpi con posizione.", "The spread is calculated from two shots with position."],
  "shooting.hits.stats.one": ["Aus deinem letzten Durchgang mit Trefferlage.", "D’après ta dernière passe avec positions.", "Dalla tua ultima passata con posizioni.", "From your last pass with shot positions."],
  "shooting.hits.stats.other": ["Aus deinen letzten {n} Durchgängen mit Trefferlage.", "D’après tes {n} dernières passes avec positions.", "Dalle tue ultime {n} passate con posizioni.", "From your last {n} passes with shot positions."],

  // Import
  "shooting.hits.imp.diameter": ["Trefferlage: Durchmesser der Wertungsfläche in mm", "Position des impacts : diamètre de la zone de points en mm", "Posizione dei colpi: diametro della zona di punteggio in mm", "Hit positions: diameter of the scoring area in mm"],
  "shooting.hits.imp.diameterPh": ["leer = ohne Trefferlage", "vide = sans position", "vuoto = senza posizione", "empty = without positions"],
  "shooting.hits.imp.diameterHint": ["Äusserer Rand von Ring 1. Voraussetzung: X und Y in Millimetern ab Scheibenmitte, X nach rechts, Y nach oben.", "Bord extérieur de l’anneau 1. Condition : X et Y en millimètres depuis le centre, X vers la droite, Y vers le haut.", "Bordo esterno dell’anello 1. Condizione: X e Y in millimetri dal centro, X verso destra, Y verso l’alto.", "Outer edge of ring 1. Requires X and Y in millimetres from the centre, X to the right, Y up."],
  "shooting.hits.imp.ex.airRifle": ["Luftgewehr 10 m", "Carabine à air 10 m", "Fucile ad aria 10 m", "Air rifle 10 m"],
  "shooting.hits.imp.ex.airPistol": ["Luftpistole 10 m", "Pistolet à air 10 m", "Pistola ad aria 10 m", "Air pistol 10 m"],
  "shooting.hits.imp.ex.rifle50": ["Gewehr 50 m", "Carabine 50 m", "Fucile 50 m", "Rifle 50 m"],
  "shooting.hits.imp.ex.pistol": ["Pistole 25/50 m", "Pistolet 25/50 m", "Pistola 25/50 m", "Pistol 25/50 m"],
  "shooting.hits.imp.ex.rifle300": ["Gewehr 300 m", "Fusil 300 m", "Fucile 300 m", "Rifle 300 m"],
  "shooting.hits.imp.ready": ["Die Trefferlage wird übernommen.", "Les positions des impacts sont reprises.", "Le posizioni dei colpi vengono riprese.", "Hit positions will be imported."],
  "shooting.hits.imp.needsDiameter": ["Ohne Durchmesser wird die Trefferlage nicht übernommen, nur die Punkte.", "Sans diamètre, les positions ne sont pas reprises, seulement les points.", "Senza diametro le posizioni non vengono riprese, solo i punti.", "Without a diameter only the scores are imported, not the hit positions."],
  "shooting.hits.imp.invalidDiameter": ["Bitte eine Zahl von {min} bis {max} eingeben. So wird die Trefferlage nicht übernommen.", "Saisis un nombre de {min} à {max}. Sinon, les positions ne sont pas reprises.", "Inserisci un numero da {min} a {max}. Altrimenti le posizioni non vengono riprese.", "Enter a number from {min} to {max}. Otherwise hit positions are not imported."],
  "shooting.hits.imp.incomplete": ["Die Trefferlage wird nicht übernommen: Es braucht je eine Spalte für X und Y.", "Les positions ne sont pas reprises : il faut une colonne pour X et une pour Y.", "Le posizioni non vengono riprese: serve una colonna per X e una per Y.", "Hit positions are not imported: one column each for X and Y is needed."],
  "shooting.hits.imp.mode": ["Die Trefferlage wird nicht übernommen: Das gibt es nur bei Programmen mit Ringwertung.", "Les positions ne sont pas reprises : c’est possible seulement avec des programmes à anneaux.", "Le posizioni non vengono riprese: è possibile solo con programmi ad anelli.", "Hit positions are not imported: this is only possible for programmes scored in rings."],
  "shooting.hits.imp.unit": ["Die Trefferlage wird nicht übernommen: Die Spalten X und Y sind nicht in Millimetern.", "Les positions ne sont pas reprises : les colonnes X et Y ne sont pas en millimètres.", "Le posizioni non vengono riprese: le colonne X e Y non sono in millimetri.", "Hit positions are not imported: the X and Y columns are not in millimetres."],
  "shooting.hits.imp.implausible": ["Trefferlage nicht übernommen: Koordinaten passen nicht zum Scheibendurchmesser", "Positions non reprises : les coordonnées ne correspondent pas au diamètre de la cible", "Posizioni non riprese: le coordinate non corrispondono al diametro del bersaglio", "Hit positions not imported: coordinates do not match the target diameter"],
  "shooting.hits.imp.missing.one": ["Trefferlage fehlt oder liegt neben der Scheibe bei {n} Schuss", "Position manquante ou hors cible pour {n} coup", "Posizione mancante o fuori dal bersaglio per {n} colpo", "Position missing or off the target for {n} shot"],
  "shooting.hits.imp.missing.other": ["Trefferlage fehlt oder liegt neben der Scheibe bei {n} Schüssen", "Position manquante ou hors cible pour {n} coups", "Posizione mancante o fuori dal bersaglio per {n} colpi", "Position missing or off the target for {n} shots"],

  // Waffenkategorie (Feldschiessen)
  "shooting.weapon.locked": ["Amtlich bestätigt: Nur der Schützenmeister kann die Waffenkategorie noch ändern.", "Confirmé officiellement : seul le chef de tir peut encore modifier la catégorie d’arme.", "Confermato ufficialmente: solo il capo tiro può ancora modificare la categoria d’arma.", "Officially confirmed: only the range officer can still change the weapon category."],
};
export default rows;
