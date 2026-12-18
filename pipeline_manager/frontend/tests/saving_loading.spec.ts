/* eslint-disable no-multi-spaces */
import fs from 'fs/promises';
import {
    test, expect, Page,
    TestInfo,
} from '@playwright/test';
import { v4 as uuidv4 } from 'uuid';
import { readFileSync, writeFileSync } from 'node:fs';
import {
    getUrl,
    loadSpecification,
    loadDataflow,
    openFileChooser,
    getPathToJsonFile,
    enableNavigationBar,
    getNode,
    openSettingsPanel,
    saveFileAs,
    waitForSubgraph,
    verifyNodeCount,
    expectNoConsoleErrors,
} from './config.js';

async function expectNoWarningsAndErrors(page: Page) {
    const loading = page.locator('.loading-screen');
    await loading.waitFor({ state: 'hidden' });
    await expect(loading).not.toBeVisible();
    const notifications = page.locator(
        '.notifications > .panel > ul > *:not(:has(.info))',
    );
    const count = await notifications.count();
    expect(count).toBe(0);
}

async function expectNoErrors(page: Page) {
    const loading = page.locator('.loading-screen');
    await loading.waitFor({ state: 'hidden' });
    await expect(loading).not.toBeVisible();
    const notifications = page.locator(
        '.notifications > .panel > ul > *:has(.error)',
    );
    const count = await notifications.count();
    expect(count).toBe(0);
}

async function deepCleanEditor(page: Page) {
    await openSettingsPanel(page);

    const button = page.getByText('Clear editor');
    expect(button).toBeVisible();
    await button.dispatchEvent('click');
}

async function saveSpecificationAs(page: Page, testInfo, filename: string) {
    return saveFileAs(page, testInfo, 'specification', filename);
}

async function saveDataflowAs(
    page: Page,
    testInfo: TestInfo,
    filename: string,
    graphs: string[] = [],
    checkboxesToApply: string[] = [],
) {
    return saveFileAs(page, testInfo, 'dataflow', filename, graphs, checkboxesToApply);
}

async function loadIncludeSpecification(testInfo: TestInfo) {
    const specificationName = 'sample-include-specification.json';
    const specification = await fs.readFile(
        getPathToJsonFile(specificationName),
        { encoding: 'utf-8' },
    );
    const newSpecification = specification.replaceAll(
        'https://raw.githubusercontent.com/antmicro/kenning-pipeline-manager/main/examples/',
        'http://localhost:7001/',
    );
    const newSpecificationPath = testInfo.outputPath(specificationName);
    await fs.writeFile(newSpecificationPath, newSpecification);
    return newSpecificationPath;
}

async function loadSpecificationFromFile(page: Page, specificationFile: string) {
    const fileChooser = await openFileChooser(page, 'specification');
    await fileChooser.setFiles(specificationFile);
}

async function loadDataflowFromFile(page: Page, dataflowFile: string) {
    const fileChooser = await openFileChooser(page, 'dataflow');
    await fileChooser.setFiles(dataflowFile);
}

const examples = [
    { specification: 'sample-specification.json',                    dataflow: 'sample-dataflow.json'                     },
    { specification: 'sample-include-specification.json',            dataflow: 'sample-include-dataflow.json'             },
    { specification: 'sample-include-subgraph-specification.json',   dataflow: 'sample-include-subgraph-dataflow.json',   graphCount: 2 },
    { specification: 'sample-inheritance-specification.json',        dataflow: 'sample-inheritance-dataflow.json'         },
    { specification: 'sample-interface-groups-specification.json',   dataflow: 'sample-interface-groups-dataflow.json'    },
    { specification: 'sample-loopback-specification.json',           dataflow: 'sample-loopback-dataflow.json'            },
    { specification: 'sample-multiple-io-specification.json',        dataflow: 'sample-multiple-io-dataflow.json'         },
    { specification: 'sample-subgraph-specification.json',           dataflow: 'sample-subgraph-dataflow.json',           graphCount: 6 },
    { specification: 'sample-related-graph-specification.json',      dataflow: undefined,                                 graphCount: 3 },
    { specification: 'sample-dynamic-interfaces-specification.json', dataflow: 'sample-dynamic-interfaces-dataflow.json'  },
    { specification: 'sample-with-shape-specification.json',         dataflow: 'sample-with-shape-dataflow.json'          },
    { specification: 'sample-rectangle-grouping-specification.json', dataflow: 'sample-rectangle-grouping-dataflow.json'  },
    { specification: 'sample-styling-specification.json',            dataflow: 'sample-styling-dataflow.json'             },
    { specification: 'sample-network-specification.json',            dataflow: 'sample-network-dataflow.json'             },
    {
        specification: 'sample-huge-specification.json',
        dataflow: 'sample-huge-dataflow.json',
        timeout: 180_000,
    },
];

