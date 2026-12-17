import { test, expect, Locator } from '@playwright/test';
import {
    getUrl, getNode, getElementStyleAttribute,
    loadSpecification, loadDataflow, openSettingsPanel,
} from './config.js';

async function getNodePositions(node: Locator) {
    const left = await getElementStyleAttribute(node, 'left');
    const top = await getElementStyleAttribute(node, 'top');

    return {
        x: left,
        y: top,
    };
}

test('test node position across views', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-views-specification.json');
    await loadDataflow(page, 'sample-views-dataflow.json');

    const zoomButton = page.locator('.zoom-center');

    // get node position
    const node = await getNode(page, 'Source').first();
    const nodeStartPosition = await node.boundingBox();
    expect(nodeStartPosition !== null).toBeTruthy();

    // move node
    await node.click();
    await page.mouse.down();
    await page.mouse.move(nodeStartPosition!.x + 100, nodeStartPosition!.y);
    await page.mouse.up();

    await zoomButton.dispatchEvent('click');
    // get current node position
    const nodeBoxDefaultView = await getNodePositions(node);

    // Switch views.
    await openSettingsPanel(page);

    const selectedView = page.locator('.baklava-select').and(page.getByTitle('Switches between preconfigured views for the graph'));
    await selectedView.hover();
    await page.mouse.wheel(0, 250);
    await selectedView.click();
    const dropdown = selectedView.locator('.__dropdown');

    await dropdown.getByText('tree').click({ force: true });

    await zoomButton.dispatchEvent('click');

    const nodeTreePosition = await getNodePositions(node);

    expect((nodeBoxDefaultView.x !== nodeTreePosition.x) &&
        (nodeBoxDefaultView.y !== nodeTreePosition.y)).toBeTruthy();

    // Switch views to default
    await openSettingsPanel(page);
    await selectedView.dispatchEvent('click');
    await dropdown.scrollIntoViewIfNeeded();
    await dropdown.getByText('default').click({ force: true });
    await zoomButton.dispatchEvent('click');

    const nodeCurrentPosition = await getNodePositions(node);

    expect((nodeBoxDefaultView.x === nodeCurrentPosition.x) &&
        (nodeBoxDefaultView.y === nodeCurrentPosition.y)).toBeTruthy();
});

test('test auto layout with views', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-views-specification.json');
    await loadDataflow(page, 'sample-views-dataflow.json');

    const zoomButton = page.locator('.zoom-center');

    // Switch views.
    await openSettingsPanel(page);

    const selectedView = page.locator('.baklava-select').and(page.getByTitle('Switches between preconfigured views for the graph'));
    await selectedView.click();
    const dropdown = selectedView.locator('.__dropdown');

    await dropdown.getByText('tree').click({ force: true });
    await zoomButton.dispatchEvent('click');

    // dump nodes positions before auto layout
    const nodes = page.locator('.baklava-node');
    const nodesCount = await nodes.count();

    const nodesPositionBefore = [];

    for (let i = 0; i < nodesCount; i++) {
        const node = nodes.nth(i);
        nodesPositionBefore.push(await getNodePositions(node));
    }

    await openSettingsPanel(page);
    const selectedAutoLayout = page.locator('.baklava-select').and(page.getByTitle('Defines the default autolayout algorithm'));
    await selectedAutoLayout.click();
    const dropdownLayout = selectedAutoLayout.locator('.__dropdown');

    await dropdownLayout.getByText('CytoscapeEngine - grid').click({ force: true });

    await page.getByRole('button', { name: 'Apply autolayout' }).click();

    const nodesPositionAfter = [];

    for (let i = 0; i < nodesCount; i++) {
        const node = nodes.nth(i);
        nodesPositionAfter.push(await getNodePositions(node));
    }

    for (let i = 0; i < nodesCount; i++) {
        const before = nodesPositionBefore[i];
        const after = nodesPositionAfter[i];

        const dx = Math.abs(before.x - after.x);
        const dy = Math.abs(before.y - after.y);

        expect(dx + dy < 10).toBeFalsy();
    }
});
