
const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");

const isRemote = Boolean(
  process.env.DB_HOST && process.env.DB_HOST !== "localhost"
);

const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "inventory_system",

  ssl: isRemote
    ? {
        ca: fs.readFileSync(
          path.join(__dirname, "../certs/isrgrootx1.pem"),
          "utf8"
        ),
        minVersion: "TLSv1.2"
      }
    : undefined,

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = db;
