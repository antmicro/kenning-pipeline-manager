/*
 * Copyright (c) 2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import BaseLayoutEngine from './baseEngine.js';

function topoSort(adj) {
    const indegree = new Map();
    adj.forEach((v, k, m) => {
        indegree.set(k, 0);
    });
    adj.forEach((v, k, m) => {
        v.forEach((id) => {
            indegree.set(id, indegree.get(id) + 1);
        });
    });
    const queue = [];
    const res = [];

    // Add all nodes with indegree 0
    // into the queue
    console.log(indegree);
    indegree.forEach((v, k, m) => {
        console.log(v);
        if (v === 0) {
            queue.push(k);
        }
    });
    // Kahn’s Algorithm
    while (queue.length > 0) {
        const top = queue.shift();
        res.push(top);
        for (const next of adj.get(top)) {
            indegree.set(next, indegree.get(next) - 1);
            if (indegree.get(next) === 0) queue.push(next);
        }
    }

    return res;
}
export default class FlowEngine extends BaseLayoutEngine {
    availableAlgorithms = ['flow'];

    async calculate(graph) {
        const adj = new Map();
        graph.nodes.forEach((node) => {
            adj.set(node.id, []);
        });
        console.log(adj);
        graph.connections.forEach((con) => {
            adj.get(con.from).push(con.to);
        });

        const sorted = topoSort(adj);
        console.log(sorted);
        return graph;
    }
}
