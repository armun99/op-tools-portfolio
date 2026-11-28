import fs from 'fs';
import { db, createSourcesTable } from './database/db.js';

// Ensure the table exists
createSourcesTable();

// Read sources from JSON
const sources = JSON.parse(fs.readFileSync('Sources.json', 'utf8'));

// Insert or update each source
sources.forEach(source => {
    const { id, title, code, price_source, exchange_code } = source;
    const query = `REPLACE INTO sources (id, title, code, price_source, exchange_code) VALUES (?, ?, ?, ?, ?)`;
    db.query(query, [id, title, code, price_source, exchange_code], (err) => {
        if (err) {
            console.error(`Error inserting source with id ${id}:`, err.message);
        }
    });
});

console.log('Sources import complete.');
// Optionally, close the connection after all inserts (for scripts)
setTimeout(() => db.end(), 2000); 