import { db } from '../../config/database.js';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import xlsx from 'xlsx';

/**
 * Fetches all rows from ${HUGE_TRANSFERS_TABLE} table from the last 2 days.
 * @returns {Promise<Array>} Array of result rows
 */
async function getHugetransfers1Last2Days() {
    const sql = `
        SELECT * FROM ${HUGE_TRANSFERS_TABLE}
        WHERE created_at >= NOW() - INTERVAL 2 DAY;
    `;
    return new Promise((resolve, reject) => {
        db.query(sql, [], (err, results) => {
            if (err) {
                reject(err);
            } else {
                resolve(results);
            }
        });
    });
}

/**
 * Fetches all rows from ${HUGE_TRANSFERS_TABLE} from the last 2 days and saves them as an Excel file.
 * @param {string} [filename='${HUGE_TRANSFERS_TABLE}_last2days.xlsx'] - The filename to save as.
 */
async function saveHugetransfers1Last2DaysToExcel(filename = `${HUGE_TRANSFERS_TABLE}_last2days.xlsx`) {
    try {
        const data = await getHugetransfers1Last2Days();
        if (!data.length) {
            // console.log('No data found for the last 2 days.');
            return;
        }
        const worksheet = xlsx.utils.json_to_sheet(data);
        const workbook = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(workbook, worksheet, HUGE_TRANSFERS_TABLE);
        xlsx.writeFile(workbook, filename);
        // console.log(`Saved ${data.length} rows to ${filename}`);
    } catch (err) {
        console.error('Error saving Excel file:', err);
    }
}
//saveHugetransfers1Last2DaysToExcel();
// Example usage (uncomment to run directly)
// saveHugetransfers1Last2DaysToExcel();
