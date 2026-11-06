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

function addDummyNodes(layers, assigned, graph, adj, parents) {
    graph.connections.forEach((con) => {
        if (assigned.get(con.from) - assigned.get(con.to) > 1) {
            for (let i = assigned.get(con.to) + 1; i < assigned.get(con.from); i += 1) {
                const dummyName = `dummy:${con.from}:${con.to}:${i}`;
                const dummyNamePrev = `dummy:${con.from}:${con.to}:${i - 1}`;
                if (i === assigned.get(con.to) + 1) {
                    if (parents !== undefined) {
                        parents.get(con.to).push(dummyName);
                    }
                    adj.set(dummyName, [con.to]);
                } else if (assigned.get(con.from) - assigned.get(con.to) > 2) {
                    if (parents !== undefined) {
                        parents.set(dummyNamePrev, [dummyName]);
                    }
                    adj.set(dummyName, [dummyNamePrev]);
                }
                if (i === assigned.get(con.from) - 1) {
                    adj.get(con.from).push(dummyName);
                    if (parents !== undefined) {
                        parents.set(dummyName, [con.from]);
                    }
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
        let positionSum = 0;
        let position = -1;
        layerSource.forEach((sourceId) => {
            position += 1;
            if (adj.get(sourceId)?.includes(nodeId) || adj.get(nodeId)?.includes(sourceId)) {
                conCounter += 1;
                positionSum += position;
            }
        });
        if (conCounter !== 0) {
            centers.set(nodeId, positionSum / conCounter);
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

// eslint-disable-next-line no-unused-vars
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

function pos(layer, nodeId) {
    return layer.indexOf(nodeId);
}

function markFirstTypeConflicts(parents, layers) {
    const marked = new Set();
    for (let i = 1; i < layers.length - 2; i += 1) {
        let k0 = 0; let
            l = 1;
        for (let l1 = 0; l1 < layers[i + 1].length; l1 += 1) {
            if (l1 === layers[i + 1].length || (layers[i + 1][l1].startsWith('dummy:') && parents.get(layers[i + 1][l1])[0].startsWith('dummy:'))) {
                let k1 = layers[i].length;
                if (layers[i + 1][l1].startsWith('dummy:') && parents.get(layers[i + 1][l1])[0].startsWith('dummy:')) {
                    k1 = pos(layers[i]);
                }
                while (l <= l1) {
                    // eslint-disable-next-line no-loop-func
                    parents.get(layers[i + 1][l1]).forEach((vki) => {
                        const k = pos(layers[i], parents.get(layers[i + 1][l1])[0]);
                        if (k < k0 || k > k1) {
                            marked.add(vki, layers[i + 1][l1]);
                        }
                        l += 1;
                    });
                }
                k0 = k1;
            }
        }
    }
    return marked;
}

function verticalAlignment(layers, marked, parents) {
    const root = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            root.set(node, node);
        });
    });
    const align = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            align.set(node, node);
        });
    });
    for (let i = 0; i < layers.length; i += 1) {
        let r = 0;
        const layer = layers[i];
        for (let k = 0; k < layers[i].length; k += 1) {
            const vki = layer[k];
            if (parents.get(vki).length > 0) {
                const upper = parents.get(vki)
                    .sort((a, b) => pos(layers[i - 1], a) - pos(layers[i - 1], b));
                const d = parents.get(vki).length;
                const mv = [Math.floor((d + 1) / 2), Math.ceil((d + 1) / 2)];
                // eslint-disable-next-line no-loop-func
                mv.forEach((m) => {
                    if (align.get(vki) === vki) {
                        if (!marked.has(upper[m], vki) && r < pos(layers[i - 1], upper[m])) {
                            align[upper[m]] = vki;
                            root[vki] = root[upper[m]];
                            align[vki] = root[vki];
                            r = pos(layers[i - 1], upper[m]);
                        }
                    }
                });
            }
        }
    }
    return { root, align };
}

