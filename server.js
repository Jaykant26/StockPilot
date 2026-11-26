require("dotenv").config();
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");
const db = require("./config/database");
const { requireLogin, allowRoles } = require("./middleware/auth");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || "development_secret_change_me",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));

function asyncRoute(handler) {
  return function(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: "Email and password are required." });

  const [rows] = await db.execute("SELECT id, name, email, password, role FROM users WHERE email = ?", [email]);
  if (!rows.length) return res.status(401).json({ message: "Invalid email or password." });

  const valid = await bcrypt.compare(password, rows[0].password);
  if (!valid) return res.status(401).json({ message: "Invalid email or password." });

  req.session.user = { id: rows[0].id, name: rows[0].name, email: rows[0].email, role: rows[0].role };
  res.json({ message: "Login successful.", user: req.session.user });
}));

app.post("/api/auth/logout", requireLogin, (req, res) => {
  req.session.destroy(() => res.json({ message: "Logged out successfully." }));
});

app.get("/api/auth/me", (req, res) => {
  res.json({ user: req.session.user || null });
});

app.get("/api/dashboard", requireLogin, asyncRoute(async (req, res) => {
  const [[productCount]] = await db.query("SELECT COUNT(*) AS total FROM products");
  const [[supplierCount]] = await db.query("SELECT COUNT(*) AS total FROM suppliers");
  const [[warehouseCount]] = await db.query("SELECT COUNT(*) AS total FROM warehouses");
  const [[stockValue]] = await db.query("SELECT COALESCE(SUM(s.quantity * p.unit_cost), 0) AS total FROM stock s JOIN products p ON p.id = s.product_id");
  const [lowStock] = await db.query(`
    SELECT p.id, p.name, p.sku, p.min_stock, COALESCE(SUM(s.quantity), 0) AS quantity
    FROM products p LEFT JOIN stock s ON s.product_id = p.id
    GROUP BY p.id HAVING quantity <= p.min_stock ORDER BY quantity ASC LIMIT 8
  `);
  const [recentMovements] = await db.query(`
    SELECT sm.*, p.name AS product_name, w.name AS warehouse_name
    FROM stock_movements sm
    JOIN products p ON p.id = sm.product_id
    JOIN warehouses w ON w.id = sm.warehouse_id
    ORDER BY sm.created_at DESC LIMIT 8
  `);
  const [sales] = await db.query(`
    SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, SUM(total) AS total
    FROM sales_orders WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
    GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY month
  `);
  res.json({
    stats: {
      products: productCount.total,
      suppliers: supplierCount.total,
      warehouses: warehouseCount.total,
      inventoryValue: Number(stockValue.total)
    },
    lowStock,
    recentMovements,
    sales
  });
}));

app.get("/api/products", requireLogin, asyncRoute(async (req, res) => {
  const search = `%${req.query.search || ""}%`;
  const [rows] = await db.execute(`
    SELECT p.*, c.name AS category_name,
      COALESCE(SUM(s.quantity), 0) AS quantity
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN stock s ON s.product_id = p.id
    WHERE p.name LIKE ? OR p.sku LIKE ? OR COALESCE(p.barcode, '') LIKE ?
    GROUP BY p.id ORDER BY p.id DESC
  `, [search, search, search]);
  res.json(rows);
}));

