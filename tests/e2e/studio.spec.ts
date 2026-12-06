import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

// The studio journey, end to end. Runs only against a local database with a dev editor password (never production).
const PASSWORD = process.env.E2E_EDITOR_PASSWORD ?? "";
test.skip(!PASSWORD, "E2E_EDITOR_PASSWORD not set");
test.describe.configure({ mode: "serial" });
test.skip(({ isMobile }) => isMobile, "the studio journey runs once, on desktop");
test.use({ viewport: { width: 1440, height: 900 } });

const stamp = Date.now().toString(36);
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const pdfPath = path.join(os.tmpdir(), `studio-e2e-${stamp}.pdf`);
const notPdfPath = path.join(os.tmpdir(), `studio-e2e-${stamp}-fake.pdf`);
writeFileSync(pdfPath, "%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");
writeFileSync(notPdfPath, "<html>not a pdf</html>");

async function signIn(page: Page, view = "") {
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(`/write${view}`);
  const pw = page.getByLabel("Editor password");
  const nav = page.getByRole("navigation", { name: "Studio" });
  // The studio checks the session first, then shows either the sign-in form or the navigation.
  await expect(pw.or(nav)).toBeVisible({ timeout: 30_000 });
  if (await pw.isVisible()) {
    await pw.fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
  }
  await expect(nav).toBeVisible({ timeout: 15_000 });
}

test("opens on the Overview and finishes setup when needed", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  const setup = page.getByRole("button", { name: "Finish setup" });
  if (await setup.isVisible().catch(() => false)) await setup.click();
  await expect(page.getByRole("heading", { name: "Visitors per day" })).toBeVisible({ timeout: 15_000 });
});

test("counts a visitor without cookies, and not the owner", async ({ page, browser }) => {
  await signIn(page);
  const today = page.locator("section[aria-label='Headline numbers'] > div").first().locator("span").nth(1);
  const count = async () => Number((await today.textContent())?.replace(/,/g, ""));
  await expect(today).toBeVisible();
  const before = await count();

  // A user agent of its own, so this visitor's daily key is new whatever ran before.
  const visitor = await browser.newContext({ userAgent: `${UA} e2e/${stamp}` });
  const v = await visitor.newPage();
  const beacon = v.waitForRequest((r) => r.url().endsWith("/api/hit") && r.method() === "POST");
  await v.goto("/", { referer: "https://news.ycombinator.com/" });
  await beacon;
  const res = await v.request.post("/api/hit", { data: "{}", headers: { "content-type": "text/plain" } });
  expect(res.status()).toBe(204);
  expect(await visitor.cookies()).toEqual([]);
  expect(await v.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  await v.evaluate(() => navigator.sendBeacon("/api/hit", JSON.stringify({ p: "/", e: "kite_open" })));
  await visitor.close();

  // The owner browsing the site while signed in is not counted.
  await page.goto("/about");
  await page.waitForTimeout(500);

  await expect.poll(async () => {
    await page.goto("/write");
    await expect(today).toBeVisible();
    return count();
  }, { timeout: 15_000 }).toBe(before + 1);
  await expect(page.getByRole("table").filter({ hasText: "news.ycombinator.com" })).toBeVisible();
});

test("a message sent through the contact form can be read, marked and deleted", async ({ page, browser }) => {
  const name = `Studio test ${stamp}`;
  const sender = await browser.newContext({ userAgent: UA });
  const s = await sender.newPage();
  await s.goto("/contact");
  await s.getByLabel("Your name").fill(name);
  await s.getByLabel("Your email").fill("studio-test@example.com");
  await s.getByLabel("Message").fill("Hello from the studio end-to-end test. Please ignore.");
  await s.waitForTimeout(3_500); // the form refuses submissions faster than a person could type
  await s.getByRole("button", { name: "Send message" }).click();
  await expect(s).toHaveURL(/\/thank-you/, { timeout: 15_000 });
  await sender.close();

  await signIn(page, "?view=messages");
  const item = page.getByRole("link", { name: new RegExp(name) });
  await expect(item).toBeVisible();
  await item.click();
  await expect(page).toHaveURL(/view=messages&id=\d+/);
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  await expect(page.getByRole("link", { name: "Reply by email" })).toHaveAttribute("href", /^mailto:studio-test@example\.com\?subject=/);

  // A deep link survives a reload.
  await page.reload();
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();

  await page.getByRole("button", { name: "Mark as unread" }).click();
  await expect(page.getByRole("button", { name: "Mark as read" })).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
});

test("availability changes the home page", async ({ page, request }) => {
  await signIn(page, "?view=site");
  await page.getByRole("radio", { name: /Closed/ }).check();
  await page.getByLabel(/Your own words/).fill(`Booked until spring ${stamp}.`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The home page shows it now.")).toBeVisible();

  await expect.poll(async () => (await request.get("/")).text(), { timeout: 15_000 }).toContain(`Booked until spring ${stamp}.`);
  expect(await (await request.get("/")).text()).not.toContain('href="#brief">Start a brief');

  await page.getByRole("radio", { name: /Open/ }).check();
  await page.getByLabel(/Your own words/).fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(async () => (await request.get("/")).text(), { timeout: 15_000 }).toContain("Open to select freelance projects.");
});

test("a résumé PDF can be uploaded, served at /resume.pdf, and removed", async ({ page, request }) => {
  await signIn(page, "?view=site");
  const input = page.locator('input[type="file"][accept*="pdf"]');

  await input.setInputFiles(notPdfPath);
  await expect(page.getByRole("alert").filter({ hasText: "not a PDF" })).toBeVisible();

  await input.setInputFiles(pdfPath);
  await expect(page.getByRole("button", { name: "Remove" })).toBeVisible({ timeout: 20_000 });
  const redirect = await request.get("/resume.pdf", { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  await expect.poll(async () => (await request.get("/resume")).text(), { timeout: 15_000 }).toContain("Download PDF");

  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove PDF" }).click();
  await expect(page.getByText("Upload PDF")).toBeVisible();
  await expect.poll(async () => (await request.get("/resume.pdf", { maxRedirects: 0 })).status(), { timeout: 15_000 }).toBe(404);
});

test("Writing is the publishing desk, and the view survives a reload", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Writing" }).click();
  await expect(page).toHaveURL(/view=writing/);
  await expect(page.getByText("Writer’s desk")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Writer’s desk")).toBeVisible();
  await expect(page.getByRole("button", { name: "New article" }).first()).toBeVisible();
});
