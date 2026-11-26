import {
    test, expect,
} from '@playwright/test';

import {
    loadSpecification, loadDataflow, getUrl, getNode, dragAndDrop, openSettingsPanel,
} from './config.js';

test('check bus connections', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-bus-specification.json');
    await loadDataflow(page, 'sample-bus-dataflow.json');

    const connections = await page.locator('.custom-connections-container > g');
    expect(await connections.count()).toBe(9);
});

async function assertBusLeftStubCount(node, count) {
    const stubs = await node.locator('.__port-bus-stub.--input').count();
    expect(stubs).toBe(count);
}

async function assertBusRightStubCount(node, count) {
    const stubs = await node.locator('.__port-bus-stub.--output').count();
    expect(stubs).toBe(count);
}

test('check bus interface swap interfaces', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-bus-specification.json');
    await loadDataflow(page, 'sample-bus-dataflow.json');

    const motherBoard = getNode(page, 'Motherboard');
    // check number of stubs on each side
    await assertBusLeftStubCount(motherBoard, 1);
    await assertBusRightStubCount(motherBoard, 8);

    // move I/O Controller and Memory nodes to left side.
    const ioNode = getNode(page, 'I/O Controller').locator('.__title');
    const memoryNode = getNode(page, 'Memory').locator('.__title');

    await dragAndDrop(page, ioNode, -25, 0);
    await dragAndDrop(page, memoryNode, -25, 0);

    // swap interfaces
    await openSettingsPanel(page);
    await page.getByRole('button', { name: 'Swap interfaces' }).click();

    await assertBusLeftStubCount(motherBoard, 8);
    await assertBusRightStubCount(motherBoard, 1);
});
