import {
    test, expect, Page, TestInfo,
} from '@playwright/test';

import os from 'os';
import fs from 'fs/promises';

import {
    createNewNodeType, addInterface, getUrl, assertInputCount, getNode, getPathToJsonFile, addNode,
    openFileChooser, dragAndDrop, openNodePalette, setYAMLEditorContent, getContextMenu,
    loadSpecification, loadDataflow, enableEditingNodes, addProperty, addOutputInterface,
    assertOutputCount, addInputInterface, assertInoutCount,
} from './config.js';

const temporaryDir = `${os.tmpdir()}/`;

async function loadIncludeSpecification(page: Page, testInfo: TestInfo) {
    const fileChooser = await openFileChooser(page, 'specification');
    const specificationName = 'sample-include-specification.json';
    const specification = await fs.readFile(
        getPathToJsonFile(specificationName),
        { encoding: 'utf-8' },
    );
    const newSpecification = specification.replaceAll(
        'https://raw.githubusercontent.com/antmicro/kenning-pipeline-manager/main/examples/',
        `http://localhost:7001/`,
    );
    const newSpecificationPath =
        `${temporaryDir}sample-include-specification-worker-${testInfo.workerIndex}.json`;
    await fs.writeFile(newSpecificationPath, newSpecification);
    await fileChooser.setFiles(newSpecificationPath);
}

async function renameNodeType(page: Page, oldName: string, newName: string) {
    const node = page.getByText(oldName).last();
    await node.click({ button: 'right', force: true });
    await getContextMenu(page).getByText('Configure').click();
    await page.locator('.create-menu').getByPlaceholder('Node name').first().fill(newName);
    await page.getByRole('button', { name: 'Configure' }).dblclick();
}

async function addParentAndChildNode(page: Page, coord: number, openCategory = true) {
    await addNode(page, 'Processing', 'Binary images', 750, 80, openCategory);

    await openNodePalette(page);
    const nodePalette = page.locator('.baklava-node-palette');

    const categoryNodeEntry = nodePalette.getByText('Binary images');
    const orient = openCategory ? 'right' : 'left';
    const categoryNodeButton = categoryNodeEntry.locator('../..').locator(`svg.arrow.${orient}.small`);
    await categoryNodeButton.scrollIntoViewIfNeeded();
    await expect(categoryNodeButton).toBeVisible();
    if (openCategory) await categoryNodeButton.click();

    const childNodeEntry = nodePalette.getByText('Logical AND');
    await expect(childNodeEntry).toBeVisible();
    await dragAndDrop(page, childNodeEntry, 500, coord);
}

async function saveSpecificationAs(page: Page, filenameWithoutExtension: string): Promise<string> {
    const logo = page.locator('.logo');
    await logo.hover();
    const saveAsMenuOption = page.getByRole('button', { name: 'Save specification as...' });
    await saveAsMenuOption.click();

    await page.getByPlaceholder('File name').first().fill(filenameWithoutExtension);
    const saveAsButton = page.getByRole('button', { name: 'Save' });

    const downloadPromise = page.waitForEvent('download');
    await saveAsButton.click();
    const download = await downloadPromise;

    const downloadedFilePath = temporaryDir + download.suggestedFilename();
    await download.saveAs(downloadedFilePath);

    return downloadedFilePath;
}

async function verifyNodePresence(
    specificationPath: string,
    nodeName: string,
    intflen = 0,
    proplen = 0,
) {
    const specFile = await fs.readFile(specificationPath, 'utf-8');
    const specification = JSON.parse(specFile);
    const node = specification.nodes.find(
        (specNode: any) => specNode.name === nodeName);
    expect(node).toBeTruthy();
    if (intflen !== -1) {
        expect(node.interfaces.length).toBe(intflen);
    }
    if (proplen !== -1) {
        expect(node.properties.length).toBe(proplen);
    }
}

test('enable editing', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);
    await openNodePalette(page);
});

