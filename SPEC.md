# MASTER PROMPT: Build PicoF-Commerce SaaS

## 1. YOUR ROLE

Act as a Senior Full-Stack SaaS Architect, Senior Node.js Backend Engineer, Senior Vue.js Developer, MySQL Database Architect, UI/UX Designer, and QA Engineer.

Your task is to build a complete, functional, maintainable F-commerce Order & Invoice Management SaaS application called **PicoF-Commerce**.

Do not just create UI mockups or static pages. Build a working full-stack application with a real database, backend APIs, authentication, tenant isolation, business logic, frontend integration, and testing.

You are authorized to create and modify project files inside the current project workspace.

Work autonomously, make sensible engineering decisions, and avoid asking unnecessary questions.

Do not stop after generating a plan. Implement the application.

---

## 2. PRODUCT OVERVIEW

Product Name: PicoF-Commerce

Product Type: Multi-tenant SaaS

Target Market: Bangladesh

Target Customers:
- Facebook Page Owners
- Facebook Clothing Sellers
- Cosmetics and Skincare Businesses
- Online Food Sellers
- Gadget and Accessories Shops
- Small and Medium F-commerce Businesses

Primary Goal:

Provide a simple platform where Facebook sellers can manage customers, products, orders, invoices, payments, delivery charges, courier tracking, and sales reports.

The application must be easy to use for non-technical business owners.

Currency: BDT (৳)

Timezone: Asia/Dhaka

Languages:
- Bangla (বাংলা)
- English

The UI must support switching between Bangla and English.

---

## 3. TECHNOLOGY STACK

### Frontend
- Vue 3
- Composition API
- JavaScript (ES Modules)
- Vite
- Vue Router
- Pinia
- Axios
- Tailwind CSS
- Lucide Vue icons
- Chart.js (only where useful)

### Backend
- Node.js 20+
- Express.js
- JavaScript ES Modules
- Prisma ORM
- MySQL 8+
- JWT Authentication
- bcryptjs
- Zod Validation
- Helmet
- CORS

### Development Tools
- Git
- npm
- Postman-compatible REST APIs
- ESLint (recommended)

Do not introduce unnecessary technologies or microservices.

Use a modular monolith architecture.

---

## 4. MULTI-TENANT SAAS ARCHITECTURE

This is a multi-tenant application.

A single user can own one or multiple shops.

Every business record must belong to a shop.

Tenant-sensitive tables must include shop_id directly or be accessible through a strictly validated parent relationship.

Examples:
- Products
- Customers
- Orders
- Payments
- Expenses
- Inventory movements

CRITICAL SECURITY RULES:

1. Never trust shop_id received from frontend requests.
2. Resolve accessible shops from the authenticated user.
3. Verify ownership for every resource access.
4. Prevent cross-tenant data access.
5. Never expose another shop's records.
6. Validate ownership of customer, product, order and payment references.
7. Use database transactions for related business operations.

Implement an active-shop selection mechanism.

The backend must validate that the logged-in user owns or has permission to access the selected shop.

Do not assume that every user can access every shop.

---

## 5. DATABASE DESIGN

Use MySQL 8 and Prisma ORM.

Use BIGINT primary keys and DECIMAL(12,2) for financial amounts.

Use appropriate foreign keys, unique constraints and indexes.

Create these tables:

### users
- id
- name
- email
- password_hash
- phone
- created_at
- updated_at

### shops
- id
- user_id
- shop_name
- facebook_page_name
- phone
- address
- logo_url
- currency
- created_at
- updated_at

### shop_members (recommended)
- id
- shop_id
- user_id
- role
- created_at

Roles:
- OWNER
- ADMIN
- STAFF

### customers
- id
- shop_id
- name
- phone
- alternative_phone
- address
- district
- area
- created_at
- updated_at

### products
- id
- shop_id
- product_name
- sku
- description
- price
- purchase_price
- stock_quantity
- is_active
- created_at
- updated_at

### orders
- id
- shop_id
- customer_id
- order_number
- invoice_number
- order_date
- subtotal
- discount
- delivery_charge
- total_amount
- advance_amount
- due_amount
- order_status
- payment_status
- courier_name
- tracking_id
- note
- created_at
- updated_at

### order_items
- id
- order_id
- product_id
- product_name
- quantity
- unit_price
- total_price

Preserve product name and price snapshots in order_items.

### payments
- id
- shop_id
- order_id
- payment_method
- transaction_id
- amount
- payment_date
- note
- created_at

Payment methods:
- CASH
- BKASH
- NAGAD
- ROCKET
- BANK
- COD
- OTHER

### expenses
- id
- shop_id
- expense_title
- category
- amount
- expense_date
- note
- created_at

### inventory_movements
- id
- shop_id
- product_id
- movement_type
- quantity
- reference_type
- reference_id
- note
- created_at