app.post("/api/products", requireLogin, allowRoles("Admin", "Manager"), asyncRoute(async (req, res) => {
  const { name, sku, barcode, category_id, unit_cost, selling_price, min_stock } = req.body;
  if (!name || !sku || Number(unit_cost) < 0 || Number(selling_price) < 0) {
    return res.status(400).json({ message: "Name, SKU and valid prices are required." });
  }
  const [result] = await db.execute(
    `INSERT INTO products (name, sku, barcode, category_id, unit_cost, selling_price, min_stock)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [name.trim(), sku.trim(), barcode || null, category_id || null, unit_cost || 0, selling_price || 0, min_stock || 5]
  );
  res.status(201).json({ message: "Product created.", id: result.insertId });
}));

app.put("/api/products/:id", requireLogin, allowRoles("Admin", "Manager"), asyncRoute(async (req, res) => {
  const { name, sku, barcode, category_id, unit_cost, selling_price, min_stock } = req.body;
  const [result] = await db.execute(
    `UPDATE products SET name=?, sku=?, barcode=?, category_id=?, unit_cost=?, selling_price=?, min_stock=?
     WHERE id=?`,
    [name, sku, barcode || null, category_id || null, unit_cost, selling_price, min_stock, req.params.id]
  );
  if (!result.affectedRows) return res.status(404).json({ message: "Product not found." });
  res.json({ message: "Product updated." });
}));

app.delete("/api/products/:id", requireLogin, allowRoles("Admin"), asyncRoute(async (req, res) => {
  const [result] = await db.execute("DELETE FROM products WHERE id=?", [req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: "Product not found." });
  res.json({ message: "Product deleted." });
}));

app.get("/api/categories", requireLogin, asyncRoute(async (req, res) => {
  const [rows] = await db.query("SELECT * FROM categories ORDER BY name");
  res.json(rows);
}));

app.post("/api/categories", requireLogin, allowRoles("Admin", "Manager"), asyncRoute(async (req, res) => {
  const name = (req.body.name || "").trim();
  if (!name) return res.status(400).json({ message: "Category name is required." });
  const [result] = await db.execute("INSERT INTO categories (name) VALUES (?)", [name]);
  res.status(201).json({ message: "Category created.", id: result.insertId });
}));

app.get("/api/suppliers", requireLogin, asyncRoute(async (req, res) => {
  const [rows] = await db.query("SELECT * FROM suppliers ORDER BY id DESC");
  res.json(rows);
}));

app.post("/api/suppliers", requireLogin, allowRoles("Admin", "Manager"), asyncRoute(async (req, res) => {
  const { name, email, phone, address } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ message: "Supplier name is required." });
  const [result] = await db.execute(
    "INSERT INTO suppliers (name,email,phone,address) VALUES (?,?,?,?)",
    [name.trim(), email || null, phone || null, address || null]
  );
  res.status(201).json({ message: "Supplier created.", id: result.insertId });
}));

app.get("/api/warehouses", requireLogin, asyncRoute(async (req, res) => {
  const [rows] = await db.query("SELECT * FROM warehouses ORDER BY id DESC");
  res.json(rows);
}));

app.post("/api/warehouses", requireLogin, allowRoles("Admin", "Manager"), asyncRoute(async (req, res) => {
  const { name, location } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ message: "Warehouse name is required." });
  const [result] = await db.execute("INSERT INTO warehouses (name,location) VALUES (?,?)", [name.trim(), location || null]);
  res.status(201).json({ message: "Warehouse created.", id: result.insertId });
}));

app.post("/api/purchases/receive", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const { supplier_id, warehouse_id, items } = req.body;
  if (!supplier_id || !warehouse_id || !Array.isArray(items) || !items.length) {
    return res.status(400).json({ message: "Supplier, warehouse and at least one item are required." });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    let total = 0;
    for (const item of items) {
      const quantity = Number(item.quantity);
      const unitCost = Number(item.unit_cost);
      if (!item.product_id || !Number.isInteger(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
        throw new Error("Each purchase item needs a product, positive whole quantity and valid cost.");
      }
      total += quantity * unitCost;
    }

    const [order] = await connection.execute(
      "INSERT INTO purchase_orders (supplier_id,warehouse_id,total,created_by) VALUES (?,?,?,?)",
      [supplier_id, warehouse_id, total, req.session.user.id]
    );

    for (const item of items) {
      const quantity = Number(item.quantity);
      const unitCost = Number(item.unit_cost);
      const [[current]] = await connection.execute(
        "SELECT quantity FROM stock WHERE product_id=? AND warehouse_id=? FOR UPDATE",
        [item.product_id, warehouse_id]
      );
      const previous = current ? current.quantity : 0;
      const next = previous + quantity;

      await connection.execute(
        "INSERT INTO purchase_items (purchase_order_id,product_id,quantity,unit_cost) VALUES (?,?,?,?)",
        [order.insertId, item.product_id, quantity, unitCost]
      );
      await connection.execute(
        `INSERT INTO stock (product_id,warehouse_id,quantity) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity)`,
        [item.product_id, warehouse_id, quantity]
      );
      await connection.execute(
        `INSERT INTO stock_movements
         (product_id,warehouse_id,movement_type,quantity_change,previous_quantity,new_quantity,reference_type,reference_id,performed_by)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [item.product_id, warehouse_id, "Purchase", quantity, previous, next, "Purchase", order.insertId, req.session.user.id]
      );
    }
    await connection.commit();
    res.status(201).json({ message: "Purchase received and stock updated.", order_id: order.insertId, total });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.post("/api/sales", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const { warehouse_id, items } = req.body;
  if (!warehouse_id || !Array.isArray(items) || !items.length) {
    return res.status(400).json({ message: "Warehouse and at least one item are required." });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    let total = 0;
    const prepared = [];

    for (const item of items) {
      const quantity = Number(item.quantity);
      if (!item.product_id || !Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Each sales item needs a product and positive whole quantity.");
      }
      const [[product]] = await connection.execute(
        "SELECT selling_price FROM products WHERE id=?",
        [item.product_id]
      );
      if (!product) throw new Error("A selected product does not exist.");

      const [[stockRow]] = await connection.execute(
        "SELECT quantity FROM stock WHERE product_id=? AND warehouse_id=? FOR UPDATE",
        [item.product_id, warehouse_id]
      );
      const available = stockRow ? stockRow.quantity : 0;
      if (available < quantity) throw new Error(`Insufficient stock for product ID ${item.product_id}. Available: ${available}.`);

      const price = Number(product.selling_price);
      total += price * quantity;
      prepared.push({ ...item, quantity, price, previous: available });
    }

    const [order] = await connection.execute(
      "INSERT INTO sales_orders (warehouse_id,total,created_by) VALUES (?,?,?)",
      [warehouse_id, total, req.session.user.id]
    );

    for (const item of prepared) {
      const next = item.previous - item.quantity;
      await connection.execute(
        "INSERT INTO sales_items (sales_order_id,product_id,quantity,unit_price) VALUES (?,?,?,?)",
        [order.insertId, item.product_id, item.quantity, item.price]
      );
      await connection.execute(
        "UPDATE stock SET quantity=? WHERE product_id=? AND warehouse_id=?",
        [next, item.product_id, warehouse_id]
      );
      await connection.execute(
        `INSERT INTO stock_movements
         (product_id,warehouse_id,movement_type,quantity_change,previous_quantity,new_quantity,reference_type,reference_id,performed_by)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [item.product_id, warehouse_id, "Sale", -item.quantity, item.previous, next, "Sale", order.insertId, req.session.user.id]
      );
    }
    await connection.commit();
    res.status(201).json({ message: "Sale completed and stock deducted.", order_id: order.insertId, total });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));


// Get sales orders for the Deliveries page
app.get("/api/sales/orders", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT so.id, so.warehouse_id, so.total, so.created_at,
      w.name AS warehouse_name
    FROM sales_orders so
    JOIN warehouses w ON w.id = so.warehouse_id
    ORDER BY so.id DESC
  `);

  res.json(rows);
}));


app.get("/api/movements", requireLogin, asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT sm.*, p.name AS product_name, w.name AS warehouse_name, u.name AS user_name
    FROM stock_movements sm
    JOIN products p ON p.id=sm.product_id
    JOIN warehouses w ON w.id=sm.warehouse_id
    LEFT JOIN users u ON u.id=sm.performed_by
    ORDER BY sm.id DESC LIMIT 200
  `);
  res.json(rows);
}));

app.get("/api/reports/valuation", requireLogin, allowRoles("Admin", "Manager", "Accountant"), asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT p.id, p.name, p.sku, COALESCE(SUM(s.quantity),0) AS quantity,
      p.unit_cost, COALESCE(SUM(s.quantity * p.unit_cost),0) AS value
    FROM products p LEFT JOIN stock s ON s.product_id=p.id
    GROUP BY p.id ORDER BY p.name
  `);
  res.json(rows);
}));

