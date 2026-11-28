import axios from "axios";
import { sendMessageToTelegram } from "../../telegram/messageHandler.js";
// Function to get ETH price in USDT from Binance
async function getEthPrice() {
  try {
    const response = await axios.get(
      "https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT"
    );
    const price = response.data.price;
    const time = new Date().toLocaleTimeString();
    //console.log(`[${time}] ETH/USDT: $${parseFloat(price).toFixed(2)}`);
    if (price < 1480) {
      sendMessageToTelegram(
        `🚨🚨 **CRITICAL ALERT!** 🚨🚨\n\n  ETH price is below 1700 (${price}). Call Abbas`
      );
    } else if (price < 1500) {
      sendMessageToTelegram(
        ` ❗️ ❗️ ETH price is below 1750 (${price}). Call Abbas ❗️ ❗️`
      );
    } else if (price < 1520) {
      sendMessageToTelegram(` ETH price is below 1800 (${price}). Call Abbas`);
    }
  } catch (error) {
    console.error("Error fetching price:", error.message);
    sendMessageToTelegram(`Error while checking Eth price`);
  }
}

export default getEthPrice;
