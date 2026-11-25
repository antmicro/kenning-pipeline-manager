import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
    getContextMenu, getNode, getPathToJsonFile, getUrl, loadDataflow, openFileChooser,
} from './config.js';

async function enableReadOnly(spec) {
    const filePath = getPathToJsonFile(spec);
    const outFilePath = `/tmp/readonly${crypto.randomBytes(4).readUInt32LE(0)}.json`;

    const data = await fs.readFile(filePath);
    const specification = JSON.parse(data);
    if (!Object.hasOwn(specification, 'metadata')) {
        specification.metadata = {};
    }
    specification.metadata.readonly = true;
    await fs.writeFile(outFilePath, JSON.stringify(specification));
    return outFilePath;
}

test('empty settings panel', async ({ page }) => {
    await page.goto(getUrl());
    const fileName = await enableReadOnly('sample-bus-specification.json');
    const fileChooser = await openFileChooser(page, 'specification');
    await fileChooser.setFiles(fileName);

    const settingsButton = page.getByText('Show settings').locator('..').locator('..');
    expect(settingsButton).not.toBeVisible();
});

test('settings panel with only layers', async ({ page }) => {
    await page.goto(getUrl());
    const fileName = await enableReadOnly('sample-specification.json');
    const fileChooser = await openFileChooser(page, 'specification');
    await fileChooser.setFiles(fileName);

    const settingsButton = page.getByText('Show settings').locator('..').locator('..');
    expect(settingsButton).toBeVisible();

    await settingsButton.click();
    const settingPanel = page.locator('.settings-panel .panel > div');
    expect(await settingPanel.count()).toBe(1);
});

test('read only node context menu', async ({ page }) => {
    await page.goto(getUrl());
    const fileName = await enableReadOnly('sample-specification.json');
    const fileChooser = await openFileChooser(page, 'specification');
    await fileChooser.setFiles(fileName);
    await loadDataflow(page, 'sample-dataflow.json');

    // Right-click on the node's title.
    const node = getNode(page, 'LoadVideo');
    const nodeTitle = node.locator('.__title');
    await nodeTitle.click({ button: 'right' });
    const menu = getContextMenu(page);
    await menu.waitFor();

    // Menu should only have details.
    expect(await menu.filter({ hasText: 'Details' }).count()).toBeGreaterThan(0);
    expect(await menu.filter({ hasText: 'Configure' }).count()).toBe(0);
});

test('read only connection context menu', async ({ page }) => {
    await page.goto(getUrl());
    const fileName = await enableReadOnly('sample-specification.json');
    const fileChooser = await openFileChooser(page, 'specification');
    await fileChooser.setFiles(fileName);
    await loadDataflow(page, 'sample-dataflow.json');

    // Right-click on a connection.
    const node = getNode(page, 'LoadVideo');
    const outputPort = node.locator('.__content .__interfaces .__outputs .__port');
    const interfaceLocation = await outputPort.boundingBox() ?? { x: 0, y: 0 };
    const shiftToConnectionInPx = 50;
    await page.mouse.click(
        interfaceLocation.x + shiftToConnectionInPx,
        interfaceLocation.y + interfaceLocation.height / 2,
        { button: 'right' },
    );

    const menu = getContextMenu(page);
    expect(menu).not.toBeVisible();
});
