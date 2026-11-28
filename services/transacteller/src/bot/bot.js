import '../bootstrap/logRedaction.js';
import { TRANSFER_LIMITS_TABLE } from '../config/tables.js';
import axios from 'axios';
import { db } from '../config/database.js';
import {
    addAddressBookEntry,
    addMonitoringAddress,
    getAddressBookEntries,
    getAddressesForNetwork,
    getMonitoringAddressesGroupedByNetwork,
    removeAddressBookEntry,
    removeMonitoringAddress,
} from '../services/database/addressRepository.js';

const telegramBotToken = process.env.TRANSACTELLER_TELEGRAM_BOT_TOKEN?.trim();
const telegramChannelId = process.env.TRANSACTELLER_TELEGRAM_GROUP_ID?.trim();

// Whitelist configuration
const whitelistedUsers = [
    103287325, 253124208, 419646020, 95440575
];

// Function to check if user is whitelisted
async function isUserWhitelisted(userId) {
    return whitelistedUsers.includes(userId);
}

// Store user states and update offset
const userStates = new Map();
let offset = 0;

// Available networks
const NETWORKS = [
    'ETH', 'BSC', 'BNB', 'POL', 'ARB', 'OP', 'SOL', 'TON', 'XRP', 'FTM', 'TRX',
    'BTC', 'LTC', 'DOGE', 'BCH', 'DASH', 'ADA', 'AVAX', 'BASE', 'DOT', 'SUI', 'FIL'
];

// Create main menu keyboard
function createMainMenuKeyboard() {
    return {
        inline_keyboard: [
            [
                { text: "ðŸ“– Edit Address Book", callback_data: "menu_addressbook" },
                { text: "ðŸ“¡ Edit Monitoring Addresses", callback_data: "menu_monitoring" }
            ],
            [
                { text: "ðŸ’° Change Token Limits", callback_data: "menu_limits" }
            ]
        ]
    };
}

// Address Book submenu keyboard
function createAddressBookMenuKeyboard() {
    return {
        inline_keyboard: [
            [
                { text: "âž• Add Address Book Entry", callback_data: "addressbook_add" },
                { text: "âž– Remove Address Book Entry", callback_data: "addressbook_remove" }
            ],
            [
                { text: "ðŸ“‹ List Address Book Entries", callback_data: "addressbook_list" },
                { text: "ðŸ”™ Back to Menu", callback_data: "back_to_menu" }
            ]
        ]
    };
}

// Create network selection keyboard with back button
function createNetworkKeyboard(includeBack = true) {
    const keyboard = NETWORKS.map(network => [{
        text: network,
        callback_data: `network_${network}`
    }]);
    
    if (includeBack) {
        keyboard.push([{
            text: "ðŸ”™ Back to Menu",
            callback_data: "back_to_menu"
        }]);
    }
    
    return { inline_keyboard: keyboard };
}

// Create confirmation keyboard
function createConfirmationKeyboard(action, data) {
    return {
        inline_keyboard: [
            [
                { text: "âœ… Confirm", callback_data: `confirm_${action}_${data}` },
                { text: "âŒ Cancel", callback_data: "back_to_menu" }
            ]
        ]
    };
}

// Create limits management keyboard
function createLimitsMenuKeyboard() {
    return {
        inline_keyboard: [
            [
                { text: "âž• Add New Limit", callback_data: "limits_add" },
                { text: "âœï¸ Edit Limit", callback_data: "limits_edit" }
            ],
            [
                { text: "ðŸ“‹ List All Limits", callback_data: "limits_list" },
                { text: "ðŸ”™ Back to Menu", callback_data: "back_to_menu" }
            ]
        ]
    };
}

/** Stops the Node process (and the container if this is the main process). Whitelist-only; not exposed in any menu. */
async function handleShutdownCommand(chatId) {

    setTimeout(() => process.exit(0), 2000);
}

