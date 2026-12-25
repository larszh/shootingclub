import type { Rows } from "../admin2/row";

/** Anmelden mit Fingerabdruck, Gesicht oder Geräte-PIN (Passkeys). */
const rows: Rows = {
  "club.passkey.login": ["Mit Fingerabdruck oder Gesicht", "Avec empreinte ou visage", "Con impronta o volto", "With fingerprint or face"],
  "club.passkey.or": ["oder", "ou", "oppure", "or"],
  "club.passkey.waiting": ["Bestätige auf dem Gerät…", "Confirme sur l’appareil…", "Conferma sul dispositivo…", "Confirm on your device…"],
  "club.passkey.none": ["Abgebrochen, oder auf diesem Gerät ist noch nichts eingerichtet. Melde dich mit dem Passwort an und richte es unter Mehr, Sicherheit ein.", "Annulé, ou rien n’est encore configuré sur cet appareil. Connecte-toi avec le mot de passe et configure-le sous Plus, Sécurité.", "Annullato, oppure su questo dispositivo non è ancora configurato nulla. Accedi con la password e configuralo in Altro, Sicurezza.", "Cancelled, or nothing has been set up on this device yet. Sign in with your password and set it up under More, Security."],

  "club.passkey.title": ["Fingerabdruck oder Gesicht", "Empreinte ou visage", "Impronta o volto", "Fingerprint or face"],
  "club.passkey.intro": ["Melde dich ohne Passwort an, so wie du dein Handy entsperrst. Fingerabdruck und Gesicht bleiben auf dem Gerät, Standchef sieht sie nie.", "Connecte-toi sans mot de passe, comme tu déverrouilles ton téléphone. L’empreinte et le visage restent sur l’appareil, Standchef ne les voit jamais.", "Accedi senza password, come sblocchi il telefono. Impronta e volto restano sul dispositivo, Standchef non li vede mai.", "Sign in without a password, the way you unlock your phone. Your fingerprint and face stay on the device, Standchef never sees them."],
  "club.passkey.introTwofa": ["Der Code aus der Authenticator-App ist damit nicht mehr nötig.", "Le code de l’application d’authentification n’est alors plus nécessaire.", "Il codice dell’app di autenticazione non è più necessario.", "The code from the authenticator app is then no longer needed."],
  "club.passkey.unsupported": ["Dieser Browser unterstützt das leider nicht. Versuch es auf dem Handy oder mit einem aktuellen Browser.", "Ce navigateur ne le prend pas en charge. Essaie sur ton téléphone ou avec un navigateur récent.", "Questo browser non lo supporta. Prova sul telefono o con un browser aggiornato.", "This browser does not support it. Try your phone or an up-to-date browser."],
  "club.passkey.setup": ["Einrichten", "Configurer", "Configura", "Set up"],
  "club.passkey.more": ["Weiteres Gerät einrichten", "Configurer un autre appareil", "Configura un altro dispositivo", "Set up another device"],
  "club.passkey.password": ["Zur Sicherheit dein Passwort", "Ton mot de passe, par sécurité", "La tua password, per sicurezza", "Your password, to be safe"],
  "club.passkey.code": ["Code aus der Authenticator-App", "Code de l’application d’authentification", "Codice dell’app di autenticazione", "Code from the authenticator app"],
  "club.passkey.continue": ["Weiter", "Continuer", "Continua", "Continue"],
  "club.passkey.device": ["Gerät", "Appareil", "Dispositivo", "Device"],
  "club.passkey.since": ["Eingerichtet am {date}", "Configuré le {date}", "Configurato il {date}", "Set up on {date}"],
  "club.passkey.used": ["zuletzt benutzt am {date}", "utilisé la dernière fois le {date}", "usato l’ultima volta il {date}", "last used on {date}"],
  "club.passkey.synced": ["auf deinen Geräten synchronisiert", "synchronisé sur tes appareils", "sincronizzato sui tuoi dispositivi", "synced across your devices"],
  "club.passkey.remove": ["Entfernen", "Supprimer", "Rimuovi", "Remove"],
  "club.passkey.removeAsk": ["Anmeldung mit diesem Gerät entfernen?", "Supprimer la connexion avec cet appareil?", "Rimuovere l’accesso con questo dispositivo?", "Remove sign-in with this device?"],
  "club.passkey.removeText": ["Mit dem Passwort kannst du dich weiterhin anmelden. Den Eintrag im Passwortspeicher des Geräts löschst du dort selbst.", "Tu peux toujours te connecter avec ton mot de passe. L’entrée dans le gestionnaire de mots de passe de l’appareil est à supprimer sur place.", "Puoi sempre accedere con la password. La voce nel gestore password del dispositivo va eliminata lì.", "You can still sign in with your password. Delete the entry in your device’s password manager yourself."],
  "club.passkey.added": ["Eingerichtet. Ab jetzt kannst du dich so anmelden.", "Configuré. Tu peux désormais te connecter ainsi.", "Configurato. D’ora in poi puoi accedere così.", "Set up. You can sign in this way from now on."],
  "club.passkey.removed": ["Entfernt.", "Supprimé.", "Rimosso.", "Removed."],
  "club.passkey.exists": ["Auf diesem Gerät ist es schon eingerichtet.", "C’est déjà configuré sur cet appareil.", "È già configurato su questo dispositivo.", "It is already set up on this device."],
  "club.passkey.cancelled": ["Abgebrochen. Es wurde nichts eingerichtet.", "Annulé. Rien n’a été configuré.", "Annullato. Non è stato configurato nulla.", "Cancelled. Nothing was set up."],
  "club.passkey.err.save": ["Das hat nicht geklappt. Bitte nochmals von vorne versuchen.", "Cela n’a pas fonctionné. Merci de recommencer.", "Non ha funzionato. Riprova da capo.", "That did not work. Please start again."],
  "club.passkey.err.max": ["Du hast schon {n} Geräte eingerichtet. Entferne zuerst eines.", "Tu as déjà configuré {n} appareils. Supprimes-en un d’abord.", "Hai già configurato {n} dispositivi. Rimuovine prima uno.", "You have already set up {n} devices. Remove one first."],
  "club.passkey.err.expired": ["Das hat zu lange gedauert. Bitte nochmals versuchen.", "Cela a pris trop de temps. Merci de réessayer.", "Ci è voluto troppo tempo. Riprova.", "That took too long. Please try again."],
  "club.passkey.err.unknown": ["Diese Anmeldung gibt es bei Standchef nicht mehr. Melde dich mit dem Passwort an und richte sie neu ein.", "Cette connexion n’existe plus chez Standchef. Connecte-toi avec le mot de passe et configure-la à nouveau.", "Questo accesso non esiste più su Standchef. Accedi con la password e configuralo di nuovo.", "This sign-in no longer exists at Standchef. Sign in with your password and set it up again."],
  "club.passkey.err.failed": ["Die Anmeldung hat nicht geklappt. Bitte nochmals versuchen oder das Passwort benutzen.", "La connexion a échoué. Merci de réessayer ou d’utiliser le mot de passe.", "L’accesso non è riuscito. Riprova o usa la password.", "Sign-in did not work. Please try again or use your password."],

  "club.passkey.mail.passkeyAdded.subject": ["Neue Anmeldung mit Fingerabdruck oder Gesicht", "Nouvelle connexion par empreinte ou visage", "Nuovo accesso con impronta o volto", "New sign-in with fingerprint or face"],
  "club.passkey.mail.passkeyAdded.title": ["Neues Gerät eingerichtet", "Nouvel appareil configuré", "Nuovo dispositivo configurato", "New device set up"],
  "club.passkey.mail.passkeyAdded.p1": ["Für dein Konto wurde die Anmeldung mit Fingerabdruck oder Gesicht eingerichtet. Warst du das nicht? Dann entferne sie sofort und ändere dein Passwort.", "La connexion par empreinte ou visage a été configurée pour ton compte. Ce n’était pas toi? Supprime-la tout de suite et change ton mot de passe.", "Per il tuo account è stato configurato l’accesso con impronta o volto. Non sei stato tu? Rimuovilo subito e cambia la password.", "Sign-in with fingerprint or face was set up for your account. Wasn’t you? Remove it right away and change your password."],
  "club.passkey.mail.passkeyRemoved.subject": ["Anmeldung mit Fingerabdruck oder Gesicht entfernt", "Connexion par empreinte ou visage supprimée", "Accesso con impronta o volto rimosso", "Sign-in with fingerprint or face removed"],
  "club.passkey.mail.passkeyRemoved.title": ["Gerät entfernt", "Appareil supprimé", "Dispositivo rimosso", "Device removed"],
  "club.passkey.mail.passkeyRemoved.p1": ["Bei deinem Konto wurde ein Gerät für die Anmeldung mit Fingerabdruck oder Gesicht entfernt. Warst du das nicht? Dann ändere dein Passwort.", "Un appareil pour la connexion par empreinte ou visage a été supprimé de ton compte. Ce n’était pas toi? Change ton mot de passe.", "Dal tuo account è stato rimosso un dispositivo per l’accesso con impronta o volto. Non sei stato tu? Cambia la password.", "A device for sign-in with fingerprint or face was removed from your account. Wasn’t you? Change your password."],
};

export default rows;
