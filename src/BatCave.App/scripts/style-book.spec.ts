import { expect, test, type Page } from "@playwright/test";

test.use({
  contextOptions: {
    reducedMotion: "no-preference",
  },
});

const ALLOWED_FONT_SIZES = [12, 14, 16, 20, 26];
const ALLOWED_FONT_WEIGHTS = new Set([400, 500, 600]);
const ALLOWED_LINE_RATIOS = [1.15, 1.3, 1.45];
const ALLOWED_RADII = [4, 8, 12];
const ALLOWED_GAPS = [4, 8, 12, 16, 20, 24];
const ALLOWED_OPACITIES = [0.5, 0.7];
const ALLOWED_ICON_BOXES = [8, 14, 16, 20];
const ALLOWED_TILE_SIZES = [24, 28, 36];

interface AuditViolation {
  category: string;
  detail: string;
}

async function auditCurrentScreen(page: Page, screen: string): Promise<AuditViolation[]> {
  return page.evaluate(
    ({
      screenLabel,
      allowedFontSizes,
      allowedWeights,
      allowedLineRatios,
      allowedRadii,
      allowedGaps,
      allowedOpacities,
      allowedIconBoxes,
      allowedTileSizes,
    }) => {
      const violations: { category: string; detail: string }[] = [];
      const add = (category: string, detail: string) => {
        if (violations.length < 200)
          violations.push({ category, detail: `[${screenLabel}] ${detail}` });
      };

      const near = (val: number, list: number[], tol: number) =>
        list.some((target) => Math.abs(val - target) <= tol);

      const isVisible = (el: Element): boolean => {
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) {
          return false;
        }
        if (el.classList.contains("visually-hidden") || el.closest(".visually-hidden"))
          return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0.5 && rect.height > 0.5;
      };

      const vw = window.innerWidth;
      if (document.documentElement.scrollWidth > vw + 1) {
        add(
          "overflow",
          `document scrollWidth ${document.documentElement.scrollWidth}px > viewport ${vw}px`,
        );
      }

      const describe = (el: Element) => {
        const cls =
          typeof el.className === "string"
            ? el.className
                .trim()
                .split(/\s+/)
                .filter((c) => c && !c.startsWith("svelte-"))
                .slice(0, 3)
                .join(".")
            : "";
        return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`;
      };

      const elements = Array.from(document.querySelectorAll("*")).filter(isVisible);

      for (const el of elements) {
        const st = getComputedStyle(el);
        const tag = el.tagName.toLowerCase();
        const iden = describe(el);
        const rect = el.getBoundingClientRect();

        // 1. Typography: elements with direct non-empty text
        const directText = Array.from(el.childNodes)
          .filter(
            (node) =>
              node.nodeType === Node.TEXT_NODE && (node.textContent?.trim().length ?? 0) > 0,
          )
          .map((node) => node.textContent!.trim())
          .join(" ");

        if (directText) {
          const fs = Number.parseFloat(st.fontSize);
          if (!near(fs, allowedFontSizes, 0.3)) {
            add("font-size", `${iden} "${directText.slice(0, 28)}" rendered ${fs.toFixed(2)}px`);
          }
          const fw = Number.parseInt(st.fontWeight, 10);
          if (!allowedWeights.includes(fw)) {
            add("font-weight", `${iden} "${directText.slice(0, 28)}" rendered weight ${fw}`);
          }
          if (st.lineHeight === "normal") {
            add("line-height", `${iden} "${directText.slice(0, 28)}" has line-height: normal`);
          } else {
            const lh = Number.parseFloat(st.lineHeight);
            const ratio = lh / fs;
            if (!near(ratio, allowedLineRatios, 0.06)) {
              add(
                "line-height",
                `${iden} "${directText.slice(0, 28)}" ratio ${ratio.toFixed(2)} (${lh.toFixed(1)}/${fs.toFixed(1)})`,
              );
            }
          }

          // Formatting rules on visible text
          if (/\b\d{1,2}:\d{2}(?::\d{2})?\s?(?:AM|PM)\b/.test(directText)) {
            add("format-time", `${iden} uses 12-hour AM/PM time: "${directText}"`);
          }
          if (/(?:^|\s)--(?:\s|$)/.test(directText)) {
            add("format-dash", `${iden} uses "--" instead of "—": "${directText}"`);
          }
          if (/\.\.\./.test(directText)) {
            add("format-ellipsis", `${iden} uses "..." instead of "…": "${directText}"`);
          }
          if (/\b\d+(?:\.\d+)?(?:ms|s)\b/.test(directText) && !directText.includes("/s")) {
            add("format-unit", `${iden} missing space before unit: "${directText}"`);
          }
          if (/\b\d+[dhm]\b/.test(directText) && !/PID/i.test(directText) && tag === "dd") {
            add("format-duration", `${iden} missing space in duration: "${directText}"`);
          }
        }

        // 2. Border radius
        if (st.borderRadius && st.borderRadius !== "0px" && !el.closest(".chart-host")) {
          const radii = [
            st.borderTopLeftRadius,
            st.borderTopRightRadius,
            st.borderBottomRightRadius,
            st.borderBottomLeftRadius,
          ]
            .map((v) => Number.parseFloat(v))
            .filter((v) => v > 0);
          for (const rv of radii) {
            const isPill = rv >= Math.min(rect.width, rect.height) / 2 - 0.5 || rv >= 999;
            if (!isPill && !near(rv, allowedRadii, 0.3)) {
              add("border-radius", `${iden} rendered radius ${rv}px`);
              break;
            }
          }
        }

        // 3. Gaps
        if (st.display.includes("flex") || st.display.includes("grid")) {
          for (const [prop, raw] of [
            ["rowGap", st.rowGap],
            ["columnGap", st.columnGap],
          ] as const) {
            if (!raw || raw === "normal" || raw === "0px") continue;
            const g = Number.parseFloat(raw);
            if (g > 0 && !near(g, allowedGaps, 0.3)) {
              add("gap", `${iden} ${prop}=${g}px`);
            }
          }
        }

        // 4. Opacity (skip intentional hidden range input in chart plots)
        const op = Number.parseFloat(st.opacity);
        const isChartRange =
          tag === "input" && el.getAttribute("type") === "range" && el.closest(".plot");
        if (op < 1 && !isChartRange && !near(op, allowedOpacities, 0.02)) {
          add("opacity", `${iden} rendered opacity ${op}`);
        }

        // 5. Icon box scale (nominal CSS box so optical transforms are permitted) & process icon tile hierarchy
        if (
          tag === "svg" &&
          !el.closest(".chart-host") &&
          !el.closest(".plot") &&
          !el.closest(".history-track")
        ) {
          const w = Math.round(Number.parseFloat(st.width) * 10) / 10;
          const h = Math.round(Number.parseFloat(st.height) * 10) / 10;
          if (Math.abs(w - h) > 0.5 || !near(w, allowedIconBoxes, 0.5)) {
            add("icon-size", `svg inside ${describe(el.parentElement!)} rendered ${w}x${h}px`);
          }
        }
        if (el.classList.contains("process-icon")) {
          const w = Math.round(rect.width * 10) / 10;
          if (!near(w, allowedTileSizes, 0.5)) {
            add("process-tile", `${iden} rendered ${w}x${Math.round(rect.height)}px`);
          }
        }

        // 6. Control wrapping check (buttons, tabs, chips, labels, th, kbd, status badges)
        const isSingleLineControl =
          (tag === "button" &&
            !el.classList.contains("overview-resource-card") &&
            !el.classList.contains("mobile-card-select") &&
            !el.classList.contains("row") &&
            !el.classList.contains("member") &&
            !el.classList.contains("history-row") &&
            !el.closest(".overview-workload-list")) ||
          tag === "kbd" ||
          tag === "th" ||
          el.classList.contains("health-chip") ||
          el.classList.contains("card-status-tag") ||
          el.matches(".card-title-row > small") ||
          el.matches(".browse-controls label");

        if (isSingleLineControl) {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const tn = walker.currentNode;
            if (!tn.textContent?.trim()) continue;
            if (tn.parentElement?.closest(".visually-hidden")) continue;
            const range = document.createRange();
            range.selectNodeContents(tn);
            const rects = Array.from(range.getClientRects()).filter(
              (r) => r.width > 0.5 && r.height > 0.5,
            );
            const lines = new Set(rects.map((r) => Math.round(r.top / 3)));
            if (lines.size > 1) {
              add(
                "control-wrap",
                `${iden} wrapped to ${lines.size} lines: "${tn.textContent.trim().slice(0, 40)}"`,
              );
              break;
            }
          }
        }

        // 7. Icon + text vertical alignment (< 1.0px)
        const isIconTextPair =
          el.matches(
            "button, .resource-card-label, .health-chip, .monitoring-status, .brand-lockup, .sort-header, .browse-controls label, .history-row .metric, .reading > span, .mobile-group-expand, .drawer-section-title",
          ) &&
          !el.classList.contains("overview-resource-card") &&
          !el.classList.contains("mobile-card-select") &&
          !el.classList.contains("row") &&
          !el.classList.contains("member") &&
          !el.classList.contains("history-row") &&
          !el.closest(".overview-workload-list");

        if (isIconTextPair) {
          const icon = Array.from(el.children).find(
            (c) =>
              c.tagName.toLowerCase() === "svg" ||
              c.classList.contains("resource-icon") ||
              c.classList.contains("status-dot") ||
              c.classList.contains("sort-direction-icon") ||
              c.classList.contains("brand-mark") ||
              c.classList.contains("theme-family-swatch"),
          );
          if (icon && isVisible(icon)) {
            const iconRect = icon.getBoundingClientRect();
            const textRects: DOMRect[] = [];
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              const tn = walker.currentNode;
              if (!tn.textContent?.trim()) continue;
              if (icon.contains(tn)) continue;
              if (tn.parentElement?.closest(".visually-hidden")) continue;
              const range = document.createRange();
              range.selectNodeContents(tn);
              for (const tr of range.getClientRects()) {
                if (tr.width > 0.5 && tr.height > 0.5) textRects.push(tr);
              }
            }
            if (textRects.length > 0) {
              const minTop = Math.min(...textRects.map((t) => t.top));
              const maxBottom = Math.max(...textRects.map((t) => t.bottom));
              if (maxBottom - minTop < 32) {
                const delta = Math.abs(
                  (iconRect.top + iconRect.bottom) / 2 - (minTop + maxBottom) / 2,
                );
                if (delta >= 1.0) {
                  add(
                    "icon-align",
                    `${iden} "${el.textContent?.replace(/\s+/g, " ").trim().slice(0, 30)}" off-center by ${delta.toFixed(2)}px`,
                  );
                }
              }
            }
          }
        }

        // 8. Unstyled browser-default button check (black text or default grey chrome)
        if (tag === "button" && !el.closest(".chart-host")) {
          if (st.color === "rgb(0, 0, 0)" || st.backgroundColor === "rgb(239, 239, 239)") {
            add(
              "unstyled-button",
              `${iden} "${el.textContent?.trim().slice(0, 30)}" uses browser default chrome`,
            );
          }
        }
      }

      // 9. Chart X-axis duplicate timestamps check (MachineHistory & InspectionChart)
      for (const axis of document.querySelectorAll(".axis")) {
        if (!isVisible(axis)) continue;
        const axisSpans = Array.from(axis.querySelectorAll("span")).filter(isVisible);
        for (let i = 1; i < axisSpans.length; i += 1) {
          if (
            axisSpans[i].textContent?.trim() &&
            axisSpans[i].textContent?.trim() === axisSpans[i - 1].textContent?.trim()
          ) {
            add(
              "axis-duplicate",
              `Chart axis repeats timestamp "${axisSpans[i].textContent?.trim()}"`,
            );
            break;
          }
        }
      }

      // 9b. Instant old-content display: no entrance animations on panels or rows
      for (const el of document.querySelectorAll(
        "main, section, dialog, tr, .mobile-process-card, .strip",
      )) {
        if (!isVisible(el)) continue;
        const st = getComputedStyle(el);
        if (st.animationName && st.animationName !== "none") {
          add("entrance-anim", `${describe(el)} runs animation ${st.animationName}`);
        }
      }

      // 10. Sort idle affordance touch parity: never opacity: 0
      for (const idle of document.querySelectorAll(".sort-direction-icon.sort-idle")) {
        const st = getComputedStyle(idle);
        if (Number.parseFloat(st.opacity) === 0) {
          add("touch-parity", "Sortable column idle icon is opacity: 0 (invisible on touch)");
          break;
        }
      }

      // 11. Padding 4px rhythm check (excluding chart hosts and 2px tight inner paddings)
      const allowedPaddings = new Set([0, 2, 4, 8, 12, 16, 20, 24]);
      for (const el of elements) {
        if (el.closest(".chart-host") || el.closest(".plot") || el.closest(".history-track"))
          continue;
        const st = getComputedStyle(el);
        for (const side of [
          "paddingTop",
          "paddingRight",
          "paddingBottom",
          "paddingLeft",
        ] as const) {
          const val = Math.round(Number.parseFloat(st[side]) * 10) / 10;
          if (!allowedPaddings.has(val) && Math.abs(val - Math.round(val / 4) * 4) > 0.4) {
            add("padding-scale", `${describe(el)} ${side}=${val}px`);
            break;
          }
        }
      }

      // 12. Adjacent table/list header collision check
      for (const container of document.querySelectorAll(
        ".sample-processes .labels, .overview-columns",
      )) {
        if (!isVisible(container)) continue;
        const children = Array.from(container.children).filter(isVisible);
        for (let i = 1; i < children.length; i += 1) {
          const prev = children[i - 1].getBoundingClientRect();
          const curr = children[i].getBoundingClientRect();
          if (Math.abs(prev.top - curr.top) < 20 && prev.right > curr.left + 0.5) {
            add(
              "header-collision",
              `${describe(container)} child ${i - 1} collides with child ${i}`,
            );
          }
        }
      }

      // 13. Numeric table column header right-edge alignment vs first body row cell
      const table = document.querySelector(".attention-table");
      if (table && isVisible(table)) {
        const headers = Array.from(table.querySelectorAll("thead th.metric"));
        const firstRow = table.querySelector("tbody tr:not(:has(.empty-state))");
        if (firstRow) {
          const cells = Array.from(firstRow.querySelectorAll("td"));
          for (const th of headers) {
            const colIdx = Array.from(th.parentElement!.children).indexOf(th);
            const btn = th.querySelector(".sort-header");
            const td = cells[colIdx];
            if (btn && td && isVisible(btn) && isVisible(td)) {
              const btnRight = btn.getBoundingClientRect().right;
              const tdStyle = getComputedStyle(td);
              const tdContentRight =
                td.getBoundingClientRect().right - Number.parseFloat(tdStyle.paddingRight);
              if (Math.abs(btnRight - tdContentRight) > 1.5) {
                add(
                  "column-align",
                  `Explore header "${th.textContent?.trim()}" right=${btnRight.toFixed(1)} != cell content right=${tdContentRight.toFixed(1)}`,
                );
              }
            }
          }
        }
      }

      // 13b. Grid header-to-row alignment across History, GroupInspector (flattening display: contents), and Overview
      const gridItems = (el: Element): Element[] => {
        const items: Element[] = [];
        for (const child of Array.from(el.children)) {
          if (getComputedStyle(child).display === "contents") {
            items.push(...gridItems(child));
          } else if (isVisible(child)) {
            items.push(child);
          }
        }
        return items;
      };
      for (const pair of [
        { header: ".sample-processes .labels", row: ".sample-processes button.row", offset: 0 },
        { header: ".members .columns", row: ".members button.member", offset: 0 },
        { header: ".overview-columns", row: ".overview-workload-list > button", offset: 1 },
      ]) {
        const hdr = document.querySelector(pair.header);
        const row = document.querySelector(pair.row);
        if (!hdr || !row || !isVisible(hdr) || !isVisible(row)) continue;
        const hKids = gridItems(hdr);
        const rKids = gridItems(row);
        for (let i = 1; i < hKids.length; i += 1) {
          const rEl = rKids[i + pair.offset];
          if (!rEl) {
            add("grid-col-align", `${pair.header} col ${i} has no corresponding visible row cell`);
            continue;
          }
          const hRight = hKids[i].getBoundingClientRect().right;
          const rRight = rEl.getBoundingClientRect().right;
          if (Math.abs(hRight - rRight) > 1.5) {
            add(
              "grid-col-align",
              `${pair.header} col ${i} right=${hRight.toFixed(1)} != row right=${rRight.toFixed(1)}`,
            );
          }
        }
      }

      return violations;
    },
    {
      screenLabel: screen,
      allowedFontSizes: ALLOWED_FONT_SIZES,
      allowedWeights: Array.from(ALLOWED_FONT_WEIGHTS),
      allowedLineRatios: ALLOWED_LINE_RATIOS,
      allowedRadii: ALLOWED_RADII,
      allowedGaps: ALLOWED_GAPS,
      allowedOpacities: ALLOWED_OPACITIES,
      allowedIconBoxes: ALLOWED_ICON_BOXES,
      allowedTileSizes: ALLOWED_TILE_SIZES,
    },
  );
}

test("style book scales hold across views, drawers, states, light/dark, and odd widths", async ({
  page,
}) => {
  const allViolations: AuditViolation[] = [];

  for (const mode of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: mode });
    for (const width of [390, 820, 1100, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/?a11y=overview");
      await expect(page.locator(".app-header")).toBeVisible();
      allViolations.push(...(await auditCurrentScreen(page, `overview-${width}-${mode}`)));
    }
  }

  // Dense 180+ list in Explore across odd widths (dark)
  await page.emulateMedia({ colorScheme: "dark" });
  for (const width of [390, 820, 1100, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator(".app-header")).toBeVisible();
    await page.locator('[data-view="explore"]').click();
    await expect(page.locator(".explore-view")).toBeVisible();
    const expand = page.locator(".group-expand, .mobile-group-expand").first();
    if (await expand.count()) await expand.click();
    allViolations.push(...(await auditCurrentScreen(page, `explore-dense-${width}-dark`)));

    // Compact mobile list must never leak visually-hidden nodes into document scrollHeight
    if (width < 900) {
      const docHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      if (docHeight >= 2000) {
        allViolations.push({
          category: "mobile-scroll-leak",
          detail: `[explore-dense-${width}-dark] leaked document scrollHeight ${docHeight}px`,
        });
      }
    }
  }

  // History pinned + empty, Drawers (Process, Group, System, Settings, Diagnostics), Stale, Degraded
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const state of [
    "process",
    "group",
    "settings",
    "diagnostics",
    "stale",
    "degraded",
    "exited",
  ] as const) {
    await page.goto(`/?a11y=${state}`);
    await expect(page.locator(".app-header")).toBeVisible();
    if (state === "process") {
      const dialog = page.getByRole("dialog", { name: "Resource detail" });
      await dialog.getByRole("button", { name: "CPU history" }).click();
      await dialog.getByText("Technical details", { exact: true }).click();
    } else if (state === "diagnostics") {
      await page
        .getByRole("dialog", { name: "Diagnostics" })
        .getByText("Technical details", { exact: true })
        .click();
    } else if (state === "settings") {
      await page
        .getByRole("dialog", { name: "Settings" })
        .getByRole("button", { name: "Reset chart history" })
        .click();
    }
    allViolations.push(...(await auditCurrentScreen(page, `${state}-1440-dark`)));
  }

  // History live + pinned (with multiple samples) across desktop and phone
  await page.goto("/");
  await page.waitForTimeout(1300);
  await page.locator('[data-view="history"]').click();
  await expect(page.locator(".history-view")).toBeVisible();
  allViolations.push(...(await auditCurrentScreen(page, "history-live-1440-dark")));
  await page.locator(".history-track").first().click();
  await expect(page.locator(".sample-processes")).toBeVisible();
  allViolations.push(...(await auditCurrentScreen(page, "history-pinned-1440-dark")));
  await page.setViewportSize({ width: 390, height: 844 });
  allViolations.push(...(await auditCurrentScreen(page, "history-pinned-390-dark")));
  await page.setViewportSize({ width: 1440, height: 900 });

  // System details drawer
  await page.goto("/?a11y=overview");
  await page.getByRole("button", { name: "System details" }).click();
  await expect(page.getByRole("dialog", { name: "Resource detail" })).toBeVisible();
  allViolations.push(...(await auditCurrentScreen(page, "system-detail-1440-dark")));

  expect(
    allViolations,
    allViolations
      .slice(0, 40)
      .map((v) => `${v.category}: ${v.detail}`)
      .join("\n"),
  ).toEqual([]);
});

test("Swiss grid rail aligns across AppHeader, Overview, History, and Explore", async ({
  page,
}) => {
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?a11y=overview");
    const brandBox = await page
      .locator(".app-header-inner .brand-lockup")
      .boundingBox({ timeout: 2000 })
      .catch(() => null);
    const actionsBox = await page
      .locator(".app-header-inner .header-status-actions")
      .boundingBox({ timeout: 2000 })
      .catch(() => null);
    expect(brandBox, "AppHeader must use .app-header-inner shared rail").not.toBeNull();
    expect(actionsBox, "AppHeader must align status actions to right rail").not.toBeNull();
    const railLeft = brandBox!.x;
    const railRight = actionsBox!.x + actionsBox!.width;

    const overviewBox = (await page.locator(".overview-resources").boundingBox())!;
    expect(Math.abs(overviewBox.x - railLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(overviewBox.x + overviewBox.width - railRight)).toBeLessThanOrEqual(1);

    await page.locator('[data-view="history"]').click();
    const historyBox = (await page.locator(".history-view > header").boundingBox())!;
    expect(Math.abs(historyBox.x - railLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(historyBox.x + historyBox.width - railRight)).toBeLessThanOrEqual(1);

    await page.locator('[data-view="explore"]').click();
    const exploreBox = (await page.locator(".explore-heading").boundingBox())!;
    expect(Math.abs(exploreBox.x - railLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(exploreBox.x + exploreBox.width - railRight)).toBeLessThanOrEqual(1);
  }
});

test("same semantic level shares one design across drawers, segmented controls, and search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. All three drawers share close button box (36x36) and backdrop scrim
  const drawerCloseBoxes: { name: string; w: number; h: number }[] = [];
  for (const [state, label] of [
    ["settings", "Close settings"],
    ["diagnostics", "Close diagnostics"],
    ["process", "Close resource detail"],
  ] as const) {
    await page.goto(`/?a11y=${state}`);
    const closeBtn = page.getByRole("button", { name: label });
    const box = await closeBtn.boundingBox();
    expect(box).not.toBeNull();
    drawerCloseBoxes.push({ name: state, w: Math.round(box!.width), h: Math.round(box!.height) });
  }
  for (const b of drawerCloseBoxes) {
    expect(b.w, `${b.name} close button width`).toBe(36);
    expect(b.h, `${b.name} close button height`).toBe(36);
  }

  // 2. Settings appearance mode segmented control is styled identically to Explore's segmented control (36px shell, 32px inner tab)
  await page.goto("/?a11y=settings");
  const settingsSeg = await page.locator(".theme-mode-options button.active").evaluate((el) => {
    const st = getComputedStyle(el);
    return {
      bg: st.backgroundColor,
      color: st.color,
      h: Math.round(el.getBoundingClientRect().height),
      shellH: Math.round(el.parentElement!.getBoundingClientRect().height),
    };
  });
  await page.goto("/?a11y=overview");
  await page.locator('[data-view="explore"]').click();
  const exploreSeg = await page
    .locator(".process-command-bar .segmented button.active")
    .evaluate((el) => {
      const st = getComputedStyle(el);
      return {
        bg: st.backgroundColor,
        color: st.color,
        h: Math.round(el.getBoundingClientRect().height),
        shellH: Math.round(el.parentElement!.getBoundingClientRect().height),
      };
    });
  expect(settingsSeg).toEqual(exploreSeg);
  expect(exploreSeg.h, "Inner segmented tab height must be --control-sm (32px)").toBe(32);
  expect(exploreSeg.shellH, "Outer segmented shell height must be --control-md (36px)").toBe(36);

  // 3. Explore search and History search share height (36px) and icon
  const exploreSearch = await page.locator(".explore-search, .ui-search").first().boundingBox();
  await page.goto("/");
  await page.waitForTimeout(400);
  await page.locator('[data-view="history"]').click();
  await page.locator(".history-track").first().click();
  const historySearch = await page
    .locator(".sample-processes .ui-search")
    .boundingBox({ timeout: 2000 })
    .catch(() => null);
  expect(exploreSearch).not.toBeNull();
  expect(
    historySearch,
    "History process filter must use shared .ui-search component",
  ).not.toBeNull();
  expect(Math.round(exploreSearch!.height)).toBe(36);
  expect(Math.round(historySearch!.height)).toBe(36);
});

test("every enabled clickable control responds to hover", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const missingHover: string[] = [];

  async function checkContainerHover(scopeSelector: string, label: string) {
    const controls = await page
      .locator(
        `${scopeSelector} button:visible, ${scopeSelector} select:visible, ${scopeSelector} summary:visible`,
      )
      .all();
    for (const control of controls.slice(0, 30)) {
      if (await control.isDisabled().catch(() => false)) continue;
      const before = await control.evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          text: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 30),
          active: el.classList.contains("active") || el.getAttribute("aria-pressed") === "true",
          bg: s.backgroundColor,
          color: s.color,
          border: s.borderColor,
          td: s.textDecorationLine,
          bs: s.boxShadow,
        };
      });
      await control.hover();
      const after = await control.evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          bg: s.backgroundColor,
          color: s.color,
          border: s.borderColor,
          td: s.textDecorationLine,
          bs: s.boxShadow,
        };
      });
      const changed =
        before.bg !== after.bg ||
        before.color !== after.color ||
        before.border !== after.border ||
        before.td !== after.td ||
        before.bs !== after.bs;
      if (!changed && !before.active) {
        missingHover.push(`[${label}] ${before.tag} "${before.text}"`);
      }
    }
  }

  await page.goto("/?a11y=overview");
  await checkContainerHover(".app-header", "header");
  await checkContainerHover(".overview-view", "overview");

  await page.locator('[data-view="explore"]').click();
  await checkContainerHover(".explore-toolbar", "explore-toolbar");
  await checkContainerHover(".explore-heading", "explore-heading");

  await page.goto("/?a11y=settings");
  await checkContainerHover(".settings-drawer", "settings");

  await page.goto("/?a11y=diagnostics");
  await page
    .getByRole("dialog", { name: "Diagnostics" })
    .getByText("Technical details", { exact: true })
    .click();
  await checkContainerHover(".diagnostics-drawer", "diagnostics");

  await page.goto("/");
  await page.waitForTimeout(400);
  await page.locator('[data-view="history"]').click();
  await page.locator(".history-track").first().click();
  await checkContainerHover(".history-view > header", "history-header");
  await checkContainerHover(".sample-processes .labels", "history-sort");

  expect(missingHover, missingHover.join("\n")).toEqual([]);
});

test("truthful live state, compact empty panels, optical icon balance, and Canopy swatch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Paused monitoring shows truthful status in Header and empty History
  await page.goto("/?a11y=overview");
  await page.locator(".settings-action").click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  // Canopy swatch must not use rogue red border and switches accurately in light mode
  const canopyBorder = await settings
    .locator(".theme-family-canopy")
    .evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(canopyBorder).not.toBe("rgb(181, 45, 53)");
  await settings.locator(".theme-mode-options button", { hasText: "Light" }).click();
  await expect(page.locator(".app-shell")).toHaveAttribute("data-mode", "light");
  const canopyLightBg = await settings
    .locator(".theme-family-canopy")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(canopyLightBg).toBe("rgb(30, 95, 58)");
  await settings.locator(".theme-mode-options button", { hasText: "System" }).click();

  // Stale Overview status banner shows visible explanation copy and uses danger styling
  await page.goto("/?a11y=stale");
  const staleBanner = page.locator(".overview-status-copy");
  await expect(staleBanner).toBeVisible();
  await expect(staleBanner).toHaveClass(/\bdanger\b/);
  await expect(staleBanner.locator(".overview-attention p")).toContainText(
    "Measurements are stale",
  );
  await page.goto("/?a11y=overview");
  await page.locator(".settings-action").click();

  await settings.getByRole("button", { name: "Pause monitoring" }).click();
  await settings.getByRole("button", { name: "Reset chart history" }).click();
  await settings.getByRole("button", { name: "Confirm reset history" }).click();
  await page.keyboard.press("Escape");

  await expect(page.locator(".health-chip")).toContainText("Monitoring paused");
  await page.locator('[data-view="history"]').click();
  await expect(page.locator(".history-view")).not.toContainText("Waiting for a sample");
  await expect(page.locator(".history-view")).toContainText(/paused/i);

  // 2. Empty Explore table does not stretch to full viewport height
  await page.locator('[data-view="explore"]').click();
  await page.locator('input[type="checkbox"]').uncheck();
  await page.locator("#process-search").fill("zzzz_empty_state_check");
  await page.locator("#process-search").press("Enter");
  const tableWrap = await page.locator(".attention-table-wrap").boundingBox();
  expect(tableWrap).not.toBeNull();
  expect(tableWrap!.height, "Empty Explore table should stay compact").toBeLessThan(260);
  const emptyAlign = await page
    .locator(".attention-table .empty-state")
    .evaluate((el) => getComputedStyle(el).textAlign);
  expect(emptyAlign).toBe("center");

  // 3. Overview 4 resource icons have balanced optical visual weight (true SVG path ink bounds)
  await page.goto("/?a11y=overview");
  const iconAreas = await page
    .locator(".overview-resource-card .resource-icon svg")
    .evaluateAll((svgs) =>
      svgs.map((el) => {
        const svg = el as SVGSVGElement;
        const vb = svg.viewBox.baseVal;
        const rect = svg.getBoundingClientRect();
        const shapes = Array.from(
          svg.querySelectorAll(
            "path, circle, ellipse, line, polyline, polygon, rect:not([fill='none'])",
          ),
        ) as SVGGraphicsElement[];
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        for (const shape of shapes) {
          const b = shape.getBBox();
          if (b.width <= 0 && b.height <= 0) continue;
          minX = Math.min(minX, b.x);
          minY = Math.min(minY, b.y);
          maxX = Math.max(maxX, b.x + b.width);
          maxY = Math.max(maxY, b.y + b.height);
        }
        const visW = ((maxX - minX) / vb.width) * rect.width;
        const visH = ((maxY - minY) / vb.height) * rect.height;
        return Math.sqrt(visW * visH);
      }),
    );
  expect(iconAreas.length).toBe(4);
  const ratio = Math.max(...iconAreas) / Math.min(...iconAreas);
  expect(
    ratio,
    `Overview resource icon optical size ratio ${ratio.toFixed(2)} (${iconAreas.map((n) => n.toFixed(1)).join(", ")})`,
  ).toBeLessThanOrEqual(1.12);
});

test("keyboard focus rings never clip or double, ungrouped table omits gutter, and all 8 themes meet rendered contrast", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Focus-visible clipping (all 4 edges) & double-ring check on desktop table (1440px) AND mobile cards (390px)
  const checkFocusSweep = async (width: number, height: number, steps: number) => {
    await page.setViewportSize({ width, height });
    await page.goto("/?a11y=overview");
    await page.locator('[data-view="explore"]').click();
    await expect(page.locator(".explore-view")).toBeVisible();
    const faults: string[] = [];
    for (let i = 0; i < steps; i += 1) {
      await page.keyboard.press("Tab");
      const check = await page.evaluate((vw) => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const st = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const ow = Number.parseFloat(st.outlineWidth) || 0;
        const oo = Number.parseFloat(st.outlineOffset) || 0;
        if (
          el.closest(".ui-search") &&
          el.tagName.toLowerCase() === "input" &&
          ow > 0 &&
          st.outlineStyle !== "none"
        ) {
          return `[${vw}] double focus ring on search input`;
        }
        const pad = ow + Math.max(0, oo);
        if (pad > 0 && st.outlineStyle !== "none") {
          let p = el.parentElement;
          while (p && p !== document.documentElement) {
            const ps = getComputedStyle(p);
            if (ps.overflowX === "hidden" || ps.overflowY === "hidden") {
              const pr = p.getBoundingClientRect();
              if (
                r.top >= pr.top - 1 &&
                r.bottom <= pr.bottom + 1 &&
                r.left >= pr.left - 1 &&
                r.right <= pr.right + 1 &&
                (r.top - pad < pr.top - 1 ||
                  r.bottom + pad > pr.bottom + 1 ||
                  r.left - pad < pr.left - 1 ||
                  r.right + pad > pr.right + 1)
              ) {
                return `[${vw}] ${el.tagName.toLowerCase()}.${el.className} focus ring clipped by ${p.tagName.toLowerCase()}.${p.className}`;
              }
            }
            p = p.parentElement;
          }
        }
        return null;
      }, width);
      if (check) faults.push(check);
    }
    return faults;
  };
  const focusFaults = [
    ...(await checkFocusSweep(1440, 900, 24)),
    ...(await checkFocusSweep(390, 844, 24)),
  ];
  expect(focusFaults, focusFaults.join("\n")).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?a11y=overview");
  await page.locator('[data-view="explore"]').click();

  // 2. Ungrouped Explore table omits empty hierarchy gutter
  await page.locator(".group-toggle input").uncheck();
  await expect(page.locator(".attention-table .hierarchy-gutter")).toHaveCount(0);

  // 3. Rendered WCAG AA contrast across all 4 theme families x light & dark (Settings, Overview, Explore, Diagnostics, Process copy banner)
  await page.emulateMedia({ reducedMotion: "reduce" });
  const contrastFaults: string[] = [];
  const collectContrastFaults = async (tag: string) =>
    page.evaluate((screenTag) => {
      const out: string[] = [];
      const parse = (s: string) => {
        const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
      };
      const blend = (
        fg: { r: number; g: number; b: number; a: number },
        bg: { r: number; g: number; b: number; a: number },
      ) => ({
        r: fg.r * fg.a + bg.r * (1 - fg.a),
        g: fg.g * fg.a + bg.g * (1 - fg.a),
        b: fg.b * fg.a + bg.b * (1 - fg.a),
        a: 1,
      });
      const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
        const f = (c: number) => {
          const s = c / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (
        c1: { r: number; g: number; b: number },
        c2: { r: number; g: number; b: number },
      ) => {
        const l1 = lum(c1);
        const l2 = lum(c2);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };
      const effBg = (el: Element) => {
        const stack: { r: number; g: number; b: number; a: number }[] = [];
        let cur: Element | null = el;
        while (cur) {
          const bg = parse(getComputedStyle(cur).backgroundColor);
          if (bg && bg.a > 0) stack.push(bg);
          cur = cur.parentElement;
        }
        let res = { r: 17, g: 20, b: 23, a: 1 };
        for (let i = stack.length - 1; i >= 0; i -= 1) res = blend(stack[i], res);
        return res;
      };
      for (const el of document.querySelectorAll("*")) {
        const st = getComputedStyle(el);
        if (
          st.display === "none" ||
          st.visibility === "hidden" ||
          Number(st.opacity) < 0.9 ||
          el.closest(".visually-hidden") ||
          el.closest(":disabled")
        ) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) continue;
        const text = Array.from(el.childNodes)
          .filter((n) => n.nodeType === 3 && n.textContent?.trim())
          .map((n) => n.textContent!.trim())
          .join(" ");
        if (!text) continue;
        const fg = parse(st.color);
        if (!fg) continue;
        const bg = effBg(el);
        const r = ratio(fg.a < 1 ? blend(fg, bg) : fg, bg);
        const fs = Number.parseFloat(st.fontSize);
        const fw = Number.parseInt(st.fontWeight, 10);
        const min = fs >= 24 || (fs >= 18.66 && fw >= 600) ? 3.0 : 4.5;
        if (r < min - 0.05) {
          out.push(`[${screenTag}] "${text.slice(0, 24)}" contrast ${r.toFixed(2)} < ${min}`);
        }
      }
      return out;
    }, tag);

  for (const mode of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
    for (const family of ["cave", "aurora", "ember", "canopy"] as const) {
      await page.goto("/?a11y=settings");
      await page.locator(`.theme-family-grid button:has(.theme-family-${family})`).click();
      await page
        .locator(".theme-mode-options button", { hasText: mode === "dark" ? "Dark" : "Light" })
        .click();
      await expect(page.locator(".app-shell")).toHaveAttribute("data-theme", family);
      await expect(page.locator(".app-shell")).toHaveAttribute("data-mode", mode);
      contrastFaults.push(...(await collectContrastFaults(`${family}-${mode}-settings`)));

      await page.keyboard.press("Escape");
      contrastFaults.push(...(await collectContrastFaults(`${family}-${mode}-overview`)));

      await page.locator('[data-view="explore"]').click();
      contrastFaults.push(...(await collectContrastFaults(`${family}-${mode}-explore`)));

      if (family === "cave" && mode === "light") {
        await page.locator(".health-chip").click();
        await expect(page.getByRole("dialog", { name: "Diagnostics" })).toBeVisible();
        contrastFaults.push(...(await collectContrastFaults(`${family}-${mode}-diagnostics`)));
        await page.keyboard.press("Escape");

        await page.locator(".process-button").first().click();
        await expect(page.getByRole("dialog", { name: "Resource detail" })).toBeVisible();
        await page.getByRole("button", { name: /Copy workload/ }).click();
        await expect(page.locator(".copy-status")).toBeVisible();
        contrastFaults.push(...(await collectContrastFaults(`${family}-${mode}-copy-banner`)));
      }
    }
  }
  expect(contrastFaults, contrastFaults.slice(0, 20).join("\n")).toEqual([]);

  // 4. Zero header jitter across primary view switches & Explore zero-shift when "Update order" appears
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/?a11y=overview");
  const navBefore = (await page.locator(".view-navigation").boundingBox())!;
  for (const view of ["history", "explore", "overview"] as const) {
    await page.locator(`[data-view="${view}"]`).click();
    const navAfter = (await page.locator(".view-navigation").boundingBox())!;
    expect(
      Math.abs(navAfter.width - navBefore.width),
      `nav width shifted on ${view}`,
    ).toBeLessThanOrEqual(0.5);
    expect(Math.abs(navAfter.x - navBefore.x), `nav x shifted on ${view}`).toBeLessThanOrEqual(0.5);
  }

  // Hover live Explore table until "Update order" appears — SegmentedControl & table top must NOT shift
  await page.goto("/");
  await page.locator('[data-view="explore"]').click();
  await expect(page.locator(".attention-table")).toBeVisible();
  const segBefore = (await page.locator(".process-command-bar .ui-segmented").boundingBox())!;
  const tableBefore = (await page.locator(".attention-table-wrap").boundingBox())!;
  await page.locator(".attention-table tbody tr").first().hover();
  await expect(page.locator(".ranking-update:not(.ranking-update-idle)")).toBeVisible({
    timeout: 4000,
  });
  const segAfter = (await page.locator(".process-command-bar .ui-segmented").boundingBox())!;
  const tableAfter = (await page.locator(".attention-table-wrap").boundingBox())!;
  expect(
    Math.abs(segAfter.x - segBefore.x),
    "SegmentedControl shifted when Update order appeared",
  ).toBeLessThanOrEqual(0.5);
  expect(
    Math.abs(tableAfter.y - tableBefore.y),
    "Table shifted vertically when Update order appeared",
  ).toBeLessThanOrEqual(0.5);

  // 5. >= 32px minimum touch target height across Overview, Explore, Settings, Diagnostics, and pinned InspectionChart ("Show latest") at 390px
  await page.setViewportSize({ width: 390, height: 844 });
  const checkMinTarget = async (label: string) => {
    const smallest = await page.evaluate(() => {
      const root = document.querySelector("dialog[open]") ?? document;
      const items = Array.from(root.querySelectorAll("button, select, summary"))
        .filter((el) => {
          const st = getComputedStyle(el);
          return (
            st.display !== "none" &&
            st.visibility !== "hidden" &&
            !el.classList.contains("history-track") &&
            !el.closest(".visually-hidden") &&
            el.getBoundingClientRect().width > 1
          );
        })
        .map((el) => ({
          h: el.getBoundingClientRect().height,
          txt: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24),
        }));
      items.sort((a, b) => a.h - b.h);
      return items[0] ?? { h: 99, txt: "" };
    });
    expect(
      smallest.h,
      `[${label}] control "${smallest.txt}" height ${smallest.h.toFixed(1)}px < 32px`,
    ).toBeGreaterThanOrEqual(31.5);
  };

  await page.goto("/?a11y=overview");
  await checkMinTarget("390-overview");
  await page.locator('[data-view="explore"]').click();
  await checkMinTarget("390-explore");
  await page.goto("/?a11y=settings");
  await checkMinTarget("390-settings");
  await page.goto("/?a11y=diagnostics");
  await checkMinTarget("390-diagnostics");
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.locator('[data-view="history"]').click();
  await page.locator(".history-track").first().click();
  await expect(page.locator(".sample-processes")).toBeVisible();
  await checkMinTarget("390-history-pinned");
  await page.locator('[data-view="overview"]').click();
  await page.locator(".overview-workload-list > button").first().click();
  await expect(page.getByRole("dialog", { name: "Resource detail" })).toBeVisible();
  const slider = page.locator('.plot input[type="range"]').first();
  if (await slider.count()) {
    await slider.evaluate((el: HTMLInputElement) => {
      el.value = "0";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  await expect(page.locator(".history-latest-btn")).toBeVisible();
  await checkMinTarget("390-detail-pinned");
});