test('check loopback connections', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-loopback-specification.json');
    await loadDataflow(page, 'sample-loopback-dataflow.json');

    async function checkPathIsLoopback(path) {
        const d = await path.locator('.baklava-connection').first().getAttribute('d');
        const points = d.split(/\s/).filter((c) => c !== '');
        return points.at(1) === points.at(-2) && points.at(2) === points.at(-1);
    }

    // Get connections in graph
    const connections = await page.locator('.custom-connections-container .baklava-connection').locator('..');
    expect(await connections.count()).toBe(6);
    const firstLoopback = await connections.nth(4);
    const secondLoopback = await connections.nth(5);

    // check loopback
    expect(await checkPathIsLoopback(firstLoopback)).toBeTruthy();
    expect(await checkPathIsLoopback(secondLoopback)).toBeTruthy();
});

test('create new node type', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);

    await openNodePalette(page);
    await createNewNodeType(page);
    await addNode(page, 'Default category', 'Custom Node', 750, 80);
});

test('check node resize with long title', async ({ page }) => {
    await page.goto(getUrl());

    await openNodePalette(page);
    await addNode(page, 'Filesystem', 'LoadVideo', 750, 80);
    const node = getNode(page, 'LoadVideo').last();

    await node.locator('.__title').click({ button: 'right' });
    await page.getByText('Rename').click();
    await node.locator('.__title .baklava-input').first().fill('Load Video AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    await page.keyboard.press('Enter');

    const titleBox = await node.locator('.__title .__title-label').boundingBox();
    const nodeBox = await node.boundingBox();
    expect(nodeBox.width >= titleBox.width).toBeTruthy();
});

test('check resize with long title of node with icon', async ({ page }, testInfo) => {
    await page.goto(getUrl());

    const specification = {
        metadata: {
            connectionStyle: 'orthogonal',
            icons: {
                designer: 'https://verks.ai/',
                'designer-media-icon': 'https://raw.githubusercontent.com/antmicro/designer-media-files/main/',
                'gh-antmicro': 'https://raw.githubusercontent.com/antmicro/',
                'hw-icon': 'https://openhardware.antmicro.com',
                renodepedia: 'https://renodepedia.renode.io/board_images/',
            },
            twoColumn: true,
        },
        nodes: [
            {
                category: 'SoMs',
                icon: {
                    'hw-icon': '/imported/components/mitysom-a5e-mini/previews/isoT_thumbnail_64x64.webp',
                },
                interfaces: [
                    {
                        direction: 'inout',
                        maxConnectionsCount: -1,
                        name: 'mitysom_interface',
                        side: 'left',
                    },
                ],
                name: 'Node A',
            },
        ],
        version: '20250623.14',
        graphs: [],
    };

    const dataflow = {
        graphs: [
            {
                id: '5c34eeb5-e11f-4363-bda1-7561d4e31546',
                name: 'Example of a graph with component icons in titles',
                nodes: [
                    {
                        id: '882e1e98-37a4-4698-8c07-cd65df516fd6',
                        position: {
                            x: 1926,
                            y: 319,
                        },
                        width: 0,
                        twoColumn: true,
                        interfaces: [
                            {
                                id: '866600b6-4855-4840-bcb1-86897a4d5887',
                                direction: 'inout',
                                name: 'mitysom_interface',
                                side: 'left',
                                sidePosition: 0,
                                hidden: false,
                            },
                        ],
                        properties: [],
                        enabledInterfaceGroups: [],
                        views: [],
                        name: 'Node A',
                        instanceName: 'Node A',
                    },
                ],
                groups: [],
                connections: [],
            },
        ],
        entryGraph: '5c34eeb5-e11f-4363-bda1-7561d4e31546',
        version: '20250623.14',
        metadata: {
            styles: {
                __edited: {
                    pill: {
                        color: '#CECECE',
                        text: 'Custom',
                    },
                },
                __new: {
                    pill: {
                        color: '#CECECE',
                        text: 'Custom',
                    },
                },
            },
        },
    };

    const specificationPath = testInfo.outputPath('sample-components-specification.json');
    const dataflowPath = testInfo.outputPath('sample-components-dataflow.json');

    await fs.writeFile(specificationPath, JSON.stringify(specification, null, 4));
    await fs.writeFile(dataflowPath, JSON.stringify(dataflow, null, 4));

    const fileChooserSpec = await openFileChooser(page, 'specification');
    await fileChooserSpec.setFiles(specificationPath);

    const fileChooserDataflow = await openFileChooser(page, 'dataflow');
    await fileChooserDataflow.setFiles(dataflowPath);

    await openNodePalette(page);
    await addNode(page, 'SoMs', 'Node A', 750, 80);
    const node = getNode(page, 'Node A').last();

    await node.locator('.__title').click({ button: 'right' });
    await page.getByText('Rename').click();
    await node.locator('.__title .baklava-input').first().fill('Lorem ipsum dolor sit amet consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua');
    await page.keyboard.press('Enter');

    const titleBox = await node.locator('.__title .__title-label').boundingBox();
    const nodeBox = await node.boundingBox();
    expect(nodeBox.width >= titleBox.width).toBeTruthy();
});

test('add interface to custom node in specification with "include" keyword', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);
    await openNodePalette(page);

    const nodeName = 'Custom Node';
    await createNewNodeType(page);
    await addNode(page, 'Default category', nodeName, 750, 80);
    const node = getNode(page, nodeName).last();
    await addInterface(page, node);
    await assertInputCount(node, 1);
});
test('palette context menu visible', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);
    await openNodePalette(page);
    const categoryBar = page.locator('.__title-label').getByText('default', { exact: true });
    await expect(categoryBar).toBeVisible();
    await categoryBar.click();
    const node = page.locator('.__title-label').getByText('Node', { exact: true }).first();
    await node.click({ button: 'right' });
    await page.waitForTimeout(5000);
    await expect(page.locator('.baklava-context-menu').nth(0)).toBeVisible();
});

