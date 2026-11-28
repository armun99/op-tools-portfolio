import fs from 'fs';
import { db, createSourcesTable } from './db.js';

export { closeDatabaseConnection } from './db.js';

// Uses the same pool as db.js (credentials from .env via db.js)
async function executeQuery(query, params = []) {
    return db.execute(query, params);
}

// Backup existing data from sources table to a JSON file
export async function backupExistingSources() {
    try {
        const existingSources = await executeQuery('SELECT * FROM sources');
        
        if (existingSources.length > 0) {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const backupFileName = `database_backup_${timestamp}.json`;
            const backupPath = `./database/backups/${backupFileName}`;
            
            // Create backups directory if it doesn't exist
            if (!fs.existsSync('./database/backups')) {
                fs.mkdirSync('./database/backups', { recursive: true });
            }
            
            // Save backup to file
            fs.writeFileSync(backupPath, JSON.stringify(existingSources, null, 2), 'utf8');
            console.log(`✅ Backed up ${existingSources.length} existing sources to ${backupPath}`);
            return backupPath;
        } else {
            console.log('ℹ️ No existing sources to backup');
            return null;
        }
    } catch (error) {
        console.error('❌ Error backing up sources:', error.message);
        throw error;
    }
}

// Clear all data from sources table
export async function clearAllSources() {
    try {
        await executeQuery('DELETE FROM sources');
        console.log('✅ All sources cleared from database');
        return true;
    } catch (error) {
        console.error('❌ Error clearing sources:', error.message);
        throw error;
    }
}

// Remove duplicate IDs from sources array (keep first occurrence)
function removeDuplicateIds(sources) {
    const seenIds = new Set();
    const uniqueSources = [];
    let duplicateCount = 0;

    for (const source of sources) {
        if (!seenIds.has(source.id)) {
            seenIds.add(source.id);
            uniqueSources.push(source);
        } else {
            duplicateCount++;
            console.log(`⚠️ Skipping duplicate ID: ${source.id} (${source.title || source.code || 'unknown'})`);
        }
    }

    if (duplicateCount > 0) {
        console.log(`⚠️ Removed ${duplicateCount} duplicate entries`);
    }

    return uniqueSources;
}

// Bulk insert sources into the database
export async function bulkInsertSources(sources) {
    if (!sources || sources.length === 0) {
        console.log('⚠️ No sources to insert');
        return;
    }

    // Remove duplicates before inserting
    const uniqueSources = removeDuplicateIds(sources);
    console.log(`📊 Processing ${uniqueSources.length} unique sources (removed ${sources.length - uniqueSources.length} duplicates)`);

    try {
        // Use a transaction for better performance and atomicity
        const connection = await db.getConnection();
        await connection.beginTransaction();

        try {
            // Prepare the insert query with ON DUPLICATE KEY UPDATE to handle any edge cases
            const insertQuery = `INSERT INTO sources (id, title, code, price_source, exchange_code) VALUES ? 
                                 ON DUPLICATE KEY UPDATE 
                                 title = VALUES(title), 
                                 code = VALUES(code), 
                                 price_source = VALUES(price_source), 
                                 exchange_code = VALUES(exchange_code)`;
            
            // Prepare the values array
            const values = uniqueSources.map(source => [
                source.id,
                source.title || null,
                source.code || null,
                source.price_source || null,
                source.exchange_code || null
            ]);

            // Execute bulk insert
            await connection.query(insertQuery, [values]);
            
            await connection.commit();
            console.log(`✅ Successfully inserted ${uniqueSources.length} sources into database`);
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    } catch (error) {
        console.error('❌ Error bulk inserting sources:', error.message);
        throw error;
    }
}

// Refill database with new sources (backup + clear + insert)
export async function refillSourcesFromJSON(sources) {
    try {
        console.log('🔄 Starting database refill...');
        
        // Ensure the table exists
        await createSourcesTable();
        
        // Step 1: Backup existing data
        console.log('\n📦 Step 1: Backing up existing data...');
        await backupExistingSources();
        
        // Step 2: Clear existing data
        console.log('\n🗑️ Step 2: Clearing existing data...');
        await clearAllSources();
        
        // Step 3: Insert new data
        console.log('\n📥 Step 3: Inserting new data...');
        await bulkInsertSources(sources);
        
        console.log('\n✅ Database refill completed successfully');
        return true;
    } catch (error) {
        console.error('❌ Error refilling database:', error.message);
        throw error;
    }
}

