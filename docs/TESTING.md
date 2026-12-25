# Tests

## Unit-Tests

`npm test` prüft die reine Logik (Vitest, ohne Datenbank). Läuft in CI vor jedem Deployment.

## Ablauftests im Browser (E2E)

Playwright-Tests in `e2e/` gehen die wichtigsten Abläufe durch: Anmelden, Registrieren, Beitritt mit
Freigabe, Durchgang erfassen, löschen und zurückholen, Reservation, Anmeldung und Reservation ohne Konto, Warteliste, Umfrage, Cup, Sprachwechsel,
Zugriffsschutz.

**Nur gegen eine Demo-Datenbank laufen lassen, nie gegen die Produktion:** Die Tests legen Konten und
Durchgänge an und stellen Einstellungen des Demo-Vereins um (und danach zurück).

```bash
npx prisma migrate deploy
SEED_DEMO=1 npx tsx prisma/seed.ts
npm run build && npm start          # in einem zweiten Terminal
npx playwright install chromium     # einmalig
npm run test:e2e
```

- Andere Adresse: `E2E_BASE_URL=http://localhost:3001 npm run test:e2e`
- Ein Test: `npm run test:e2e -- -g "Durchgang"`
- Tests mit `@handy` im Titel laufen zusätzlich in Handygrösse.

In GitHub läuft die Suite bei jedem Pull Request im eigenen Workflow «E2E». Er blockiert das Deployment nicht.
