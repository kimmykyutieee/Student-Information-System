import { openDb } from './db.js';
import { createApp } from './app.js';
const db = openDb();
const port = Number(process.env.PORT) || 3000;
createApp(db).listen(port, process.env.HOST || '0.0.0.0', () => console.log(`SIS API on http://localhost:${port}`));
