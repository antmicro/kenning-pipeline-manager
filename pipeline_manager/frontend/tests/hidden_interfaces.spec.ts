import {
    test, expect, Page,
    TestInfo,
} from '@playwright/test';
import {
    getUrl,
    loadSpecification,
    loadDataflow,
    openSettingsPanel,
    assertInputCount,
    assertInoutCount,
    assertOutputCount,
    getNodeByID,
    openFileChooser,
    expectNoErrors,
    expectNode,
    saveFileAs,
} from './config.js';

async function saveDataflowAs(
    page: Page,
    testInfo: TestInfo,
    filename: string,
    graphs: string[] = [],
) {
    return saveFileAs(page, testInfo, 'dataflow', filename, graphs);
}

async function loadDatflowFromFile(page: Page, dataflowFile: string) {
    const fileChooser = await openFileChooser(page, 'dataflow');
    await fileChooser.setFiles(dataflowFile);
}
const nodeID = 'cda54946-f2a9-4147-b960-4708d448dd59';

test('squash interfaces through global menu', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-multiple-io-specification.json');
    await loadDataflow(page, 'sample-multiple-io-dataflow.json');

    const node = getNodeByID(page, nodeID);
    await expectNode(true, node, 'MultipleIO node is not present after loading dataflow.');

    await assertInoutCount(node, 8);
    await assertInputCount(node, 8);

    await openSettingsPanel(page);
    await page.waitForTimeout(200);
    const checkbox = page.getByText('Squash empty space when hiding interfaces', { exact: true });
    await checkbox.dispatchEvent('click');
    await page.waitForTimeout(200);

    await page.getByRole('button', { name: 'Hide unconnected interfaces' }).click();

    await page.waitForTimeout(200);
    // If the interfaces are not squashed there are 'ghost' interfaces between them
    // so this assert fails
    assertInputCount(node, 2);
    assertOutputCount(node, 0);

    await page.waitForTimeout(200);

    await page.getByRole('button', { name: 'Show hidden interfaces' }).click();

    await page.waitForTimeout(200);

    await assertInoutCount(node, 8);
    await assertInputCount(node, 8);
});

test('squash interfaces through node context menu', async ({ page }) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-multiple-io-specification.json');
    await loadDataflow(page, 'sample-multiple-io-dataflow.json');

    const node = getNodeByID(page, nodeID);
    await expectNode(true, node, 'MultipleIO node is not present after loading dataflow.');

    await assertInoutCount(node, 8);
    await assertInputCount(node, 8);

    await node.locator('.__title').click({ button: 'right' });
    await page.waitForTimeout(200);
    await page.getByText('Hide unconnected interfaces').nth(1).click({ force: true });

    await page.waitForTimeout(200);
    await node.locator('.__title').click({ button: 'right' });

    await page.waitForTimeout(200);
    await page.getByText('Squash empty space').nth(1).click({ force: true });

    await page.waitForTimeout(200);

    // If the interfaces are not squashed there are 'ghost' interfaces between them
    // so this assert fails
    assertInputCount(node, 2);
    assertOutputCount(node, 0);

    await node.locator('.__title').click({ button: 'right' });
    await page.waitForTimeout(200);
    await page.getByText('Show hidden interfaces').nth(1).click({ force: true });

    await page.waitForTimeout(200);

    await assertInoutCount(node, 8);
    await assertInputCount(node, 8);
});

test('save and load dataflow with squashed interfaces', async ({ page }, testInfo) => {
    await page.goto(getUrl());
    await loadSpecification(page, 'sample-multiple-io-specification.json');
    await loadDataflow(page, 'sample-multiple-io-dataflow.json');

    let node = getNodeByID(page, nodeID);
    await expectNode(true, node, 'MultipleIO node is not present after loading dataflow.');

    await assertInoutCount(node, 8);
    await assertInputCount(node, 8);

    await node.locator('.__title').click({ button: 'right' });
    await page.waitForTimeout(200);
    await page.getByText('Hide unconnected interfaces').nth(1).click({ force: true });

    await page.waitForTimeout(200);
    await node.locator('.__title').click({ button: 'right' });
    await page.waitForTimeout(200);

    await page.getByText('Squash empty space').nth(1).click({ force: true });

    await page.waitForTimeout(200);

    // If the interfaces are not squashed there are 'ghost' interfaces between them
    // so this assert fails
    assertInputCount(node, 2);
    assertOutputCount(node, 0);

    const filepath = await saveDataflowAs(page, testInfo, 'temp');
    await expectNoErrors(page);
    await loadDatflowFromFile(page, filepath);
    await expectNoErrors(page);
    await page.waitForTimeout(200);

    node = getNodeByID(page, nodeID);
    await expectNode(true, node, 'MultipleIO node is not present after loading dataflow.');

    assertInputCount(node, 2);
    assertOutputCount(node, 0);

    node = getNodeByID(page, nodeID);

    await node.locator('.__title').click({ button: 'right' });
    await page.waitForTimeout(200);
    await page.getByText('Show hidden interfaces').nth(1).click({ force: true });

    await page.waitForTimeout(200);

    await assertInoutCount(node, 8);
    await assertInputCount(node, 8);
});
