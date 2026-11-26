-- ====================================================================
-- ieWorkFlow Production PostgreSQL Schema
-- Suitable for Render PostgreSQL (ieworkflow-db) or Supabase
-- ====================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'Staff',
    avatar_url TEXT,
    pin VARCHAR(64),
    permissions JSONB DEFAULT '{}'::jsonb,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Customers Table
CREATE TABLE IF NOT EXISTS customers (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50),
    address TEXT,
    contact_person VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);

-- 3. Inventory Categories Table
CREATE TABLE IF NOT EXISTS inventory_categories (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Inventory Items Table
CREATE TABLE IF NOT EXISTS inventory (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name VARCHAR(255) NOT NULL,
    serial_number VARCHAR(100),
    part_number VARCHAR(100),
    category VARCHAR(100),
    quantity NUMERIC(12, 2) DEFAULT 0,
    unit_price NUMERIC(15, 2) DEFAULT 0,
    min_stock NUMERIC(12, 2) DEFAULT 0,
    location VARCHAR(255),
    status VARCHAR(50) DEFAULT 'Available',
    attributes JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inventory_name ON inventory(name);
CREATE INDEX IF NOT EXISTS idx_inventory_serial ON inventory(serial_number);

-- 5. Job Orders Table
CREATE TABLE IF NOT EXISTS job_orders (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    job_order_number VARCHAR(100) NOT NULL UNIQUE,
    customer_id VARCHAR(128) REFERENCES customers(id) ON DELETE SET NULL,
    customer_name VARCHAR(255) NOT NULL,
    contact_person VARCHAR(255),
    po_number VARCHAR(100),
    date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deadline TIMESTAMPTZ,
    status VARCHAR(50) NOT NULL DEFAULT 'Not Started',
    payment_status VARCHAR(50) NOT NULL DEFAULT 'Unpaid',
    type VARCHAR(50) NOT NULL DEFAULT 'Order',
    rental_days INT DEFAULT 0,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    rental_charges JSONB DEFAULT '[]'::jsonb,
    final_cost NUMERIC(15, 2) DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'NGN',
    exchange_rate NUMERIC(15, 4) DEFAULT 1,
    discount NUMERIC(15, 2) DEFAULT 0,
    discount_percentage NUMERIC(5, 2) DEFAULT 0,
    vat_percentage NUMERIC(5, 2) DEFAULT 0,
    generated_history JSONB DEFAULT '[]'::jsonb,
    movements JSONB DEFAULT '[]'::jsonb,
    complaints JSONB DEFAULT '[]'::jsonb,
    is_merged BOOLEAN DEFAULT false,
    merged_into VARCHAR(128),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_job_orders_status ON job_orders(status);
CREATE INDEX IF NOT EXISTS idx_job_orders_payment_status ON job_orders(payment_status);
CREATE INDEX IF NOT EXISTS idx_job_orders_number ON job_orders(job_order_number);
CREATE INDEX IF NOT EXISTS idx_job_orders_customer ON job_orders(customer_name);

-- 6. Requests (Material & Service Requisitions) Table
CREATE TABLE IF NOT EXISTS requests (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    request_number VARCHAR(100) NOT NULL UNIQUE,
    job_order_id VARCHAR(128),
    requested_by VARCHAR(255),
    date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(50) DEFAULT 'Pending',
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    used_cost NUMERIC(15, 2) DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_requests_job_order ON requests(job_order_id);

-- 7. Tasks Table
CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    assigned_to_id VARCHAR(128),
    assigned_to_name VARCHAR(255),
    job_order_id VARCHAR(128),
    due_date TIMESTAMPTZ,
    status VARCHAR(50) DEFAULT 'Pending',
    priority VARCHAR(50) DEFAULT 'Normal',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Complaints Table
CREATE TABLE IF NOT EXISTS complaints (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    job_order_id VARCHAR(128),
    subject VARCHAR(255) NOT NULL,
    complaint TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'Open',
    date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolution TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Payments Table
CREATE TABLE IF NOT EXISTS payments (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    job_order_id VARCHAR(128) NOT NULL,
    amount NUMERIC(15, 2) NOT NULL,
    date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payment_method VARCHAR(50) DEFAULT 'Bank Transfer',
    bank_account_id VARCHAR(128),
    reference VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_job_order ON payments(job_order_id);

-- 10. Bank Accounts Table
CREATE TABLE IF NOT EXISTS bank_accounts (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    bank_name VARCHAR(255) NOT NULL,
    account_number VARCHAR(100) NOT NULL,
    account_name VARCHAR(255) NOT NULL,
    currency VARCHAR(10) DEFAULT 'NGN',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. Taxes Table
CREATE TABLE IF NOT EXISTS taxes (
    id VARCHAR(128) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name VARCHAR(100) NOT NULL,
    percentage NUMERIC(5, 2) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. Business Profile Table (Singleton)
CREATE TABLE IF NOT EXISTS business_profile (
    id VARCHAR(128) PRIMARY KEY DEFAULT 'primary_profile',
    name VARCHAR(255) NOT NULL DEFAULT 'Icon Oasis Services Limited',
    email VARCHAR(255),
    phone VARCHAR(100),
    address TEXT,
    logo_url TEXT,
    registration_number VARCHAR(100),
    tax_id VARCHAR(100),
    terms_and_conditions TEXT,
    settings JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. System Key-Value Storage
CREATE TABLE IF NOT EXISTS system_config (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
