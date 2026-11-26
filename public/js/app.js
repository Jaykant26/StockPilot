const pageContent = document.getElementById("pageContent");
const loginView = document.getElementById("loginView");
const appView = document.getElementById("appView");
const toast = document.getElementById("toast");
let currentUser = null;
let salesChart = null;

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.className = "toast-message" + (isError ? " error" : "");
  toast.style.display = "block";
  setTimeout(() => { toast.style.display = "none"; }, 4000);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[char]));
}

function money(value) {
  return "Rs. " + Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 });
}

document.getElementById("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const message = document.getElementById("loginMessage");
  message.textContent = "Signing in...";
  try {
    const result = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("email").value,
        password: document.getElementById("password").value
      })
    });
    currentUser = result.user;
    openApplication();
  } catch (error) {
    message.textContent = error.message;
    message.style.color = "#c34e48";
  }
});

async function checkLogin() {
  try {
    const result = await api("/api/auth/me");
    if (result.user) {
      currentUser = result.user;
      openApplication();
    }
  } catch (error) {
    console.error(error);
  }
}

function openApplication() {
  loginView.classList.add("d-none");
  appView.classList.remove("d-none");

  document.getElementById("sideUser").textContent = currentUser.name;
  document.getElementById("sideRole").textContent = currentUser.role;
  document.getElementById("topAvatar").textContent = currentUser.name.charAt(0).toUpperCase();

  // Only Admin can see User Management
  document.getElementById("usersNav").hidden = currentUser.role !== "Admin";

  // Role-based visibility for the new features
    const role = currentUser.role;

      const setNavVisibility = (id, allowedRoles) => {
      const element = document.getElementById(id);
      if (element) {
        element.hidden = !allowedRoles.includes(role);
      }
    };

    setNavVisibility("transfersNav", ["Admin", "Manager", "Warehouse Staff"]);
    setNavVisibility("adjustmentsNav", ["Admin", "Manager", "Warehouse Staff"]);
    setNavVisibility("returnsNav", ["Admin", "Manager", "Warehouse Staff"]);
    setNavVisibility("deliveriesNav", ["Admin", "Manager", "Warehouse Staff"]);
    setNavVisibility("supplierPaymentsNav", ["Admin", "Accountant"]);
    setNavVisibility("supplierPerformanceNav", ["Admin", "Manager", "Accountant"]);
    setNavVisibility("reportsNav", ["Admin", "Manager", "Accountant"]);

    loadPage("dashboard");
  }

document.getElementById("logoutBtn").addEventListener("click", async () => {
  try {
    await api("/api/auth/logout", { method: "POST" });
    location.reload();
  } catch (error) {
    showToast(error.message, true);
  }
});

document.getElementById("menuToggle").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-link").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    document.getElementById("sidebar").classList.remove("open");
    loadPage(button.dataset.page);
  });
});

async function loadPage(page) {
    const titles = {
    dashboard: "Dashboard",
    products: "Products",
    categories: "Categories",
    suppliers: "Suppliers",
    warehouses: "Warehouses",
    users: "User Management",
    purchases: "Receive Purchase",
    sales: "Record Sale",
    transfers: "Stock Transfers",
    adjustments: "Stock Adjustments",
    returns: "Customer Returns",
    deliveries: "Deliveries",
    supplierPayments: "Supplier Payments",
    supplierPerformance: "Supplier Performance",
    movements: "Stock Movements",
    reports: "Inventory Reports"
  };

  document.getElementById("pageTitle").textContent = titles[page] || "Dashboard";
  try {
    if (page === "dashboard") await renderDashboard();
    if (page === "products") await renderProducts();
    if (page === "categories") await renderCategories();
    if (page === "suppliers") await renderSuppliers();
    if (page === "warehouses") await renderWarehouses();
    if (page === "purchases") await renderPurchase();
    if (page === "sales") await renderSales();
    if (page === "movements") await renderMovements();
    if (page === "reports") await renderReports();
    if (page === "users") await renderUsers();
    if (page === "transfers") await renderTransfers();
    if (page === "adjustments") await renderAdjustments();
    if (page === "returns") await renderReturns();
    if (page === "deliveries") await renderDeliveries();
    if (page === "supplierPayments") await renderSupplierPayments();
    if (page === "supplierPerformance") await renderSupplierPerformance();
  } catch (error) {
    pageContent.innerHTML = `<div class="panel empty-state"><i class="fa-solid fa-triangle-exclamation"></i>${escapeHTML(error.message)}</div>`;
  }
}

function intro(title, description, button = "") {
  return `<div class="page-intro"><div><h3>${title}</h3><p>${description}</p></div>${button}</div>`;
}

