import fs from 'fs';
import { refillSourcesFromJSON, closeDatabaseConnection } from './database/refillDatabaseFunctions.js';

async function refillDatabase() {
    try {
        console.log('🚀 Starting database refill process...\n');

        // Read the newsources.json file
        console.log('📖 Reading newsources.json file...');
        const jsonData = fs.readFileSync('./newsources.json', 'utf8');
        const sources = JSON.parse(jsonData);
        
        console.log(`✅ Found ${sources.length} sources in JSON file\n`);

        // Refill the database (this will create table, clear old data, and insert new data)
        await refillSourcesFromJSON(sources);

        console.log('\n🎉 Database refill completed successfully!');
        
    } catch (error) {
        console.error('\n❌ Error during database refill:', error.message);
        process.exit(1);
    } finally {
        // Close database connection
        await closeDatabaseConnection();
        process.exit(0);
    }
}

// Run the refill process
refillDatabase();

