// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "bun:test";
import { catalog, language } from "./text";

test("language preference and named values work identically in both catalogs", () => {
  expect(language(["ja-JP", "de-CH", "en"])).toBe("de");
  expect(language(["en-AU", "de-CH"])).toBe("en");
  expect(language(["fr"])).toBe("en");
  const values = (s: string) => s.match(/\{\w+\}/g)?.sort() ?? [];
  for (const key of Object.keys(catalog.de) as (keyof typeof catalog.de)[]) {
    expect(catalog.en[key]).toBeTruthy();
    expect(values(catalog.de[key])).toEqual(values(catalog.en[key]));
  }
});
