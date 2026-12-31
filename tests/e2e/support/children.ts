/** Choosing a child in the browser: since decision D5 it takes the child's three secret pictures. */
import type { Page } from "playwright";

const card = (page: Page) => page.getByRole("region", { name: "Who is playing?" });

export async function tapPictures(page: Page, pictures: readonly string[]) {
  for (const name of pictures) await card(page).getByRole("button", { name, exact: true }).click();
}

/** Choose a child in the parent area (by the option's value) and tap their pictures. */
export async function openChild(page: Page, childId: string, pictures: readonly string[]) {
  await page.getByRole("combobox", { name: "Child" }).selectOption(childId);
  await tapPictures(page, pictures);
  await card(page).waitFor({ state: "detached" });
}
