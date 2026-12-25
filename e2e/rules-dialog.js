/** The rules are eight exercises in one dialog. These open a step by its number, and close the dialog. */
export async function openLesson(page, step) {
  if (!(await page.locator('#rules-dialog').evaluate((dialog) => dialog.open))) await page.locator('header [data-open-rules]').click();
  for (let current = await currentStep(page); current < step; current += 1) await page.locator('.rules-next').click();
}

export async function closeRules(page) {
  await page.locator('#rules-dialog .dialog-close').click();
}

const currentStep = (page) => page.locator('#rules-dialog .steps i').evaluateAll((steps) => steps.findIndex((each) => 'now' in each.dataset) + 1);
