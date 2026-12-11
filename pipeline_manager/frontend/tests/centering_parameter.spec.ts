import {
    test, Page,
    expect,
} from '@playwright/test';
import {
    getNodeByID,
    getUrl,
} from './config.js';

async function getModifiedUrl(page: Page, centerAt: string) {
    const spec = `{
    "version": "20250623.14",
    "nodes": [
        {
            "name": "Default node",
            "category": "Default category"
        }
    ],
    "metadata": {
        "editableTypes": true
    },
    "graphs": []
}`;
    const specBase64 = await page.evaluate(`window.btoa(\`${spec}\`)`);
    const dataflow = `{
    "graphs": [
        {
            "id": "ff73bb84-b8a8-46a5-b3a3-bad964d9109b",
            "nodes": [
                {
                    "id": "b59c1382-a9d0-45ad-97c5-db9b7e4a08b7",
                    "position": {
                        "x": 0,
                        "y": 0
                    },
                    "width": 0,
                    "twoColumn": false,
                    "interfaces": [],
                    "properties": [],
                    "enabledInterfaceGroups": [],
                    "views": [],
                    "name": "Default node",
                    "instanceName": "Default node"
                }
            ],
            "groups": [],
            "connections": []
        }
    ],
    "entryGraph": "ff73bb84-b8a8-46a5-b3a3-bad964d9109b",
    "version": "20250623.14"
}`;
    const dataflowBase64 = await page.evaluate(`window.btoa(\`${dataflow}\`)`);

    return getUrl().concat(`?spec=data:application/json;base64,${specBase64}&graph=data:application/json;base64,${dataflowBase64}&center_at=${centerAt}&preview=true`);
}

test('Test centering parameters', async ({ page }) => {
    // Load the graph with centering, check if node is centered properly
    const directions = ['top', 'bottom', 'left', 'right'];

    for (const direction of directions) {
        await page.goto(await getModifiedUrl(page, direction));

        const node = getNodeByID(page, 'b59c1382-a9d0-45ad-97c5-db9b7e4a08b7');
        const nodeBox = await node.boundingBox();

        expect(nodeBox).not.toBe(null);

        const pageWidth : number = await page.evaluate('window.outerWidth');
        const pageHeight : number = await page.evaluate('window.outerHeight');

        if (direction === 'top') {
            expect(nodeBox.y).toBeLessThan(pageHeight / 2);
        } else if (direction === 'bottom') {
            expect(nodeBox.y).toBeGreaterThan(pageHeight / 2);
        } else if (direction === 'right') {
            expect(nodeBox.x).toBeGreaterThan(pageWidth / 2);
        } else if (direction === 'left') {
            expect(nodeBox.x).toBeLessThan(pageWidth / 2);
        }
    }
});
