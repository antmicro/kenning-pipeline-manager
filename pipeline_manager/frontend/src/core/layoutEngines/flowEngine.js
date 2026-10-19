/*
 * Copyright (c) 2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import BaseLayoutEngine from './baseEngine.js';

function topoSort(adj) {
    const indegree = new Map();
    adj.forEach((_, k) => {
        indegree.set(k, 0);
    });
    adj.forEach((v, _) => {
        v.forEach((id) => {
            indegree.set(id, indegree.get(id) + 1);
        });
    });
    const queue = [];
    const res = [];

    // Add all nodes with indegree 0
    // into the queue
    indegree.forEach((v, k, _) => {
        if (v === 0) {
            queue.push(k);
        }
    });
    // Kahn’s Algorithm
    while (queue.length > 0) {
        const top = queue.shift();
        res.push(top);
        adj.get(top).forEach((next) => {
            indegree.set(next, indegree.get(next) - 1);
            if (indegree.get(next) === 0) queue.push(next);
        });
    }

    return res;
}

function calculateLayers(sorted, parentsMap) {
    const layers = [[]];
    const assigned = new Map();
    sorted.forEach((id) => {
        const parents = parentsMap.get(id);
        let maxLayer = -1;
        parents.forEach((p) => {
            if (assigned.get(p) > maxLayer) {
                maxLayer = assigned.get(p);
            }
        });
        assigned.set(id, maxLayer + 1);
        if (layers.length <= maxLayer + 1) {
            layers.push([id]);
        } else {
            layers[maxLayer + 1].push(id);
        }
    });
    return [layers, assigned];
}

function addDummyNodes(layers, assigned, graph) {
    graph.connections.forEach((con) => {
        if (assigned.get(con.from) - assigned.get(con.to) > 1) {
            for (let i = assigned.get(con.to) + 1; i < assigned.get(con.from); i += 1) {
                layers[i].push(`dummy:${con.from}:${con.to}`);
            }
        }
    });
}

export default class FlowEngine extends BaseLayoutEngine {
    availableAlgorithms = ['flow'];

    async calculate(graph) {
        if (!this.availableAlgorithms.includes(this.activeAlgorithm)) {
            return graph;
        }
        const adj = new Map();
        graph.nodes.forEach((node) => {
            adj.set(node.id, []);
        });
        graph.connections.forEach((con) => {
            adj.get(con.from).push(con.to);
        });

        const sorted = topoSort(adj);
        sorted.reverse();
        const [layers, assigned] = calculateLayers(sorted, adj);

        addDummyNodes(layers, assigned, graph);
        layers.reverse();
        // console.log(layers, assigned);
        return graph;
    }
}
