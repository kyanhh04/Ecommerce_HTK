/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_COLORS,
  getThemeContrastViolations,
} from "../../src/features/user/theme";

describe("theme WCAG contrast validation", () => {
  it("passes all pairs for DEFAULT_THEME_COLORS", () => {
    expect(getThemeContrastViolations(DEFAULT_THEME_COLORS)).toEqual([]);
  });

  it("flags low-contrast pairs below 4.5:1", () => {
    const violations = getThemeContrastViolations({
      ...DEFAULT_THEME_COLORS,
      brandPrimary: "#CCFBF1",
    });
    expect(
      violations.some(
        (v) => v.foreground === "brandPrimary" && v.background === "surface",
      ),
    ).toBe(true);
    expect(
      violations.some(
        (v) => v.foreground === "textOnAction" && v.background === "brandPrimary",
      ),
    ).toBe(true);
  });
});
