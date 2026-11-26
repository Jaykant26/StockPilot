require("dotenv").config();
const bcrypt = require("bcryptjs");
const db = require("./config/database");

async function seed() {
  try {
    const password = await bcrypt.hash("Admin123!", 10);
    await db.execute(
      `INSERT INTO users (name, email, password, role)
       VALUES (?, ?, ?, 'Admin')
       ON DUPLICATE KEY UPDATE name = VALUES(name)`,
      ["System Admin", "admin@example.com", password]
    );

    await db.execute("INSERT IGNORE INTO categories (name) VALUES (?)", ["Electronics"]);
    await db.execute("INSERT IGNORE INTO categories (name) VALUES (?)", ["Office Supplies"]);
    await db.execute(
      "INSERT INTO warehouses (name, location) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM warehouses WHERE name = ?)",
      ["Main Warehouse", "Karachi", "Main Warehouse"]
    );

    console.log("Seed completed.");
    console.log("Login: admin@example.com");
    console.log("Password: Admin123!");
  } catch (error) {
    console.error("Seed failed:", error.message);
  } finally {
    await db.end();
  }
}

seed();
