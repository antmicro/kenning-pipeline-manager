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

    return [res, indegree];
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

function addDummyNodes(layers, assigned, graph, adj) {
    graph.connections.forEach((con) => {
        if (assigned.get(con.from) - assigned.get(con.to) > 1) {
            for (let i = assigned.get(con.to) + 1; i < assigned.get(con.from); i += 1) {
                const dummyName = `dummy:${con.from}:${con.to}:${i}`;
                const dummyNamePrev = `dummy:${con.from}:${con.to}:${i - 1}`;
                if (i === assigned.get(con.to) + 1) {
                    adj.set(dummyName, [con.to]);
                } else if (assigned.get(con.from) - assigned.get(con.to) > 2) {
                    adj.set(dummyName, [dummyNamePrev]);
                }
                if (i === assigned.get(con.from) - 1) {
                    adj.get(con.from).push(dummyName);
                }
                layers[i].push(dummyName);
            }
        }
    });
}

function computeCenters(layerSource, layerNodes, adj) {
    const centers = new Map();
    layerNodes.forEach((nodeId) => {
        let conCounter = 0;
        let posSum = 0;
        let pos = -1;
        layerSource.forEach((sourceId) => {
            pos += 1;
            if (adj.get(sourceId)?.includes(nodeId) || adj.get(nodeId)?.includes(sourceId)) {
                conCounter += 1;
                posSum += pos;
            }
        });
        if (conCounter !== 0) {
            centers.set(nodeId, posSum / conCounter);
        }
    });
    return centers;
}

function sortLayersUsingCenters(layers, adj) {
    for (let i = layers.length - 2; i >= 0; i -= 1) {
        const centers = computeCenters(layers[i + 1], layers[i], adj);
        layers[i].sort((a, b) => centers.get(a) - centers.get(b));
    }
}

function assignDesiredPositionsInLayer(layerSource, layerNodes, adj, positions) {
    // TODO
}

function assignFinalPosition(nodeId, positionsInLayer, graph, horizontalPosition) {
    // TODO
}

function computePostitionsOfNodes(layers, adj, graph, indegree) {
    const dummyNodeHeight = 100;
    const nodeMarginVertical = 20;
    const nodeMarginHorizontal = 30;

    let positions = new Map();

    let horizontalPosition = 0;

    for (let i = 0; i < layers.length; i += 1) {
        if (i === 0) {
            let currentPos = 0;
            layers[i].forEach((nodeId) => {
                positions.set(nodeId, { x: 0, y: currentPos });
                currentPos += graph.nodes.find((n) => n.id === nodeId).height + nodeMarginVertical;
            });
            continue;
        }

        const positionsInLayer = new Map();
        const desiredPositions = assignDesiredPositionsInLayer(layers[i - 1], layers[i], adj);

        const dummies = layers[i].filter((id) => id.startsWith('dummy:'));
        const normal = layers[i].filter((id) => !id.startsWith('dummy:'));
        normal.sort((a, b) => indegree(b) - indegree(a));

        dummies.forEach((dummy) => {
            assignFinalPosition(dummy, positionsInLayer, graph, horizontalPosition);
        });
        normal.forEach((nodeId) => {
            assignFinalPosition(nodeId, positionsInLayer, graph, horizontalPosition);
        });

        const tempMap = [...positions, ...positionsInLayer];
        positions = tempMap;

        let maxWidth = 0;
        layers[i].forEach((nodeId) => {
            const { width } = graph.nodes.find((n) => n.id === nodeId);
            if (width > maxWidth) {
                maxWidth = width;
            }
        });
        horizontalPosition += maxWidth + nodeMarginHorizontal;
    }

    return positions;
}

export default class FlowEngine extends BaseLayoutEngine {
    availableAlgorithms = ['flow'];

    async calculate(graph) {
        if (!this.availableAlgorithms.includes(this.activeAlgorithm)) {
            return graph;
        }
        console.log(graph);
        const adj = new Map();
        graph.nodes.forEach((node) => {
            adj.set(node.id, []);
        });
        graph.connections.forEach((con) => {
            adj.get(con.from).push(con.to);
        });

        const [sorted, indegree] = topoSort(adj);
        sorted.reverse();
        const [layers, assigned] = calculateLayers(sorted, adj);

        addDummyNodes(layers, assigned, graph, adj);
        layers.reverse();
        console.log(layers[10], layers[11], computeCenters(layers[10], layers[11], adj));
        const layersOrig = structuredClone(layers);
        console.log('layers before sorting:', layers);
        sortLayersUsingCenters(layers, adj);
        console.log('layers after sorting:', layers, layersOrig === layers);
        const positions = computePostitionsOfNodes(layers, adj, graph, indegree);
        // console.log(layers, assigned);
        return graph;
    }
}
