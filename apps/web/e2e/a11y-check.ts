import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

// Automatic accessibility checks (WCAG 2.1 A and AA) on every main page, with axe-core.
// Serious and critical problems fail the test; the list of any problem is printed.
export async function checkA11y(page: Page, what: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    bad.map((v) => `${what}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target).join(', ')}`),
  ).toEqual([]);
}
