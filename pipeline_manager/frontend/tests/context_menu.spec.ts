import { test, expect, Page } from '@playwright/test';
import {
    getContextMenu, getNode, getUrl, loadSpecification, loadDataflow,
} from './config.js';

async function openConnectionContextMenu(page: Page, nodeName: string) {
    const node = await getNode(page, nodeName);
    const outputPort = node.locator('.__content .__interfaces .__outputs .__port');
    const interfaceLocation = await outputPort.boundingBox() ?? { x: 0, y: 0 };
    const shiftToConnectionInPx = 50;
    await page.mouse.click(
        interfaceLocation.x + shiftToConnectionInPx,
        interfaceLocation.y + interfaceLocation.height / 2,
        { button: 'right' },
    );
}

test('connection context menu: add description', async ({ page }) => {
    await page.goto(getUrl());
    await openConnectionContextMenu(page, 'Morphological operation');

    const connection = page.locator('.custom-connections-container > g').last();
    const description = connection.locator('.description-rect');
    await expect(description).not.toBeVisible();

    const contextMenuOption = getContextMenu(page).getByText('Add description');
    await contextMenuOption.click();

    const input = connection.locator('.description-textarea');
    await expect(input).toBeVisible();
    await input.type('new');
    await page.mouse.click(0, 0);
    await expect(description).toBeVisible();
});

test('connection context menu: remove description', async ({ page }) => {
    await page.goto(getUrl());
    await openConnectionContextMenu(page, 'LoadVideo');

    const connection = page.locator('.custom-connections-container > g').first();
    const description = connection.locator('.description-rect');
    await expect(description).toBeVisible();

    const contextMenuOption = getContextMenu(page).getByText('Remove description');
    await contextMenuOption.click();
    await expect(description).not.toBeVisible();
});

test('connection context menu: add anchor', async ({ page }) => {
    await page.goto(getUrl());
    await openConnectionContextMenu(page, 'LoadVideo');

    const connection = page.locator('.custom-connections-container > g').first();
    const anchor = connection.locator('.anchor');
    await expect(anchor).not.toBeVisible();

    const contextMenuOption = getContextMenu(page).getByText('Add anchor');
    await contextMenuOption.click();
    await expect(anchor).toBeVisible();
});

test('connection context menu: remove anchor', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-multiple-io-specification.json');
    await loadDataflow(page, 'sample-multiple-io-dataflow.json');

    const connection = page.locator('.custom-connections-container > g').first();
    const anchor = connection.locator('.anchor');
    await expect(anchor).toBeVisible();
    await anchor.click({ button: 'right' });

    const contextMenuOption = getContextMenu(page).getByText('Remove anchor');
    await contextMenuOption.click();
    await expect(anchor).not.toBeVisible();
});

test('connection context menu: remove connection', async ({ page }) => {
    await page.goto(getUrl());
    await openConnectionContextMenu(page, 'LoadVideo');

    const connections = page.locator('.custom-connections-container > g');
    await expect(connections).toHaveCount(6);

    const contextMenuOption = getContextMenu(page).getByText('Remove connection');
    await contextMenuOption.click();
    await expect(connections).toHaveCount(5);
});
