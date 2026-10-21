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

    indegree.forEach((v, k, _) => {
        if (v === 0) {
            queue.push(k);
        }
    });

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
    for (let i = 1; i < layers.length; i += 1) {
        const centers = computeCenters(layers[i - 1], layers[i], adj);
        layers[i].sort((a, b) => centers.get(a) - centers.get(b));
    }
}

function assignDesiredPositionsInLayer(layerSource, layerNodes, adj, positions) {
    const desiredPositions = new Map();
    layerNodes.forEach((nodeId) => {
        let positionSum = 0;
        let positionCounter = 0;
        layerSource.forEach((sourceId) => {
            if (adj.get(sourceId).includes(nodeId)) {
                positionSum += positions.get(sourceId);
                positionCounter += 1;
            }
        });
        if (positionCounter !== 0) {
            desiredPositions.set(nodeId, positionSum / positionCounter);
        } else {
            desiredPositions.set(nodeId, 0);
        }
    });
    return desiredPositions;
}

function getNodeHeight(nodeId, graph, dummyNodeHeight) {
    if (nodeId === '-1') return 0;
    if (!nodeId.startsWith('dummy:')) { return (nodeId !== '-1' ? graph.nodes.find((n) => n.id === nodeId).height : 0); }
    return dummyNodeHeight;
}

function computePostitionsOfNodes(layers, adj, graph) {
    const dummyNodeHeight = 10;
    const dummyNodeWidth = 300;
    const nodeMarginVertical = 100;
    const nodeMarginHorizontal = 50;

    const positions = new Map();

    let horizontalPosition = 0;

    for (let i = layers.length - 1; i >= 0; i -= 1) {
        if (i === layers.length - 1) {
            let currentPos = 0;
            layers[i].forEach((nodeId) => {
                positions.set(nodeId, { x: 0, y: currentPos });
                currentPos += getNodeHeight(nodeId, graph, dummyNodeHeight) + nodeMarginVertical;
            });
        } else {
            const desiredPositions = assignDesiredPositionsInLayer(
                layers[i + 1], layers[i], adj, positions);

            let currentPos;
            for (const nodeId of layers[i]) {
                if (currentPos === undefined || desiredPositions.get(nodeId) > currentPos) {
                    positions.set(
                        nodeId, { x: horizontalPosition, y: desiredPositions.get(nodeId) });
                } else {
                    positions.set(nodeId, { x: horizontalPosition, y: currentPos });
                }
                currentPos = positions.get(nodeId).y +
                    getNodeHeight(nodeId, graph, dummyNodeHeight) +
                    nodeMarginVertical;
            }
        }
        let maxWidth = 0;
        layers[i].forEach((nodeId) => {
            let width = 0;
            if (nodeId.startsWith('dummy:')) {
                width = dummyNodeWidth;
            } else {
                width = graph.nodes.find((n) => n.id === nodeId).width;
            }
            if (width > maxWidth) {
                maxWidth = width;
            }
        });
        horizontalPosition += maxWidth + nodeMarginHorizontal;
    }
    for (let i = 1; i < layers.length; i += 1) {
        const desiredPositions = assignDesiredPositionsInLayer(
            layers[i - 1], layers[i], adj, positions);

        let currentPos;
        layers[i].forEach((nodeId) => {
            if (currentPos === undefined || desiredPositions.get(nodeId) > currentPos) {
                positions.set(nodeId,
                    { x: positions.get(nodeId).x, y: desiredPositions.get(nodeId) });
            } else {
                positions.set(nodeId, { x: positions.get(nodeId).x, y: currentPos });
            }
            currentPos = positions.get(nodeId).y +
                getNodeHeight(nodeId, graph, dummyNodeHeight) + nodeMarginVertical;
        });
    }

    return positions;
}

function sugiyamaApproach(graph) {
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

    addDummyNodes(layers, assigned, graph, adj);
    // layers.reverse();
    sortLayersUsingCenters(layers, adj);
    return computePostitionsOfNodes(layers, adj, graph);
}

export default class FlowEngine extends BaseLayoutEngine {
    availableAlgorithms = ['flow'];

    async calculate(graph) {
        if (!this.availableAlgorithms.includes(this.activeAlgorithm)) {
            return graph;
        }

        const positions = sugiyamaApproach(graph);
        return {
            ...graph,
            nodes: graph.nodes.map((node) => ({
                ...node,
                position: positions.get(node.id) !== undefined ?
                    positions.get(node.id) : { x: 0, y: 0 },
            }),
            ),
        };
    }
}