function horizontalCompactionB(layers, root, align) {
    const sink = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            sink.set(node, node);
        });
    });

    const shift = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            shift.set(node, Infinity);
        });
    });
    const x = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            x.set(node, undefined);
        });
    });
    function placeBlock(v) {
        if (x.get(v) === undefined) {
            x.set(v, 0);
            let w = v;
            do {
                // eslint-disable-next-line no-loop-func
                const wLayer = layers.find((l) => l.indexOf(w) !== -1);
                if (pos(wLayer, w) > 0) {
                    const u = root.get(wLayer[pos(wLayer, w) - 1]);
                    placeBlock(u);
                    if (sink.get(v) === v) sink.set(v, sink.get(u));
                    const delta = 500;
                    if (sink.get(v) !== sink.get(u)) {
                        shift.set(sink.get(u),
                            Math.min(shift.get(sink.get(u)), x.get(v) - x.get(u) - delta));
                    } else {
                        x.set(v, Math.max(x.get(v), x.get(u) + delta));
                    }
                }
                w = align.get(w);
            } while (w !== v);
            while (align.get(w) !== v) {
                w = align.get(w);
                x.set(w, x.get(v));
                sink.set(w, sink.get(v));
            }
        }
    }
    layers.forEach((layer) => {
        layer.forEach((v) => {
            if (root.get(v) === v) {
                placeBlock(v);
            }
        });
    });
    for (let i = 0; i < layers.length; i += 1) {
        const v1i = layers[i][0];
        if (sink.get(v1i) === v1i) {
            if (shift.get(sink.get(v1i)) === Infinity) shift.set(sink.get(v1i), 0);
            let j = i;
            let k = 0;
            let v = layers[j][k];
            const delta = 500;
            do {
                v = layers[j][k];
                while (align.get(v) !== root.get(v)) {
                    v = align.get(v);
                    j += 1;
                    // eslint-disable-next-line no-loop-func
                    if (pos(layers.find((layer) => layer.includes(v)), v) > 0) {
                        const u = layers
                            // eslint-disable-next-line no-loop-func
                            .find((layer) => layer.includes(v))[pos(layers.find(
                            // eslint-disable-next-line no-loop-func
                                (layer) => layer.includes(v)), v) - 1];
                        shift.set(sink.get(u),
                            Math.min(shift.get(sink.get(u)),
                                shift.get(sink.get(v)) + x.get(v) - x.get(u) - delta));
                    }
                }
                // eslint-disable-next-line no-loop-func
                k = pos(layers.find((layer) => layer.includes(v)), v) + 1;
            } while (k < layers[i].length && sink.get(v) === sink.get(layers[j][k]));
        }
    }
    layers.forEach((layer) => {
        layer.forEach((v) => {
            x.set(v, x.get(v) + shift.get(sink.get(v)));
        });
    });
    return x;
}

// eslint-disable-next-line no-unused-vars
function horizontalCompaction(layers, root, align) {
    const sink = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            sink.set(node, node);
        });
    });

    const shift = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            shift.set(node, Infinity);
        });
    });
    const x = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            x.set(node, undefined);
        });
    });
    function placeBlock(v) {
        if (x.get(v) === undefined) {
            x.set(v, 0);
            let w = v;
            do {
                // eslint-disable-next-line no-loop-func
                const wLayer = layers.find((l) => l.indexOf(w) !== -1);
                if (pos(wLayer, w) > 0) {
                    const u = root.get(wLayer[pos(wLayer, w) - 1]);
                    placeBlock(u);
                    if (sink.get(v) === v) sink.set(v, sink.get(u));
                    const delta = 500;
                    if (sink.get(v) !== sink.get(u)) {
                        shift.set(sink.get(u),
                            Math.min(shift.get(sink.get(u)), x.get(v) - x.get(u) - delta));
                    } else {
                        x.set(v, Math.max(x.get(v), x.get(u) + delta));
                    }
                }
                w = align.get(w);
            } while (w !== v);
        }
    }
    layers.forEach((layer) => {
        layer.reverse();
        layer.forEach((v) => {
            if (root.get(v) === v) {
                placeBlock(v);
            }
        });
    });
    layers.forEach((layer) => {
        layer.forEach((v) => {
            x.set(v, x.get(root.get(v)));
            if (shift.get(sink.get(root.get(v))) < Infinity) {
                x.set(v, x.get(v) + shift.get(sink.get(root.get(v))));
            }
        });
    });
    return x;
}

// eslint-disable-next-line no-unused-vars
function brandesKopfApproach(graph) {
    const adj = new Map();
    const parents = new Map();
    graph.nodes.forEach((node) => {
        adj.set(node.id, []);
        parents.set(node.id, []);
    });
    graph.connections.forEach((con) => {
        adj.get(con.from).push(con.to);
        parents.get(con.to).push(con.from);
    });
    const sorted = topoSort(adj);
    sorted.reverse();
    const [layers, assigned] = calculateLayers(sorted, adj);
    addDummyNodes(layers, assigned, graph, adj, parents);
    layers.reverse();
    const conflicts = markFirstTypeConflicts(parents, layers);
    const { root, align } = verticalAlignment(layers, conflicts, parents);
    const positionsInLayers = horizontalCompactionB(layers, root, align);
    const positions = new Map();
    // TODO:
    // for vd up down
    // for hd left right
    // vertical, horizontal
    // align to smallest width (I think this is not needed)
    // set coordinates to average median of all 4 after v,h
    positionsInLayers.forEach((v, k, _) => {
        positions.set(k,
            {
                x: layers.indexOf(layers.find((l) => l.indexOf(k) !== -1)) * 400,
                y: v,
            });
    });
    return positions;
}