async function dragAndDropFile(page: Page, selector: string, fileName: string, testInfo: TestInfo) {
    const filePath = getPathToJsonFile(fileName);
    const buffer = readFileSync(filePath).toString('base64');

    const dataTransfer = await page.evaluateHandle(
        async ({ bufferData, localFileName, localFileType }) => {
            const dt = new DataTransfer();
            const blobData = await fetch(bufferData).then((res) => res.blob());
            const file = new File([blobData],
                localFileName,
                { type: localFileType },
            );
            dt.items.add(file);
            return dt;
        },
        {
            bufferData: `data:application/octet-stream;base64,${buffer}`,
            localFileName: testInfo.outputPath(fileName.substring(0, fileName.indexOf('.'))),
            localFileType: 'json',
        },
    );

    await page.waitForSelector(selector);
    await page.dispatchEvent(selector, 'drop', { dataTransfer });
    await page.locator('.loading-screen').waitFor({ state: 'hidden' });

    const bufferStr = readFileSync(filePath, 'utf8');
    const data = JSON.parse(bufferStr);
    if (data.entryGraph !== undefined) {
        return false;
    }
    return true;
}

examples.forEach(({
    dataflow, specification, timeout, graphCount,
}) => {
    test(`spec loading ${specification}`, async ({ page }, testInfo) => {
        if (timeout) {
            test.setTimeout(timeout);
        }
        await page.goto(getUrl());
        if (specification === 'sample-include-specification.json') {
            const newSpecificationPath = await loadIncludeSpecification(testInfo);
            const fileChooser = await openFileChooser(page, 'specification');
            await fileChooser.setFiles(newSpecificationPath);
        } else {
            await loadSpecification(page, specification);
        }
        await expectNoWarningsAndErrors(page);
        const filepath = await saveSpecificationAs(page, testInfo, 'temp');
        await expectNoWarningsAndErrors(page);
        await loadSpecificationFromFile(page, filepath);
        await expectNoWarningsAndErrors(page);
    });

    if (!dataflow) return;

    test(`context loading ${dataflow}, ${specification}`, async ({ page }) => {
        expectNoConsoleErrors(page);
        if (timeout) {
            test.setTimeout(timeout);
        }
        await page.goto(getUrl());
        await loadSpecification(page, specification);
        await expectNoWarningsAndErrors(page);
        await loadDataflow(page, dataflow);
        await expectNoErrors(page);
        if (graphCount) {
            await enableNavigationBar(page);
            await page.locator('.tab').getByText('Graphs').click();
            await expect(page.locator('.entries').locator('.__entry-content')).toHaveCount(graphCount);
            await page.waitForTimeout(2000);
        }
    });
    test(`welcome loading ${dataflow}, ${specification}`, async ({ page }, testInfo) => {
        if (timeout) {
            test.setTimeout(timeout);
        }
        await page.goto(getUrl());
        await deepCleanEditor(page);
        const continueProcessing = await dragAndDropFile(page, '.welcome-container', specification, testInfo);
        await expectNoWarningsAndErrors(page);
        if (!continueProcessing) {
            return;
        }
        await dragAndDropFile(page, '.baklava-editor', dataflow, testInfo);
        await expectNoErrors(page);
    });

    test(`canvas loading ${dataflow}, ${specification}`, async ({ page }, testInfo) => {
        if (timeout) {
            test.setTimeout(timeout);
        }
        await page.goto(getUrl());
        await deepCleanEditor(page);
        await dragAndDropFile(page, '.baklava-editor', specification, testInfo);
        await expectNoWarningsAndErrors(page);
        await dragAndDropFile(page, '.baklava-editor', dataflow, testInfo);
        await expectNoErrors(page);
    });

    test(`context load+save ${dataflow}, ${specification}`, async ({ page }, testInfo) => {
        if (timeout) {
            test.setTimeout(timeout * 2);
        }
        await page.goto(getUrl());
        await loadSpecification(page, specification);
        await expectNoWarningsAndErrors(page);
        await loadDataflow(page, dataflow);
        await expectNoErrors(page);
        const filepath = await saveDataflowAs(page, testInfo, 'temp');
        await expectNoErrors(page);

        // IDs of the loaded dataflow are kept
        const ids = (df: any) => df.graphs.flatMap((g: any) => [
            g.id,
            ...g.nodes.flatMap((n: any) => [n.id, ...(n.interfaces ?? []).map((i: any) => i.id)]),
            ...g.connections.map((c: any) => `${c.from} -> ${c.to}`),
        ]);
        const savedIds = new Set(ids(JSON.parse(readFileSync(filepath, 'utf-8'))));
        const loadedIds = ids(JSON.parse(readFileSync(getPathToJsonFile(dataflow), 'utf-8')));
        expect(loadedIds.filter((id: string) => !savedIds.has(id))).toEqual([]);

        await loadDataflowFromFile(page, filepath);
        await expectNoErrors(page);
    });
});

