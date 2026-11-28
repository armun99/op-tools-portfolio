import fs from "fs";
import fetch from "node-fetch";
import { getExcludedSymbolsForExchange } from "../../database/db.js";

export async function updateMexcPrices() {
  try {
    console.log("Fetching MEXC prices...");
    let excludedSymbols = [];
    try {
      excludedSymbols = await getExcludedSymbolsForExchange("mexc");
    } catch (dbErr) {
      console.error("MEXC: could not load excluded symbols from DB:", dbErr.message);
    }

    // Fetch prices from MEXC API
    const response = await fetch("https://api.mexc.com/api/v3/ticker/price");
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();

    // Filter and format USDT pairs, excluding specified symbols
    const usdtPairs = data
      .filter((item) => item.symbol.endsWith("USDT"))
      .filter(
        (item) => !excludedSymbols.includes(item.symbol.replace("USDT", ""))
      )
      .map((item) => `${item.symbol}:${item.price}`)
      .join("\n");

    // Save to file
    fs.writeFileSync("./services/mexc/mexc_prices.json", usdtPairs, "utf8");
    console.log("MEXC prices updated successfully");
  } catch (error) {
    console.error("Error updating MEXC prices:", error);
    throw error;
  }
}
