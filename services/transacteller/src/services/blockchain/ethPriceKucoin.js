import axios from "axios";
import { sendMessageToTelegram } from '../../bot/bot.js';

// Function to get ETH price in USDT from KuCoin
async function getEthPriceKucoin() {
  try {
    const response = await axios.get(
      "https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=ETH-USDT"
    );
    
    if (response.data.code === "200000" && response.data.data) {
      const price = parseFloat(response.data.data.price);
      const time = new Date().toLocaleTimeString();
      //console.log(`[${time}] ETH/USDT (KuCoin): $${price.toFixed(2)}`);
      
      if (price < 1480) {
        sendMessageToTelegram(
          `🚨🚨 **CRITICAL ALERT!** 🚨🚨\n\n  ETH price is below 1480 (${price.toFixed(2)}). Call Abbas\n_Source: KuCoin_`
        );
      } else if (price < 1500) {
        sendMessageToTelegram(
          ` ❗️ ❗️ ETH price is below 1500 (${price.toFixed(2)}). Call Abbas ❗️ ❗️\n_Source: KuCoin_`
        );
      } else if (price < 1520) {
        sendMessageToTelegram(` ETH price is below 1520 (${price.toFixed(2)}). Call Abbas\n_Source: KuCoin_`);
      }
    } else {
      throw new Error("Invalid response from KuCoin API");
    }
  } catch (error) {
    console.error("Error fetching price from KuCoin:", error.message);
    sendMessageToTelegram(`Error while checking Eth price from KuCoin`);
  }
}

export default getEthPriceKucoin;
