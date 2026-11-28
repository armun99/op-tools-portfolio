import cron from 'node-cron';  // Import node-cron for scheduling
import { db } from '../../config/database.js';
import axios from 'axios';
//import { sendMessageToTelegram } from '../../bot/bot.js';

async function getarbfee(interval, intervalLabel){
    const arbtokenquery = `
    SELECT SUM(fee) AS total_fee , COUNT(*) AS total_count
    FROM arbtransfers 
    WHERE amount > 0.0001
    AND timestamp >= NOW() - INTERVAL ${interval} HOUR`;
    const arbquery =`
    SELECT SUM(fee) AS total_fee , COUNT(*) AS total_count
    FROM eth_arb 
    WHERE amount > 0.0001
    AND created_at >= NOW() - INTERVAL ${interval} HOUR
    `
    db.query(arbtokenquery ,(err, arbtokenresult)=>{
        if (err) {
            console.error(`Error executing Tron query for ${intervalLabel}:`, err);
            
        }
        db.query(arbquery, (err, arbresult)=>{
            if (err) {
                console.error(`Error executing Tron query for ${intervalLabel}:`, err);
                
            }
            const arbtokenfee = arbtokenresult[0].total_fee;
            const arbtokencount = arbtokenresult[0].total_count;
            // console.log(arbtokencount);
            // console.log(arbtokenfee);
            const arbfee = arbresult[0].total_fee;
            const arbcount = arbresult[0].total_count;
            // console.log(`total eth count ${arbcount}
            //     total eth fee ${arbfee}
            //     total token count ${arbtokencount}
            //     total token fee ${arbtokenfee}`)
        })

    })

}

async function getopfee(interval, intervalLabel){
    const arbtokenquery = `
    SELECT SUM(fee) AS total_fee , COUNT(*) AS total_count
    FROM arbtransfers 
    WHERE amount > 0.0001
    AND timestamp >= NOW() - INTERVAL ${interval} HOUR`;
    const arbquery =`
    SELECT SUM(fee) AS total_fee , COUNT(*) AS total_count
    FROM eth_arb 
    WHERE amount > 0.0001
    AND created_at >= NOW() - INTERVAL ${interval} HOUR
    `
    db.query(arbtokenquery ,(err, arbtokenresult)=>{
        if (err) {
            console.error(`Error executing Tron query for ${intervalLabel}:`, err);
            
        }
        db.query(arbquery, (err, arbresult)=>{
            if (err) {
                console.error(`Error executing Tron query for ${intervalLabel}:`, err);
                
            }
            const arbtokenfee = arbtokenresult[0].total_fee;
            const arbtokencount = arbtokenresult[0].total_count;
            // console.log(arbtokencount);
            // console.log(arbtokenfee);
            const arbfee = arbresult[0].total_fee;
            const arbcount = arbresult[0].total_count;
            // console.log(`total eth count ${arbcount}
            //     total eth fee ${arbfee}
            //     total token count ${arbtokencount}
            //     total token fee ${arbtokenfee}`)
        })

    })

}

getarbfee(1, 'intervalLabel')