import {
    test, expect, Page,
} from '@playwright/test';
import {
    getUrl,
    loadSpecification,
    loadDataflow,
    openSettingsPanel,
} from './config.js';

async function expectNoErrors(page: Page) {
    const loading = page.locator('.loading-screen');
    await loading.waitFor({ state: 'hidden' });
    await expect(loading).not.toBeVisible();
    const notifications = page.locator(
        '.notifications > .panel > ul > *:not(:has(.info))',
    );
    const count = await notifications.count();
    expect(count).toBe(0);
}

test('Autolayout test', async ({ page }) => {
    await page.goto(getUrl());

    await loadSpecification(page, 'sample-network-specification.json');
    await expectNoErrors(page);
    await loadDataflow(page, 'sample-network-dataflow.json');
    await expectNoErrors(page);

    const elements = await page.locator('.baklava-node').all();

    // If the autolayout is not triggered all the nodes are stacked on top of each other.
    const differ = (await Promise.all(elements.map((li) => li.boundingBox())))
        .filter((bb) => bb !== null)
        .some((bb, _, boxes) => bb.x !== boxes[0].x || bb.y !== boxes[0].y);
    expect(differ).toBe(true);
});

test('Autolayout interface switching test', async ({ page }) => {
    await page.goto(getUrl());

    await loadSpecification(page, 'sample-network-specification.json');
    await expectNoErrors(page);
    await loadDataflow(page, 'sample-network-dataflow.json');
    await expectNoErrors(page);

    await openSettingsPanel(page);

    const aLeft = await page.locator('.__inputs > .baklava-node-interface').count();
    const aRight = await page.locator('.__outputs > .baklava-node-interface').count();

    await page.getByText('Swap interfaces after autolayout').click();
    await page.getByRole('button', { name: 'Apply autolayout' }).click();

    const bLeft = await page.locator('.__inputs > .baklava-node-interface').count();
    const bRight = await page.locator('.__outputs > .baklava-node-interface').count();

    await page.getByText('Swap interfaces after autolayout').click();
    await page.getByRole('button', { name: 'Apply autolayout' }).click();

    const cLeft = await page.locator('.__inputs > .baklava-node-interface').count();
    const cRight = await page.locator('.__outputs > .baklava-node-interface').count();

    expect(aLeft).toBe(bLeft);
    expect(aRight).toBe(bRight);
    expect(aLeft).not.toBe(cLeft);
    expect(aRight).not.toBe(cRight);
});