async function renderDashboard() {
  const data = await api("/api/dashboard");
  pageContent.innerHTML = `
    ${intro("Business overview", "A quick look at your inventory operations and stock health.")}
    <div class="row g-3 mb-4">
      ${statCard("Total products", data.stats.products, "fa-box", "Registered items")}
      ${statCard("Suppliers", data.stats.suppliers, "fa-truck-field", "Supplier records")}
      ${statCard("Warehouses", data.stats.warehouses, "fa-warehouse", "Storage locations")}
      ${statCard("Inventory value", money(data.stats.inventoryValue), "fa-coins", "Based on unit cost")}
    </div>
    <div class="row g-3">
      <div class="col-lg-7">
        <div class="panel">
          <div class="panel-heading"><h4>Recent stock movements</h4><span>Latest activity</span></div>
          ${movementTable(data.recentMovements)}
        </div>
      </div>
      <div class="col-lg-5">
        <div class="panel">
          <div class="panel-heading"><h4>Low stock alerts</h4><span>At or below minimum</span></div>
          ${lowStockTable(data.lowStock)}
        </div>
      </div>
      <div class="col-12">
        <div class="panel"><div class="panel-heading"><h4>Sales activity</h4><span>Recent months</span></div><div style="height:230px"><canvas id="salesChart"></canvas></div></div>
      </div>
    </div>`;
  const canvas = document.getElementById("salesChart");
  if (canvas && window.Chart) {
    if (salesChart) salesChart.destroy();
    salesChart = new Chart(canvas, {
      type: "bar",
      data: {
        labels: data.sales.map(item => item.month),
        datasets: [{ label: "Sales (Rs.)", data: data.sales.map(item => Number(item.total)), backgroundColor: "#7188f5", borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });
  }
}

function statCard(label, value, icon, note) {
  return `<div class="col-6 col-xl-3"><div class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon"><i class="fa-solid ${icon}"></i></span></div><div class="stat-value">${value}</div><div class="stat-foot">${note}</div></div></div>`;
}

function movementTable(rows) {
  if (!rows.length) return `<div class="empty-state"><i class="fa-solid fa-arrows-rotate"></i>No stock movements yet.</div>`;
  return `<div class="table-responsive"><table class="table"><thead><tr><th>Product</th><th>Type</th><th>Change</th><th>New stock</th></tr></thead><tbody>${rows.map(row => `<tr><td class="product-name">${escapeHTML(row.product_name)}<span class="subtext">${escapeHTML(row.warehouse_name)}</span></td><td>${escapeHTML(row.movement_type)}</td><td>${Number(row.quantity_change) > 0 ? "+" : ""}${row.quantity_change}</td><td>${row.new_quantity}</td></tr>`).join("")}</tbody></table></div>`;
}

function lowStockTable(rows) {
  if (!rows.length) return `<div class="empty-state"><i class="fa-solid fa-circle-check"></i>No low-stock alerts.</div>`;
  return `<div class="table-responsive"><table class="table"><thead><tr><th>Product</th><th>Available</th></tr></thead><tbody>${rows.map(row => `<tr><td class="product-name">${escapeHTML(row.name)}<span class="subtext">${escapeHTML(row.sku)}</span></td><td><span class="badge-soft badge-low">${row.quantity} / min ${row.min_stock}</span></td></tr>`).join("")}</tbody></table></div>`;
}


async function renderProducts() {
  const [products, categories] = await Promise.all([
    api("/api/products"),
    api("/api/categories")
  ]);

  const canManage = ["Admin", "Manager"].includes(currentUser.role);
  const canDelete = currentUser.role === "Admin";

  pageContent.innerHTML = `
    ${intro("Product catalogue", "Manage your items, pricing, SKU codes and stock thresholds.",
      canManage ? `<button class="btn btn-primary" id="addProductBtn"><i class="fa-solid fa-plus me-2"></i>Add product</button>` : "")}

    <div class="panel">
      <div class="d-flex justify-content-between align-items-center mb-3 gap-2">
        <h4 class="mb-0 fs-6">All products</h4>
        <input id="productSearch" class="form-control" style="max-width:260px" placeholder="Search products...">
      </div>

      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Cost</th>
              <th>Selling price</th>
              <th>Stock</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="productRows">
            ${products.map(p => productRow(p, canManage, canDelete)).join("") || emptyRow(7, "No products added yet.")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="modal fade" id="productModal" tabindex="-1">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="productForm">
            <div class="modal-header">
              <h5 class="modal-title" id="productModalTitle">Add new product</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>

            <div class="modal-body">
              <label class="form-label">Product name *</label>
              <input class="form-control mb-3" name="name" required>

              <div class="row">
                <div class="col-6">
                  <label class="form-label">SKU *</label>
                  <input class="form-control mb-3" name="sku" required>
                </div>
                <div class="col-6">
                  <label class="form-label">Barcode</label>
                  <input class="form-control mb-3" name="barcode">
                </div>
              </div>

              <label class="form-label">Category</label>
              <select class="form-select mb-3" name="category_id">
                <option value="">No category</option>
                ${categories.map(c => `<option value="${c.id}">${escapeHTML(c.name)}</option>`).join("")}
              </select>

              <div class="row">
                <div class="col-6">
                  <label class="form-label">Unit cost</label>
                  <input class="form-control mb-3" type="number" min="0" step="0.01" name="unit_cost" value="0">
                </div>
                <div class="col-6">
                  <label class="form-label">Selling price</label>
                  <input class="form-control mb-3" type="number" min="0" step="0.01" name="selling_price" value="0">
                </div>
              </div>

              <label class="form-label">Minimum stock alert</label>
              <input class="form-control" type="number" min="0" name="min_stock" value="5">
            </div>

            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
              <button class="btn btn-primary" id="productSubmitButton">Save product</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;

  const modalElement = document.getElementById("productModal");
  const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
  const form = document.getElementById("productForm");
  const rows = document.getElementById("productRows");

  // Open an empty form when adding a product
  document.getElementById("addProductBtn")?.addEventListener("click", () => {
    form.reset();
    delete form.dataset.productId;

    document.getElementById("productModalTitle").textContent = "Add new product";
    document.getElementById("productSubmitButton").textContent = "Save product";

    modal.show();
  });

  // Search products
  document.getElementById("productSearch").addEventListener("input", event => {
    const value = event.target.value.toLowerCase();

    const filtered = products.filter(p =>
      `${p.name} ${p.sku}`.toLowerCase().includes(value)
    );

    rows.innerHTML = filtered.map(p => productRow(p, canManage, canDelete)).join("")
      || emptyRow(7, "No matching products.");
  });

  // Handle Edit and Delete button clicks
  rows.addEventListener("click", async event => {
    const editButton = event.target.closest(".edit-product");
    const deleteButton = event.target.closest(".delete-product");

    if (editButton) {
      const id = Number(editButton.dataset.id);
      const product = products.find(p => Number(p.id) === id);

      if (!product) return;

      form.reset();
      form.dataset.productId = product.id;

      form.elements.name.value = product.name;
      form.elements.sku.value = product.sku;
      form.elements.barcode.value = product.barcode || "";
      form.elements.category_id.value = product.category_id || "";
      form.elements.unit_cost.value = product.unit_cost;
      form.elements.selling_price.value = product.selling_price;
      form.elements.min_stock.value = product.min_stock;

      document.getElementById("productModalTitle").textContent = "Edit product";
      document.getElementById("productSubmitButton").textContent = "Save changes";

      modal.show();
    }

    if (deleteButton) {
      const id = Number(deleteButton.dataset.id);

      if (!confirm("Are you sure you want to delete this product?")) return;

      try {
        await api(`/api/products/${id}`, { method: "DELETE" });
        showToast("Product deleted successfully.");
        await renderProducts();
      } catch (error) {
        showToast(error.message, true);
      }
    }
  });

  // Save new or edited product
  form.addEventListener("submit", async event => {
    event.preventDefault();

    const formData = Object.fromEntries(new FormData(form));
    const productId = form.dataset.productId;

    try {
      if (productId) {
        await api(`/api/products/${productId}`, {
          method: "PUT",
          body: JSON.stringify(formData)
        });

        showToast("Product updated successfully.");
      } else {
        await api("/api/products", {
          method: "POST",
          body: JSON.stringify(formData)
        });

        showToast("Product added successfully.");
      }

      modal.hide();
      await renderProducts();

    } catch (error) {
      showToast(error.message, true);
    }
  });
}



function productRow(p, canManage, canDelete) {
  const low = Number(p.quantity) <= Number(p.min_stock);

  let actions = "";

  if (canManage) {
    actions += `
      <button class="btn btn-sm btn-outline-primary edit-product" data-id="${p.id}" title="Edit product">
        <i class="fa-solid fa-pen"></i>
      </button>
    `;
  }

  if (canDelete) {
    actions += `
      <button class="btn btn-sm btn-outline-danger delete-product" data-id="${p.id}" title="Delete product">
        <i class="fa-solid fa-trash"></i>
      </button>
    `;
  }

  return `
    <tr>
      <td class="product-name">
        ${escapeHTML(p.name)}
        <span class="subtext">${escapeHTML(p.sku)}</span>
      </td>
      <td>${escapeHTML(p.category_name || "Uncategorized")}</td>
      <td>${money(p.unit_cost)}</td>
      <td>${money(p.selling_price)}</td>
      <td>${p.quantity}</td>
      <td>
        <span class="badge-soft ${low ? "badge-low" : "badge-good"}">
          ${low ? "Low stock" : "In stock"}
        </span>
      </td>
      <td>
        <div class="d-flex gap-2">${actions || "-"}</div>
      </td>
    </tr>
  `;
}


async function renderCategories() {
  const rows = await api("/api/categories");
  pageContent.innerHTML = `${intro("Product categories", "Organize products into useful groups.")}<div class="panel"><form id="categoryForm" class="row g-2 mb-4"><div class="col-md-8"><input class="form-control" name="name" placeholder="Category name" required></div><div class="col-md-4"><button class="btn btn-primary w-100">Add category</button></div></form><div class="table-responsive"><table class="table"><thead><tr><th>ID</th><th>Category name</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.id}</td><td class="product-name">${escapeHTML(r.name)}</td></tr>`).join("") || emptyRow(2, "No categories yet.")}</tbody></table></div></div>`;
  document.getElementById("categoryForm").addEventListener("submit", async e => {
    e.preventDefault();
    try { await api("/api/categories", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); showToast("Category added."); renderCategories(); }
    catch (error) { showToast(error.message, true); }
  });
}

async function renderSuppliers() {
  const rows = await api("/api/suppliers");
  pageContent.innerHTML = `${intro("Supplier directory", "Keep supplier contact information in one place.")}<div class="panel"><form id="supplierForm" class="row g-2 mb-4"><div class="col-md-3"><input class="form-control" name="name" placeholder="Supplier name *" required></div><div class="col-md-3"><input class="form-control" name="email" placeholder="Email"></div><div class="col-md-2"><input class="form-control" name="phone" placeholder="Phone"></div><div class="col-md-2"><input class="form-control" name="address" placeholder="Address"></div><div class="col-md-2"><button class="btn btn-primary w-100">Add supplier</button></div></form><div class="table-responsive"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Address</th></tr></thead><tbody>${rows.map(r => `<tr><td class="product-name">${escapeHTML(r.name)}</td><td>${escapeHTML(r.email || "-")}</td><td>${escapeHTML(r.phone || "-")}</td><td>${escapeHTML(r.address || "-")}</td></tr>`).join("") || emptyRow(4, "No suppliers added yet.")}</tbody></table></div></div>`;
  document.getElementById("supplierForm").addEventListener("submit", async e => {
    e.preventDefault();
    try { await api("/api/suppliers", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); showToast("Supplier added."); renderSuppliers(); }
    catch (error) { showToast(error.message, true); }
  });
}

async function renderWarehouses() {
  const rows = await api("/api/warehouses");
  pageContent.innerHTML = `${intro("Warehouse locations", "Manage the places where inventory is stored.")}<div class="panel"><form id="warehouseForm" class="row g-2 mb-4"><div class="col-md-5"><input class="form-control" name="name" placeholder="Warehouse name *" required></div><div class="col-md-5"><input class="form-control" name="location" placeholder="Location"></div><div class="col-md-2"><button class="btn btn-primary w-100">Add warehouse</button></div></form><div class="table-responsive"><table class="table"><thead><tr><th>ID</th><th>Warehouse</th><th>Location</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.id}</td><td class="product-name">${escapeHTML(r.name)}</td><td>${escapeHTML(r.location || "-")}</td></tr>`).join("") || emptyRow(3, "No warehouses yet.")}</tbody></table></div></div>`;
  document.getElementById("warehouseForm").addEventListener("submit", async e => {
    e.preventDefault();
    try { await api("/api/warehouses", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); showToast("Warehouse added."); renderWarehouses(); }
    catch (error) { showToast(error.message, true); }
  });
}

async function operationOptions() {
  const [products, suppliers, warehouses] = await Promise.all([api("/api/products"), api("/api/suppliers"), api("/api/warehouses")]);
  return { products, suppliers, warehouses };
}

async function renderPurchase() {
  const { products, suppliers, warehouses } = await operationOptions();
  pageContent.innerHTML = `${intro("Receive a purchase", "Record incoming goods and automatically increase warehouse stock.")}<div class="panel"><form id="purchaseForm"><div class="row g-3 mb-3"><div class="col-md-6"><label class="form-label">Supplier</label><select class="form-select" name="supplier_id" required>${suppliers.map(s => `<option value="${s.id}">${escapeHTML(s.name)}</option>`).join("")}</select></div><div class="col-md-6"><label class="form-label">Receive into warehouse</label><select class="form-select" name="warehouse_id" required>${warehouses.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join("")}</select></div></div><div class="row g-2 align-items-end"><div class="col-md-5"><label class="form-label">Product</label><select class="form-select" id="purchaseProduct">${products.map(p => `<option value="${p.id}">${escapeHTML(p.name)} (${escapeHTML(p.sku)})</option>`).join("")}</select></div><div class="col-md-2"><label class="form-label">Quantity</label><input class="form-control" id="purchaseQty" type="number" min="1" value="1"></div><div class="col-md-3"><label class="form-label">Unit cost (Rs.)</label><input class="form-control" id="purchaseCost" type="number" min="0" step="0.01" value="0"></div><div class="col-md-2"><button type="button" class="btn btn-outline-primary w-100" id="addPurchaseItem">Add item</button></div></div><div class="table-responsive mt-4"><table class="table"><thead><tr><th>Product</th><th>Quantity</th><th>Unit cost</th><th>Line total</th><th></th></tr></thead><tbody id="purchaseItems"><tr><td colspan="5" class="text-muted">Add at least one item.</td></tr></tbody></table></div><button class="btn btn-primary mt-3">Receive purchase & update stock</button></form></div>`;
  const items = [];
  document.getElementById("addPurchaseItem").addEventListener("click", () => {
    const id = Number(document.getElementById("purchaseProduct").value);
    const product = products.find(p => p.id === id);
    const quantity = Number(document.getElementById("purchaseQty").value);
    const unit_cost = Number(document.getElementById("purchaseCost").value);
    if (!product || !Number.isInteger(quantity) || quantity <= 0 || unit_cost < 0) return showToast("Select a product and enter valid quantity/cost.", true);
    items.push({ product_id: id, quantity, unit_cost, name: product.name });
    document.getElementById("purchaseItems").innerHTML = items.map(i => `<tr><td>${escapeHTML(i.name)}</td><td>${i.quantity}</td><td>${money(i.unit_cost)}</td><td>${money(i.quantity * i.unit_cost)}</td><td></td></tr>`).join("");
  });
  document.getElementById("purchaseForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!items.length) return showToast("Add at least one product.", true);
    const form = Object.fromEntries(new FormData(e.target));
    try {
      const result = await api("/api/purchases/receive", { method: "POST", body: JSON.stringify({ ...form, items }) });
      showToast(`Purchase #${result.order_id} received. Stock updated.`);
      renderPurchase();
    } catch (error) { showToast(error.message, true); }
  });
}

