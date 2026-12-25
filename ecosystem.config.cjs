// PM2-Konfiguration für CloudPanel (Node.js-Site).
// Start:  npx pm2 start ecosystem.config.cjs
// Update: bash scripts/deploy.sh
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const port = process.env.PORT || "3000";

module.exports = {
  apps: [
    {
      name: "standchef",
      script: "node_modules/next/dist/bin/next",
      args: `start -p ${port}`,
      cwd: __dirname,
      instances: 1,
      // Cluster mit einer Instanz: Beim Reload startet zuerst der neue Prozess, dann endet der alte.
      // Im Fork-Modus wäre der Port dazwischen kurz geschlossen (nginx: 502).
      exec_mode: "cluster",
      // So lange wartet PM2 auf den neuen Prozess, bevor es den alten beendet (Standard 3 s ist knapp).
      listen_timeout: 30_000,
      // So lange darf der alte Prozess laufende Anfragen noch fertig beantworten.
      kill_timeout: 8_000,
      autorestart: true,
      // Ohne Grenze räumt Node erst spät auf und wächst unter Last auf über 700 MB. Mit Grenze blieb die App
      // im Lasttest bei 400 bis 570 MB; der Neustart durch PM2 ist nur noch die Notbremse.
      node_args: "--max-old-space-size=512",
      max_memory_restart: "900M",
      env: {
        NODE_ENV: "production",
        PORT: port,
        TZ: "Europe/Zurich",
      },
    },
  ],
};
