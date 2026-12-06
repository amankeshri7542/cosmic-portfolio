import { expect, test, type Page } from "@playwright/test";

// The painted night: the WebGL 2 sky behind every page, the window onto it on the home page, and the kite ride.
// Headless browsers may have no WebGL 2. Checks that need the live sky wait for it and skip, with a reason,
// when it never arrives; the fallback (no WebGL 2, no JavaScript) is checked on its own.

const RIDING = /(^|\s)riding(\s|$)/;

/** Wait for the sky to draw its first frame; skip the test when this browser cannot run it. */
async function needSky(page: Page) {
  // html.sky when it is drawing, html.no-sky as soon as the page knows it never will (no graphics hardware)
  const on = await page
    .waitForFunction(() => { const c = document.documentElement.classList; return c.contains("sky") ? "on" : c.contains("no-sky") ? "off" : false; }, null, { timeout: 15_000 })
    .then((h) => h.jsonValue(), () => "off")
    .then((v) => v === "on");
  test.skip(!on, "The live sky never started (no WebGL 2 in this browser): skipping the checks that need it.");
}

async function openRide(page: Page) {
  await page.goto("/");
  await needSky(page);
  const go = page.locator("#night").getByRole("button", { name: /Go fly a kite/ });
  await expect(go).toBeEnabled();
  await go.click();
  const ride = page.getByRole("dialog", { name: "Kite ride over the night sky" });
  await expect(ride).toBeVisible();
  await expect(page.locator("html")).toHaveClass(RIDING);
  return { go, ride };
}

/** The kite in the header: the way into the ride from every page. Found by role, so a hidden one does not count. */
const headerKite = (page: Page) => page.getByRole("banner").getByRole("button", { name: /Fly a kite/ });

/** Distance to one of the five stars, read from the "Stars to visit" list. */
async function metresTo(page: Page, name: string) {
  const text = await page.locator(".ride-p").filter({ hasText: name }).locator(".ride-m").textContent();
  return Number.parseInt(text ?? "", 10);
}

