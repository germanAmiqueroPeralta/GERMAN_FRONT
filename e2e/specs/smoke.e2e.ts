import { expect, test } from "@playwright/test";
import { login, USERS } from "../helpers/auth";

test.describe("Humo: la aplicación levanta y cada rol puede entrar", () => {
  for (const who of Object.keys(USERS) as (keyof typeof USERS)[]) {
    test(`${who} inicia sesión y llega al panel`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await login(page, who);
      await expect(page.getByRole("navigation").first()).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
});