test(`subgraph load+save with saved current view location`, async ({ page }, testInfo) => {
    const specification = 'sample-subgraph-specification.json';
    await page.goto(getUrl());
    await loadSpecification(page, specification);
    await expectNoErrors(page);
    await loadDataflow(page, 'sample-subgraph-dataflow.json');
    await expectNoErrors(page);
    const filepath = await saveDataflowAs(page, testInfo, 'temp', [], ['Preserve current view location']);
    await deepCleanEditor(page);

    await loadSpecification(page, specification);
    await expectNoErrors(page);
    await loadDataflowFromFile(page, filepath);
    await expectNoErrors(page);

    await enableNavigationBar(page);
    await page.locator('.tab').getByText('Graphs').click();
    await expect(page.locator('.entries').locator('.__entry-content')).toHaveCount(6);
});

test('save and load graph partially', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-subgraph-specification.json');
    await expectNoWarningsAndErrors(page);
    await loadDataflow(page, 'sample-subgraph-dataflow.json');
    const savedSub = 'Test subgraph #1';
    const filepath = await saveDataflowAs(page, testInfo, 'temp', [
        'Graph with nested subgraphs',
        savedSub,
    ]);
    await expectNoWarningsAndErrors(page);
    await loadDataflowFromFile(page, filepath);
    await expectNoWarningsAndErrors(page);
    await enableNavigationBar(page);
    const paletteTitle = await page.locator('.palette-title');
    await paletteTitle.getByText('Graphs', { exact: true }).first().click();
    const entries = await page.locator('.entries');
    expect(entries.getByText(savedSub)).toBeVisible();
    await page.waitForTimeout(3000);
    expect(await entries.locator('.__entry').count()).toBe(1);
});

const exampleToFail = {
    specification: 'sample-specification.json',
};

async function expectErrors(page: Page) {
    const loading = page.locator('.loading-screen');
    await loading.waitFor({ state: 'hidden' });
    await expect(loading).not.toBeVisible();
    const notifications = page.locator(
        '.notifications > .panel > ul > *:not(:has(.info))',
    );
    const count = await notifications.count();
    expect(count).toBeGreaterThan(0);
}

test(`spec loading ${exampleToFail.specification} (check for fail)`, async ({ page }, testInfo) => {
    const json = JSON.parse(readFileSync(getPathToJsonFile(exampleToFail.specification), 'utf-8'));

    json.nodes[1].extends[0] = 'NonexistentType';

    const outputPath = testInfo.outputPath('failing-specification.json');
    writeFileSync(outputPath, JSON.stringify(json, null, 2), 'utf-8');

    await page.goto(getUrl());

    const fileChooserSpec = await openFileChooser(page, 'specification');
    await fileChooserSpec.setFiles(outputPath);

    await expectErrors(page);
});

const exampleNested = {
    specification: 'sample-include-subgraph-specification.json',
    dataflow: 'sample-include-subgraph-dataflow.json',
};
test(`entryGraph ${exampleNested.specification} in middle of structure`, async ({ page }, testInfo) => {
    const json = JSON.parse(readFileSync(getPathToJsonFile(exampleNested.dataflow), 'utf-8'));
    json.entryGraph = '1185eb1c-6dad-4c9d-98ff-dc31da9c8624';
    const outputPath = testInfo.outputPath('nested-subgraph-entry-specification.json');
    writeFileSync(outputPath, JSON.stringify(json, null, 2), 'utf-8');

    await page.goto(getUrl());
    await loadSpecification(page, exampleNested.specification);
    await expectNoWarningsAndErrors(page);
    const fileChooserSpec = await openFileChooser(page, 'dataflow');
    await fileChooserSpec.setFiles(outputPath);
    expect(getNode(page, 'MultipleIOGraphNode')).not.toBeVisible();
    await page.locator('.logo ~ .hoverbox').hover();
    await page.locator('span').getByText('Graphs').click();
    const entryCount = await page.locator('.entries').locator('.__entry').count();
    expect(entryCount).toBe(2);
});

