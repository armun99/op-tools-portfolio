import { db } from './db.js';

const oldAddressBook = {
    'TQ2unJXz3d5jAKUoECXd6grJ8TGM5BwqfX': 'L1',
    'tq2unjxz3d5jakuoecxd6grj8tgm5bwqfx': 'L1',
    '0x6ee490cfb877f3c2a6792487c6c7fcf32044552a': 'H BSC old',
    // ... copy all addresses from the old AddressBook
};

async function migrateAddressBook() {
    const values = Object.entries(oldAddressBook).map(([address, label]) => [address, label]);
    
    // Use a transaction to ensure all inserts succeed or none do
    db.beginTransaction(async (err) => {
        if (err) {
            console.error('Error starting transaction:', err);
            return;
        }

        try {
            // Insert all addresses
            for (const [address, label] of values) {
                await new Promise((resolve, reject) => {
                    db.query(
                        'INSERT INTO AddressBook (address, label) VALUES (?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label)',
                        [address, label],
                        (err) => {
                            if (err) reject(err);
                            else resolve();
                        }
                    );
                });
            }

            // Commit the transaction
            db.commit((err) => {
                if (err) {
                    console.error('Error committing transaction:', err);
                    db.rollback();
                } else {
                    console.log('Successfully migrated address book data');
                    process.exit(0);
                }
            });
        } catch (error) {
            console.error('Error during migration:', error);
            db.rollback();
        }
    });
}

// Run the migration
console.log('Starting address book migration...');
migrateAddressBook(); 