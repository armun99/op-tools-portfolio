import { db } from '../db.js';

// Create AddressBook table if it doesn't exist
const createAddressBookTable = `
CREATE TABLE IF NOT EXISTS book (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(255) NOT NULL,
    label VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_address (address)
)`;

db.query(createAddressBookTable, (err) => {
    if (err) {
        console.error('Error creating AddressBook table:', err);
        return;
    }
    console.log('AddressBook table ready');
});

// Function to get label for an address
export const getAddressLabel = (address) => {
    return new Promise((resolve, reject) => {
        const sql = 'SELECT label FROM AddressBook WHERE LOWER(address) = LOWER(?)';
        db.query(sql, [address], (err, results) => {
            if (err) {
                console.error('Error getting address label:', err);
                resolve(address); // Return the address itself if there's an error
            } else {
                resolve(results.length > 0 ? results[0].label : address);
            }
        });
    });
};

// Function to add or update an address label
export const upsertAddressLabel = (address, label) => {
    return new Promise((resolve, reject) => {
        const sql = 'INSERT INTO AddressBook (address, label) VALUES (?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label)';
        db.query(sql, [address, label], (err, result) => {
            if (err) {
                reject(err);
            } else {
                resolve(result);
            }
        });
    });
};

// Function to remove an address label
export const removeAddressLabel = (address) => {
    return new Promise((resolve, reject) => {
        const sql = 'DELETE FROM AddressBook WHERE address = ?';
        db.query(sql, [address], (err, result) => {
            if (err) {
                reject(err);
            } else {
                resolve(result);
            }
        });
    });
};

// Function to get all address labels
export const getAllAddressLabels = () => {
    return new Promise((resolve, reject) => {
        const sql = 'SELECT address, label FROM AddressBook ORDER BY label';
        db.query(sql, (err, results) => {
            if (err) {
                reject(err);
            } else {
                resolve(results);
            }
        });
    });
}; 