import { expect, test } from "@playwright/test";

// What a link preview, a search engine and a crawler read from the built page.

test("the page carries a canonical link and the preview card tags", async ({
  page,
}) => {
  await page.goto("/");
  const meta = async (selector: string) =>
    page.locator(selector).first().getAttribute("content");

  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href");
  expect(canonical).toMatch(/^https:\/\/.+\/$/);
  expect(await meta('meta[property="og:url"]')).toBe(canonical);
  expect(await meta('meta[property="og:title"]')).toBeTruthy();
  expect(await meta('meta[property="og:description"]')).toBeTruthy();
  expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");

  // the card image is an absolute address, and the file is served
  const image = await meta('meta[property="og:image"]');
  expect(image).toMatch(/^https:\/\/.+\/og\.png$/);
  const served = await page.request.get("/og.png");
  expect(served.ok()).toBe(true);
  expect(served.headers()["content-type"]).toContain("image/png");
});

test("robots.txt points at a sitemap that lists the public pages", async ({
  request,
}) => {
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  const text = await robots.text();
  expect(text).toMatch(/^User-agent: \*/m);
  const sitemapUrl = /^Sitemap: (\S+)$/m.exec(text)?.[1];
  expect(sitemapUrl).toMatch(/\/sitemap\.xml$/);

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const xml = await sitemap.text();
  expect(xml).toContain("<urlset");
  expect(xml).toMatch(/<loc>https:\/\/[^<]+\/<\/loc>/);
});
