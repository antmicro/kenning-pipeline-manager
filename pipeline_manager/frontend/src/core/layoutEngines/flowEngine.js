/*
 * Copyright (c) 2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import BaseLayoutEngine from './baseEngine.js';

/**
 * Create a topological order from an adjacency list
 * @param adj the adjacency list
 * @returns {List} list of nodes in topological order
 */

const dummyNodeHeight = 50;
const dummyNodeWidth = 300;
const nodeMarginVertical = 100;
const nodeMarginHorizontal = 50;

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

/**
 * Create a layering from ordered list of nodes
 * @param sorted - the topologicaly sorted nodes (in reverse order)
 * @param parents map - adjacency list or parent list of nodes
 * @returns [List, Map] - list of layers and map of node assignments
 */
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

/**
 * Create dummy nodes on connections that span through many layers
 * @param layers
 * @param {Map} assigned - map of node assignments to layers
 * @param graph
 * @param adj - adjacency list
 * @param parents - nodes' parents list
 */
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

/**
 * Compute bayrocenters of nodes using a source layer
 * @param layerSource the source layers
 * @param layerNodes layer with nodes to compute centers for
 * @param adj - adjacency list
 * @returns {Map} centers - map of computed centers for nodes
 */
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

/**
 * Sort each layer in accordance to nodes' centers
 * @param layers
 * @param adj - adjacency list
 */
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

/**
 * Compute averages of nodes' parents positions
 * @param layerSource the source layers
 * @param layerNodes layer with nodes to compute centers for
 * @param adj - adjacency list
 * @param positions map of already assigned positions
 * @returns {Map} desiredPositions - map of computed desired positions for nodes
 */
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

let nodeHeights;
/**
 * Calculate node's height
 * @param nodeId
 * @param graph
 * @returns {Number} height of node
 */
function getNodeHeight(nodeId, graph) {
    if (nodeHeights === undefined) {
        nodeHeights = new Map();
        graph.nodes.forEach((node) => {
            nodeHeights.set(node.id, node.height);
        });
    }

    if (!nodeId.startsWith('dummy:')) { return nodeHeights.get(nodeId); }
    return dummyNodeHeight;
}

/**
 * Calculate nods' positions
 * @param layers
 * @param adj - adjacency list
 * @param graph
 * @returns {Map} map of positions that should be assigned to nodes
 */
function computePositionsOfNodes(layers, adj, graph) {
    const positions = new Map();

    let horizontalPosition = 0;

    for (let i = layers.length - 1; i >= 0; i -= 1) {
        if (i === layers.length - 1) {
            let currentPos = 0;
            layers[i].forEach((nodeId) => {
                positions.set(nodeId, { x: 0, y: currentPos });
                currentPos += getNodeHeight(nodeId, graph) + nodeMarginVertical + 50;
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
                    getNodeHeight(nodeId, graph) +
                    nodeMarginVertical + 50;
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
                getNodeHeight(nodeId, graph) + nodeMarginVertical;
        });
    }

    return positions;
}

/**
 * Calculate the positions of nodes using the Sutiyama's approach
 * @param graph
 * @returns {Map} map of positions that should be assigned to nodes
 */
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
    sortLayersUsingCenters(layers, adj);
    return computePositionsOfNodes(layers, adj, graph);
}

/**
 * Calculate the position of node inside a layer
 * @param layer
 * @param node
 * @returns {Number} position of the node
 */
function pos(layer, nodeId) {
    return layer.indexOf(nodeId);
}

/**
 * Mark first type conflicts - non inner segments crossing inner segments
 * @param parents - parents list for nodes
 * @param layers
 * @returns {Set} Set of edges which are conflicting
 */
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

/**
 * Create vertical blocks of nodes. It uses the median upper neighbour
 * for calculating the block. This method returns the root map, which maps
 * every node to it's block's root and the align map, which maps every node to its
 * successor in the block (the final block points to the root, forming a circular linked list)
  * @param layers
  * @param marked - first type conflicts marked
  * @param parents - parents list
 * @returns {[Map, Map]} the root and align maps
 */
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

/**
 * Place node blocks in suitable positions. Node blocks are generated during verticalAlignment
 * This is the first variant of this algorithm
  * @param layers
  * @param root - map of nodes blocks' roots
  * @param align - map of nodes successors in blocks (circular)
 * @returns {Map} the horizontal positions of nodes
 */