// Command handlers
const commands = {
    '/start': async (chatId) => {
        const message = 'ðŸ‘‹ *Welcome to Address Manager Bot!*\n\nPlease select an option from the menu below:';
        await sendMessageWithKeyboard(message, chatId, createMainMenuKeyboard());
    },
    '/menu': async (chatId) => {
        const message = 'ðŸ“± *Main Menu*\n\nSelect an action:';
        await sendMessageWithKeyboard(message, chatId, createMainMenuKeyboard());
    },
    '/help': async (chatId) => {
        const helpMessage = `*ðŸ¤– Bot Commands and Usage:*

â€¢ Use the menu buttons to navigate
â€¢ Add new addresses to monitor
â€¢ Remove existing addresses
â€¢ View all monitored addresses
â€¢ Return to menu anytime with /menu

*Need help?*
Contact support: @your_support_username`;
        await sendMessageToTelegram(helpMessage, chatId);
        await sendMessageWithKeyboard('Return to main menu:', chatId, {
            inline_keyboard: [[{ text: "ðŸ”™ Back to Menu", callback_data: "back_to_menu" }]]
        });
    },
    '/shutdown': async (chatId) => {
        await handleShutdownCommand(chatId);
    }
};
// Handle menu selections
async function handleMenuSelection(chatId, selection) {
    switch (selection) {
        case 'menu_addressbook':
            await sendMessageWithKeyboard('ðŸ“– *Address Book Menu*\n\nSelect an action:', chatId, createAddressBookMenuKeyboard());
            break;
        case 'menu_monitoring':
            await sendMessageWithKeyboard('ðŸ“¡ *Monitoring Addresses Menu*\n\nSelect an action:', chatId, {
                inline_keyboard: [
                    [
                        { text: "âž• Add Address", callback_data: "menu_add" },
                        { text: "âž– Remove Address", callback_data: "menu_remove" }
                    ],
                    [
                        { text: "ðŸ“‹ List Addresses", callback_data: "menu_list" },
                        { text: "â„¹ï¸ Help", callback_data: "menu_help" }
                    ],
                    [
                        { text: "ðŸ”™ Back to Menu", callback_data: "back_to_menu" }
                    ]
                ]
            });
            break;
        case 'menu_add':
            userStates.set(chatId, { state: 'AWAITING_NETWORK', action: 'add' });
            await sendMessageWithKeyboard('Select the network for the new address:', chatId, createNetworkKeyboard());
            break;
        case 'menu_remove':
            userStates.set(chatId, { state: 'AWAITING_NETWORK', action: 'remove' });
            await sendMessageWithKeyboard('Select the network to remove an address from:', chatId, createNetworkKeyboard());
            break;
        case 'menu_list':
            await listAddresses(chatId);
            await sendMessageWithKeyboard('Return to main menu:', chatId, {
                inline_keyboard: [[{ text: "ðŸ”™ Back to Menu", callback_data: "back_to_menu" }]]
            });
            break;
        case 'menu_help':
            await commands['/help'](chatId);
            break;
        case 'menu_limits':
            await sendMessageWithKeyboard('ðŸ’° *Token Limits Management*\n\nSelect an action:', chatId, createLimitsMenuKeyboard());
            break;
        case 'back_to_menu':
            userStates.delete(chatId);
            await commands['/menu'](chatId);
            break;
    }
}

// Handle network selection
async function handleNetworkSelection(chatId, network, state) {
    const userState = userStates.get(chatId);
    
    if (userState.action === 'add') {
        userStates.set(chatId, { 
            state: 'AWAITING_ADDRESS',
            network: network,
            action: 'add',
        });
        await sendMessageWithKeyboard(
            `Selected network: *${network}*\nPlease enter the address to add:`,
            chatId,
            { inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "menu_add" }]] }
        );
    } else if (userState.action === `remove`) {
        const addresses = await getAddressesForNetwork(network);
        if (addresses.length === 0) {
            await sendMessageWithKeyboard(
                `No addresses found for network ${network}`,
                chatId,
                { inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "menu_remove" }]] }
            );
            return;
        }
        
        const keyboard = {
            inline_keyboard: [
                ...addresses.map(addr => [{
                    text: addr,
                    callback_data: `remove_${addr}`
                }]),
                [{ text: "ðŸ”™ Back", callback_data: "menu_remove" }]
            ]
        };
        await sendMessageWithKeyboard(`Select address to remove:`, chatId, keyboard);
    }
}