test('register custom node in specification with "include" keyword', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);
    await openNodePalette(page);

    const nodeName = 'Custom Node';
    await createNewNodeType(page);
    await addNode(page, 'Default category', nodeName, 750, 80);
    const specificationPath = await saveSpecificationAs(page, 'new_specification');
    await verifyNodePresence(specificationPath, nodeName);
});

test('rename extending node', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);

    await addNode(page, 'Filesystem', 'LoadVideo', 750, 80);
    await openNodePalette(page);
    await renameNodeType(page, 'LoadVideo', 'New node name');

    // assert that both nodes are renamed
    const editedNode = page.locator('[data-node-type="New node name"]');
    expect(await editedNode.count()).toBe(2);

    // assert that the node is renamed in node palette
    const nodePalette = page.locator('.baklava-node-palette');

    await openNodePalette(page);

    const newNodeEntry = nodePalette.getByText('New node name');
    expect(newNodeEntry).toBeVisible();
    const oldNodeEntry = nodePalette.getByText('LoadVideo', { exact: true });
    expect(oldNodeEntry).not.toBeAttached();

    // assert that both nodes have inherited properties
    expect(editedNode.first().getByText('filename')).toBeVisible();
    expect(editedNode.first().getByText('frames')).toBeVisible();
    expect(editedNode.nth(1).getByText('filename')).toBeVisible();
    expect(editedNode.nth(1).getByText('frames')).toBeVisible();

    // assert that a new node has inherited properties
    await dragAndDrop(page, newNodeEntry, 300, 300);
    expect(editedNode.nth(2).getByText('filename')).toBeVisible();
    expect(editedNode.nth(2).getByText('frames')).toBeVisible();
});