app.post("/api/expenses", requireLogin, allowRoles("Admin", "Accountant"), asyncRoute(async (req, res) => {
  const { title, amount, notes } = req.body;
  if (!title || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
    return res.status(400).json({ message: "Expense title and a valid non-negative amount are required." });
  }
  const [result] = await db.execute(
    "INSERT INTO expenses (title,amount,notes,created_by) VALUES (?,?,?,?)",
    [title.trim(), amount, notes || null, req.session.user.id]
  );
  res.status(201).json({ message: "Expense recorded.", id: result.insertId });
}));

app.get("/api/expenses", requireLogin, allowRoles("Admin", "Accountant"), asyncRoute(async (req, res) => {
  const [rows] = await db.query("SELECT * FROM expenses ORDER BY id DESC");
  res.json(rows);
}));

 
// ==========================================
// STOCK TRANSFERS
// ==========================================

// Transfer stock from one warehouse to another
app.post("/api/stock/transfers", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const { product_id, from_warehouse_id, to_warehouse_id, quantity, notes } = req.body;
  const qty = Number(quantity);

  if (!product_id || !from_warehouse_id || !to_warehouse_id ||
      !Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ message: "Select a product, both warehouses and a valid quantity." });
  }

  if (Number(from_warehouse_id) === Number(to_warehouse_id)) {
    return res.status(400).json({ message: "Source and destination warehouses must be different." });
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [[source]] = await connection.execute(
      "SELECT quantity FROM stock WHERE product_id=? AND warehouse_id=? FOR UPDATE",
      [product_id, from_warehouse_id]
    );

    const available = source ? Number(source.quantity) : 0;

    if (available < qty) {
      await connection.rollback();
      return res.status(400).json({
        message: `Insufficient stock. Available quantity: ${available}.`
      });
    }

    const previousSource = available;
    const newSource = previousSource - qty;

    await connection.execute(
      "UPDATE stock SET quantity=? WHERE product_id=? AND warehouse_id=?",
      [newSource, product_id, from_warehouse_id]
    );

    const [[destination]] = await connection.execute(
      "SELECT quantity FROM stock WHERE product_id=? AND warehouse_id=? FOR UPDATE",
      [product_id, to_warehouse_id]
    );

    const previousDestination = destination ? Number(destination.quantity) : 0;
    const newDestination = previousDestination + qty;

    await connection.execute(
      `INSERT INTO stock (product_id, warehouse_id, quantity)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
      [product_id, to_warehouse_id, qty]
    );

    const [transfer] = await connection.execute(
      `INSERT INTO stock_transfers
       (product_id, from_warehouse_id, to_warehouse_id, quantity, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [product_id, from_warehouse_id, to_warehouse_id, qty, notes || null, req.session.user.id]
    );

    // The database movement type supports Purchase, Sale and Adjustment.
    // Transfers are recorded as adjustments with clear reference labels.
    await connection.execute(
      `INSERT INTO stock_movements
       (product_id, warehouse_id, movement_type, quantity_change,
        previous_quantity, new_quantity, reference_type, reference_id, performed_by)
       VALUES (?, ?, 'Adjustment', ?, ?, ?, 'Transfer Out', ?, ?)`,
      [product_id, from_warehouse_id, -qty, previousSource, newSource, transfer.insertId, req.session.user.id]
    );

    await connection.execute(
      `INSERT INTO stock_movements
       (product_id, warehouse_id, movement_type, quantity_change,
        previous_quantity, new_quantity, reference_type, reference_id, performed_by)
       VALUES (?, ?, 'Adjustment', ?, ?, ?, 'Transfer In', ?, ?)`,
      [product_id, to_warehouse_id, qty, previousDestination, newDestination, transfer.insertId, req.session.user.id]
    );

    await connection.commit();

    res.status(201).json({
      message: "Stock transferred successfully.",
      transfer_id: transfer.insertId
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get("/api/stock/transfers", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT st.*, p.name AS product_name, p.sku,
      fw.name AS from_warehouse,
      tw.name AS to_warehouse,
      u.name AS created_by_name
    FROM stock_transfers st
    JOIN products p ON p.id = st.product_id
    JOIN warehouses fw ON fw.id = st.from_warehouse_id
    JOIN warehouses tw ON tw.id = st.to_warehouse_id
    LEFT JOIN users u ON u.id = st.created_by
    ORDER BY st.id DESC
    LIMIT 200
  `);

  res.json(rows);
}));


// ==========================================
// STOCK ADJUSTMENTS
// ==========================================

app.post("/api/stock/adjustments", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const { product_id, warehouse_id, quantity_change, reason } = req.body;
  const change = Number(quantity_change);

  if (!product_id || !warehouse_id ||
      !Number.isInteger(change) || change === 0 || !reason || !reason.trim()) {
    return res.status(400).json({
      message: "Product, warehouse, a non-zero whole-number adjustment and reason are required."
    });
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [[current]] = await connection.execute(
      "SELECT quantity FROM stock WHERE product_id=? AND warehouse_id=? FOR UPDATE",
      [product_id, warehouse_id]
    );

    const previous = current ? Number(current.quantity) : 0;
    const next = previous + change;

    if (next < 0) {
      await connection.rollback();
      return res.status(400).json({
        message: `Adjustment cannot make stock negative. Current quantity: ${previous}.`
      });
    }

    await connection.execute(
      `INSERT INTO stock (product_id, warehouse_id, quantity)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)`,
      [product_id, warehouse_id, next]
    );

    await connection.execute(
      `INSERT INTO stock_movements
       (product_id, warehouse_id, movement_type, quantity_change,
        previous_quantity, new_quantity, reference_type, performed_by)
       VALUES (?, ?, 'Adjustment', ?, ?, ?, ?, ?)`,
      [product_id, warehouse_id, change, previous, next,
       reason.trim(), req.session.user.id]
    );

    await connection.commit();

    res.status(201).json({
      message: "Stock adjusted successfully.",
      previous_quantity: previous,
      new_quantity: next
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));


// ==========================================
// CUSTOMER RETURNS
// ==========================================

// Record a customer return and add the returned quantity back into stock.
app.post("/api/returns", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const { product_id, warehouse_id, quantity, reason } = req.body;
  const qty = Number(quantity);

  if (!product_id || !warehouse_id ||
      !Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({
      message: "Product, warehouse and a positive whole quantity are required."
    });
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [[current]] = await connection.execute(
      "SELECT quantity FROM stock WHERE product_id=? AND warehouse_id=? FOR UPDATE",
      [product_id, warehouse_id]
    );

    const previous = current ? Number(current.quantity) : 0;
    const next = previous + qty;

    await connection.execute(
      `INSERT INTO stock (product_id, warehouse_id, quantity)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
      [product_id, warehouse_id, qty]
    );

    const [returnRecord] = await connection.execute(
      `INSERT INTO customer_returns
       (product_id, warehouse_id, quantity, reason, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [product_id, warehouse_id, qty, reason || null, req.session.user.id]
    );

    await connection.execute(
      `INSERT INTO stock_movements
       (product_id, warehouse_id, movement_type, quantity_change,
        previous_quantity, new_quantity, reference_type, reference_id, performed_by)
       VALUES (?, ?, 'Adjustment', ?, ?, ?, 'Customer Return', ?, ?)`,
      [product_id, warehouse_id, qty, previous, next, returnRecord.insertId, req.session.user.id]
    );

    await connection.commit();

    res.status(201).json({
      message: "Customer return recorded and stock updated.",
      return_id: returnRecord.insertId
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get("/api/returns", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT cr.*, p.name AS product_name, p.sku,
      w.name AS warehouse_name, u.name AS created_by_name
    FROM customer_returns cr
    JOIN products p ON p.id = cr.product_id
    JOIN warehouses w ON w.id = cr.warehouse_id
    LEFT JOIN users u ON u.id = cr.created_by
    ORDER BY cr.id DESC
    LIMIT 200
  `);

  res.json(rows);
}));


