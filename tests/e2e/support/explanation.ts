/** Explanations start with word tiles (docs/briefs/sentence-builder.md); these tests type theirs. */
import type { Page } from "playwright";

export async function writeInstead(page: Page) {
  const box = page.getByPlaceholder("Write your explanation...");
  const link = page.getByRole("button", { name: "I will write it myself" });
  await box.or(link).first().waitFor();
  if (await link.isVisible()) await link.click();
}