test.describe("the painted night", () => {
  test("the sky canvas is decoration: hidden from assistive tech, never in the way, no sideways scroll", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    const canvas = page.locator("canvas.night");
    await expect(canvas).toHaveCount(1);
    await expect(canvas).toHaveAttribute("aria-hidden", "true");
    await expect(canvas).toHaveCSS("pointer-events", "none");
    await expect(canvas).toHaveCSS("position", "fixed");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("the window section: one heading, a wall label, and a still with no button when WebGL 2 is missing", async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        if (kind === "webgl2") return null;
        return (get as (...a: unknown[]) => RenderingContext | null).call(this, kind, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.goto("/");
    const section = page.locator("#night");
    await expect(section.getByRole("heading")).toHaveCount(1);
    await expect(section.getByText("Night shift", { exact: true })).toBeVisible();
    await expect(section.getByText(/showing a still of it/)).toBeVisible();
    await expect(section.locator("img.nw-still")).toBeVisible();
    await expect(section.getByRole("button")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(/(^|\s)sky(\s|$)/);
    await expect(headerKite(page)).toHaveCount(0); // nowhere to fly, so the header does not offer it
  });

  test("opening the ride makes a modal dialog; Escape closes it and gives focus back", async ({ page }) => {
    const { go, ride } = await openRide(page);
    await expect(page.locator("body > main")).toHaveJSProperty("inert", true);
    await expect(page.locator("body > header")).toHaveJSProperty("inert", true);
    await expect(ride).toHaveAttribute("aria-modal", "true");
    await page.keyboard.press("Escape");
    await expect(ride).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    await expect(page.locator("body > main")).toHaveJSProperty("inert", false);
    await expect(page.locator("body > header")).toHaveJSProperty("inert", false);
    await expect(go).toBeFocused();
  });

  test("the kite in the header opens the ride from another page, and gets focus back", async ({ page }) => {
    await page.goto("/about");
    await needSky(page);
    const kite = headerKite(page);
    await expect(kite).toBeVisible();
    await kite.click();
    const ride = page.getByRole("dialog", { name: "Kite ride over the night sky" });
    await expect(ride).toBeVisible();
    await expect(page.locator("html")).toHaveClass(RIDING);
    await expect(page.locator("body > header")).toHaveJSProperty("inert", true);
    await page.keyboard.press("Escape");
    await expect(ride).toHaveCount(0);
    await expect(page.locator("body > header")).toHaveJSProperty("inert", false);
    await expect(kite).toBeFocused();
    await expect(page).toHaveURL(/\/about$/);
  });

  test("the ride keeps count: stars found out of five, and a clock", async ({ page }) => {
    const { ride } = await openRide(page);
    await expect(ride.locator(".ride-prog")).toContainText("0/5");
    await expect(ride.locator(".ride-time")).toHaveText(/^\d+:\d\d$/);
    await expect(ride.locator(".ride-done")).toHaveCount(0);
  });

  test("the five stars are also plain buttons, and Work opens /work", async ({ page }) => {
    const { ride } = await openRide(page);
    const stars = ride.getByRole("list").getByRole("button");
    await expect(stars).toHaveCount(5);
    for (const name of ["Work", "About", "Blog", "Contact", "Resume"]) await expect(ride.getByRole("button", { name: new RegExp(`Open the ${name} page`) })).toBeVisible();
    await ride.getByRole("button", { name: /Open the Work page/ }).click();
    await expect(page).toHaveURL(/\/work$/);
    // by role: the home page may be kept, hidden, in the DOM after a client-side navigation
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Systems that hold/);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    await expect(page.locator("body > main")).toHaveJSProperty("inert", false);
    await expect(page.locator(".ride")).toHaveCount(0);
  });

  test("the arrow keys steer the kite", async ({ page }) => {
    await openRide(page);
    await expect(page.locator(".ride-dest .ride-m")).toHaveText(/^\d+ m$/);
    const before = await metresTo(page, "Work"); // Work lies to the right of where the kite starts
    await page.keyboard.down("ArrowRight");
    try {
      await expect.poll(() => metresTo(page, "Work"), { timeout: 8_000 }).toBeLessThan(before - 30);
      await expect(page.locator(".ride-dest .ride-m")).not.toHaveText(`${before} m`);
    } finally {
      await page.keyboard.up("ArrowRight");
    }
  });

  test("the keys light up on screen while they are held @desktop-only", async ({ page }) => {
    await openRide(page);
    const cap = page.locator('.ride-keys kbd[data-k="right"]');
    await page.keyboard.down("ArrowRight");
    await expect(cap).toHaveClass(/(^|\s)on(\s|$)/);
    await page.keyboard.up("ArrowRight");
    await expect(cap).not.toHaveClass(/(^|\s)on(\s|$)/);
  });

  test("the best run is kept as a number, and shown under the window", async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem("kite-best", "7");
        sessionStorage.setItem("seeded", "1");
      }
    });
    await page.goto("/");
    await needSky(page); // the best run is shown beside the button, and the button is only offered with the live sky
    await expect(page.locator("#night .nw-go")).toContainText("Your best run: 7.");
    const { ride } = await openRide(page);
    await expect(ride.locator(".ride-best")).toHaveText(/best \d+/);
    await page.keyboard.press("Escape");
    await expect(ride).toHaveCount(0);
    const best = await page.evaluate(() => localStorage.getItem("kite-best"));
    expect(best).toMatch(/^\d+$/);
    expect(Number(best)).toBeGreaterThanOrEqual(7);
  });

  test("a ride with nothing saved leaves either nothing or a number", async ({ page }) => {
    await openRide(page);
    await expect(page.locator(".ride-score b")).toHaveText(/^\d+$/);
    await page.keyboard.press("Escape");
    await expect(page.locator(".ride")).toHaveCount(0);
    const best = await page.evaluate(() => localStorage.getItem("kite-best"));
    if (best !== null) expect(best).toMatch(/^\d+$/);
  });

  test("blocked storage does not break the window or the ride", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { ride } = await openRide(page);
    await page.keyboard.press("Escape");
    await expect(ride).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    expect(errors.filter((m) => /kite|localStorage|blocked/i.test(m))).toEqual([]);
  });
});

