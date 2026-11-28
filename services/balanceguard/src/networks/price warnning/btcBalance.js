import axios from "axios";
import { sendMessageToTelegram } from "../../telegram/messageHandler.js";
// Function to get BTC price in USDT from Binance
async function getBtcPrice() {
  try {
    const response = await axios.get(
      "https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT"
    );
    const price = response.data.price;
    const time = new Date().toLocaleTimeString();
    //console.log(`[${time}] BTC/USDT: $${parseFloat(price).toFixed(2)}`);
    if (price < 46000) {
      sendMessageToTelegram(
        `🚨🚨 **CRITICAL ALERT!** 🚨🚨\n\n  BTC price is below 46000 (${price}). Call Abbas`
      );
    } else if (price < 46250) {
      sendMessageToTelegram(
        ` ❗️ ❗️ BTC price is below 46250 (${price}). Call Abbas ❗️ ❗️`
      );
    } else if (price < 46500) {
      sendMessageToTelegram(` BTC price is below 46500 (${price}). Call Abbas`);
    }
  } catch (error) {
    console.error("Error fetching price:", error.message);
    sendMessageToTelegram(`Error while checking Btc price`);
  }
}

export default getBtcPrice;