// ==========================================
// DELIVERIES
// ==========================================

// Create or update delivery information for a sales order.
app.post("/api/deliveries", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const { sales_order_id, status, tracking_number, notes } = req.body;

  const allowedStatuses = ["Pending", "Dispatched", "Delivered", "Failed"];

  if (!sales_order_id || !allowedStatuses.includes(status)) {
    return res.status(400).json({
      message: "A valid sales order and delivery status are required."
    });
  }

  const [[order]] = await db.execute(
    "SELECT id FROM sales_orders WHERE id=?",
    [sales_order_id]
  );

  if (!order) {
    return res.status(404).json({ message: "Sales order not found." });
  }

  await db.execute(
    `INSERT INTO deliveries
     (sales_order_id, status, tracking_number, notes, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       status=VALUES(status),
       tracking_number=VALUES(tracking_number),
       notes=VALUES(notes),
       updated_by=VALUES(updated_by)`,
    [sales_order_id, status, tracking_number || null, notes || null, req.session.user.id]
  );

  res.status(201).json({ message: "Delivery information saved." });
}));

app.get("/api/deliveries", requireLogin, allowRoles("Admin", "Manager", "Warehouse Staff"), asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT d.*, so.total AS order_total, so.created_at AS order_date,
      w.name AS warehouse_name, u.name AS updated_by_name
    FROM deliveries d
    JOIN sales_orders so ON so.id = d.sales_order_id
    JOIN warehouses w ON w.id = so.warehouse_id
    LEFT JOIN users u ON u.id = d.updated_by
    ORDER BY d.id DESC
    LIMIT 200
  `);

  res.json(rows);
}));


// ==========================================
// SUPPLIER PAYMENTS
// ==========================================

app.post("/api/supplier-payments", requireLogin, allowRoles("Admin", "Accountant"), asyncRoute(async (req, res) => {
  const { supplier_id, amount, payment_method, reference_note } = req.body;
  const paymentAmount = Number(amount);

  if (!supplier_id || !Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    return res.status(400).json({
      message: "Select a supplier and enter a payment amount greater than zero."
    });
  }

  const [result] = await db.execute(
    `INSERT INTO supplier_payments
     (supplier_id, amount, payment_method, reference_note, paid_by)
     VALUES (?, ?, ?, ?, ?)`,
    [
      supplier_id,
      paymentAmount,
      payment_method || null,
      reference_note || null,
      req.session.user.id
    ]
  );

  res.status(201).json({
    message: "Supplier payment recorded.",
    payment_id: result.insertId
  });
}));

app.get("/api/supplier-payments", requireLogin, allowRoles("Admin", "Accountant"), asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT sp.*, s.name AS supplier_name, u.name AS paid_by_name
    FROM supplier_payments sp
    JOIN suppliers s ON s.id = sp.supplier_id
    LEFT JOIN users u ON u.id = sp.paid_by
    ORDER BY sp.id DESC
    LIMIT 200
  `);

  res.json(rows);
}));


