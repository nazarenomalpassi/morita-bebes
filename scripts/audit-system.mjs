import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import ExcelJS from "exceljs";
import { auditManagementLoading } from "./audit-management-loading.mjs";
import { auditPayrollDecimals } from "./audit-payroll-decimals.mjs";
import { auditDirectPurchases } from "./audit-direct-purchases.mjs";
import { auditManagementWorkflows } from "./audit-management-workflows.mjs";

const root = process.cwd();
const workspace = path.join(os.tmpdir(), "morita-system-audit");
const artifacts = path.join(workspace, "results");
const cli = path.join(root, "node_modules/supabase/dist/supabase.js");
const project = "morita-system-audit";
const baseUrl = "http://localhost:3101";
const report = { startedAt: new Date().toISOString(), database: [], pages: [], flows: [], failures: [] };
let server;
let browser;
let flowPage;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 20 * 1024 * 1024, ...options });
  if (result.status !== 0) throw new Error(`${command}: ${result.stderr || result.stdout || result.error}`);
  return result.stdout;
}

function supabase(args) {
  return run(process.execPath, [cli, ...args, "--workdir", workspace], { timeout: 600_000 });
}

async function value(result, label) {
  const { data, error } = await result;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

async function attempt(name, callback, target = report.flows) {
  if (target === report.flows && process.env.AUDIT_FLOW_CASE && !name.includes(process.env.AUDIT_FLOW_CASE)) return;
  try {
    await callback();
    target.push({ name, passed: true });
    console.log(`PASS ${name}`);
  } catch (error) {
    if (target === report.flows && flowPage) {
      await flowPage.screenshot({ path: path.join(artifacts, `flow-${name.replaceAll(/[^a-zA-Z0-9]/g, "_")}.png`), fullPage: true });
      await writeFile(path.join(artifacts, `flow-${name.replaceAll(/[^a-zA-Z0-9]/g, "_")}.txt`), await flowPage.locator("main:visible").innerText());
    }
    target.push({ name, passed: false, error: error.message });
    report.failures.push({ name, error: error.message });
    console.log(`FAIL ${name}: ${error.message.slice(0, 400)}`);
  }
}

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error("Local app server stopped.");
    try { if ((await fetch(`${baseUrl}/login`)).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Local app server did not start.");
}

async function login(page, email, password) {
  await page.goto(`${baseUrl}/login`);
  await page.locator('[name="email"]:visible').fill(email);
  await page.locator('[name="password"]:visible').fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await page.waitForURL("**/app", { timeout: 30_000 });
}

async function inspect(page, route, role, width, height) {
  const name = `${role} ${width} ${route}`;
  await attempt(name, async () => {
    await page.setViewportSize({ width, height });
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded" });
    assert(response.status() < 400, `HTTP ${response.status()}`);
    await page.locator("h1:visible").first().waitFor();
    await page.locator("main:visible").waitFor();
    assert.equal(await page.getByText("No pudimos cargar esta sección", { exact: true }).count(), 0);
    assert.equal(await page.locator("h1:visible").count(), 1, "One visible page heading is required");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) {
      const elements = await page.evaluate(() => Array.from(document.querySelectorAll("main *")).map((element) => ({ tag: element.tagName, class: element.className, right: element.getBoundingClientRect().right, width: element.getBoundingClientRect().width })).filter((element) => element.right > window.innerWidth + 1));
      await writeFile(path.join(artifacts, `${role}-${width}-overflow-${route.replaceAll("/", "_")}.json`), JSON.stringify(elements, null, 2));
    }
    await page.screenshot({ path: path.join(artifacts, `${role}-${width}-${route.replaceAll("/", "_") || "root"}.png`), fullPage: true });
    assert(overflow <= 1, `Horizontal overflow: ${overflow}px`);
    if (route === "/app/productos") {
      const nameWidth = await page.locator('.product-price-table tbody tr').first().locator('td[data-label="Producto"] strong').evaluate((element) => element.getBoundingClientRect().width);
      assert(nameWidth >= 120, `Product name has insufficient space: ${nameWidth}px`);
    }
    if (route === "/app/ventas" && width <= 640) {
      const fields = await page.locator(".sale-fields").boundingBox();
      const checkout = await page.locator(".sale-checkout").boundingBox();
      assert(checkout.y >= fields.y + fields.height, "Checkout must not cover sale fields");
    }
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const violations = axe.violations.filter((issue) => issue.impact === "critical" || issue.impact === "serious");
    await writeFile(path.join(artifacts, `${role}-${width}-${route.replaceAll("/", "_") || "root"}.json`), JSON.stringify(axe.violations, null, 2));
    assert.equal(violations.length, 0, violations.map((issue) => `${issue.id}: ${issue.nodes.map((node) => node.target).join(";")}`).join(" | "));
  }, report.pages);
}

async function auditDatabase() {
  if (process.env.AUDIT_SKIP_DB === "1") return;
  const currentSuites = new Set(["verify_backdated_expenses_after_closure.sql", "verify_card_payment_surcharges.sql", "verify_daily_cash_closures.sql", "verify_ecommerce_storefront.sql", "verify_employee_permissions.sql", "verify_expense_combined_payments.sql", "verify_functional_audit.sql", "verify_invoker_security.sql", "verify_manual_sale_surcharge.sql", "verify_management_report_rankings.sql", "verify_personnel_payroll_cash_workflow.sql", "verify_safe_sale_submission_and_cancellation.sql", "verify_staff_product_update.sql"]);
  currentSuites.add("verify_direct_purchase_entry.sql");
  currentSuites.add("verify_standalone_inventory_entries.sql");
  currentSuites.add("verify_management_workflow_improvements.sql");
  for (const file of (await readdir(path.join(root, "supabase/tests"))).filter((file) => file.startsWith("verify_") && file.endsWith(".sql") && (currentSuites.has(file) || process.env.AUDIT_INCLUDE_LEGACY === "1")).sort()) {
    if (process.env.AUDIT_DB_CASE && !file.includes(process.env.AUDIT_DB_CASE)) continue;
    await attempt(file, async () => {
      const sql = await readFile(path.join(root, "supabase/tests", file), "utf8");
      assert(/^\s*begin;/i.test(sql) && /rollback;/i.test(sql), "SQL tests must roll back all fixture writes");
      // Only the disposable LOCAL test transaction bypasses single-org bootstrap.
      // Freeze only this rollback-only SQL session at noon in Argentina. Cash
      // workflow tests otherwise depend on whether the real clock passed 22:00.
      const clock = `set local time zone 'America/Argentina/Cordoba';
create function private.local_audit_now() returns timestamptz language sql stable set search_path = '' as $clock$ select ((transaction_timestamp() at time zone 'America/Argentina/Cordoba')::date + time '12:00') at time zone 'America/Argentina/Cordoba' $clock$;
do $clock$ declare definition text; item record; begin
  for definition in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prokind='f' and p.proname <> 'local_audit_now' and (pg_get_functiondef(p.oid) like '%now()%' or pg_get_functiondef(p.oid) like '%clock_timestamp()%') loop
    execute replace(replace(definition, 'now()', 'private.local_audit_now()'), 'clock_timestamp()', 'private.local_audit_now()');
  end loop;
  for item in select n.nspname, c.relname, a.attname, pg_get_expr(d.adbin,d.adrelid) expression from pg_attrdef d join pg_attribute a on a.attrelid=d.adrelid and a.attnum=d.adnum join pg_class c on c.oid=d.adrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and a.attgenerated='' and pg_get_expr(d.adbin,d.adrelid) like '%now()%' loop
    execute format('alter table %I.%I alter column %I set default %s',item.nspname,item.relname,item.attname,replace(item.expression,'now()','private.local_audit_now()'));
  end loop;
end $clock$;
set local session_replication_role = replica;
update public.cash_tracking_settings set tracking_started_at = least(tracking_started_at, private.local_audit_now() - interval '1 day');
set local session_replication_role = origin;`;
      const fixtures = sql.replaceAll("now()", "private.local_audit_now()").replaceAll("clock_timestamp()", "private.local_audit_now()").replace(/^\s*begin;/i, `begin;\n${clock}\nalter table public.organizations disable trigger guard_organization_bootstrap;\ncreate policy local_audit_bootstrap on public.organizations for insert to authenticated with check (created_by = auth.uid());`);
      run("docker", ["exec", "-i", `supabase_db_${project}`, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"], { input: fixtures, timeout: 120_000 });
    }, report.database);
  }
}

try {
  await mkdir(path.join(workspace, "supabase"), { recursive: true });
  await mkdir(artifacts, { recursive: true });
  const original = await readFile(path.join(root, "supabase/config.toml"), "utf8");
  const config = original.replace('project_id = "morita-bebes"', `project_id = "${project}"`)
    .replace(/543(\d\d)/g, "554$1");
  await writeFile(path.join(workspace, "supabase/config.toml"), config);
  await cp(path.join(root, "supabase/migrations"), path.join(workspace, "supabase/migrations"), { recursive: true });
  await cp(path.join(root, "supabase/seed.sql"), path.join(workspace, "supabase/seed.sql"));
  console.log("Starting isolated LOCAL Supabase on ports 554xx; production is never written.");
  supabase(["start", "--exclude", "realtime,studio,edge-runtime,logflare,vector,supavisor,postgres-meta,imgproxy"]);
  supabase(["migration", "up", "--local"]);
  const settings = JSON.parse(supabase(["status", "--output", "json"]));
  assert(new URL(settings.API_URL).hostname === "127.0.0.1", "Only local Supabase is allowed");

  {
    const admin = createClient(settings.API_URL, settings.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const password = `Audit-${randomUUID()}-9a!`;
    const users = {};
    for (const role of ["owner", "staff"]) {
      const email = `${role}@audit.local`;
      const existing = (await value(admin.auth.admin.listUsers(), "list local users")).users.find((user) => user.email === email);
      users[role] = existing
        ? (await value(admin.auth.admin.updateUserById(existing.id, { password }), "reset local fixture password")).user
        : (await value(admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: `Audit ${role}` } }), "create local fixture user")).user;
    }
    const owner = createClient(settings.API_URL, settings.ANON_KEY, { auth: { persistSession: false } });
    await value(owner.auth.signInWithPassword({ email: users.owner.email, password }), "owner sign-in");
    let organization = (await value(admin.from("organizations").select("*").eq("slug", "morita-bebes"), "local organization"))[0];
    if (!organization) organization = await value(owner.from("organizations").insert({ name: "Morita Bebes", slug: "morita-bebes", created_by: users.owner.id }).select().single(), "bootstrap local organization");
    await value(owner.rpc("add_organization_member_by_email", { p_organization_id: organization.id, p_email: users.staff.email, p_role: "staff" }), "staff membership");
    const methods = await value(owner.from("payment_methods").select("*").eq("organization_id", organization.id).eq("is_active", true), "methods");
    const suppliers = await value(owner.from("suppliers").select().eq("organization_id", organization.id), "suppliers");
    const supplier = suppliers[0] ?? await value(owner.from("suppliers").insert({ organization_id: organization.id, business_name: "Proveedor Auditoria", phone: "3511234567" }).select().single(), "supplier fixture");
    let products = await value(owner.from("products").select().eq("organization_id", organization.id).in("sku", ["07791234567890", "AUDIT-ZERO"]).order("name"), "products");
    if (!products.length) {
      products = await value(owner.from("products").insert([
        { organization_id: organization.id, name: "Panales Auditoria", sku: "07791234567890", barcode: "07791234567890", cost_price: 5000, retail_price: 10000, wholesale_price: 9000, unit: "unidad", default_supplier_id: supplier.id },
        { organization_id: organization.id, name: "Sin stock Auditoria", sku: "AUDIT-ZERO", barcode: "AUDIT-ZERO", cost_price: 1000, retail_price: 2000, unit: "unidad" },
      ]).select(), "product fixture");
      await value(owner.rpc("adjust_inventory", { p_organization_id: organization.id, p_product_id: products[0].id, p_quantity_delta: 50, p_reason: "Local audit fixture" }), "stock fixture");
    }
    if (Number(products[0].current_stock) < 10) {
      await value(owner.rpc("adjust_inventory", { p_organization_id: organization.id, p_product_id: products[0].id, p_quantity_delta: 50 - Number(products[0].current_stock), p_reason: "Refill isolated LOCAL audit fixture" }), "refill local stock fixture");
    }
    await value(owner.from("products").update({ is_published: true }).eq("id", products[0].id), "local published product fixture");
    const tracking = await value(owner.from("cash_tracking_settings").select().eq("organization_id", organization.id), "cash tracking");
    const fixtureDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Cordoba" }).format(new Date());
    if (!tracking.length) await value(owner.rpc("initialize_cash_tracking", { p_organization_id: organization.id, p_tracking_started_at: `${fixtureDay}T00:00:00-03:00`, p_balances: methods.map((item) => ({ payment_method_id: item.id, amount: ["cash", "transfer"].includes(item.code) ? 1_000_000 : 0 })) }), "initialize fixture cash");
    const employees = await value(owner.from("employees").select().eq("organization_id", organization.id), "employees");
    const employee = employees[0] ?? await value(owner.from("employees").insert({ organization_id: organization.id, first_name: "Audit", last_name: "Staff", user_id: users.staff.id, base_salary: 0, status: "active" }).select().single(), "employee fixture");
    await value(owner.rpc("set_employee_compensation", { p_organization_id: organization.id, p_employee_id: employee.id, p_base_salary: 700000, p_commission_percentage: 1, p_effective_from: "2026-08-01" }), "compensation fixture");
    await value(owner.from("site_settings").upsert({ organization_id: organization.id, whatsapp: "5493511234567" }, { onConflict: "organization_id" }), "local store contact fixture");
    await auditDatabase();
    if (process.env.AUDIT_DB_ONLY !== "1") {
    // Ordinary browser flows exercise an open business day. Dedicated SQL
    // suites above test the 22:00 boundary and immutable closures separately.
    run("docker", ["exec", "-i", `supabase_db_${project}`, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"], { input: `begin; set local session_replication_role = replica; update public.cash_tracking_settings set automatic_closure_enabled_from = (now() at time zone 'America/Argentina/Cordoba')::date + 1 where organization_id='${organization.id}'; commit;` });
    const appEnvironment = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: settings.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: settings.ANON_KEY, SUPABASE_SECRET_KEY: settings.SERVICE_ROLE_KEY };
    const appMode = process.env.AUDIT_PRODUCTION_BUILD === "1" ? "start" : "dev";
    if (appMode === "start" && process.env.AUDIT_REUSE_BUILD !== "1") {
      console.log("Building the production app against isolated LOCAL test services.");
      run(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "build"], { env: appEnvironment, timeout: 600_000 });
      report.productionBuild = { passed: true };
    }
    server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), appMode, "--port", "3101"], {
      cwd: root,
      env: appEnvironment,
      stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
    });
    let serverOutput = "";
    server.stdout.on("data", (data) => { serverOutput += data; });
    server.stderr.on("data", (data) => { serverOutput += data; });
    await waitForServer();
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce" });
    const page = await context.newPage();
    flowPage = page;
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await login(page, users.owner.email, password);
    await auditManagementWorkflows({ page, browser, context, baseUrl, artifacts, attempt, owner, organizationId: organization.id, methods, staffEmail: users.staff.email, password, runLocalSql: (sql) => run("docker", ["exec", "-i", `supabase_db_${project}`, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"], { input: sql }) });
    if (process.env.AUDIT_WORKFLOWS_ONLY !== "1") {
    await page.setViewportSize({ width: 1366, height: 768 });
    await auditDirectPurchases({ browser, context, baseUrl, artifacts, attempt, owner, organizationId: organization.id, supplierId: supplier.id, staffEmail: users.staff.email, password });
    if (process.env.AUDIT_DIRECT_ONLY !== "1") {
    await auditPayrollDecimals({ page, baseUrl, artifacts, attempt, owner, organizationId: organization.id, methods });
    await auditManagementLoading({ page, context, browser, baseUrl, artifacts, attempt });
    const existingSearchFixtures = await value(owner.from("products").select("id").eq("organization_id", organization.id).like("sku", "UI-PREDICT-%"), "predictive fixtures");
    if (!existingSearchFixtures.length) await value(owner.from("products").insert(Array.from({ length: 55 }, (_, index) => ({
      organization_id: organization.id, name: `ZZ Predictivo ${String(index + 1).padStart(2, "0")}`, sku: `UI-PREDICT-${String(index + 1).padStart(2, "0")}`, cost_price: 500, retail_price: 1000, is_published: false,
    }))), "local predictive fixtures");
    await attempt("Management predictive search, keyboard selection and page sizes", async () => {
      const anonymous = await fetch(`${baseUrl}/api/productos/sugerencias?q=Predictivo`);
      assert.equal(anonymous.status, 401);
      await page.goto(`${baseUrl}/app/productos?q=Predictivo`);
      for (const size of [10, 20, 50]) {
        await page.locator('[name="page_size"]').selectOption(String(size));
        await page.getByRole("button", { name: "Filtrar", exact: true }).click();
        await page.waitForURL((url) => url.searchParams.get("page_size") === String(size));
        assert.equal(await page.locator(".product-price-table tbody tr").count(), size);
      }
      await page.getByRole("link", { name: "Página siguiente", exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("page") === "2");
      assert.equal(new URL(page.url()).searchParams.get("page_size"), "50");
      assert.equal(await page.locator(".product-price-table tbody tr").count(), 5);
      await page.goto(`${baseUrl}/app/productos`);
      await page.setViewportSize({ width: 390, height: 844 });
      const search = page.getByRole("combobox", { name: "Buscar producto", exact: true });
      await search.fill("ZZ Pred");
      await page.getByRole("option", { name: /ZZ Predictivo 01/ }).waitFor();
      assert.equal(await page.getByRole("listbox").getByRole("option").count(), 8);
      await page.screenshot({ path: path.join(artifacts, "management-predictive-mobile.png"), fullPage: false });
      await search.press("ArrowDown");
      await search.press("Enter");
      await page.waitForURL((url) => url.searchParams.get("q") === "ZZ Predictivo 01");
      assert.equal(await page.locator(".product-price-table tbody tr").count(), 1);
      const barcode = await page.request.get(`${baseUrl}/api/productos/sugerencias?q=07791234567890`);
      assert.equal((await barcode.json()).products[0].id, products[0].id);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
      const touchContext = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, storageState: await context.storageState() });
      try {
        const touchPage = await touchContext.newPage();
        await touchPage.goto(`${baseUrl}/app/productos`);
        await touchPage.getByRole("combobox", { name: "Buscar producto", exact: true }).fill("Predictivo");
        await touchPage.getByRole("option", { name: /ZZ Predictivo 02/ }).tap();
        await touchPage.waitForURL((url) => url.searchParams.get("q") === "ZZ Predictivo 02");
        assert.equal(await touchPage.locator(".product-price-table tbody tr").count(), 1);
      } finally { await touchContext.close(); }
    });
    await attempt("Management expense statistics reconcile combined payments and filters", async () => {
      const cash = methods.find((method) => method.code === "cash");
      const transfer = methods.find((method) => method.code === "transfer");
      const category = await value(owner.from("expense_categories").insert({ organization_id: organization.id, name: `Report ${Date.now()}`, is_payroll_advance: false }).select().single(), "report expense category");
      const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
      const fixture = { organization_id: organization.id, category_id: category.id, expense_date: date, created_by: users.owner.id };
      await value(owner.from("expenses").insert([
        { ...fixture, description: "Reporte combinado", amount: 1000, payment_method_id: null, payment_allocations: [{ payment_method_id: cash.id, amount: 400 }, { payment_method_id: transfer.id, amount: 600 }] },
        { ...fixture, description: "Reporte efectivo", amount: 500, payment_method_id: cash.id, payment_allocations: [{ payment_method_id: cash.id, amount: 500 }] },
      ]), "expense analytics fixtures");
      const cancelled = await value(owner.from("expenses").insert({ ...fixture, description: "Reporte anulado", amount: 300, payment_method_id: cash.id, payment_allocations: [{ payment_method_id: cash.id, amount: 300 }] }).select().single(), "cancelled analytics fixture");
      await value(owner.rpc("cancel_expense", { p_expense_id: cancelled.id, p_reason: "Anulacion de prueba local" }), "cancel analytics fixture");
      await page.goto(`${baseUrl}/app/reportes?periodo=today&vista=expenses&gasto_categoria=${category.id}`);
      const totalCard = page.locator(".analytics-kpi").filter({ hasText: "Total de gastos" });
      const ars = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
      await totalCard.getByText(ars.format(1500), { exact: true }).waitFor();
      assert.equal(await page.locator(".analytics-table tbody tr").count(), 2);
      await page.locator('[name="gasto_pago"]').selectOption(cash.id);
      await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("gasto_pago") === cash.id);
      await totalCard.getByText(ars.format(900), { exact: true }).waitFor();
      assert.equal(await page.getByText("Reporte anulado", { exact: true }).count(), 0);
      await page.locator('[name="gasto_empleado"]').selectOption(users.owner.id);
      await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("gasto_empleado") === users.owner.id);
      await totalCard.getByText(ars.format(900), { exact: true }).waitFor();
      const previousDate = new Date(`${date}T12:00:00Z`); previousDate.setUTCDate(previousDate.getUTCDate() - 1);
      await page.locator('[name="desde"]').fill(previousDate.toISOString().slice(0, 10));
      assert.equal(await page.locator('[name="periodo"]').inputValue(), "custom");
      await page.getByRole("button", { name: "Aplicar", exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("periodo") === "custom");
      await totalCard.getByText(ars.format(900), { exact: true }).waitFor();
      const exportHref = await page.getByRole("link", { name: "Exportar Excel", exact: true }).getAttribute("href");
      assert(exportHref.startsWith("/api/reportes/gastos?"));
      const download = await page.request.get(baseUrl + exportHref);
      assert.equal(download.status(), 200);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(Buffer.from(await download.body()));
      assert.equal(workbook.getWorksheet("Resumen gastos").getCell("B4").value, 900);
      assert.equal(workbook.getWorksheet("Detalle").rowCount, 3);
      for (const [width, height] of [[375, 812], [390, 844], [768, 1024], [1024, 768], [1366, 768]]) {
        await page.setViewportSize({ width, height });
        assert((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        assert.equal(axe.violations.filter((issue) => ["serious", "critical"].includes(issue.impact)).length, 0);
        await page.screenshot({ path: path.join(artifacts, `management-expenses-${width}.png`), fullPage: true });
      }
    });
    await attempt("Management report product ranking offers 10, 20 and 50", async () => {
      const rankingProducts = await value(owner.from("products").select("id, current_stock").eq("organization_id", organization.id).like("sku", "UI-PREDICT-%"), "ranking fixtures");
      for (const product of rankingProducts) if (Number(product.current_stock) < 2) await value(owner.rpc("adjust_inventory", { p_organization_id: organization.id, p_product_id: product.id, p_quantity_delta: 2 - Number(product.current_stock), p_reason: "LOCAL ranking fixture" }), "ranking fixture stock");
      await value(owner.rpc("create_sale_with_payments", { p_organization_id: organization.id, p_items: rankingProducts.map((product) => ({ product_id: product.id, quantity: 1 })), p_payments: [{ payment_method_id: methods.find((method) => method.code === "cash").id, amount: rankingProducts.length * 1000 }] }), "ranking fixture sale");
      await page.goto(`${baseUrl}/app/reportes?vista=products`);
      for (const limit of [10, 20, 50]) {
        await page.getByRole("combobox", { name: "Cantidad de productos", exact: true }).selectOption(String(limit));
        assert.equal(await page.getByRole("combobox", { name: "Cantidad de productos", exact: true }).inputValue(), String(limit));
        await page.waitForFunction((limit) => document.querySelectorAll('.ranking-chart-scroll .recharts-bar-rectangle').length === limit, limit);
      }
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
      const ranking = await value(owner.rpc("get_business_analytics", { p_organization_id: organization.id, p_from: `${day.slice(0, 7)}-01`, p_to: day, p_compare_from: "2026-01-01", p_compare_to: "2026-01-01", p_goal_month: `${day.slice(0, 7)}-01` }), "ranking order");
      const leader = ranking.topProducts.sort((a, b) => b.units - a.units || a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id))[0].name;
      const leaderLabel = await page.locator('.ranking-chart-scroll .recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value').first().evaluate((element) => {
        const lines = [...element.querySelectorAll("tspan")];
        return lines.length ? lines.map((line) => line.textContent).join(" ") : element.textContent;
      });
      assert.equal(leaderLabel, leader.length > 21 ? `${leader.slice(0, 20)}…` : leader);
      await page.setViewportSize({ width: 390, height: 844 });
      assert((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
      await page.screenshot({ path: path.join(artifacts, "management-ranking-50-mobile.png"), fullPage: true });
    });
    const routes = ["/app", "/app/productos", "/app/productos/nuevo", `/app/productos/${products[0].id}`, `/app/productos/${products[0].id}/editar`, "/app/proveedores", "/app/proveedores/nuevo", `/app/proveedores/${supplier.id}/editar`, "/app/categorias", "/app/ventas", "/app/compras", "/app/compras/cargar", "/app/clientes", "/app/gastos", "/app/caja", "/app/comisionistas", "/app/personal", "/app/reportes", "/app/pedidos-web", "/app/mayoristas", "/app/tienda", "/app/tienda/productos", "/app/usuarios", "/app/auditoria", "/app/configuracion", "/app/importar"];
    if (process.env.AUDIT_SKIP_PAGES !== "1") {
      for (const [width, height] of [[1366, 768], [390, 844]]) for (const route of routes) await inspect(page, route, "owner", width, height);
      for (const [width, height] of [[375, 812], [430, 932], [768, 1024], [1024, 768], [1920, 1080]]) for (const route of ["/app/productos", "/app/ventas", "/app/gastos", "/app/caja", "/app/personal", "/app/pedidos-web"]) await inspect(page, route, "owner", width, height);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await attempt("Product quick price edit persisted", async () => {
      await page.goto(`${baseUrl}/app/productos?q=${encodeURIComponent(products[0].sku)}`);
      await page.getByRole("button", { name: "Editar precios", exact: true }).first().click();
      const targetPrice = Number(products[0].retail_price) === 12000 ? 12500 : 12000;
      await page.getByRole("dialog").locator('[name="retail_price"]').fill(String(targetPrice));
      await page.getByRole("button", { name: "Guardar precios", exact: true }).click();
      await page.getByText("Precios actualizados correctamente", { exact: false }).first().waitFor();
      const saved = await value(owner.from("products").select("retail_price").eq("id", products[0].id).single(), "verify price");
      assert.equal(saved.retail_price, targetPrice);
    });
    await attempt("Combined expense via UI persisted and debited once", async () => {
      await page.goto(`${baseUrl}/app/gastos`);
      await page.getByText("Nuevo gasto", { exact: true }).click();
      const form = page.locator("form").filter({ has: page.locator('[name="description"]') }).first();
      const description = `Audit combined UI expense ${randomUUID()}`;
      await form.locator('[name="description"]').fill(description);
      await form.locator('[name="amount"]').fill("10000");
      await form.getByLabel("Pago combinado", { exact: true }).check();
      await form.getByLabel("Efectivo", { exact: true }).fill("4000");
      await form.getByLabel("Transferencia", { exact: true }).fill("6000");
      await form.getByRole("button", { name: "Guardar gasto", exact: true }).click();
      await page.locator('.form-success:visible').filter({ hasText: "Gasto registrado" }).first().waitFor();
      const saved = await value(owner.from("expenses").select().eq("description", description).single(), "verify expense");
      assert.equal(saved.payment_allocations.length, 2);
      const movements = await value(owner.from("cash_movements").select("signed_amount").eq("reference_id", saved.id), "verify expense ledger");
      assert.equal(movements.reduce((total, item) => total + item.signed_amount, 0), -10000);
      await page.locator(".data-table tbody").getByText(description, { exact: true }).waitFor();
      const row = page.locator(".data-table tbody tr").filter({ hasText: description });
      await row.locator('summary[title="Corregir gasto"]').click();
      const edit = row.locator(".row-editor-panel form");
      await edit.locator('[name="amount"]').fill("12000");
      await edit.getByLabel("Transferencia", { exact: true }).fill("8000");
      await edit.getByRole("button", { name: "Guardar gasto", exact: true }).click();
      await row.locator('td[data-label="Importe"] strong').filter({ hasText: "12.000" }).waitFor();
      const corrected = await value(owner.from("cash_movements").select("signed_amount").eq("reference_id", saved.id), "verify corrected expense ledger");
      assert.equal(corrected.reduce((sum, item) => sum + item.signed_amount, 0), -12000);
      await row.locator('summary[title="Anular gasto"]').click();
      await row.locator('[name="reason"]').fill("Local audit reversal");
      await row.getByRole("button", { name: "Anular gasto", exact: true }).click();
      await row.getByText("Anulado", { exact: true }).waitFor();
      const reversed = await value(owner.from("cash_movements").select("signed_amount").eq("reference_id", saved.id), "verify cancelled expense ledger");
      assert.equal(reversed.reduce((sum, item) => sum + item.signed_amount, 0), 0);
    });
    await attempt("Mobile drawer keyboard and focus", async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${baseUrl}/app`);
      await page.locator("h1:visible").first().waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      const button = page.getByRole("button", { name: "Abrir menú", exact: true });
      await button.click();
      assert(await page.locator("#management-drawer").evaluate((drawer) => drawer.contains(document.activeElement)), "Focus must enter drawer");
      await page.keyboard.press("Escape");
      assert.equal(await button.getAttribute("aria-expanded"), "false");
      assert(await button.evaluate((element) => element === document.activeElement), "Focus must return to menu button");
    });
    await attempt("Customer validation preserves input and allows retry", async () => {
      await page.goto(`${baseUrl}/app/clientes`);
      await page.getByText("Nuevo cliente", { exact: true }).click();
      const form = page.locator(".details-panel form").first();
      await form.locator('[name="name"]').fill("A");
      await form.locator('[name="phone"]').fill("3511234567");
      await form.getByRole("button", { name: "Guardar cliente" }).click();
      await form.getByText("Revisá el nombre, correo y datos de contacto.").waitFor();
      assert.equal(await form.locator('[name="phone"]').inputValue(), "3511234567");
      const name = `Cliente Auditoria ${randomUUID().slice(0, 8)}`;
      await form.locator('[name="name"]').fill(name);
      await form.getByRole("button", { name: "Guardar cliente" }).click();
      await page.getByText("Cliente creado.", { exact: true }).first().waitFor();
      assert((await value(owner.from("customers").select("id").eq("name", name), "customer saved")).length === 1);
      await page.locator(".entity-row").getByText(name, { exact: true }).waitFor();
    });
    await attempt("Commission agent creation and route search", async () => {
      await page.goto(`${baseUrl}/app/comisionistas`);
      await page.getByText("Nuevo comisionista", { exact: true }).click();
      const form = page.locator(".details-panel form").first();
      await form.locator('[name="first_name"]').fill("Juan");
      await form.locator('[name="last_name"]').fill(`Auditoria ${randomUUID().slice(0, 6)}`);
      await form.locator('[name="phone"]').fill("3511234567");
      await form.locator('[name="route_description"]').fill("Cordoba - Rio Tercero");
      await form.getByRole("button", { name: "Guardar comisionista" }).click();
      await page.getByText("Comisionista agregado.", { exact: true }).first().waitFor();
      await page.goto(`${baseUrl}/app/comisionistas?q=Cordoba`);
      await page.locator(".commission-agent-card p span").filter({ hasText: "Cordoba - Rio Tercero" }).first().waitFor();
    });
    await attempt("Refresh recovery preserves new unsaved input", async () => {
      await page.goto(`${baseUrl}/app/clientes`);
      await page.getByText("Nuevo cliente", { exact: true }).click();
      await page.evaluate(() => {
        const main = document.querySelector(".management-main");
        const original = main.dataset.renderVersion;
        window.__auditRecoveryMarker = "unchanged";
        window.__auditVersionObserver = new MutationObserver(() => {
          if (main.dataset.renderVersion !== original) main.dataset.renderVersion = original;
        });
        window.__auditVersionObserver.observe(main, { attributes: true, attributeFilter: ["data-render-version"] });
      });
      const form = page.locator(".details-panel form").first();
      await form.locator('[name="name"]').fill(`Recovery Audit ${randomUUID().slice(0, 8)}`);
      await form.getByRole("button", { name: "Guardar cliente", exact: true }).click();
      await form.getByText("Cliente creado.", { exact: true }).waitFor();
      await form.locator('[name="phone"]').fill("3519999999");
      await page.waitForTimeout(3000);
      assert.equal(await form.locator('[name="phone"]').inputValue(), "3519999999");
      assert.equal(await page.evaluate(() => window.__auditRecoveryMarker), "unchanged", "Recovery must not discard newly entered data");
      await page.evaluate(() => window.__auditVersionObserver.disconnect());
    });
    await attempt("Scanner stock zero, repeated scans and 100% discount sale", async () => {
      await page.goto(`${baseUrl}/app/ventas`);
      assert.equal(await page.locator(".sale-product-list").getByText("Sin stock Auditoria", { exact: true }).count(), 0);
      const scanner = page.getByPlaceholder("Código", { exact: true });
      await scanner.fill("AUDIT-ZERO"); await scanner.press("Enter");
      await page.getByText("Producto sin stock", { exact: false }).first().waitFor();
      const before = await value(owner.from("products").select("current_stock").eq("id", products[0].id).single(), "before zero sale");
      await scanner.fill(products[0].barcode); await scanner.press("Enter");
      await page.waitForTimeout(500);
      await scanner.fill(products[0].barcode); await scanner.press("Enter");
      assert.equal(await page.getByLabel("Cantidad", { exact: true }).inputValue(), "2");
      await page.locator(".sale-adjustments > summary").click();
      await page.locator('[name="discount"]').fill("100");
      await page.locator('[name="notes"]').fill("Local audit 100% sale");
      await page.getByRole("button", { name: "Registrar retiro sin cobro", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirmar venta", exact: true }).click();
      await page.locator(".sale-receipt-success-link").waitFor();
      const after = await value(owner.from("products").select("current_stock").eq("id", products[0].id).single(), "after zero sale");
      assert.equal(after.current_stock, before.current_stock - 2);
      const sale = await value(owner.from("sales").select("id,total").eq("notes", "Local audit 100% sale").order("created_at", { ascending: false }).limit(1).single(), "zero sale");
      assert.equal(sale.total, 0);
      assert.equal((await value(owner.from("cash_movements").select("id").eq("reference_id", sale.id), "zero financial impact")).length, 0);
      await page.locator(".sale-receipt-success-link").click();
      await page.locator(".receipt-preview-canvas").waitFor();
      const pdf = await page.request.get(`${baseUrl}/api/ventas/${sale.id}/comprobante`);
      assert.equal(pdf.status(), 200);
      assert((await pdf.body()).subarray(0, 4).toString() === "%PDF");
    });
    await attempt("Invalid URL filters do not crash financial pages", async () => {
      for (const route of ["/app/caja?desde=2026-99-99&hasta=2026-99-99&tipo=constructor", "/app/mayoristas?buscar=(),.%25&estado=invalid"]) {
        await page.goto(`${baseUrl}${route}`);
        assert.equal(await page.getByText("No pudimos cargar esta sección", { exact: true }).count(), 0);
        assert.equal(await page.getByText("No pudimos cargar la caja", { exact: true }).count(), 0);
      }
    });
    await attempt("Hide balances synchronizes globally and survives reload", async () => {
      await page.goto(`${baseUrl}/app/caja`);
      await page.locator('.cash-header-actions').getByRole("button", { name: "Ocultar saldos", exact: true }).click();
      assert.equal(await page.locator(".sensitive-amount:not(.is-hidden)").count(), 0);
      await page.reload();
      await page.locator(".sensitive-amount.is-hidden:visible").first().waitFor();
      await page.locator('.cash-header-actions').getByRole("button", { name: "Mostrar saldos", exact: true }).click();
      assert.equal(await page.locator(".sensitive-amount.is-hidden").count(), 0);
    });
    const staffContext = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce" });
    const staffPage = await staffContext.newPage();
    await login(staffPage, users.staff.email, password);
    if (process.env.AUDIT_SKIP_PAGES !== "1") for (const route of ["/app", "/app/productos", `/app/productos/${products[0].id}/editar`, "/app/proveedores", "/app/categorias", "/app/ventas", "/app/compras", "/app/clientes", "/app/gastos", "/app/caja", "/app/comisionistas", "/app/mi-sueldo", "/app/usuarios", "/app/reportes"]) await inspect(staffPage, route, "staff", 390, 844);
    const publicContext = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce" });
    const publicPage = await publicContext.newPage();
    if (process.env.AUDIT_SKIP_PAGES !== "1") for (const [width, height] of [[1366, 768], [390, 844], [375, 812], [768, 1024]]) for (const route of ["/login", "/recuperar", "/actualizar-clave", "/tienda", "/tienda/productos", "/tienda/carrito", "/tienda/ingresar", "/tienda/registro", "/tienda/mayoristas", "/tienda/recuperar", "/sin-conexion"]) await inspect(publicPage, route, "public", width, height);
    await attempt("Store cart to web order to paid management sale", async () => {
      const email = `buyer-${randomUUID().slice(0, 8)}@audit.local`;
      await value(admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: {
        store_registration: true, organization_slug: "morita-bebes", first_name: "Buyer", last_name: "Audit", phone: "3511234567", locality: "Cordoba", province: "Cordoba", customer_type: "retail",
      } }), "create local buyer");
      const buyerContext = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
      const buyer = await buyerContext.newPage();
      flowPage = buyer;
      await buyerContext.route("https://wa.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>WhatsApp intercepted for local testing</h1>" }));
      const catalogDestination = `/tienda/productos?buscar=${encodeURIComponent(products[0].name)}`;
      await buyer.goto(`${baseUrl}/tienda/ingresar?next=${encodeURIComponent(catalogDestination)}`);
      await buyer.locator('[name="email"]:visible').fill(email);
      await buyer.locator('[name="password"]:visible').fill(password);
      await buyer.getByRole("button", { name: "Ingresar", exact: true }).click();
      await buyer.waitForURL((url) => url.pathname === "/tienda/productos");
      await buyer.getByRole("link", { name: "Mi cuenta, Buyer Audit", exact: true }).waitFor();
      await buyer.locator(".store-product-card").first().waitFor();
      const add = buyer.getByRole("button", { name: `Agregar ${products[0].name} al carrito`, exact: true });
      await add.click();
      await buyer.getByRole("link", { name: "Carrito con 1 producto", exact: true }).first().waitFor();
      await add.click();
      // The cart is linked from the header and the mobile bottom bar.
      const cartLink = buyer.getByRole("link", { name: "Carrito con 2 productos", exact: true }).first();
      await cartLink.waitFor();
      const before = await value(owner.from("products").select("current_stock").eq("id", products[0].id).single(), "stock before web order");
      await cartLink.click();
      await buyer.waitForURL("**/tienda/carrito");
      const note = `Local UI web order ${randomUUID()}`;
      await buyer.locator('[name="notes"]').fill(note);
      await buyer.getByRole("button", { name: "Generar pedido por WhatsApp" }).click();
      await buyer.waitForURL("https://wa.me/**");
      const order = await value(owner.from("web_orders").select("id,order_number,sale_id,total").eq("notes", note).single(), "web order saved");
      assert.equal(order.sale_id, null);
      assert.equal((await value(owner.from("products").select("current_stock").eq("id", products[0].id).single(), "unconfirmed stock")).current_stock, before.current_stock);
      flowPage = page;
      await page.goto(`${baseUrl}/app/pedidos-web?estado=all`);
      const card = page.locator(".web-order-admin-card").filter({ hasText: order.order_number });
      await card.locator("summary").click();
      await card.getByRole("button", { name: "Confirmar venta y cobrar" }).click();
      await page.getByRole("dialog").locator('[name="payment_method_id"]').selectOption(methods.find((item) => item.code === "transfer").id);
      await page.getByRole("dialog").getByRole("button", { name: "Confirmar venta", exact: true }).click();
      await card.getByText("Venta confirmada", { exact: true }).waitFor();
      const saved = await value(owner.from("web_orders").select("sale_id").eq("id", order.id).single(), "confirmed order");
      assert(saved.sale_id);
      assert.equal((await value(owner.from("products").select("current_stock").eq("id", products[0].id).single(), "confirmed stock")).current_stock, before.current_stock - 2);
      const money = await value(owner.from("cash_movements").select("signed_amount").eq("reference_id", saved.sale_id), "confirmed financial entry");
      assert.equal(money.reduce((sum, row) => sum + row.signed_amount, 0), order.total);
      for (const [action, status, label] of [["Pasar a preparación", "preparing", "Preparando"], ["Marcar listo", "ready", "Listo"], ["Marcar entregado", "completed", "Entregado"]]) {
        await card.getByRole("button", { name: action, exact: true }).click();
        await card.locator(".web-order-admin-status").getByText(label, { exact: true }).waitFor();
        assert.equal((await value(owner.from("web_orders").select("status").eq("id", order.id).single(), "order workflow state")).status, status);
      }
      await buyerContext.close();
    });
    await attempt("PWA manifest, first install and offline feedback", async () => {
      const pwaContext = await browser.newContext({ serviceWorkers: "allow", viewport: { width: 390, height: 844 } });
      const pwaPage = await pwaContext.newPage();
      const navigations = [];
      pwaPage.on("framenavigated", (frame) => { if (frame === pwaPage.mainFrame() && frame.url().startsWith(baseUrl)) navigations.push(frame.url()); });
      await pwaPage.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
      await pwaPage.locator('[name="email"]:visible').fill("unfinished@example.com");
      await pwaPage.evaluate(() => { window.__auditFormMarker = "unfinished"; });
      await pwaPage.evaluate(async () => { await navigator.serviceWorker.ready; });
      await pwaPage.waitForTimeout(1000);
      assert.equal(await pwaPage.evaluate(() => window.__auditFormMarker), "unfinished", `First service worker installation must not reload a form: ${navigations.join(", ")}`);
      assert.equal(await pwaPage.locator('[name="email"]:visible').inputValue(), "unfinished@example.com");
      const manifest = await (await pwaPage.request.get(`${baseUrl}/manifest.webmanifest`)).json();
      assert.equal(manifest.display, "standalone");
      assert(manifest.icons.some((icon) => icon.sizes === "512x512"));
      await pwaContext.setOffline(true);
      await pwaPage.getByText("Sin conexión a Internet", { exact: true }).waitFor();
      await pwaContext.setOffline(false);
      await pwaContext.close();
    });
    await attempt("No uncaught browser exceptions", () => assert.deepEqual(pageErrors, []));
    }
    }
    await writeFile(path.join(artifacts, "server.log"), serverOutput);
    }
  }
} catch (error) {
  report.failures.push({ name: "audit setup", error: error.message });
  console.error(error.message.slice(0, 4000));
} finally {
  if (browser) await browser.close();
  if (server) {
    try {
      if (process.platform === "win32") run("taskkill", ["/PID", String(server.pid), "/T", "/F"]);
      else server.kill("SIGTERM");
    } catch (error) { console.error(error.message.slice(0, 400)); }
  }
  if (process.env.AUDIT_KEEP_DB !== "1") {
    try { supabase(["stop"]); } catch (error) { console.error(error.message.slice(0, 400)); }
  }
  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(artifacts, "audit.json"), JSON.stringify(report, null, 2));
  console.log(`Audit: ${report.database.length} database suites, ${report.pages.length} page checks, ${report.flows.length} flows; ${report.failures.length} failures. Artifacts: ${artifacts}`);
  process.exitCode = report.failures.length ? 1 : 0;
}