test('rename category node', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);

    await addParentAndChildNode(page, 200);

    await renameNodeType(page, 'Binary images', 'New node name');
    const andNode = getNode(page, 'Logical AND');
    await assertInputCount(andNode, 2);

    // check category in custom sidebar
    const node = page.getByText('Logical AND').locator('..').last();
    await node.click({ button: 'right' });
    await getContextMenu(page).getByText('Details', { exact: true }).click();

    const parents = page.getByText('Generalize');
    const siblings = page.getByText('Choose other type');
    await expect(parents).toBeVisible();
    await expect(siblings).toBeVisible();
});

test('add interface to category node', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);

    await addParentAndChildNode(page, 200);

    const node = getNode(page, 'Binary images');
    await addInterface(page, node);
    const andNode = getNode(page, 'Logical AND');
    await assertInputCount(andNode, 3);

    await addParentAndChildNode(page, 200, false);
    await assertInputCount(node, 4);
    await assertInputCount(andNode, 6);
});

test('check custom shape node interface popup', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const signalNode = getNode(page, 'Signal');
    await assertInoutCount(signalNode, 2);
    const interfaces = signalNode.locator('.baklava-node-interface.--positioned');

    const topInterfaces = interfaces.first();
    await topInterfaces.locator('.__port').hover();
    await expect(topInterfaces.locator('.__port-name')).toBeVisible();

    const downInterface = interfaces.nth(1);
    await downInterface.locator('.__port').hover();
    await expect(downInterface.locator('.__port-name')).toBeVisible();

    const resistorNode = getNode(page, 'Resistor');
    await assertInoutCount(signalNode, 2);
    const interfacesResistor = resistorNode.locator('.baklava-node-interface.--positioned');

    const leftInterfaces = interfacesResistor.first();
    await leftInterfaces.locator('.__port').hover();
    await expect(leftInterfaces.locator('.__port-name')).toBeVisible();

    const rightInterface = interfacesResistor.nth(1);
    await rightInterface.locator('.__port').hover();
    await expect(rightInterface.locator('.__port-name')).toBeVisible();
});

test('check custom shape node hidden interface name', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const npnNode = getNode(page, 'NPN');
    await assertInoutCount(npnNode, 3);
    const interfaces = npnNode.locator('.baklava-node-interface.--positioned');

    const cInterfaces = interfaces.first();
    await cInterfaces.locator('.__port').hover();
    await expect(cInterfaces.locator('.__port-name')).not.toBeVisible();

    const bInterface = interfaces.nth(1);
    await bInterface.locator('.__port').hover();
    await expect(bInterface.locator('.__port-name')).not.toBeVisible();

    const eInterface = interfaces.nth(2);
    await eInterface.locator('.__port').hover();
    await expect(eInterface.locator('.__port-name')).not.toBeVisible();
});

test('add inout interface to custom shape node', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const node = getNode(page, 'Voltage');
    await assertInoutCount(node, 2);
    await addInterface(page, node);
    await page.mouse.click(370, 360);
    await assertInoutCount(node, 3);
});

test('add input interface to custom shape node', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const node = getNode(page, 'Voltage');
    await assertInputCount(node, 0);
    await addInputInterface(page, node);
    await page.mouse.click(370, 360);
    await assertInputCount(node, 1);
});

test('add output interface to custom shape node', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const node = getNode(page, 'Voltage');
    await assertOutputCount(node, 0);
    await addOutputInterface(page, node);
    await page.mouse.click(370, 360);
    await assertOutputCount(node, 1);
});

test('do not add output interface when navbar element clicked', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const node = getNode(page, 'Voltage');
    await assertOutputCount(node, 0);
    await addOutputInterface(page, node);
    await page.locator('.search-section').click();
    await assertOutputCount(node, 0);
    await page.mouse.click(370, 360);
    await assertOutputCount(node, 1);
});