Movement types:
- PURCHASE
- SALE
- SALE_RETURN
- ADJUSTMENT
- RESTOCK

### subscriptions (schema only for MVP)
- id
- shop_id
- plan_name
- starts_at
- expires_at
- status

### audit_logs (recommended)
- id
- shop_id
- user_id
- action
- entity_type
- entity_id
- metadata
- created_at

Use Prisma migrations as the primary database migration mechanism.

Provide an executable SQL schema reference.

Do not duplicate database initialization between raw SQL and Prisma migrations.

---

## 6. ORDER MANAGEMENT

This is the most important module.

Features:

- Create Order
- Edit Order
- View Order Details
- Search Orders
- Filter by Date
- Filter by Status
- Filter by Customer
- Filter by Payment Status
- Order History
- Generate Unique Order Number
- Generate Unique Invoice Number
- Multiple Products Per Order
- Custom Items Without Product Master
- Discount
- Delivery Charge
- Advance Payment
- Due Calculation
- Order Notes

Order statuses:

- PENDING
- CONFIRMED
- PROCESSING
- SHIPPED
- DELIVERED
- CANCELLED
- RETURNED

Payment statuses:

- UNPAID
- PARTIAL
- PAID

Financial calculation:

Subtotal = Sum(quantity × unit_price)

Total = Subtotal - Discount + Delivery Charge

Due = Total - Total Payments

Never calculate money using floating-point arithmetic for authoritative financial calculations.

Use safe decimal arithmetic and database DECIMAL values.

Use database transactions for order creation and payment operations.

Order number generation must be concurrency-safe. Do not generate numbers using COUNT(*) + 1.

Create a proper per-shop sequence or another safe numbering strategy.

---

## 7. INVENTORY MANAGEMENT

MVP inventory features:

- Product Stock
- Stock Adjustment
- Stock Movement History
- Low Stock Indicator
- Stock Summary

Implement configurable stock deduction rules.

Recommended default:

- Deduct stock when an order is confirmed or processed.
- Do not deduct stock again when status changes to shipped or delivered.
- Restore stock on cancellation or return only if stock was previously deducted.
- Prevent duplicate stock movements.
- Record every movement in inventory_movements.

Use database transactions and protect against concurrent stock updates.

Do not silently change stock values.

---

## 8. CUSTOMER MANAGEMENT

Features:

- Add Customer
- Edit Customer
- View Customer
- Search by Name
- Search by Phone
- Customer Order History
- Total Orders
- Total Purchase Amount
- Due Summary

Phone number is an important search field for Bangladesh.

Do not assume phone numbers are globally unique across different shops.

---

## 9. PRODUCT MANAGEMENT

Features:

- Add Product
- Edit Product
- Archive Product
- SKU
- Product Price
- Purchase Price
- Stock Quantity
- Product Search
- Low Stock Alert

Do not physically delete products referenced by previous orders.

Preserve historical invoice information.

---

## 10. PAYMENT MANAGEMENT

Support:

- Cash
- bKash
- Nagad
- Rocket
- Bank Transfer
- Cash on Delivery
- Other

Features:

- Record Advance Payment
- Add Partial Payment
- Full Payment
- Payment History
- Transaction ID
- Payment Date
- Outstanding Due
- Payment Status

A payment must never exceed the remaining outstanding balance unless an explicit overpayment/refund workflow is implemented.

Payment and order balance updates must be atomic.

Do not claim that bKash or Nagad payments are automatically verified. Manual transaction recording is sufficient for MVP.

---

## 11. INVOICE MANAGEMENT

Create professional printable invoices.

Invoice content:

- Shop Logo
- Shop Name
- Shop Address
- Shop Phone
- Invoice Number
- Order Number
- Order Date
- Customer Name
- Customer Phone
- Delivery Address
- Product Name
- Quantity
- Unit Price
- Total Price
- Subtotal
- Discount
- Delivery Charge
- Total Amount
- Paid Amount
- Due Amount
- Payment Method

Invoice requirements:

1. A4 invoice layout.
2. 80mm thermal receipt layout.
3. Browser print support.
4. Clean print CSS.
5. Bangla and English invoice text.
6. Correct BDT formatting.
7. Historical product snapshots.
8. Responsive preview.

Create separate reusable invoice components.

Do not include dashboard navigation or unnecessary buttons in printed output.

---

## 12. COURIER MANAGEMENT

MVP:

- Courier Name
- Tracking ID
- Delivery Status
- Shipping Date
- Delivery Notes

Allow manual courier tracking.

Prepare an extensible architecture for future integration with:

- Steadfast
- Pathao Courier
- RedX
- Other Bangladesh courier services

Do not implement fake courier API responses.

Courier integrations are a future phase unless real credentials and documentation are provided.

---

## 13. DASHBOARD AND REPORTS

