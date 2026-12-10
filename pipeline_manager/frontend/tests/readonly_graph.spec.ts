import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
    getContextMenu, getNode, getPathToJsonFile, getUrl, loadDataflow, openFileChooser,
    saveFileAs,
} from './config.js';
import { callFrontendRPC } from './utils/endpoints';

const nodesTab = (page) => page.locator('.baklava-node-palette .tab')
    .getByText('Nodes', { exact: true });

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

test('readonly subgraph locks its structure and the graphs nested in it', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await page.waitForSelector('.logo');
    const specification = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-specification.json'), 'utf-8'),
    );
    const dataflow = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-dataflow.json'), 'utf-8'),
    );
    // The dataflow instantiates this template, so the instance inherits the flag.
    specification.graphs.find((graph) => graph.name === 'Test subgraph #2').readonly = true;
    specification.nodes.find((node) => node.name === 'Test node #2').properties.push(
        { name: 'Docs', type: 'button-url', default: 'about:blank' },
    );
    const loaded = await callFrontendRPC(page, 'specification_graph_change', {
        specification, dataflow,
    });
    expect(loaded.error).toBeUndefined();

    const menu = getContextMenu(page);
    const palette = nodesTab(page);
    const nodes = (name: string) => page.locator('.baklava-node').filter({ hasText: name });
    const enter = async (name: string) => {
        await nodes(name).first().locator('.__title').click({ button: 'right' });
        await menu.getByText('Go to graph', { exact: true }).click();
    };

    // Locked graphs hide the Nodes tab of the palette. Node counts tell the graphs apart.
    await expect(palette).toBeVisible();
    await expect(page.getByTitle('Read-only graph')).toHaveCount(0);
    await enter('Test subgraph #2');
    await expect(nodes('Test subgraph #1')).toHaveCount(3);
    await expect(palette).toBeHidden();
    await expect(page.getByTitle('Read-only graph')).toBeVisible();
    await expect(page.locator('.baklava-node-palette .tab').getByText('Graphs')).toBeVisible();
    await expect(page.getByLabel('node-palette')).toBeVisible();
    const select = nodes('Test node #2').locator('.baklava-select');
    await select.click({ force: true });
    await expect(select).not.toHaveClass(/--open/);
    const popup = page.context().waitForEvent('page');
    await nodes('Test node #2').getByRole('button', { name: 'Docs' }).click();
    await popup;
    await enter('Test subgraph #1');
    await expect(nodes('Test subgraph #1')).toHaveCount(0);
    await expect(palette).toBeHidden();
    await callFrontendRPC(page, 'return_from_subgraph');
    await expect(nodes('Test subgraph #1')).toHaveCount(3);
    await expect(palette).toBeHidden();
    await callFrontendRPC(page, 'return_from_subgraph');
    await expect(nodes('Test subgraph #2')).toHaveCount(1);
    await expect(palette).toBeVisible();

    // A subgraph stored in the dataflow keeps the flag across loading and saving.
    const stored = structuredClone(
        specification.graphs.find((graph) => graph.name === 'Test subgraph #1'),
    );
    stored.id = 'stored-readonly-graph';
    stored.readonly = true;
    dataflow.graphs.push(stored);
    dataflow.graphs[0].nodes.find((node) => node.name === 'Test subgraph #1').subgraph = stored.id;
    expect((await callFrontendRPC(page, 'graph_change', { dataflow })).error).toBeUndefined();
    await enter('Test subgraph #1');
    await expect(nodes('Test subgraph #1')).toHaveCount(0);
    await expect(palette).toBeHidden();
    const file = await saveFileAs(page, testInfo, 'dataflow', 'readonly');
    const saved = JSON.parse(await fs.readFile(file, 'utf-8'));
    expect(saved.graphs.find((graph) => graph.id === stored.id)?.readonly).toBe(true);
});

test('readonly entry graph of a dataflow is locked and saved', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await page.waitForSelector('.logo');
    const specification = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-specification.json'), 'utf-8'),
    );
    const dataflow = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-dataflow.json'), 'utf-8'),
    );
    dataflow.graphs[0].readonly = true;
    const loaded = await callFrontendRPC(page, 'specification_graph_change', {
        specification, dataflow,
    });
    expect(loaded.error).toBeUndefined();

    await expect(nodesTab(page)).toBeHidden();
    const file = await saveFileAs(page, testInfo, 'dataflow', 'readonly-entry');
    const saved = JSON.parse(await fs.readFile(file, 'utf-8'));
    expect(saved.graphs.find((graph) => graph.id === dataflow.graphs[0].id)?.readonly).toBe(true);
});

test('properties of a readonly subgraph node stay editable in graph details', async ({ page }) => {
    await page.goto(getUrl());
    await page.waitForSelector('.logo');
    const specification = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-specification.json'), 'utf-8'),
    );
    const dataflow = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-dataflow.json'), 'utf-8'),
    );
    specification.graphs.find((graph) => graph.name === 'Test subgraph #1').readonly = true;
    const loaded = await callFrontendRPC(page, 'specification_graph_change', {
        specification, dataflow,
    });
    expect(loaded.error).toBeUndefined();

    const node = page.locator('.baklava-node').filter({ hasText: 'Test subgraph #1' });
    await node.first().locator('.__title').click({ button: 'right' });
    await getContextMenu(page).getByText('Go to graph', { exact: true }).click();
    await expect(nodesTab(page)).toBeHidden();

    await page.getByText('Show graph details').locator('..').locator('..').click();
    const select = page.locator('.details-panel .baklava-select');
    await select.click();
    await select.locator('.item').getByText('Option 3', { exact: true }).click();
    await expect(select.locator('.__selected')).toHaveText('Option 3');
});

test('predefined subgraph locks nodes and connections but not properties', async ({ page }) => {
    await page.goto(getUrl());
    await page.waitForSelector('.logo');
    const specification = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-specification.json'), 'utf-8'),
    );
    const dataflow = JSON.parse(
        await fs.readFile(getPathToJsonFile('sample-subgraph-dataflow.json'), 'utf-8'),
    );
    specification.graphs.find((graph) => graph.name === 'Test subgraph #2').predefinedGraph = true;
    const loaded = await callFrontendRPC(page, 'specification_graph_change', {
        specification, dataflow,
    });
    expect(loaded.error).toBeUndefined();

    const node = page.locator('.baklava-node').filter({ hasText: 'Test subgraph #2' });
    await node.first().locator('.__title').click({ button: 'right' });
    await getContextMenu(page).getByText('Go to graph', { exact: true }).click();
    await expect(nodesTab(page)).toBeHidden();
    await expect(page.getByTitle(/^Predefined graph/)).toBeVisible();

    const select = page.locator('.baklava-node')
        .filter({ hasText: 'Test node #2' }).locator('.baklava-select');
    await select.click();
    await select.locator('.item').getByText('Option 3', { exact: true }).click();
    await expect(select.locator('.__selected')).toHaveText('Option 3');
});