test('do not add output interface when node browser element clicked', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const node = getNode(page, 'Voltage');
    await assertOutputCount(node, 0);
    await addOutputInterface(page, node);
    await page.getByText('New Node Type', { exact: true }).click();
    await page.mouse.click(370, 360);
    // Node configuration menu should open instead of interface placing
    await assertOutputCount(node, 0);
});

test('small custom shape node test', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');

    const zoomButton = page.locator('.zoom-center');

    await openNodePalette(page);
    await addNode(page, 'default', 'SmallBox', 300, 300, true);
    await zoomButton.dispatchEvent('click');

    const node = getNode(page, 'SmallBox');
    const bbox = await node.boundingBox();

    const widthError = Math.abs(30 - bbox.width);
    const heightError = Math.abs(30 - bbox.height);

    expect(widthError <= 50).toBeTruthy();
    expect(heightError <= 50).toBeTruthy();
});

test('precise interface adding after mouse drag', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-with-shape-specification.json');
    await loadDataflow(page, 'sample-with-shape-dataflow.json');

    const node = getNode(page, 'Voltage');
    const interfaces = page.locator('.baklava-node-interface');
    await assertOutputCount(node, 0);
    await addOutputInterface(page, node);

    const nodeBox = await node.boundingBox();
    if (!nodeBox) {
        throw new Error();
    }
    const nodeBoxOffset = 20;
    const initialNodeCornerX = nodeBox.x;
    const initialNodeCornerY = nodeBox.y;

    const initialMouseDownPositionX = initialNodeCornerX + nodeBoxOffset;
    const initialMouseDownPositionY = initialNodeCornerY + nodeBoxOffset;

    await page.mouse.move(initialMouseDownPositionX, initialMouseDownPositionY);
    await page.mouse.down();
    await page.mouse.move(
        initialMouseDownPositionX + 200,
        initialMouseDownPositionY + 200,
        { steps: 5 },
    );
    await page.mouse.up();

    await assertOutputCount(node, 0);
    const box = await node.boundingBox();
    if (!box) {
        throw new Error();
    }
    const clickX = box.x + box.width / 2;
    const clickY = box.y + box.height / 2;
    await page.mouse.click(clickX, clickY);
    await assertOutputCount(node, 1);
    const newInterfacePort = interfaces.filter({ hasText: 'New interface' }).locator('.__port');
    await expect(newInterfacePort).toBeVisible();
    const newInterfacePortBox = await newInterfacePort.boundingBox();
    if (!newInterfacePortBox) {
        throw new Error();
    }

    const interfaceCenterX = newInterfacePortBox.x + newInterfacePortBox.width / 2;
    const interfaceCenterY = newInterfacePortBox.y + newInterfacePortBox.height / 2;

    expect(Math.abs(interfaceCenterX - clickX)).toBeLessThanOrEqual(2);
    expect(Math.abs(interfaceCenterY - clickY)).toBeLessThanOrEqual(2);
});

test('hiding property', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadIncludeSpecification(page, testInfo);

    await addNode(page, 'Generators', 'GaussianKernel', 750, 80, true);
    const node = page.locator('[data-node-type="GaussianKernel"]').first();
    const nodePropertiesBefore = node.locator('.__content > .__properties > div');

    expect(await nodePropertiesBefore.count()).toBe(3);
    const sigmaProp = page.getByText('sigma').first();
    await sigmaProp.click({ button: 'right' });
    await getContextMenu(page).getByText('Hide').click();
    expect(await nodePropertiesBefore.count()).toBe(2);
    const nodeTitle = node.locator('.__title');
    await nodeTitle.dblclick();
    await page.locator('.baklava-sidebar').locator('.__property-button').click();
    expect(await nodePropertiesBefore.count()).toBe(3);
});

