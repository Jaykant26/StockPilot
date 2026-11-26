# StockPilot - Inventory & Supply Chain Management System

## Project Overview

StockPilot is a web-based Inventory and Supply Chain Management System developed as an internship project for TechWave Developers.

The system helps businesses manage products, suppliers, warehouses, purchasing, sales, stock movements, deliveries, supplier payments, and inventory reports through a centralized workspace.

## Key Features

### 1. Authentication and User Management
- Secure login and logout.
- Role-based access control.
- Four user roles: Admin, Manager, Warehouse Staff, and Accountant.

### 2. Product Management
- Add, view, edit, and delete products.
- Manage product names, SKU, barcode, categories, unit cost, and selling prices.
- Configure minimum stock alert levels.

### 3. Category Management
- Create and manage product categories.
- Organize products by category.

### 4. Supplier Management
- Add and manage supplier records.
- Maintain supplier information for purchasing operations.

### 5. Warehouse Management
- Create and manage multiple warehouses.
- Track product quantities at different warehouse locations.

### 6. Purchase Management
- Record purchases from suppliers.
- Receive products into selected warehouses.
- Automatically increase stock quantities.
- Maintain purchase history.

### 7. Sales Management
- Record customer sales.
- Calculate sales order totals.
- Check available stock before completing sales.
- Automatically deduct sold quantities from inventory.

### 8. Stock Transfers
- Transfer products between warehouses.
- Update stock quantities at both locations.
- Maintain transfer history.

### 9. Stock Adjustments
- Record inventory corrections.
- Increase or decrease stock quantities.
- Maintain adjustment records in stock movement history.

### 10. Customer Returns
- Record returned products and quantities.
- Store return reasons.
- Add recorded return quantities back into warehouse stock.

### 11. Delivery Management
- Create delivery records for sales orders.
- Update delivery statuses: Pending, Dispatched, Delivered, and Failed.
- Store tracking numbers and delivery notes.

### 12. Supplier Payments
- Record payments made to suppliers.
- Store payment amounts, methods, and reference notes.
- View supplier payment history.

### 13. Supplier Performance
- View total registered suppliers.
- Track purchase orders and total purchase values.
- Monitor payments made to suppliers.
- Calculate outstanding supplier balances.

### 14. Stock Movements
- View inventory movement history.
- Track purchases, sales, and stock adjustments.

### 15. Dashboard and Reports
- View inventory statistics.
- Monitor low-stock products.
- Review inventory valuation and stock reports.

## Technologies Used

**Frontend**
- HTML5
- CSS3
- JavaScript
- Bootstrap 5

**Backend**
- Node.js
- Express.js

**Database**
- MySQL

**Additional Tools and Packages**
- bcryptjs
- express-session
- Visual Studio Code
- MySQL Workbench
- npm

## Project Structure

```text
inventory-management-system/
│
├── config/
│   └── database.js
│
├── database/
│   ├── schema.sql
│   └── upgrade.sql
│
├── middleware/
│   └── auth.js
│
├── public/
│   ├── css/
│   │   └── style.css
│   │
│   ├── js/
│   │   └── app.js
│   │
│   └── index.html
│
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── seed.js
└── server.js
```

*The final project may contain additional files depending on the local version.*

## Installation and Setup

### Requirements
- Node.js and npm
- MySQL Server
- MySQL Workbench or another MySQL client

### Step 1: Create the Database

Create a MySQL database named:

`stockpilot`

Execute the SQL scripts in the database folder:

1. Run `schema.sql` to create the main database tables.
2. Run `upgrade.sql` to add the additional tables and fields required by the extended features.

If the database has already been created and upgraded, do not execute the upgrade script again unnecessarily.

### Step 2: Configure Environment Variables

Create a `.env` file in the project root using `.env.example` as a reference.

Configure your database host, database name, username, password, and session secret.

Do not share or upload the `.env` file because it contains private configuration details.

### Step 3: Install Dependencies

Open the project folder in VS Code and run:

```bash
npm install
```

### Step 4: Initialize Sample Data

If initial user accounts or sample records are required, review and execute:

```bash
node seed.js
```

### Step 5: Start the Application

Run:

```bash
npm start
```

Open the application in your browser:

`http://localhost:3000`

## How to Use

1. Log in using an account configured in the database.
2. Manage products, categories, suppliers, and warehouses.
3. Receive purchases to increase inventory.
4. Record sales to deduct inventory.
5. Use stock transfers, adjustments, and returns to manage stock.
6. Update delivery information and record supplier payments.
7. Review supplier performance, stock movements, dashboard statistics, and inventory reports.

## Important Notes

- Supplier payments are recorded for tracking purposes; the system does not initiate actual bank transfers.
- Delivery updates are entered by users; automatic courier integration is not included.
- Recorded customer returns are added back into stock in the current implementation.
- The project is developed for internship demonstration and should undergo additional security and deployment review before production use.

## Submission Notes

Include:
- Source code
- Database SQL scripts
- `package.json`
- `package-lock.json`
- `.env.example`
- README documentation

Exclude:
- `node_modules/`
- `.env`
- Passwords and other private credentials

---

**StockPilot – Inventory & Supply Chain Management System**

Developed as an internship project for TechWave Developers.