async function renderSales() {
  const { products, warehouses } = await operationOptions();
  pageContent.innerHTML = `${intro("Record a sale", "Complete a sale and deduct the sold quantity from stock.")}<div class="panel"><form id="salesForm"><div class="mb-3"><label class="form-label">Warehouse</label><select class="form-select" name="warehouse_id" required>${warehouses.map(w => `<option value="${w.id}">${escapeHTML(w.name)}</option>`).join("")}</select></div><div class="row g-2 align-items-end"><div class="col-md-8"><label class="form-label">Product</label><select class="form-select" id="salesProduct">${products.map(p => `<option value="${p.id}">${escapeHTML(p.name)} — available total: ${p.quantity}</option>`).join("")}</select></div><div class="col-md-2"><label class="form-label">Quantity</label><input class="form-control" id="salesQty" type="number" min="1" value="1"></div><div class="col-md-2"><button type="button" class="btn btn-outline-primary w-100" id="addSalesItem">Add item</button></div></div><div class="table-responsive mt-4"><table class="table"><thead><tr><th>Product</th><th>Quantity</th></tr></thead><tbody id="salesItems"><tr><td colspan="2" class="text-muted">Add at least one item.</td></tr></tbody></table></div><button class="btn btn-primary mt-3">Complete sale & deduct stock</button></form></div>`;
  const items = [];
  document.getElementById("addSalesItem").addEventListener("click", () => {
    const id = Number(document.getElementById("salesProduct").value);
    const product = products.find(p => p.id === id);
    const quantity = Number(document.getElementById("salesQty").value);
    if (!product || !Number.isInteger(quantity) || quantity <= 0) return showToast("Select a product and enter a positive quantity.", true);
    items.push({ product_id: id, quantity, name: product.name });
    document.getElementById("salesItems").innerHTML = items.map(i => `<tr><td>${escapeHTML(i.name)}</td><td>${i.quantity}</td></tr>`).join("");
  });
  document.getElementById("salesForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!items.length) return showToast("Add at least one product.", true);
    const form = Object.fromEntries(new FormData(e.target));
    try {
      const result = await api("/api/sales", { method: "POST", body: JSON.stringify({ ...form, items }) });
      showToast(`Sale #${result.order_id} completed. Total ${money(result.total)}.`);
      renderSales();
    } catch (error) { showToast(error.message, true); }
  });
}

