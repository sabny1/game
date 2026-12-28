// Shops from a link say so, right under their name. The demo shops do not.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});
const WARNING = "not checked by Ngalamverse";
async function panels(search: string) {
  vi.stubGlobal("location", { search });
  const [{ Counter }, { Fitting }] = [await import("../src/ui/Counter.tsx"), await import("../src/ui/Fitting.tsx")];
  return [Counter, Fitting].map((panel) => renderToStaticMarkup(createElement(panel)));
}

it("marks a shop that came with a link", async () => {
  const [coffee, clothes] = await panels("?shop=4321&toko=8765");
  expect(coffee).toContain(`Shop 4321 from a link, ${WARNING}`);
  expect(clothes).toContain(`Shop 8765 from a link, ${WARNING}`);
}, 90_000);

it("leaves the demo shops as they are, also when the link names them", async () => {
  for (const html of await panels("")) expect(html).not.toContain(WARNING);
  vi.resetModules();
  const [{ deployment }, { tokoDeployment }] = [await import("../src/config/kedai.ts"), await import("../src/config/toko.ts")];
  for (const html of await panels(`?shop=${deployment.shopId}&toko=${tokoDeployment.shopId}`)) expect(html).not.toContain(WARNING);
}, 90_000);