test.describe("the painted night: things that used to go wrong", () => {
  test("if the graphics context is lost mid-ride, the page comes back", async ({ page }) => {
    const { ride } = await openRide(page);
    await page.evaluate(() => {
      const gl = document.querySelector<HTMLCanvasElement>("canvas.night")!.getContext("webgl2");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    });
    await expect(ride).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    await expect(page.locator("body > main")).toHaveJSProperty("inert", false);
    // with the sky gone, the window falls back to its still and stops offering the ride
    await expect(page.locator("#night").getByText(/showing a still of it/)).toBeVisible();
    await expect(headerKite(page)).toHaveCount(0);
  });

  test("the page's own shortcuts wait while the ride has the screen", async ({ page }) => {
    const { ride } = await openRide(page);
    await page.keyboard.press("/");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(ride).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(ride).toHaveCount(0);
  });

  test("hidden panels cannot be tabbed into", async ({ page }) => {
    const { ride } = await openRide(page);
    await page.keyboard.press("h"); // the phone layout has no button for this; the key works everywhere
    await expect(ride).toHaveClass(/(^|\s)bare(\s|$)/);
    await expect(ride.locator(".ride-side")).toBeHidden();
    await expect(ride.locator(".ride-p").first()).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(ride).toHaveCount(0);
  });

  test("going back while the ride is open does not leave it open @desktop-only", async ({ page }) => {
    await page.goto("/work");
    const { ride } = await openRide(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/work$/);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    await page.goForward();
    await expect(page).toHaveURL(/\/$/);
    await expect(ride).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    await expect(page.locator("body > main")).toHaveJSProperty("inert", false);
  });
});

test.describe("the kite in the header", () => {
  test("its place is kept before the sky starts, so the header never rearranges itself", async ({ page }) => {
    await page.goto("/about");
    const menu = page.getByRole("banner").getByRole("button", { name: /Menu|Find/ });
    const before = await menu.boundingBox();
    await needSky(page);
    await expect(headerKite(page)).toBeVisible();
    const after = await menu.boundingBox();
    expect(Math.round(after!.x)).toBe(Math.round(before!.x));
    expect(Math.round(after!.y)).toBe(Math.round(before!.y));
  });

  test("a ride opened on one page is closed by going back @desktop-only", async ({ page }) => {
    await page.goto("/contact");
    await page.goto("/about");
    await needSky(page);
    await headerKite(page).click();
    await expect(page.locator("html")).toHaveClass(RIDING);
    await page.goBack();
    await expect(page).toHaveURL(/\/contact$/);
    await expect(page.locator(".ride")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    await expect(page.locator("body > main")).toHaveJSProperty("inert", false);
  });
});

test.describe("nothing moves once a page has loaded", () => {
  // The button under the window, and the switch on /work, only appear once the page's script has started. Both keep
  // their place beforehand: when they used to pop in, everything below jumped, and a click made at that moment missed.
  for (const [route, marker] of [["/", "#stack"], ["/work", "#hardware-erp"]] as const) {
    test(`${route}: ${marker} stays where it was`, async ({ page }) => {
      await page.addInitScript((sel) => {
        const w = window as unknown as { __tops: number[] };
        w.__tops = [];
        const timer = setInterval(() => {
          const el = document.querySelector(sel);
          if (el && document.readyState === "complete") w.__tops.push(Math.round(el.getBoundingClientRect().top + window.scrollY));
        }, 80);
        setTimeout(() => clearInterval(timer), 6000);
      }, marker);
      await page.goto(route);
      // wait until the page has woken up (React has claimed the page), then a little longer for late arrivals
      await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__reactFiber$")));
      await page.waitForFunction(() => (window as unknown as { __tops: number[] }).__tops.length > 14);
      const tops = await page.evaluate(() => (window as unknown as { __tops: number[] }).__tops);
      expect(new Set(tops).size, `positions seen: ${[...new Set(tops)].join(", ")}`).toBe(1);
    });
  }
});

test.describe("the painted night, with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("the sky still turns on, and the ride still opens and closes", async ({ page }) => {
    const { go, ride } = await openRide(page);
    await page.keyboard.press("Escape");
    await expect(ride).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(RIDING);
    await expect(go).toBeEnabled();
  });
});

test.describe("the painted night, without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the window shows its still and offers no button", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("#night");
    await expect(section.getByRole("heading")).toHaveCount(1);
    await expect(section.locator("img.nw-still")).toBeVisible();
    await expect(section.getByRole("button")).toHaveCount(0);
    await expect(section.getByText(/needs JavaScript and WebGL 2/)).toBeVisible();
    await expect(headerKite(page)).toHaveCount(0);
  });
});