const exampleNestedEntry = {
    specification: 'sample-subgraph-specification.json',
    dataflow: 'sample-subgraph-dataflow.json',
};

test(`entryGraph ${exampleNestedEntry.dataflow} nested after dead-end subgraph`, async ({ page }, testInfo) => {
    const json = JSON.parse(readFileSync(getPathToJsonFile(exampleNestedEntry.dataflow), 'utf-8'));
    const root = json.graphs[0];

    // The first graph node points to a subgraph that does not contain the entry graph (a dead end)
    // The second graph node points to the actual entry graph
    const deadEndSubgraphId = uuidv4();
    const entrySubgraphId = uuidv4();
    const deadEndNode = root.nodes.find((n) => n.name === 'Test subgraph #1');
    const entryNode = root.nodes.find((n) => n.name === 'Test subgraph #2');
    deadEndNode.subgraph = deadEndSubgraphId;
    entryNode.subgraph = entrySubgraphId;
    root.nodes.splice(root.nodes.indexOf(deadEndNode), 1);
    root.nodes.splice(root.nodes.indexOf(entryNode), 1);
    root.nodes.unshift(deadEndNode, entryNode);

    const newNode = (name: string, id: string, x: number) => ({
        id,
        name,
        instanceName: name,
        position: { x, y: 200 },
        width: 200,
        twoColumn: false,
        interfaces: [
            {
                name: 'Input',
                id: uuidv4(),
                direction: 'input',
                side: 'left',
                sidePosition: 0,
            },
            {
                name: 'Output',
                id: uuidv4(),
                direction: 'output',
                side: 'right',
                sidePosition: 0,
            },
        ],
        properties: [],
        enabledInterfaceGroups: [],
    });

    json.graphs.push(
        {
            id: deadEndSubgraphId,
            name: 'Dead end subgraph',
            nodes: [newNode('Test node #1', uuidv4(), 200)],
            connections: [],
        },
        {
            id: entrySubgraphId,
            name: 'Nested entry graph',
            nodes: [
                newNode('Test node #1', uuidv4(), 200),
                newNode('Test node #2', uuidv4(), 500),
            ],
            connections: [],
        },
    );
    json.entryGraph = entrySubgraphId;

    const outputPath = testInfo.outputPath('nested-entry-after-dead-end-dataflow.json');
    writeFileSync(outputPath, JSON.stringify(json, null, 2), 'utf-8');

    await page.goto(getUrl());
    await loadSpecification(page, exampleNestedEntry.specification);
    await expectNoErrors(page);
    const fileChooser = await openFileChooser(page, 'dataflow');
    await fileChooser.setFiles(outputPath);
    await expectNoErrors(page);

    // The editor must be switched to the entry graph, not to the dead-end
    // subgraph visited first during the entry graph search.
    await waitForSubgraph(page, 'Nested entry graph');
    await verifyNodeCount(page, 2);
});

const exampleSubgraphStyles = {
    specification: 'sample-hifive-specification.json',
    dataflow: 'sample-hifive-dataflow.json',
};

test('test loading of sample with styles defined for subgraph', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, exampleSubgraphStyles.specification);
    await expectNoErrors(page);
    await loadDataflow(page, exampleSubgraphStyles.dataflow);
    await expectNoErrors(page);
});

test('test loading of sample with absent style', async ({ page }, testInfo) => {
    await page.goto(getUrl());

    const specification = JSON.parse(readFileSync(getPathToJsonFile(exampleSubgraphStyles.specification), 'utf-8'));
    delete specification.metadata.styles.renodeStyle;
    const outputPath = testInfo.outputPath('sample-hifive-modified-specification.json');
    writeFileSync(outputPath, JSON.stringify(specification, null, 2), 'utf-8');

    const fileChooserSpec = await openFileChooser(page, 'specification');
    await fileChooserSpec.setFiles(outputPath);

    await expectErrors(page);
});

test('persistent connection descriptions', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-specification.json');
    await expectNoErrors(page);
    await loadDataflow(page, 'sample-dataflow.json');
    await expectNoErrors(page);
    const connectionDescription = page.getByText('Connection A');
    await expect(connectionDescription).toBeVisible();
    await connectionDescription.dblclick({ force: true });
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Connection 2137');
    await page.keyboard.press('Escape');
    const filepath = await saveSpecificationAs(page, testInfo, 'temp');
    await expectNoErrors(page);
    await loadSpecificationFromFile(page, filepath);
    await expectNoErrors(page);
    expect(page.getByText('Connection 2137')).toBeVisible();
});