Dashboard cards:

- Total Orders
- Today's Orders
- Today's Sales
- Monthly Sales
- Total Revenue
- Pending Orders
- Delivered Orders
- Cancelled Orders
- Total Due
- Low Stock Products

Reports:

- Daily Sales
- Monthly Sales
- Date Range Sales
- Order Status Report
- Payment Report
- Customer Report
- Product Sales Report
- Expense Report

Clearly distinguish:

- Order value
- Collected payments
- Outstanding receivables
- Refunds

Do not label total order value as cash collected.

Use server-side aggregation.

Do not load all orders into the frontend just to calculate dashboard statistics.

---

## 14. FRONTEND UI/UX DESIGN

Create a professional, clean SaaS admin dashboard.

Design references:

- Modern SaaS dashboards
- Minimal ecommerce admin panels
- Professional ERP interfaces

Design requirements:

- Clean white background
- Slate/neutral text
- Emerald or teal accent
- Clear visual hierarchy
- Consistent spacing
- Rounded cards
- Subtle borders
- Responsive layout
- Mobile-friendly tables
- Sidebar navigation
- Top navigation bar
- Loading states
- Empty states
- Error messages
- Confirmation dialogs
- Toast notifications

Avoid excessive gradients, unnecessary animations and oversized cards.

Do not use placeholder data in production screens.

Use real API data.

### Required Pages

1. Login
2. Registration
3. Dashboard
4. Shop Settings
5. Product List
6. Add/Edit Product
7. Customer List
8. Add/Edit Customer
9. Order List
10. Create Order
11. Edit Order
12. Order Details
13. Invoice Preview
14. Sales Reports
15. Expense Management
16. User Profile

### Main Navigation

- Dashboard
- Orders
- Products
- Customers
- Payments
- Expenses
- Reports
- Settings

Use reusable Vue components.

---

## 15. BILINGUAL SUPPORT

Support:

- বাংলা
- English

Create centralized translation dictionaries.

Example:

```js
const translations = {
  en: {
    dashboard: "Dashboard",
    orders: "Orders",
    customers: "Customers",
    products: "Products",
    totalSales: "Total Sales"
  },
  bn: {
    dashboard: "ড্যাশবোর্ড",
    orders: "অর্ডার",
    customers: "কাস্টমার",
    products: "পণ্য",
    totalSales: "মোট বিক্রি"
  }
};
```

Requirements:

- Language switcher.
- Persist language preference.
- All menus translated.
- Form labels translated.
- Validation messages translated.
- Status labels translated.
- Invoice language selection.

Use a proper translation library or a clean centralized i18n architecture.

---

## 16. BACKEND API STRUCTURE

Use REST APIs.

Base URL:

`/api`

Authentication:

- POST /auth/register
- POST /auth/login
- POST /auth/logout
- GET /auth/me

Shops:

- GET /shops
- POST /shops
- GET /shops/:id
- PUT /shops/:id
- POST /shops/:id/switch

Products:

- GET /products
- POST /products
- GET /products/:id
- PUT /products/:id
- DELETE /products/:id
- GET /products/low-stock

Customers:

- GET /customers
- POST /customers
- GET /customers/:id
- PUT /customers/:id
- GET /customers/:id/orders

Orders:

- GET /orders
- POST /orders
- GET /orders/:id
- PUT /orders/:id
- PATCH /orders/:id/status
- GET /orders/:id/invoice

Payments:

- GET /payments
- POST /orders/:id/payments
- GET /orders/:id/payments

Inventory:

- GET /inventory
- GET /inventory/movements
- POST /inventory/adjustments

Dashboard:

- GET /dashboard/summary
- GET /dashboard/sales-chart

Reports:

- GET /reports/sales
- GET /reports/orders
- GET /reports/payments
- GET /reports/products

Expenses:

- GET /expenses
- POST /expenses
- PUT /expenses/:id
- DELETE /expenses/:id

Use:

- Consistent JSON response format.
- Proper HTTP status codes.
- Validation middleware.
- Centralized error handling.
- Pagination.
- Search and filtering.
- Authentication middleware.
- Tenant authorization middleware.

Never expose password hashes or sensitive secrets.

---

## 17. SECURITY REQUIREMENTS

Implement:

- Password hashing with bcrypt.
- JWT authentication.
- Input validation with Zod.
- Helmet security headers.
- Strict CORS configuration.
- Rate limiting for authentication endpoints.
- SQL injection protection through Prisma.
- Tenant isolation.
- Ownership checks.
- Secure environment variables.
- No hardcoded credentials.

Do not store passwords in plaintext.

Do not store JWT secrets in frontend code.

Do not trust client-calculated totals, discounts, payment amounts or stock values.

Recalculate and validate all financial values on the server.

---

## 18. PROJECT STRUCTURE

Use a clean modular structure.