// Handle address input with confirmation
async function handleAddressInput(chatId, address, userState) {
    try {
        const confirmMessage = `Please confirm adding this address:\n\nNetwork: *${userState.network}*\nAddress: \`${address}\``;
        const confirmKeyboard = createConfirmationKeyboard(`add`, `${userState.network}_${address}`);
        await sendMessageWithKeyboard(confirmMessage, chatId, confirmKeyboard);
        
        userStates.set(chatId, {
            ...userState,
            state: `AWAITING_CONFIRMATION`,
            address: address
        });
    } catch (error) {
        await sendMessageToTelegram(`âŒ Error: ${error.message}`, chatId);
        await commands['/menu'](chatId);
    }
}

// Handle confirmation
async function handleConfirmation(chatId, action, data) {
    try {
        if (action === 'add') {
            const [network, address] = data.split('_');
            await addAddressToDatabase(address, network);
            await sendMessageToTelegram(`âœ… Address ${address} successfully added to *${network}* network!`, chatId);
        } else if (action === 'remove') {
            await removeAddressFromDatabase(data);
            await sendMessageToTelegram(`âœ… Address ${data} successfully removed!`, chatId);
        }
    } catch (error) {
        await sendMessageToTelegram(`âŒ Error: ${error.message}`, chatId);
    }
    
    // Return to main menu
    userStates.delete(chatId);
    await commands['/menu'](chatId);
}

// Handle address book menu actions
async function handleAddressBookMenu(chatId, action) {
    switch (action) {
        case 'addressbook_add':
            userStates.set(chatId, { state: 'AWAITING_ADDRESSBOOK_ADDRESS' });
            await sendMessageWithKeyboard('Please enter the address you want to add to the address book:', chatId, { inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "menu_addressbook" }]] });
            break;
        case 'addressbook_remove':
            userStates.set(chatId, { state: 'AWAITING_ADDRESSBOOK_REMOVE' });
            await sendMessageWithKeyboard('Please enter the address you want to remove from the address book:', chatId, { inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "menu_addressbook" }]] });
            break;
        case 'addressbook_list':
            await listAddressBookEntries(chatId);
            await sendMessageWithKeyboard('Return to address book menu:', chatId, createAddressBookMenuKeyboard());
            break;
    }
}

// Handle limits menu actions
async function handleLimitsMenu(chatId, action) {
    switch (action) {
        case 'limits_add':
            userStates.set(chatId, { state: 'AWAITING_LIMIT_SYMBOL', action: 'add' });
            await sendMessageWithKeyboard('Please enter the token symbol (e.g., BTC, ETH, USDT):', chatId, {
                inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "menu_limits" }]]
            });
            break;
        case 'limits_edit':
            await listLimitsForEdit(chatId);
            break;
        case 'limits_list':
            await listAllLimits(chatId);
            await sendMessageWithKeyboard('Return to limits menu:', chatId, createLimitsMenuKeyboard());
            break;
    }
}