async function renderMovements() {
  const rows = await api("/api/movements");
  pageContent.innerHTML = `${intro("Stock movement history", "An audit trail of stock entering and leaving your warehouses.")}<div class="panel"><div class="table-responsive"><table class="table"><thead><tr><th>Date</th><th>Product</th><th>Warehouse</th><th>Type</th><th>Change</th><th>Previous</th><th>New</th><th>By</th></tr></thead><tbody>${rows.map(r => `<tr><td>${new Date(r.created_at).toLocaleString()}</td><td class="product-name">${escapeHTML(r.product_name)}</td><td>${escapeHTML(r.warehouse_name)}</td><td>${escapeHTML(r.movement_type)}</td><td>${r.quantity_change > 0 ? "+" : ""}${r.quantity_change}</td><td>${r.previous_quantity}</td><td>${r.new_quantity}</td><td>${escapeHTML(r.user_name || "-")}</td></tr>`).join("") || emptyRow(8, "No movements recorded yet.")}</tbody></table></div></div>`;
}

async function renderReports() {
  const rows = await api("/api/reports/valuation");
  const total = rows.reduce((sum, row) => sum + Number(row.value), 0);
  pageContent.innerHTML = `${intro("Inventory valuation", "Estimated inventory value using recorded unit cost.")}<div class="stat-card mb-3"><div class="stat-top">Total inventory valuation</div><div class="stat-value">${money(total)}</div><div class="stat-foot">Quantity on hand × unit cost</div></div><div class="panel"><div class="table-responsive"><table class="table"><thead><tr><th>Product</th><th>SKU</th><th>Quantity</th><th>Unit cost</th><th>Total value</th></tr></thead><tbody>${rows.map(r => `<tr><td class="product-name">${escapeHTML(r.name)}</td><td>${escapeHTML(r.sku)}</td><td>${r.quantity}</td><td>${money(r.unit_cost)}</td><td>${money(r.value)}</td></tr>`).join("") || emptyRow(5, "No inventory records yet.")}</tbody></table></div></div>`;
}


