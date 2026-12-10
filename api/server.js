import { openDb } from './db.js';
import { createApp } from './app.js';

const db = openDb();
const port = Number(process.env.PORT) || 3000;
// 0.0.0.0 so a phone on the same Wi-Fi can reach the API. Use 127.0.0.1 if you only use the web portal.
createApp(db).listen(port, process.env.HOST || '0.0.0.0', () => console.log(`SIS API on http://localhost:${port}`));
