import { describe, expect, it } from "vitest";
import {
  cleanCountry,
  cleanEvent,
  cleanPath,
  deviceClass,
  isBot,
  isPrefetch,
  optedOut,
  parseHitBody,
  referrerHost,
  siteDay,
  visitorHash,
  visitSecret,
} from "@/lib/studio/visits";
import { availabilityLine, parseAvailability } from "@/lib/studio/site-types";
import { BROWSER_UA } from "../helpers";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const ANDROID_TAB = "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const ANDROID_PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";

describe("paths", () => {
  it("keeps clean paths and drops queries, fragments and trailing slashes", () => {
    expect(cleanPath("/")).toBe("/");
    expect(cleanPath("/blogs/aws-db")).toBe("/blogs/aws-db");
    expect(cleanPath("/blogs/aws-db/?utm_source=x#top")).toBe("/blogs/aws-db");
    expect(cleanPath("/work/")).toBe("/work");
    expect(cleanPath("/caf%C3%A9")).toBe("/caf%C3%A9");
  });

  it("rejects anything that is not a plain same-site path", () => {
    for (const bad of [
      "", "blogs", "//evil.example/x", "https://evil.example/", "/a b", "/<script>", "/x\"y", "/../etc/passwd", "/a/./b", "/a//b",
      "/%zz", "/" + "a".repeat(200), 42, null, undefined, {}, "/x\n", "/javascript:alert(1)",
    ]) {
      expect(cleanPath(bad), String(bad)).toBeNull();
    }
  });

  it("never counts the private desk, previews, APIs or framework files", () => {
    for (const p of ["/write", "/write/x", "/WRITE", "/preview/abc", "/api/hit", "/_next/static/x.js", "/_vercel/insights"]) expect(cleanPath(p)).toBeNull();
    expect(cleanPath("/writers-block")).toBe("/writers-block");
  });
});

describe("events", () => {
  it("accepts snake_case names up to 32 characters", () => {
    expect(cleanEvent("kite_open")).toBe("kite_open");
    expect(cleanEvent("a".repeat(32))).toBe("a".repeat(32));
    for (const bad of ["Kite", "kite-open", "1kite", "", "a".repeat(33), "kite open", 7, null]) expect(cleanEvent(bad)).toBeNull();
  });
});

describe("referrers", () => {
  it("keeps only another site's host name", () => {
    expect(referrerHost("https://www.google.com/search?q=aman", "amankeshri.com")).toBe("google.com");
    expect(referrerHost("https://news.ycombinator.com/item?id=1", "amankeshri.com")).toBe("news.ycombinator.com");
    expect(referrerHost("https://amankeshri.com/blogs", "amankeshri.com")).toBeNull();
    expect(referrerHost("https://www.amankeshri.com/", "amankeshri.com")).toBeNull();
    expect(referrerHost("http://localhost:3010/", "localhost:3010")).toBeNull();
    expect(referrerHost("http://203.0.113.9/x", "amankeshri.com")).toBeNull();
    expect(referrerHost("android-app://com.slack/", "amankeshri.com")).toBeNull();
    expect(referrerHost("javascript:alert(1)", "amankeshri.com")).toBeNull();
    expect(referrerHost("not a url", "amankeshri.com")).toBeNull();
    expect(referrerHost(`https://${"a".repeat(120)}.com/`, "amankeshri.com")).toBeNull();
  });
});

describe("countries and devices", () => {
  it("accepts two-letter country codes only", () => {
    expect(cleanCountry("in")).toBe("IN");
    for (const bad of [null, "", "IND", "X1", "XX", "T1", "<b>"]) expect(cleanCountry(bad)).toBeNull();
  });

  it("classifies devices coarsely", () => {
    expect(deviceClass(BROWSER_UA)).toBe("desktop");
    expect(deviceClass(IPHONE)).toBe("mobile");
    expect(deviceClass(ANDROID_PHONE)).toBe("mobile");
    expect(deviceClass(IPAD)).toBe("tablet");
    expect(deviceClass(ANDROID_TAB)).toBe("tablet");
    expect(deviceClass(BROWSER_UA, "?1")).toBe("mobile");
  });
});

describe("bots", () => {
  it("lets real browsers through", () => {
    for (const ua of [BROWSER_UA, IPHONE, IPAD, ANDROID_PHONE, ANDROID_TAB,
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36 DuckDuckGo/5",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]"]) {
      expect(isBot(ua), ua).toBe(false);
    }
  });

  it("stops crawlers, link previewers, monitors, headless browsers and scripts", () => {
    for (const ua of [
      null, "", "Mozilla/5.0",
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
      "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
      "WhatsApp/2.23.20.0",
      "TelegramBot (like TwitterBot)",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Chrome-Lighthouse",
      "curl/8.7.1", "python-requests/2.32.3", "Go-http-client/2.0", "node-fetch/1.0", "axios/1.7.2", "PostmanRuntime/7.39.0",
    ]) {
      expect(isBot(ua), String(ua)).toBe(true);
    }
  });
});