test('editing properties', async ({ page }) => {
    await page.goto(getUrl());
    // eslint-disable-next-line max-len
    const TO = 500;
    const props: any = [
        ['constant', null, 'this is a test'],
        ['text',
            async (node) => {
                const inp = node.getByPlaceholder('text');
                await inp.fill('edited cont', { timeout: TO });
                await expect(inp).toHaveValue('edited cont');
            }, 'this is a test'],
        ['multiline',
            async (node) => {
                const p = node.locator('.__markdown-content');
                await p.dblclick();
                const inp = node.getByPlaceholder('multiline', { timeout: TO });
                await inp.fill('edited cont', { timeout: TO });
                await expect(inp).toHaveValue('edited cont');
            }, 'this is a test'],
        ['number',
            async (node) => {
                const inp = node.getByPlaceholder('number').locator('../..');
                const val = await inp.locator('.__value').innerHTML();
                await inp.locator('.--inc', { timeout: TO }).click({ timeout: TO });
                const newVal = await inp.locator('.__value').innerHTML();
                await expect(newVal).not.toBe(val);
            }, 1234],
        ['integer',
            async (node) => {
                const inp = node.getByPlaceholder('integer').locator('../..');
                const val = await inp.locator('.__value').innerHTML();
                await inp.locator('.--inc', { timeout: TO }).click({ timeout: TO });
                const newVal = await inp.locator('.__value').innerHTML();
                await expect(newVal).not.toBe(val);
            }, 1234],
        ['hex',
            async (node) => {
                const inp = node.getByPlaceholder('hex');
                await inp.fill('0xffffff', { timeout: TO });
                await expect(inp).toHaveValue('0xffffff');
            }, '0x859'],
        ['select',
            async (node) => {
                const inp = node.getByPlaceholder('select');
                await inp.click();
                await inp.getByText('volition').click({ timeout: TO });
                await expect(inp.locator('.__text')).toContainText('volition', { timeout: TO });
            }, 'drama', {
                values: [
                    'drama',
                    'conceptualization',
                    'visual calculus',
                    'volition',
                    'authority',
                ],
            }],
        ['bool',
            async (node) => {
                const inp = node.getByPlaceholder('bool');
                await inp.click();
                await expect(inp).toHaveClass('baklava-checkbox --checked', { timeout: TO });
                await inp.click();
                await expect(inp).not.toHaveClass('baklava-checkbox --checked', { timeout: TO });
            }, false],
        ['slider',
            async (node) => {
                const inp = node.getByPlaceholder('slider');
                const val = await inp.locator('.__value').innerHTML();
                const box = await inp.boundingBox();
                const startX = box.x + box.width / 2;
                const startY = box.y + box.height / 2;
                await page.mouse.move(startX, startY);
                await page.mouse.down();
                await page.mouse.move(startX + 10, startY);
                await page.mouse.up();
                const newVal = await inp.locator('.__value').innerHTML();
                await expect(newVal).not.toBe(val);
            }, 68, {
                min: 67,
                max: 69,
            }],
        ['list',
            async (node) => {
                const inp = node.getByPlaceholder('list');
                await inp.fill('d e f g', { timeout: TO });
                await expect(inp).toHaveValue('d e f g');
            }, ['a', 'b', 'c'], {
                dtype: 'string',
            }],
        ['button-url', null, 'https://en.wikipedia.org/wiki/Insanity'],
        ['button-api', null, null],
    ];
    await openNodePalette(page);
    await createNewNodeType(page);
    const node = await getNode(page, 'Custom Node');
    node.dblclick();
    const content = (rdonly: boolean) => ({
        name: 'Custom Node',
        properties:
        props.map((parr) => ({
            readonly: rdonly,
            name: parr[0],
            type: parr[0],
            default: parr[2],
            ...(parr[3] ?? {}),
        })),
    });
    await setYAMLEditorContent(page, content(false));
    for (let i = 0; i < props.length; i += 1) {
        if (props[i][1] !== null) {
            const check = props[i][1] ?? (() => true);
            // eslint-disable-next-line no-await-in-loop
            await check(node);
        }
    }
    const nodeTitle = node.locator('.__title').first();
    nodeTitle.dblclick();
    await setYAMLEditorContent(page, { name: 'Custom Node' });
    nodeTitle.dblclick();
    await setYAMLEditorContent(page, content(true));
    for (let i = 0; i < props.length; i += 1) {
        if (props[i][1] !== null) {
            const check = props[i][1] ?? (() => { throw new Error(); });
            // eslint-disable-next-line no-await-in-loop
            const result = await check(node).then(() => false).catch(() => true);
            // inverting actionability tests to return inverse results
            expect(result, { message: '"'.concat(String(props[i][0]).concat('" interface is interactable when readonly')) }).toBeTruthy();
        }
    }
    addInterface(page, node);
    // takes some time for the interface to show up, otherwise fails
    const inf = node.getByText('New interface', { exact: true });
    await inf.waitFor({ state: 'visible', timeout: 2_000 });
    await assertInputCount(node, 1);
});
test('editing bus node', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-bus-specification.json');
    await loadDataflow(page, 'sample-bus-dataflow.json');
    // await loadDataflow(page, 'sample-bus-dataflow.json');
    await enableEditingNodes(page);
    const nodeName = 'Motherboard';
    const busNode = await getNode(page, nodeName);
    const ports = busNode.locator('.__port');
    const props = busNode.locator('.__properties > div');
    const buses = busNode.locator('.__port-bus');

    expect(await buses.count()).toBe(3);
    const prevPorts = await ports.count();
    const prevProps = await props.count();
    await addProperty(page, busNode);
    expect(await buses.count()).toBe(3);
    expect(await props.count()).toBe(prevProps + 1);
    // Has to be hard coded, no reactivity change it just is not responsive so
    // soon after previous edit.
    await page.waitForTimeout(100);
    await addInterface(page, busNode);
    expect(await buses.count()).toBe(3);
    expect(await ports.count()).toBe(prevPorts + 1);
    const specificationPath = await saveSpecificationAs(page, 'new_specification_bussin');
    await verifyNodePresence(specificationPath, nodeName, -1, -1);
});