function calculateInnerShift(root, align, layers, graph) {
    const innerShift = new Map();
    const blockSize = new Map();
    layers.forEach((layer) => {
        layer.forEach((v) => {
            innerShift.set(v, 0);
        });
    });
    const roots = new Set();
    root.forEach((v, _) => {
        roots.add(v);
    });
    const blocks = [[]];
    roots.forEach((rt) => {
        const block = [rt];
        let v = align.get(rt);
        while (v !== rt) {
            block.push(v);
            v = align.get(v);
        }
        blocks.push(block);
    });
    blocks.forEach((b) => {
        let left = 0;
        let right = 0;
        if (b.length < 2) return;

        for (let i = 1; i < b.length; i += 1) {
            const p = b[i - 1];
            const q = b[i];
            const pfactor = p.startsWith('dummy:') ? 0.5 : 1;
            const qfactor = q.startsWith('dummy:') ? 0.5 : 1;
            const s = innerShift.get(p) + getNodeHeight(p, graph, 25) * pfactor
                - getNodeHeight(q, graph, 25) * qfactor;
            innerShift.set(q, s);
            left = Math.min(left, s);
            right = Math.max(right, s + getNodeHeight(q, graph, 25));
        }
        b.forEach((v) => {
            innerShift.set(v, innerShift.get(v) - left);
        });
        blockSize.set(b[0], right - left);
    });

    return { innerShift, blockSize };
}

function horizontalCompactionC(layers, root, align, graph, innerShift) {
    const sink = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            sink.set(node, node);
        });
    });

    const shift = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            shift.set(node, Infinity);
        });
    });
    const x = new Map();
    layers.forEach((layer) => {
        layer.forEach((node) => {
            x.set(node, undefined);
        });
    });
    function placeBlock(v) {
        if (x.get(v) === undefined) {
            x.set(v, 0);
            let w = v;
            let initial = true;
            do {
                // eslint-disable-next-line no-loop-func
                const wLayer = layers.find((l) => l.indexOf(w) !== -1);
                if (pos(wLayer, w) > 0) {
                    const n = wLayer[pos(wLayer, w) - 1];
                    const u = root.get(n);
                    placeBlock(u);
                    if (sink.get(v) === v) sink.set(v, sink.get(u));
                    if (sink.get(v) !== sink.get(u)) {
                        // TODO: factor out dummy node height and separation
                        const sc = x.get(u) + innerShift.get(w) - x.get(u)
                            - innerShift.get(n) - getNodeHeight(n, graph, 25) - 50;
                        shift.set(sink.get(u),
                            Math.min(shift.get(sink.get(u)), sc));
                    } else {
                        const sb = x.get(u) + innerShift.get(u)
                            + getNodeHeight(n, graph, 25) - innerShift.get(w) + 50;
                        if (initial) {
                            x.set(v, sb);
                            initial = false;
                        } else {
                            x.set(v, Math.max(x.get(v), sb));
                        }
                    }
                }
                w = align.get(w);
            } while (w !== v);
        }
    }
    layers.forEach((layer) => {
        layer.reverse();
        layer.forEach((v) => {
            if (root.get(v) === v) {
                placeBlock(v);
            }
        });
    });
    layers.forEach((layer) => {
        layer.forEach((v) => {
            x.set(v, x.get(root.get(v)));
            if (shift.get(sink.get(root.get(v))) < Infinity) {
                x.set(v, x.get(v) + shift.get(sink.get(root.get(v))));
            }
        });
    });
    return x;
}

function sizePortApproach(graph) {
    const adj = new Map();
    const parents = new Map();
    graph.nodes.forEach((node) => {
        adj.set(node.id, []);
        parents.set(node.id, []);
    });
    graph.connections.forEach((con) => {
        adj.get(con.from).push(con.to);
        parents.get(con.to).push(con.from);
    });
    const sorted = topoSort(adj);
    sorted.reverse();
    const [layers, assigned] = calculateLayers(sorted, adj);
    addDummyNodes(layers, assigned, graph, adj, parents);
    layers.reverse();
    const conflicts = markFirstTypeConflicts(parents, layers);
    const { root, align } = verticalAlignment(layers, conflicts, parents);
    const { innerShift } = calculateInnerShift(root, align, layers, adj, graph);
    const positionsInLayers = horizontalCompactionC(layers, root, align, graph, innerShift);
    // TODO: edge straightening
    const positions = new Map();
    positionsInLayers.forEach((v, k, _) => {
        positions.set(k,
            {
                x: layers.indexOf(layers.find((l) => l.indexOf(k) !== -1)) * 400,
                y: v,
            });
    });
    return positions;
}

export default class FlowEngine extends BaseLayoutEngine {
    availableAlgorithms = ['flow'];

    async calculate(graph) {
        if (!this.availableAlgorithms.includes(this.activeAlgorithm)) {
            return graph;
        }
        const positions = sizePortApproach(graph);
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