describe("headers", () => {
  it("spots prefetch and prerender requests", () => {
    expect(isPrefetch(new Headers({ "sec-purpose": "prefetch" }))).toBe(true);
    expect(isPrefetch(new Headers({ "sec-purpose": "prefetch;prerender" }))).toBe(true);
    expect(isPrefetch(new Headers({ purpose: "prefetch" }))).toBe(true);
    expect(isPrefetch(new Headers({ "x-moz": "prefetch" }))).toBe(true);
    expect(isPrefetch(new Headers({}))).toBe(false);
  });

  it("honours Do Not Track and Global Privacy Control", () => {
    expect(optedOut(new Headers({ dnt: "1" }))).toBe(true);
    expect(optedOut(new Headers({ "sec-gpc": "1" }))).toBe(true);
    expect(optedOut(new Headers({ dnt: "0" }))).toBe(false);
    expect(optedOut(new Headers({}))).toBe(false);
  });
});

describe("the daily visitor key", () => {
  it("is a 64-bit hex value, stable within a day and unrelated across days", () => {
    const a = visitorHash("2026-12-06", "203.0.113.5", BROWSER_UA, "s");
    expect(a).toMatch(/^[a-f0-9]{16}$/);
    expect(visitorHash("2026-12-06", "203.0.113.5", BROWSER_UA, "s")).toBe(a);
    expect(visitorHash("2026-12-07", "203.0.113.5", BROWSER_UA, "s")).not.toBe(a);
    expect(visitorHash("2026-12-06", "203.0.113.6", BROWSER_UA, "s")).not.toBe(a);
    expect(visitorHash("2026-12-06", "203.0.113.5", IPHONE, "s")).not.toBe(a);
    expect(visitorHash("2026-12-06", "203.0.113.5", BROWSER_UA, "other secret")).not.toBe(a);
    expect(a).not.toContain("203");
  });

  it("uses CONTACT_SECRET, then EDITOR_PASSWORD_HASH, then a per-process random secret", () => {
    expect(visitSecret({ CONTACT_SECRET: "c", EDITOR_PASSWORD_HASH: "e" })).toBe("c");
    expect(visitSecret({ EDITOR_PASSWORD_HASH: "e" })).toBe("e");
    const random = visitSecret({});
    expect(random).toMatch(/^[a-f0-9]{64}$/);
    expect(visitSecret({})).toBe(random);
  });

  it("uses the calendar day in India (IST, +05:30)", () => {
    expect(siteDay(new Date("2026-12-06T23:30:00+05:30"))).toBe("2026-12-06");
    expect(siteDay(new Date("2026-12-07T04:00:00+05:30"))).toBe("2026-12-07");
    expect(siteDay(new Date("2026-12-06T23:59:00+05:30"))).toBe("2026-12-06");
    expect(siteDay(new Date("2026-12-07T00:10:00+05:30"))).toBe("2026-12-07");
    expect(siteDay(new Date("2026-12-06T18:29:59Z"))).toBe("2026-12-06");
    expect(siteDay(new Date("2026-12-06T18:30:00Z"))).toBe("2026-12-07");
  });
});

describe("beacon body", () => {
  const host = "amankeshri.com";
  it("parses views and events", () => {
    expect(parseHitBody(JSON.stringify({ p: "/blogs/x?ref=1", r: "https://www.google.com/" }), host)).toEqual({ path: "/blogs/x", event: null, referrer: "google.com" });
    expect(parseHitBody(JSON.stringify({ p: "/", e: "kite_open", r: "https://google.com/" }), host)).toEqual({ path: "/", event: "kite_open", referrer: null });
  });

  it("rejects malformed, oversized or unexpected bodies", () => {
    for (const bad of ["", "nope", "[]", "null", "{}", JSON.stringify({ p: "/", ip: "1.2.3.4" }), JSON.stringify({ p: "/", e: "Bad Event" }), JSON.stringify({ p: "/write" }), JSON.stringify({ p: 5 })]) {
      expect(parseHitBody(bad, host), bad).toBeNull();
    }
  });
});

describe("availability", () => {
  it("validates state and note", () => {
    expect(parseAvailability({ state: "open" })).toEqual({ state: "open", note: "" });
    expect(parseAvailability({ state: "closed", note: "  Back in\nMarch.  " })).toEqual({ state: "closed", note: "Back in March." });
    for (const bad of [null, "open", { state: "busy" }, { state: "open", note: 5 }, { state: "open", note: "x".repeat(121) }]) expect(parseAvailability(bad)).toBeNull();
  });

  it("falls back to today's wording", () => {
    expect(availabilityLine({ state: "open", note: "" })).toBe("Open to select freelance projects.");
    expect(availabilityLine({ state: "closed", note: "" })).toBe("Not taking on new projects right now.");
    expect(availabilityLine({ state: "limited", note: "One slot in January." })).toBe("One slot in January.");
  });
});