// ==========================================
// SUPPLIER PERFORMANCE
// ==========================================


app.get("/api/reports/supplier-performance", requireLogin, allowRoles("Admin", "Manager", "Accountant"), asyncRoute(async (req, res) => {
  const [rows] = await db.query(`
    SELECT
      s.id,
      s.name AS supplier_name,
      COALESCE(po_stats.purchase_orders, 0) AS purchase_orders,
      COALESCE(po_stats.total_purchases, 0) AS total_purchases,
      COALESCE(payments.total_paid, 0) AS total_paid
    FROM suppliers s

    LEFT JOIN (
      SELECT
        supplier_id,
        COUNT(*) AS purchase_orders,
        SUM(total) AS total_purchases
      FROM purchase_orders
      GROUP BY supplier_id
    ) po_stats ON po_stats.supplier_id = s.id

    LEFT JOIN (
      SELECT
        supplier_id,
        SUM(amount) AS total_paid
      FROM supplier_payments
      GROUP BY supplier_id
    ) payments ON payments.supplier_id = s.id

    ORDER BY total_purchases DESC
  `);

  res.json(rows);
}));



// USER MANAGEMENT

// Get all users (Admin only)
app.get("/api/users", requireLogin, allowRoles("Admin"), asyncRoute(async (req, res) => {
  const [users] = await db.query(
    "SELECT id, name, email, role, created_at FROM users ORDER BY id DESC"
  );

  res.json(users);
}));