// Modified handleTelegramUpdate
async function handleTelegramUpdate(update) {
    try {
        let userId;
        let chatId;

        if (update.callback_query) {
            userId = update.callback_query.from.id;
            chatId = update.callback_query.message.chat.id;
        } else if (update.message) {
            userId = update.message.from.id;
            chatId = update.message.chat.id;
        } else {
            return;
        }

        if (!await isUserWhitelisted(userId)) {
            await sendMessageToTelegram('â›” Access Denied: You are not authorized to use this bot.', chatId);
            return;
        }

        if (update.callback_query) {
            const data = update.callback_query.data;
            if (data.startsWith('menu_')) {
                await handleMenuSelection(chatId, data);
            } else if (data.startsWith('addressbook_')) {
                await handleAddressBookMenu(chatId, data);
            } else if (data.startsWith('network_')) {
                const network = data.replace('network_', '');
                await handleNetworkSelection(chatId, network, userStates.get(chatId)?.state);
            } else if (data.startsWith('edit_limit_')) {
                const symbol = data.replace('edit_limit_', '');
                userStates.set(chatId, {
                    state: 'AWAITING_LIMIT_VALUE',
                    symbol: symbol,
                    action: 'edit'
                });
                await sendMessageWithKeyboard(
                    `Enter new limit value for *${symbol}*:`,
                    chatId,
                    { inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "limits_edit" }]] }
                );
                return;
            } else if (data.startsWith('remove_')) {
                const address = data.replace('remove_', '');
                const confirmKeyboard = createConfirmationKeyboard('remove', address);
                await sendMessageWithKeyboard(
                    `Are you sure you want to remove address: ${address}?`,
                    chatId,
                    confirmKeyboard
                );
            } else if (data.startsWith('confirm_')) {
                const [_, action, ...dataParts] = data.split('_');
                await handleConfirmation(chatId, action, dataParts.join('_'));
            } else if (data.startsWith('limits_')) {
                await handleLimitsMenu(chatId, data);
            } else if (data === 'back_to_menu') {
                await handleMenuSelection(chatId, data);
            }
            return;
        }

        if (update.message?.text) {
            const text = update.message.text;
            const userState = userStates.get(chatId);

            if (text.startsWith('/')) {
                const cmdPrefix = text.trim().split(/\s+/)[0].split('@')[0];
                const command = commands[cmdPrefix];
                if (command) {
                    await command(chatId);
                } else {
                    await sendMessageWithKeyboard(
                        'Unknown command. Please use the menu:',
                        chatId,
                        createMainMenuKeyboard()
                    );
                }
                return;
            }

            // Address Book: Add Entry
            if (userState?.state === 'AWAITING_ADDRESSBOOK_ADDRESS') {
                userStates.set(chatId, { state: 'AWAITING_ADDRESSBOOK_LABEL', address: text });
                await sendMessageWithKeyboard('Please enter the label for this address:', chatId, { inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "menu_addressbook" }]] });
                return;
            }
            if (userState?.state === 'AWAITING_ADDRESSBOOK_LABEL') {
                try {
                    await addAddressBookEntry(userState.address, text);
                    await sendMessageToTelegram(`âœ… Address ${userState.address} with label *${text}* added to address book!`, chatId);
                } catch (error) {
                    await sendMessageToTelegram(`âŒ Error: ${error.message}`, chatId);
                }
                userStates.delete(chatId);
                await sendMessageWithKeyboard('Return to address book menu:', chatId, createAddressBookMenuKeyboard());
                return;
            }
            // Address Book: Remove Entry
            if (userState?.state === 'AWAITING_ADDRESSBOOK_REMOVE') {
                try {
                    await removeAddressBookEntry(text);
                    await sendMessageToTelegram(`âœ… Address ${text} removed from address book!`, chatId);
                } catch (error) {
                    await sendMessageToTelegram(`âŒ Error: ${error.message}`, chatId);
                }
                userStates.delete(chatId);
                await sendMessageWithKeyboard('Return to address book menu:', chatId, createAddressBookMenuKeyboard());
                return;
            }

            // Monitoring addresses (existing logic)
            if (userState?.state === 'AWAITING_ADDRESS') {
                await handleAddressInput(chatId, text, userState);
                return;
            }

            // Handle limit management
            if (userState?.state === 'AWAITING_LIMIT_SYMBOL') {
                userStates.set(chatId, {
                    state: 'AWAITING_LIMIT_VALUE',
                    symbol: text.toUpperCase(),
                    action: userState.action
                });
                await sendMessageWithKeyboard(
                    `Enter limit value for *${text.toUpperCase()}*:`,
                    chatId,
                    { inline_keyboard: [[{ text: "ðŸ”™ Back", callback_data: "menu_limits" }]] }
                );
                return;
            }
            if (userState?.state === 'AWAITING_LIMIT_VALUE') {
                const limit = parseFloat(text);
                if (isNaN(limit) || limit <= 0) {
                    await sendMessageToTelegram('âŒ Please enter a valid positive number', chatId);
                    return;
                }
                try {
                    if (userState.action === 'edit') {
                        await updateTokenLimit(userState.symbol, limit);
                        await sendMessageToTelegram(`âœ… Limit for *${userState.symbol}* updated to ${limit}!`, chatId);
                    } else if (userState.action === 'add') {
                        await addTokenLimit(userState.symbol, limit);
                        await sendMessageToTelegram(`âœ… New limit for *${userState.symbol}* set to ${limit}!`, chatId);
                    }
                } catch (error) {
                    await sendMessageToTelegram(`âŒ Error: ${error.message}`, chatId);
                }
                userStates.delete(chatId);
                await sendMessageWithKeyboard('Return to limits menu:', chatId, createLimitsMenuKeyboard());
                return;
            }
        }
    } catch (error) {
        console.error('Error handling telegram update:', error);
        await sendMessageToTelegram('âŒ An error occurred. Please try again.', chatId);
        await commands['/menu'](chatId);
    }
}

