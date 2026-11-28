import axios from 'axios';
import { sendMessageToTelegram } from '../../telegram/messageHandler.js';
import {sendMattermostNotification} from '../../telegram/mattermost.js';
async function getTonTransactions(address) {
    try {
        const url = `https://tonapi.io/v2/accounts/${address}/events?limit=1`;
        const response = await axios.get(url);
        const data = response.data;
        const currentTime = Date.now();
        
        const currentTimeInSeconds = Math.floor(Date.now() / 1000);
        const timeThreshold = 400; // 15 minutes threshold

        // Extract and process events
        const events = data.events;
        for (const event of events) {
            const eventTime = event.timestamp; // usually in seconds
            const timeDifferenceInMinutes = Math.floor((currentTimeInSeconds - eventTime) / 60);
            if (timeDifferenceInMinutes > timeThreshold) {
                await sendMessageToTelegram(`\n 🟦 Warning: More than ${timeThreshold} mins (${timeDifferenceInMinutes} mins) have passed since last transaction in Ton network \n`);
                await sendMattermostNotification(`\n 🟦 Warning: More than ${timeThreshold} mins (${timeDifferenceInMinutes} mins) have passed since last transaction in Ton network \n`);
            } 
        }
    } catch (error) {
        console.error('[TON] Error fetching data:', error.response?.data || error.message);
    }
}

export const tonwarnning = () =>{

    setInterval(() => {
        getTonTransactions('EQD9iEYZ_skocpRB6IyhOGUs0VWolVn7ugtfSlFkd3qw3wPB');
    }, 301340);
}
getTonTransactions('EQD9iEYZ_skocpRB6IyhOGUs0VWolVn7ugtfSlFkd3qw3wPB');