// Add a new user (Admin only)
app.post("/api/users", requireLogin, allowRoles("Admin"), asyncRoute(async (req, res) => {
  const { name, email, password, role } = req.body;

  const allowedRoles = [
    "Admin",
    "Manager",
    "Warehouse Staff",
    "Accountant"
  ];

  if (!name || !email || !password || !role) {
    return res.status(400).json({
      message: "All fields are required."
    });
  }

  if (!allowedRoles.includes(role)) {
    return res.status(400).json({
      message: "Invalid user role."
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      message: "Password must contain at least 8 characters."
    });
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const [result] = await db.execute(
    `INSERT INTO users (name, email, password, role)
     VALUES (?, ?, ?, ?)`,
    [name.trim(), email.trim().toLowerCase(), hashedPassword, role]
  );

  res.status(201).json({
    message: "User created successfully.",
    id: result.insertId
  });
}));


app.use("/api", (req, res) => res.status(404).json({ message: "API route not found." }));

app.use((err, req, res, next) => {
  console.error(err);
  if (err.statusCode) {
    return res.status(err.statusCode).json({ message: err.message });
  }
  if (err.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ message: "A record with this unique value already exists." });
  }
  if (err.code === "ER_NO_REFERENCED_ROW_2") {
    return res.status(400).json({ message: "The selected related record does not exist." });
  }
  res.status(500).json({
    message: err.message || "Internal server error."
  });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Inventory system running at http://localhost:${port}`));