// Bot polling function
async function startBot() {
    try {
        const response = await axios.get(`https://api.telegram.org/bot${telegramBotToken}/getUpdates`, {
            params: {
                offset: offset,
                timeout: 30
            },
            timeout: 60000, // 60 second timeout
            retry: 3
        });

        const updates = response.data.result;
        for (const update of updates) {
            await handleTelegramUpdate(update);
            offset = update.update_id + 1;
        }
    } catch (error) {
        console.error('Error getting updates:', error.message);
        
        // If it's a timeout error, wait longer before retrying
        if (error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET') {
            // console.log('Connection timeout, waiting 30 seconds before retry...');
            setTimeout(startBot, 30000);
            return;
        }
    }

    // Continue polling
    setTimeout(startBot, 2000);
}

async function addAddressToDatabase(address, network) {
    return addMonitoringAddress(address, network);
}

async function removeAddressFromDatabase(address) {
    return removeMonitoringAddress(address);
}

async function listAddresses(chatId) {
    try {
        const grouped = await getMonitoringAddressesGroupedByNetwork();

        if (grouped.size === 0) {
            await sendMessageToTelegram('No addresses found in database', chatId);
            return;
        }

        let message = 'ðŸ“‹ *Monitored Addresses:*\n\n';
        for (const [network, addresses] of grouped.entries()) {
            message += `*${network}*:\n${addresses.join('\n')}\n\n`;
        }

        await sendMessageToTelegram(message, chatId);
    } catch (error) {
        await sendMessageToTelegram(`âŒ Error listing addresses: ${error.message}`, chatId);
    }
}

// Send message with custom keyboard
async function sendMessageWithKeyboard(message, chatId, keyboard, retries = 5) {
    const apiUrl = `https://api.telegram.org/bot${telegramBotToken}/sendMessage`;
    
    try {
        const response = await axios.post(apiUrl, {
            chat_id: chatId,
            text: message,
            reply_markup: keyboard,
            parse_mode: 'Markdown'
        }, {
            timeout: 30000, // 30 second timeout
            retry: 3
        });

        if (response.status === 200) {
            // console.log('Message with keyboard sent:', message);
            return;
        } else {
            throw new Error(`Unexpected status code: ${response.status}`);
        }
    } catch (error) {
        console.error('Error sending message:', error.message);
        if (retries > 0 && (error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET')) {
            // console.log(`Connection timeout, retrying in 10 seconds... Remaining retries: ${retries}`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            return sendMessageWithKeyboard(message, chatId, keyboard, retries - 1);
        }
    }
}

// Modified sendMessageToTelegram to handle chat IDs
async function sendMessageToTelegram(message, chatId = telegramChannelId, retries = 10) {
    const apiUrl = `https://api.telegram.org/bot${telegramBotToken}/sendMessage`;

    try {
        const response = await axios.post(apiUrl, {
            chat_id: chatId,
            text: message,
            parse_mode: 'Markdown',
        }, {
            timeout: 30000, // 30 second timeout
            retry: 3
        });

        if (response.status === 200) {
            // console.log('Message sent to Telegram:', message);
            return;
        } else {
            throw new Error(`Unexpected status code for telegram: ${response.status}`);
        }
    } catch (error) {
        console.error('Error sending message to Telegram:', error.message);
        if (retries > 0 && (error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET')) {
            // console.log(`Connection timeout, retrying in 10 seconds... Remaining retries: ${retries}`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            return sendMessageToTelegram(message, chatId, retries - 1);
        }
    }
}

async function listAddressBookEntries(chatId) {
    try {
        const results = await getAddressBookEntries();

        if (results.length === 0) {
            await sendMessageToTelegram('No entries found in address book', chatId);
            return;
        }

        let message = 'ðŸ“– *Address Book Entries:*\n\n';
        for (const row of results) {
            message += `â€¢ \`${row.address}\` : *${row.label}*\n`;
        }
        await sendMessageToTelegram(message, chatId);
    } catch (error) {
        await sendMessageToTelegram(`âŒ Error listing address book entries: ${error.message}`, chatId);
    }
}

// Database functions for limits management
async function addTokenLimit(symbol, limit) {
    return new Promise((resolve, reject) => {
        const sql = `INSERT INTO ${TRANSFER_LIMITS_TABLE} (symbol, limit_value) VALUES (?, ?)`;
        db.query(sql, [symbol.toUpperCase(), limit], (err, result) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') {
                    reject(new Error('This token already has a limit set'));
                } else {
                    reject(err);
                }
            } else {
                resolve(result);
            }
        });
    });
}