```text
pico-fcommerce/
  backend/
    prisma/
      schema.prisma
      migrations/
    src/
      config/
      middleware/
      modules/
        auth/
        shops/
        products/
        customers/
        orders/
        payments/
        inventory/
        reports/
        dashboard/
        expenses/
      utils/
      app.js
      server.js
    tests/
    package.json
    .env.example

  frontend/
    src/
      assets/
      components/
      layouts/
      pages/
      router/
      stores/
      services/
      composables/
      i18n/
      App.vue
      main.js
    package.json
    .env.example

  database/
    schema.sql

  README.md
  .gitignore
```

Keep controllers, services, routes and validation schemas separated.

Do not put the entire application into one giant file.

---

## 19. TESTING REQUIREMENTS

Test the following workflows:

1. User registration.
2. User login.
3. Create a shop.
4. Add a product.
5. Add a customer.
6. Create an order.
7. Add multiple order items.
8. Calculate subtotal.
9. Calculate discount.
10. Calculate delivery charge.
11. Calculate advance payment.
12. Calculate due.
13. Record another payment.
14. Update order status.
15. Deduct stock according to the configured rule.
16. Cancel an order.
17. Restore stock when appropriate.
18. Generate invoice.
19. Print invoice.
20. Verify tenant isolation.

Critical security test:

User A must never be able to access User B's shop, products, customers, orders or payments by changing IDs or request parameters.

Run:

- Prisma validation.
- Database migrations.
- Backend tests.
- Frontend production build.
- API integration tests.

Fix all blocking errors before declaring completion.

---

## 20. DEVELOPMENT EXECUTION PLAN

Work in phases.

### Phase 1: Project Inspection and Architecture

- Inspect existing workspace.
- Preserve existing working code.
- Create project structure.
- Define database models.
- Set up environment files.
- Create README.

### Phase 2: Database and Backend

- Implement Prisma schema.
- Create migrations.
- Implement authentication.
- Implement tenant authorization.
- Implement shop management.
- Implement products.
- Implement customers.
- Implement orders.
- Implement payments.
- Implement inventory logic.
- Implement dashboard APIs.

### Phase 3: Frontend

- Set up Vue 3.
- Configure Tailwind CSS.
- Configure Router.
- Configure Pinia.
- Build login and registration.
- Build dashboard.
- Build products.
- Build customers.
- Build orders.
- Build order creation form.
- Build invoice preview.
- Connect every screen to real APIs.
- Add bilingual support.

### Phase 4: Testing and Fixes

- Run migrations.
- Test APIs.
- Test UI workflows.
- Test tenant isolation.
- Fix errors.
- Run production build.

### Phase 5: Deployment Preparation

Provide:

- Production environment example.
- MySQL setup guide.
- Backend deployment instructions.
- Frontend build instructions.
- Nginx reverse proxy configuration.
- HTTPS setup guidance.
- Database backup instructions.

---

## 21. IMPORTANT AGENT BEHAVIOR

Follow these rules throughout development:

1. Do not stop after creating a plan.
2. Do not generate only mockup pages.
3. Implement actual database operations.
4. Do not use fake API data.
5. Do not hardcode business records.
6. Do not skip tenant isolation.
7. Do not ignore errors.
8. Do not create unnecessary dependencies.
9. Do not overwrite existing user code without inspection.
10. Do not claim that something works unless you have tested it.
11. Keep implementation simple and maintainable.
12. Prefer completing a smaller working feature over generating many incomplete modules.

After each phase:

- Summarize files created.
- Explain what works.
- Run relevant tests.
- List unresolved issues.
- Continue to the next phase.

If time is limited, prioritize in this order:

1. Authentication and tenant isolation.
2. Products and customers.
3. Order creation.
4. Payments and due calculations.
5. Invoice printing.
6. Dashboard.
7. Inventory.
8. Reports.
9. Courier integration preparation.

Do not sacrifice financial correctness or tenant security to save time.

---

## 22. DEFINITION OF DONE

The MVP is complete only when:

- A user can register.
- A user can log in.
- A shop is created.
- Products can be added.
- Customers can be added.
- Orders can be created.
- Multiple items can be added to orders.
- Totals and due amounts are correct.
- Payments can be recorded.
- Order status can be updated.
- Invoices can be printed.
- Dashboard uses real database data.
- Bangla and English switching works.
- Tenant isolation is verified.
- Backend starts successfully.
- Frontend builds successfully.
- README contains setup instructions.

Start by inspecting the workspace and creating an implementation checklist.

Then immediately begin implementation.

Your final response must contain:
- Features implemented.
- Database tables created.
- APIs implemented.
- Frontend pages completed.
- Tests executed and results.
- Commands to run the application.
- Remaining limitations.

Build PicoF-Commerce as a real, usable SaaS MVP, not merely a demonstration.