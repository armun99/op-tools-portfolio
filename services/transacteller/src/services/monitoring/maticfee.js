import cron from 'node-cron';  // Import node-cron for scheduling
import { db } from '../../config/database.js';
import axios from 'axios';
//import { sendMessageToTelegram } from '../../bot/bot.js';

async function getmaticfee(interval, intervalLabel){
    const maticquery =`
    SELECT SUM(fee) AS total_fee, COUNT(*) AS total_count
    FROM matic
    WHERE created_at >= NOW() - INTERVAL ${interval} HOUR;
    `;
    db.query(maticquery, (err, maticResults) => {
        if (err) {
            console.error(`Error executing Tron query for ${intervalLabel}:`, err);
            return;
        }
        const maticFee = parseFloat(maticResults[0].total_fee) || 0;
        const maticCount = maticResults[0].total_count || 0;

        const reportMessage = `MATIC Fee: ${maticFee} MATIC Count: ${maticCount}`;
        // console.log(reportMessage)
        return reportMessage;
        
    });
}
getmaticfee(1,'dad')
export default getmaticfee;