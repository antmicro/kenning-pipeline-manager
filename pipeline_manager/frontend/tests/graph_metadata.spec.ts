/*
 * Copyright (c) 2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { test, expect, Page } from '@playwright/test';
import fs from 'fs/promises';
import { getPathToJsonFile, getUrl, saveFileAs } from './config.js';
import { callFrontendRPC } from './utils/endpoints';

async function readJson(filename: string) {
    return JSON.parse(await fs.readFile(getPathToJsonFile(filename), 'utf-8'));
}

test.beforeEach(async ({ page }: { page: Page }) => {
    await page.goto(getUrl());
    await page.waitForSelector('.logo');
});

test('preserve additionalData on top-level and nested graphs', async ({ page }) => {
    const specification = await readJson('sample-subgraph-specification.json');
    const dataflow = await readJson('sample-subgraph-dataflow.json');
    for (const [index, graph] of dataflow.graphs.entries()) {
        graph.additionalData = {
            name: `metadata-${index}`,
            memory_maps: { map: { memory: { address: 4096, size: 8192 } } },
            values: [null, false, 42, 'text', { nested: true }],
        };
    }
    const loaded = await callFrontendRPC(page, 'specification_graph_change', {
        specification, dataflow,
    });
    expect(loaded.error).toBeUndefined();
    const saved = await callFrontendRPC(page, 'graph_get');
    expect(saved.error).toBeUndefined();
    for (const graph of dataflow.graphs) {
        const restored = saved.result.dataflow.graphs.find((item) => item.id === graph.id);
        expect(restored.additionalData).toEqual(graph.additionalData);
    }

    // Loading a graph without metadata must clear previously loaded metadata.
    for (const graph of dataflow.graphs) {
        delete graph.additionalData;
    }
    await callFrontendRPC(page, 'graph_change', { dataflow });
    const cleared = await callFrontendRPC(page, 'graph_get');
    for (const graph of cleared.result.dataflow.graphs) {
        expect(graph.additionalData).toBeUndefined();
    }
});

test('saved dataflow file keeps additionalData of all graphs', async ({ page }, testInfo) => {
    const specification = await readJson('sample-subgraph-specification.json');
    const dataflow = await readJson('sample-subgraph-dataflow.json');
    for (const [index, graph] of dataflow.graphs.entries()) {
        graph.additionalData = { name: `metadata-${index}`, values: [null, false, 42] };
    }
    await callFrontendRPC(page, 'specification_graph_change', { specification, dataflow });
    const file = await saveFileAs(page, testInfo, 'dataflow', 'metadata');
    const saved = JSON.parse(await fs.readFile(file, 'utf-8'));
    for (const graph of dataflow.graphs) {
        const restored = saved.graphs.find((item) => item.id === graph.id);
        expect(restored.additionalData).toEqual(graph.additionalData);
    }
});
