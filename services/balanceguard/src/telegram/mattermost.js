import axios from "axios";
import { config } from "../db/config/config.js";

export async function sendMattermostNotification(data) {
    const webhookUrl = config.mattermost.webhookUrl;
    if (!webhookUrl) return;

    const payload = {
        username: "BalanceGuard",
        icon_url: "https://mattermost.com/wp-content/uploads/2022/02/icon_ws.png",
        text: `${data}`,
    };

    try {
        const response = await axios.post(webhookUrl, payload, {
            headers: { "Content-Type": "application/json" },
        });

        if (response.data === "ok") {
            console.log("[mattermost] Notification sent");
        }
    } catch (error) {
        console.error(
            "[mattermost] Error:",
            error.response ? error.response.data : error.message,
        );
    }
}