async function renderUsers() {
  const users = await api("/api/users");

  pageContent.innerHTML = `
    ${intro("User management", "Create accounts and assign system roles.")}

    <div class="panel mb-4">
      <h4 class="fs-6 mb-3">Add new user</h4>

      <form id="userForm">
        <div class="row g-3">

          <div class="col-md-6">
            <label class="form-label">Full name</label>
            <input class="form-control" name="name" required>
          </div>

          <div class="col-md-6">
            <label class="form-label">Email address</label>
            <input class="form-control" type="email" name="email" required>
          </div>

          <div class="col-md-6">
            <label class="form-label">Password</label>
            <input class="form-control" type="password"
              name="password" minlength="8" required>
          </div>

          <div class="col-md-6">
            <label class="form-label">User role</label>
            <select class="form-select" name="role" required>
              <option value="Manager">Manager</option>
              <option value="Warehouse Staff">Warehouse Staff</option>
              <option value="Accountant">Accountant</option>
              <option value="Admin">Admin</option>
            </select>
          </div>

          <div class="col-12">
            <button class="btn btn-primary">Create user</button>
          </div>

        </div>
      </form>
    </div>

    <div class="panel">
      <h4 class="fs-6 mb-3">Registered users</h4>

      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Created</th>
            </tr>
          </thead>

          <tbody>
            ${users.map(user => `
              <tr>
                <td class="product-name">${escapeHTML(user.name)}</td>
                <td>${escapeHTML(user.email)}</td>
                <td>${escapeHTML(user.role)}</td>
                <td>${new Date(user.created_at).toLocaleDateString()}</td>
              </tr>
            `).join("") || emptyRow(4, "No users found.")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("userForm").addEventListener("submit", async event => {
    event.preventDefault();

    const formData = Object.fromEntries(new FormData(event.target));

    try {
      await api("/api/users", {
        method: "POST",
        body: JSON.stringify(formData)
      });

      showToast("User created successfully.");
      await renderUsers();

    } catch (error) {
      showToast(error.message, true);
    }
  });
}


function emptyRow(columns, message) {
  return `<tr><td colspan="${columns}" class="text-center text-muted py-4">${message}</td></tr>`;
}


async function renderTransfers() {
  const { products, warehouses } = await operationOptions();

  const productOptions = products.map(p =>
    `<option value="${p.id}">${escapeHTML(p.name)} (${escapeHTML(p.sku)})</option>`
  ).join("");

  const warehouseOptions = warehouses.map(w =>
    `<option value="${w.id}">${escapeHTML(w.name)}</option>`
  ).join("");

  const transfers = await api("/api/stock/transfers");

  pageContent.innerHTML = `
    ${intro("Stock Transfers", "Move products between warehouses and track every transfer.")}

    <div class="panel mb-4">
      <h5 class="mb-3">Create Stock Transfer</h5>

      <form id="transferForm">
        <div class="row g-3">

          <div class="col-md-6">
            <label class="form-label">Product</label>
            <select class="form-select" name="product_id" required>
              <option value="">Select product</option>
              ${productOptions}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Quantity</label>
            <input class="form-control" type="number" name="quantity" min="1" required>
          </div>

          <div class="col-md-6">
            <label class="form-label">From Warehouse</label>
            <select class="form-select" name="from_warehouse_id" required>
              <option value="">Select source warehouse</option>
              ${warehouseOptions}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">To Warehouse</label>
            <select class="form-select" name="to_warehouse_id" required>
              <option value="">Select destination warehouse</option>
              ${warehouseOptions}
            </select>
          </div>

          <div class="col-12">
            <label class="form-label">Notes (Optional)</label>
            <input class="form-control" type="text" name="notes" placeholder="Enter transfer notes">
          </div>

          <div class="col-12">
            <button class="btn btn-primary" type="submit">
              Transfer Stock
            </button>
          </div>

        </div>
      </form>
    </div>

    <div class="panel">
      <h5 class="mb-3">Transfer History</h5>

      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Product</th>
              <th>From</th>
              <th>To</th>
              <th>Quantity</th>
              <th>Notes</th>
              <th>Date</th>
            </tr>
          </thead>

          <tbody>
            ${transfers.length ? transfers.map(t => `
              <tr>
                <td>#${t.id}</td>
                <td>${escapeHTML(t.product_name)} (${escapeHTML(t.sku)})</td>
                <td>${escapeHTML(t.from_warehouse)}</td>
                <td>${escapeHTML(t.to_warehouse)}</td>
                <td>${t.quantity}</td>
                <td>${escapeHTML(t.notes || "-")}</td>
                <td>${t.created_at ? new Date(t.created_at).toLocaleString() : "-"}</td>
              </tr>
            `).join("") : emptyRow(7, "No stock transfers recorded yet.")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("transferForm").addEventListener("submit", async e => {
    e.preventDefault();

    const form = Object.fromEntries(new FormData(e.target));

    if (form.from_warehouse_id === form.to_warehouse_id) {
      return showToast("Source and destination warehouses must be different.", true);
    }

    try {
      const result = await api("/api/stock/transfers", {
        method: "POST",
        body: JSON.stringify(form)
      });

      showToast(result.message);
      await renderTransfers();

    } catch (error) {
      showToast(error.message, true);
    }
  });
}


async function renderAdjustments() {
  const { products, warehouses } = await operationOptions();

  const adjustments = await api("/api/movements");

  const productOptions = products.map(p =>
    `<option value="${p.id}">${escapeHTML(p.name)} (${escapeHTML(p.sku)})</option>`
  ).join("");

  const warehouseOptions = warehouses.map(w =>
    `<option value="${w.id}">${escapeHTML(w.name)}</option>`
  ).join("");

  const adjustmentHistory = adjustments.filter(m =>
    m.movement_type === "Adjustment"
  );

  pageContent.innerHTML = `
    ${intro("Stock Adjustments", "Correct inventory quantities and record the reason for every change.")}

    <div class="panel mb-4">
      <h5 class="mb-3">Create Stock Adjustment</h5>

      <form id="adjustmentForm">
        <div class="row g-3">

          <div class="col-md-6">
            <label class="form-label">Product</label>
            <select class="form-select" name="product_id" required>
              <option value="">Select product</option>
              ${productOptions}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Warehouse</label>
            <select class="form-select" name="warehouse_id" required>
              <option value="">Select warehouse</option>
              ${warehouseOptions}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Quantity Change</label>
            <input class="form-control" type="number" name="quantity_change"
              placeholder="Example: 5 or -3" step="1" required>
            <small class="text-muted">Positive number increases stock; negative number decreases stock.</small>
          </div>

          <div class="col-md-6">
            <label class="form-label">Reason</label>
            <input class="form-control" type="text" name="reason"
              placeholder="Example: Damaged goods or stock correction" required>
          </div>

          <div class="col-12">
            <button class="btn btn-primary" type="submit">
              Save Adjustment
            </button>
          </div>

        </div>
      </form>
    </div>

    <div class="panel">
      <h5 class="mb-3">Adjustment History</h5>

      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Warehouse</th>
              <th>Change</th>
              <th>Previous Stock</th>
              <th>New Stock</th>
              <th>Reason</th>
              <th>Date</th>
            </tr>
          </thead>

          <tbody>
            ${adjustmentHistory.length ? adjustmentHistory.map(m => `
              <tr>
                <td>${escapeHTML(m.product_name)}</td>
                <td>${escapeHTML(m.warehouse_name)}</td>
                <td>${m.quantity_change > 0 ? "+" : ""}${m.quantity_change}</td>
                <td>${m.previous_quantity}</td>
                <td>${m.new_quantity}</td>
                <td>${escapeHTML(m.reference_type || "-")}</td>
                <td>${m.created_at ? new Date(m.created_at).toLocaleString() : "-"}</td>
              </tr>
            `).join("") : emptyRow(7, "No stock adjustments recorded yet.")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("adjustmentForm").addEventListener("submit", async e => {
    e.preventDefault();

    const form = Object.fromEntries(new FormData(e.target));
    form.quantity_change = Number(form.quantity_change);

    try {
      const result = await api("/api/stock/adjustments", {
        method: "POST",
        body: JSON.stringify(form)
      });

      showToast(result.message);
      await renderAdjustments();

    } catch (error) {
      showToast(error.message, true);
    }
  });
}


async function renderReturns() {
  const { products, warehouses } = await operationOptions();

  const returns = await api("/api/returns");

  const productOptions = products.map(p =>
    `<option value="${p.id}">${escapeHTML(p.name)} (${escapeHTML(p.sku)})</option>`
  ).join("");

  const warehouseOptions = warehouses.map(w =>
    `<option value="${w.id}">${escapeHTML(w.name)}</option>`
  ).join("");

  pageContent.innerHTML = `
    ${intro("Customer Returns", "Record returned products and update warehouse stock.")}

    <div class="panel mb-4">
      <h5 class="mb-3">Record Customer Return</h5>

      <form id="returnForm">
        <div class="row g-3">

          <div class="col-md-6">
            <label class="form-label">Product</label>
            <select class="form-select" name="product_id" required>
              <option value="">Select product</option>
              ${productOptions}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Warehouse</label>
            <select class="form-select" name="warehouse_id" required>
              <option value="">Select warehouse</option>
              ${warehouseOptions}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Return Quantity</label>
            <input class="form-control" type="number" name="quantity"
              min="1" step="1" required>
          </div>

          <div class="col-md-6">
            <label class="form-label">Return Reason</label>
            <input class="form-control" type="text" name="reason"
              placeholder="Example: Damaged product or wrong item">
          </div>

          <div class="col-12">
            <button class="btn btn-primary" type="submit">
              Record Return
            </button>
          </div>

        </div>
      </form>
    </div>

    <div class="panel">
      <h5 class="mb-3">Customer Return History</h5>

      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Product</th>
              <th>Warehouse</th>
              <th>Quantity</th>
              <th>Reason</th>
              <th>Recorded By</th>
              <th>Date</th>
            </tr>
          </thead>

          <tbody>
            ${returns.length ? returns.map(r => `
              <tr>
                <td>#${r.id}</td>
                <td>${escapeHTML(r.product_name)} (${escapeHTML(r.sku)})</td>
                <td>${escapeHTML(r.warehouse_name)}</td>
                <td>${r.quantity}</td>
                <td>${escapeHTML(r.reason || "-")}</td>
                <td>${escapeHTML(r.created_by_name || "-")}</td>
                <td>${r.created_at ? new Date(r.created_at).toLocaleString() : "-"}</td>
              </tr>
            `).join("") : emptyRow(7, "No customer returns recorded yet.")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("returnForm").addEventListener("submit", async e => {
    e.preventDefault();

    const form = Object.fromEntries(new FormData(e.target));

    try {
      const result = await api("/api/returns", {
        method: "POST",
        body: JSON.stringify(form)
      });

      showToast(result.message);
      await renderReturns();

    } catch (error) {
      showToast(error.message, true);
    }
  });
}


async function renderDeliveries() {
  const deliveries = await api("/api/deliveries");

  // Load sales orders that do not have delivery records yet.
  // Existing delivery records can be updated from the history table.
  const sales = await api("/api/sales/orders");

  const availableOrders = sales;

  pageContent.innerHTML = `
    ${intro("Deliveries", "Track sales order deliveries and update their status.")}

    <div class="panel mb-4">
      <h5 class="mb-3">Create Delivery Record</h5>

      <form id="deliveryForm">
        <div class="row g-3">

          <div class="col-md-6">
            <label class="form-label">Sales Order</label>
            <select class="form-select" name="sales_order_id" required>
              <option value="">Select sales order</option>
              ${availableOrders.map(o => `
                <option value="${o.id}">
                  Order #${o.id} - ${money(o.total)}
                </option>
              `).join("")}
            </select>
            ${availableOrders.length ? "" : '<small class="text-muted">No sales orders available without a delivery record.</small>'}
          </div>

          <div class="col-md-6">
            <label class="form-label">Delivery Status</label>
            <select class="form-select" name="status" required>
              <option value="Pending">Pending</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Delivered">Delivered</option>
              <option value="Failed">Failed</option>
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Tracking Number</label>
            <input class="form-control" type="text" name="tracking_number"
              placeholder="Enter tracking number">
          </div>

          <div class="col-md-6">
            <label class="form-label">Notes</label>
            <input class="form-control" type="text" name="notes"
              placeholder="Optional delivery notes">
          </div>

          <div class="col-12">
            <button class="btn btn-primary" type="submit">
              Save Delivery
            </button>
          </div>

        </div>
      </form>
    </div>

    <div class="panel">
      <h5 class="mb-3">Delivery History</h5>

      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>Delivery ID</th>
              <th>Sales Order</th>
              <th>Warehouse</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Tracking Number</th>
              <th>Updated By</th>
              <th>Date</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            ${deliveries.length ? deliveries.map(d => `
              <tr>
                <td>#${d.id}</td>
                <td>#${d.sales_order_id}</td>
                <td>${escapeHTML(d.warehouse_name)}</td>
                <td>${money(d.order_total)}</td>
                <td>
                  <span class="badge bg-${d.status === "Delivered" ? "success" : d.status === "Failed" ? "danger" : d.status === "Dispatched" ? "info" : "warning"}">
                    ${escapeHTML(d.status)}
                  </span>
                </td>
                <td>${escapeHTML(d.tracking_number || "-")}</td>
                <td>${escapeHTML(d.updated_by_name || "-")}</td>
                <td>${d.updated_at ? new Date(d.updated_at).toLocaleString() : "-"}</td>
                <td>
                  <button class="btn btn-sm btn-outline-primary editDelivery"
                    data-id="${d.sales_order_id}">
                    Update
                  </button>
                </td>
              </tr>
            `).join("") : emptyRow(9, "No delivery records yet.")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const form = document.getElementById("deliveryForm");

  form.addEventListener("submit", async e => {
    e.preventDefault();

    const data = Object.fromEntries(new FormData(form));

    try {
      const result = await api("/api/deliveries", {
        method: "POST",
        body: JSON.stringify(data)
      });

      showToast(result.message);
      await renderDeliveries();

    } catch (error) {
      showToast(error.message, true);
    }
  });

  document.querySelectorAll(".editDelivery").forEach(button => {
    button.addEventListener("click", () => {
      const delivery = deliveries.find(d =>
        Number(d.sales_order_id) === Number(button.dataset.id)
      );

      if (!delivery) return;

      form.elements.sales_order_id.value = delivery.sales_order_id;
      form.elements.status.value = delivery.status;
      form.elements.tracking_number.value = delivery.tracking_number || "";
      form.elements.notes.value = delivery.notes || "";

      form.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
}


async function renderSupplierPayments() {
  const { suppliers } = await operationOptions();
  const payments = await api("/api/supplier-payments");

  pageContent.innerHTML = `
    ${intro("Supplier Payments", "Record payments made to suppliers and review payment history.")}

    <div class="panel mb-4">
      <h5 class="mb-3">Record Supplier Payment</h5>

      <form id="supplierPaymentForm">
        <div class="row g-3">
          <div class="col-md-6">
            <label class="form-label">Supplier</label>
            <select class="form-select" name="supplier_id" required>
              <option value="">Select supplier</option>
              ${suppliers.map(s => `
                <option value="${s.id}">${escapeHTML(s.name)}</option>
              `).join("")}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Amount (Rs.)</label>
            <input class="form-control" type="number" name="amount"
              min="0.01" step="0.01" required placeholder="Enter amount">
          </div>

          <div class="col-md-6">
            <label class="form-label">Payment Method</label>
            <select class="form-select" name="payment_method" required>
              <option value="">Select method</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cheque">Cheque</option>
              <option value="Online">Online</option>
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Reference / Notes</label>
            <input class="form-control" type="text" name="reference_note"
              placeholder="Optional reference or notes">
          </div>

          <div class="col-12">
            <button class="btn btn-primary" type="submit">Record Payment</button>
          </div>
        </div>
      </form>
    </div>

    <div class="panel">
      <h5 class="mb-3">Payment History</h5>
      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Supplier</th>
              <th>Amount</th>
              <th>Payment Method</th>
              <th>Reference / Notes</th>
              <th>Recorded By</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            ${payments.length ? payments.map(p => `
              <tr>
                <td>#${p.id}</td>
                <td>${escapeHTML(p.supplier_name || "-")}</td>
                <td>${money(p.amount)}</td>
                <td>${escapeHTML(p.payment_method || "-")}</td>
                <td>${escapeHTML(p.reference_note || "-")}</td>
                <td>${escapeHTML(p.paid_by_name || "-")}</td>
                <td>${p.created_at ? new Date(p.created_at).toLocaleString() : "-"}</td>
              </tr>
            `).join("") : emptyRow(7, "No supplier payments recorded yet.")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const form = document.getElementById("supplierPaymentForm");

  form.addEventListener("submit", async e => {
    e.preventDefault();

    const data = Object.fromEntries(new FormData(form));

    try {
      const result = await api("/api/supplier-payments", {
        method: "POST",
        body: JSON.stringify(data)
      });

      showToast(result.message || "Supplier payment recorded successfully.");
      await renderSupplierPayments();
    } catch (error) {
      showToast(error.message, true);
    }
  });
}


async function renderSupplierPerformance() {
  const suppliers = await api("/api/reports/supplier-performance");

  const totalPurchases = suppliers.reduce(
    (sum, s) => sum + Number(s.total_purchases || 0), 0
  );

  const totalPaid = suppliers.reduce(
    (sum, s) => sum + Number(s.total_paid || 0), 0
  );

  const totalBalance = totalPurchases - totalPaid;

  pageContent.innerHTML = `
    ${intro(
    "Supplier Performance",
    "Review supplier purchasing activity, payments, and outstanding balances."
  )}

    <div class="row g-3 mb-4">
      <div class="col-md-4">
        ${statCard("Total Suppliers", suppliers.length, "fa-truck-field", "Registered suppliers")}
      </div>

      <div class="col-md-4">
        ${statCard("Total Purchases", money(totalPurchases), "fa-cart-shopping", "Overall purchase value")}
      </div>

      <div class="col-md-4">
        ${statCard("Outstanding Balance", money(totalBalance), "fa-wallet", "Remaining supplier balance")}
      </div>
    </div>

    <div class="panel">
      <h5 class="mb-3">Supplier Performance Report</h5>

      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr>
              <th>Supplier</th>
              <th>Purchase Orders</th>
              <th>Total Purchases</th>
              <th>Total Paid</th>
              <th>Outstanding Balance</th>
            </tr>
          </thead>

          <tbody>
            ${suppliers.length ? suppliers.map(s => {
              const purchases = Number(s.total_purchases || 0);
              const paid = Number(s.total_paid || 0);
              const balance = purchases - paid;

              return `
                <tr>
                  <td>${escapeHTML(s.supplier_name || "-")}</td>
                  <td>${Number(s.purchase_orders || 0)}</td>
                  <td>${money(purchases)}</td>
                  <td>${money(paid)}</td>
                  <td>
                    <span class="${balance > 0 ? "text-danger" : "text-success"}">
                      ${money(balance)}
                    </span>
                  </td>
                </tr>
              `;
            }).join("") : emptyRow(5, "No supplier performance data available.")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}


checkLogin();