async function updateTokenLimit(symbol, limit) {
    return new Promise((resolve, reject) => {
        const sql = `UPDATE ${TRANSFER_LIMITS_TABLE} SET limit_value = ? WHERE symbol = ?`;
        db.query(sql, [limit, symbol.toUpperCase()], (err, result) => {
            if (err) {
                reject(err);
            } else if (result.affectedRows === 0) {
                reject(new Error('Token limit not found'));
            } else {
                resolve(result);
            }
        });
    });
}

async function listAllLimits(chatId) {
    try {
        const sql = `SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE} ORDER BY symbol`;
        db.query(sql, [], async (err, results) => {
            if (err) {
                await sendMessageToTelegram('âŒ Error fetching token limits', chatId);
                return;
            }
            if (results.length === 0) {
                await sendMessageToTelegram('No token limits found in database', chatId);
                return;
            }
            let message = 'ðŸ’° *Current Token Limits:*\n\n';
            for (const row of results) {
                message += `â€¢ *${row.symbol}*: ${row.limit_value}\n`;
            }
            await sendMessageToTelegram(message, chatId);
        });
    } catch (error) {
        await sendMessageToTelegram(`âŒ Error listing token limits: ${error.message}`, chatId);
    }
}

async function listLimitsForEdit(chatId) {
    try {
        const sql = `SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE} ORDER BY symbol`;
        db.query(sql, [], async (err, results) => {
            if (err) {
                await sendMessageToTelegram('âŒ Error fetching token limits', chatId);
                return;
            }
            if (results.length === 0) {
                await sendMessageToTelegram('No token limits found in database', chatId);
                return;
            }
            
            const keyboard = {
                inline_keyboard: [
                    ...results.map(row => [{
                        text: `${row.symbol}: ${row.limit_value}`,
                        callback_data: `edit_limit_${row.symbol}`
                    }]),
                    [{ text: "ðŸ”™ Back", callback_data: "menu_limits" }]
                ]
            };
            
            await sendMessageWithKeyboard(`Select token limit to edit:`, chatId, keyboard);
        });
    } catch (error) {
        await sendMessageToTelegram(`âŒ Error listing token limits: ${error.message}`, chatId);
    }
}

// Long-poll getUpdates â€” only one process may do this per bot token (Telegram 409 otherwise).
// Scripts / second instances: TELEGRAM_BOT_POLL=false
const botPollEnabled = process.env.TELEGRAM_BOT_POLL !== 'false';
if (botPollEnabled) {
    startBot();
} else {
    console.log('[bot] getUpdates polling disabled (TELEGRAM_BOT_POLL=false)');
}

// Export necessary functions
export {
    sendMessageToTelegram,
    handleTelegramUpdate,
    startBot
};