function horizontalCompactionA(layers, root, align) {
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

/**
 * Place node blocks in suitable positions. Node blocks are generated during verticalAlignment
 * This is the second variant of this algorithm
  * @param layers
  * @param root - map of nodes blocks' roots
  * @param align - map of nodes successors in blocks (circular)
 * @returns {Map} the horizontal positions of nodes
 */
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

/**
 * Compute the layout using the Brandes and Kopf approach
  * @param graph
  * @param {Boolean} compactionA - flag describing whether the
  * algorithm should use horizontalCompactionA
  * (false by default)
 * @returns {Map} the positions of nodes
 */
function brandesKopfApproach(graph, compactionA = false) {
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
    let positionsInLayers = null;
    if (compactionA) {
        positionsInLayers = horizontalCompactionA(layers, root, align);
    } else {
        positionsInLayers = horizontalCompactionB(layers, root, align);
    }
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

/**
 * Compute the inner shift of nodes inside blocks.
 * The blocks can be calculated using verticalAlignment
  * @param root - map of nodes' blocks' roots
  * @param align - map of nodes' successors in blocks
  * @param layers
  * @param graph
 * @returns {{Map, Map}} map of nodes' inner shifts and the block sizes
 */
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
            const s = innerShift.get(p) + getNodeHeight(p, graph) - getNodeHeight(q, graph);
            innerShift.set(q, s);
            left = Math.min(left, s);
            right = Math.max(right, s + getNodeHeight(q, graph));
        }
        b.forEach((v) => {
            innerShift.set(v, innerShift.get(v) - left);
        });
        blockSize.set(b[0], right - left);
    });

    return { innerShift, blockSize };
}

/**
 * Place node blocks in suitable positions. Node blocks are generated during verticalAlignment
 * This is the third variant of this algorithm that also takes into account the sizes of nodes
  * @param layers
  * @param root - map of nodes' blocks' roots
  * @param align - map of nodes' successors in blocks
  * @param graph
  * @param innerShift - map of offsets of nodes in their respective blocks
 * @returns {Map}  map of horizontal positions of nodes
 */
function horizontalCompactionWithSize(layers, root, align, graph, innerShift) {
    const nodeSpacing = 180;

    const shift = new Map();
    const x = new Map();
    const sink = new Map();

    layers.forEach((layer) => {
        layer.forEach((node) => {
            sink.set(node, node);
            shift.set(node, Infinity);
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
                        const sc = x.get(v) + innerShift.get(w) - x.get(u)
                            - innerShift.get(n) - getNodeHeight(n, graph) - nodeSpacing;
                        shift.set(sink.get(u),
                            Math.min(shift.get(sink.get(u)), sc));
                    } else {
                        const sb = x.get(u) + innerShift.get(n)
                            + getNodeHeight(n, graph) - innerShift.get(w) + nodeSpacing;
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

/**
 * Compute the positions of nodes. This is basically an extension of the
 * Brandes and Kopf approach with the second compaction but also taking into account
 * the node's sizes (and potentially ports' locations)
  * @param graph
 * @returns {Map} map of positions of nodes
 */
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

    assigned.forEach((a, k) => assigned.set(k, layers.length - a - 1));
    const conflicts = markFirstTypeConflicts(parents, layers);
    const { root, align } = verticalAlignment(layers, conflicts, parents);
    const { innerShift } = calculateInnerShift(root, align, layers, adj, graph);
    const positionsInLayers = horizontalCompactionWithSize(layers, root, align, graph, innerShift);
    const positions = new Map();
    const layerOffsets = new Array(layers.length).fill(0);

    graph.nodes.forEach((node) => {
        if (layerOffsets[assigned.get(node.id)] < node.width) {
            layerOffsets[assigned.get(node.id)] = node.width;
        }
    });
    for (let i = 1; i < layers.length; i += 1) {
        layerOffsets[i] += layerOffsets[i - 1] + nodeMarginHorizontal;
    }
    positionsInLayers.forEach((v, k, _) => {
        positions.set(k,
            {
                x: layerOffsets[assigned.get(k)],
                y: v,
            });
    });
    return positions;
}

export default class FlowEngine extends BaseLayoutEngine {
    availableAlgorithms = ['brandes-kopf-a', 'brandes-kopf-b', 'size-port-aware', 'sugiyama'];

    async calculate(graph) {
        if (graph?.nodes?.length === 0) return graph;
        if (!this.availableAlgorithms.includes(this.activeAlgorithm)) {
            return graph;
        }
        let positions = null;
        try {
            switch (this.activeAlgorithm) {
                case 'size-port-aware':
                    positions = sizePortApproach(graph);
                    break;
                case 'sugiyama':
                    positions = sugiyamaApproach(graph);
                    break;
                case 'brandes-kopf-a':
                    positions = brandesKopfApproach(graph, true);
                    break;
                case 'brandes-kopf-b':
                    positions = brandesKopfApproach(graph, false);
                    break;
                default:
                    positions = undefined;
            }
            return {
                ...graph,
                nodes: graph.nodes.map((node) => ({
                    ...node,
                    position: positions.get(node.id) !== undefined ?
                        positions.get(node.id) : { x: 0, y: 0 },
                }),
                ),
            };
        } catch (err) {
            NotificationHandler.terminalLog(err);
            return {
                ...graph,
                nodes: graph.nodes.map((node) => ({
                    ...node,
                    position: { x: 0, y: 0 },
                })),
            };
        }
    }
}