test('generalize and specialize node', async ({ page }) => {
    await page.goto(getUrl());
    const node = getNode(page, 'Filter2D');
    await node.locator('.__title').dblclick();

    // Generalize selected node
    const replacePanel = page.locator('.baklava-sidebar .__content .__replace');
    await replacePanel.getByText('Color images').click();
    // It should be replaced by Color images so it should not be visible
    await expect(node).not.toBeVisible();
    // Check for Color images
    const generalizedNode = getNode(page, 'Color images');
    await expect(generalizedNode).toBeVisible();

    // Specialize color images node
    await generalizedNode.locator('.__title').dblclick();
    await replacePanel.getByText('Filter2D').click();

    // It should be replaced by Filter2D so it should not be visible
    await expect(generalizedNode).not.toBeVisible();
    // Check for Filter2D
    await expect(node).toBeVisible();
});

test('move left and move right interfaces', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-multiple-io-specification.json');
    await loadDataflow(page, 'sample-multiple-io-dataflow.json');

    const node = await getNode(page, 'MultipleIO').first();

    const leftInterfaces = await node.locator('.__interfaces .__inputs .baklava-node-interface .__port');
    const rightInterfaces = await node.locator('.__interfaces .__outputs .baklava-node-interface .__port');

    const initialLeftInterfacesCount = await leftInterfaces.count();
    const initialRightInterfacesCount = await rightInterfaces.count();

    // switch from left to right
    const leftInf = await leftInterfaces.nth(4);
    await leftInf.click({ button: 'right' });

    await page.getByText('Move right').click();
    expect(await rightInterfaces.count()).toBe(initialRightInterfacesCount + 1);

    // switch from right to left
    const rightInf = await rightInterfaces.nth(4);
    await rightInf.click({ button: 'right' });

    await page.getByText('Move left').click();
    expect(await rightInterfaces.count()).toBe(initialLeftInterfacesCount);
});
