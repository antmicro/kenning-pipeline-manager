import {
    test, expect, Page, Locator,
} from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
    getContextMenu, getNode, getPathToJsonFile, getUrl, loadDataflow, openFileChooser,
    saveFileAs, enterSubgraph, waitForSubgraph, leaveSubgraph,
} from './config.js';
import { callFrontendRPC, prepareEditor } from './utils/endpoints';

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

// Locked graphs hide the Nodes tab of the palette.
function nodesTab(page: Page) {
    return page.locator('.baklava-node-palette .tab').getByText('Nodes', { exact: true });
}

function template(specification: { graphs: Record<string, unknown>[] }, name: string) {
    return specification.graphs.find((graph) => graph.name === name);
}

async function readSubgraphSample() {
    const read = async (name) => JSON.parse(await fs.readFile(getPathToJsonFile(name), 'utf-8'));
    return {
        specification: await read('sample-subgraph-specification.json'),
        dataflow: await read('sample-subgraph-dataflow.json'),
    };
}

async function loadSample(page: Page, sample: object) {
    await prepareEditor(page);
    const loaded = await callFrontendRPC(page, 'specification_graph_change', sample);
    expect(loaded.error).toBeUndefined();
}

async function selectOption(select: Locator, option: string) {
    await select.click();
    await select.locator('.item').getByText(option, { exact: true }).click();
}

test('readonly subgraph locks the graphs nested in it', async ({ page }) => {
    const sample = await readSubgraphSample();
    // The dataflow instantiates this template, so the instance inherits the flag.
    template(sample.specification, 'Test subgraph #2').readonly = true;
    await loadSample(page, sample);
    await expect(nodesTab(page)).toBeVisible();
    await expect(page.getByTitle('Read-only graph')).toHaveCount(0);

    await enterSubgraph(getNode(page, 'Test subgraph #2'), page);
    await waitForSubgraph(page, 'Test subgraph #2');
    await expect(nodesTab(page)).toBeHidden();
    await expect(page.getByTitle('Read-only graph')).toBeVisible();
    await expect(page.locator('.baklava-node-palette .tab').getByText('Graphs')).toBeVisible();
    await expect(page.getByLabel('node-palette')).toBeVisible();

    await enterSubgraph(getNode(page, 'Test subgraph #1').first(), page);
    await waitForSubgraph(page, 'Test subgraph #1');
    await expect(nodesTab(page)).toBeHidden();
    // The read-only parent stays locked after leaving the nested graph.
    await leaveSubgraph(page);
    await waitForSubgraph(page, 'Test subgraph #2');
    await expect(nodesTab(page)).toBeHidden();
    await leaveSubgraph(page);
    await expect(nodesTab(page)).toBeVisible();
});

test('properties in a readonly subgraph ignore the pointer', async ({ page }) => {
    const sample = await readSubgraphSample();
    template(sample.specification, 'Test subgraph #2').readonly = true;
    await loadSample(page, sample);
    await enterSubgraph(getNode(page, 'Test subgraph #2'), page);
    await waitForSubgraph(page, 'Test subgraph #2');

    const select = getNode(page, 'Test node #2').locator('.baklava-select');
    await select.click({ force: true });
    await expect(select).not.toHaveClass(/--open/);
});

test('buttons in a readonly subgraph stay clickable', async ({ page, context }) => {
    const sample = await readSubgraphSample();
    template(sample.specification, 'Test subgraph #2').readonly = true;
    sample.specification.nodes.find((node) => node.name === 'Test node #2').properties.push(
        { name: 'Docs', type: 'button-url', default: 'about:blank' },
    );
    await loadSample(page, sample);
    await enterSubgraph(getNode(page, 'Test subgraph #2'), page);
    await waitForSubgraph(page, 'Test subgraph #2');

    const popup = context.waitForEvent('page');
    await getNode(page, 'Test node #2').getByRole('button', { name: 'Docs' }).click();
    await popup;
});

test('readonly subgraph stored in a dataflow keeps the flag when saved', async ({ page }, testInfo) => {
    const { specification, dataflow } = await readSubgraphSample();
    const stored = structuredClone(template(specification, 'Test subgraph #1'));
    stored.id = 'stored-readonly-graph';
    stored.readonly = true;
    dataflow.graphs.push(stored);
    dataflow.graphs[0].nodes.find((node) => node.name === 'Test subgraph #1').subgraph = stored.id;
    await loadSample(page, { specification, dataflow });
    await enterSubgraph(getNode(page, 'Test subgraph #1'), page);
    await waitForSubgraph(page, 'Test subgraph #1');
    await expect(nodesTab(page)).toBeHidden();

    const file = await saveFileAs(page, testInfo, 'dataflow', 'readonly');
    const saved = JSON.parse(await fs.readFile(file, 'utf-8'));
    expect(saved.graphs.find((graph) => graph.id === 'stored-readonly-graph')?.readonly).toBe(true);
});

test('readonly entry graph of a dataflow is locked and saved', async ({ page }, testInfo) => {
    const sample = await readSubgraphSample();
    const entry = sample.dataflow.graphs[0];
    entry.readonly = true;
    await loadSample(page, sample);
    await expect(nodesTab(page)).toBeHidden();

    const file = await saveFileAs(page, testInfo, 'dataflow', 'readonly-entry');
    const saved = JSON.parse(await fs.readFile(file, 'utf-8'));
    expect(saved.graphs.find((graph) => graph.id === entry.id)?.readonly).toBe(true);
});

test('properties of a readonly subgraph node stay editable in graph details', async ({ page }) => {
    const sample = await readSubgraphSample();
    template(sample.specification, 'Test subgraph #1').readonly = true;
    await loadSample(page, sample);
    await enterSubgraph(getNode(page, 'Test subgraph #1'), page);
    await waitForSubgraph(page, 'Test subgraph #1');
    await expect(nodesTab(page)).toBeHidden();

    await page.getByText('Show graph details').locator('..').locator('..').click();
    const select = page.locator('.details-panel .baklava-select');
    await selectOption(select, 'Option 3');
    await expect(select.locator('.__selected')).toHaveText('Option 3');
});

test('predefined subgraph locks nodes and connections but not properties', async ({ page }) => {
    const sample = await readSubgraphSample();
    template(sample.specification, 'Test subgraph #2').predefinedGraph = true;
    await loadSample(page, sample);
    await enterSubgraph(getNode(page, 'Test subgraph #2'), page);
    await waitForSubgraph(page, 'Test subgraph #2');
    await expect(nodesTab(page)).toBeHidden();
    await expect(page.getByTitle(/^Predefined graph/)).toBeVisible();

    const select = getNode(page, 'Test node #2').locator('.baklava-select');
    await selectOption(select, 'Option 3');
    await expect(select.locator('.__selected')).toHaveText('Option 3');
});
