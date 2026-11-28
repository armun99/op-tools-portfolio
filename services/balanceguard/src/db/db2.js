import mysql from "mysql2";
import { config, isDb2Configured } from "./config/config.js";

let database = null;

if (isDb2Configured()) {
    database = mysql.createConnection({
        host: config.database2.host,
        user: config.database2.user,
        password: config.database2.password,
        database: config.database2.database,
        port: config.database2.port,
    });

    database.connect((err) => {
        if (err) {
            console.error("[balanceguard/db2] Connection error:", err.message);
            return;
        }
        console.log("[balanceguard/db2] Connected");
    });
} else {
    console.log("[balanceguard/db2] Not configured — Bybit announcements disabled");
}

export const db = database;

export function isDb2Ready() {
    return database !== null;
}
