/*
 * Copyright (c) 2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import NotificationHandler from '../notifications.js';
import BaseLayoutEngine from './baseEngine.js';

/**
 * @typedef {{id: string, width: number, height: number}} Node
 * @typedef {{id: string, from: string, to: string}} Connection
 * @typedef {{nodes: Node[], connections: Connection[]}} Graph
 */

/**
 * Create a topological order from an adjacency list
 * @param {Map<string, string[]>} adj - the adjacency list
 * @returns {string[]} list of nodes in topological order
 */

const dummyNodeHeight = 50;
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
 * @param {string[]} sorted - the topologically sorted nodes (in reverse order)
 * @param {Map<string, string[]>} parentsMap - adjacency list or parent list of nodes
 * @returns {{layers: string[][], assigned: Map<string, number>}} -
 *   list of layers and map of node assignments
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
    return { layers, assigned };
}

/**
 * Create dummy nodes on connections that span through many layers
 * @param {string[][]} layers
 * @param {Map<string, number>} assigned - map of node assignments to layers
 * @param {Graph} graph
 * @param {Map<string, string[]>} adj - the adjacency list
 * @param {Map<string, string[]>} parents - nodes' parents list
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

let nodeHeights;
/**
 * Calculate node's height
 * @param {string} nodeId
 * @param {Graph} graph
 * @returns {number} - height of node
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
 * Calculate the layers, adjacency list, assignments and parents for a graph
 * @param {Graph} graph
 * @returns {{
 *   layers: string[][],
 *   adj: Map<string, string[]>,
 *   assigned: Map<string, number>,
 *   parents: Map<string, string[]>
 * }}
 */
function preprocess(graph) {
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
    const { layers, assigned } = calculateLayers(sorted, adj);

    addDummyNodes(layers, assigned, graph, adj, parents);

    return {
        layers, adj, assigned, parents,
    };
}

/**
 * Calculate the position of node inside a layer
 * @param {string[]} layer
 * @param {string} nodeId
 * @returns {number} - position of the node
 */
function pos(layer, nodeId) {
    return layer.indexOf(nodeId);
}

/**
 * Mark first type conflicts - non inner segments crossing inner segments
 * @param {Map<string, string[]>} parents - parents list for nodes
 * @param {string[][]} layers
 * @returns {Set<string>} Set of edges which are conflicting (stringified for hashing)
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
                            marked.add([vki, layers[i + 1][l1]].toString());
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
 * @param {string[][]} layers
 * @param {Set<string>} marked - first type conflicts marked
 * @param {Map<string, string[]>} parents - parents list for nodes
 * @returns {{root: Map<string, string>, align: Map<string, string>}} the root and align maps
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
                        if (!marked.has([upper[m], vki].toString())
                            && r < pos(layers[i - 1], upper[m])) {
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
 * Compute the inner shift of nodes inside blocks.
 * The blocks can be calculated using verticalAlignment
 * @param {Map<string, string>} root - map of nodes blocks' roots
 * @param {Map<string, string>} align - map of nodes successors in blocks (circular)
 * @param {string[][]} layers
 * @param {Graph} graph
 * @returns {{innerShift: Map<string, number>, blockSize: Map<string, number>}} -
 *   map of nodes' inner shifts and the block sizes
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
 * @param {string[][]} layers
 * @param {Map<string, string>} root - map of nodes blocks' roots
 * @param {Map<string, string>} align - map of nodes successors in blocks (circular)
 * @param {Graph} graph
 * @param {Map<string, number>} innerShift - map of offsets of nodes in their respective blocks
 * @returns {Map<string, number>} the horizontal positions of nodes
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
 * @param {Graph} graph
 * @returns {Map<string, {x: number, y: number}>} -
 *   map of positions that should be assigned to nodes
 */
function sizePortApproach(graph) {
    const {
        layers, adj, assigned, parents,
    } = preprocess(graph);
    layers.reverse();

    assigned.forEach((a, k) => assigned.set(k, layers.length - a - 1));
    const conflicts = markFirstTypeConflicts(parents, layers);
    const { root, align } = verticalAlignment(layers, conflicts, parents);
    const { innerShift } = calculateInnerShift(root, align, layers, adj, graph);
    const positionsInLayers = horizontalCompactionWithSize(layers, root, align, graph, innerShift);
    const positions = new Map();
    const layerOffsets = new Array(layers.length + 1).fill(0);
    const layerOffsetsBonus = new Array(layers.length + 1).fill(0);

    graph.nodes.forEach((node) => {
        if (layerOffsets[assigned.get(node.id) + 1] < node.width) {
            layerOffsets[assigned.get(node.id) + 1] = node.width;
            layerOffsetsBonus[assigned.get(node.id) + 1] = node.height;
        }
    });
    for (let i = 1; i < layers.length; i += 1) {
        layerOffsets[i] += layerOffsets[i - 1] +
            (Math.max(layerOffsetsBonus[i], layerOffsetsBonus[i + 1])) * 0.2 + nodeMarginHorizontal;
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

/**
 * Build an undirected adjacency list from a graph
 * @param {Graph} graph
 * @returns {Map<string, string[]>} - the undirected adjacency list
 */
function buildUndirectedAdjacency(graph) {
    const adj = new Map();
    graph.nodes.forEach((node) => {
        adj.set(node.id, []);
    });
    graph.connections.forEach((con) => {
        if (con.from === con.to) return;
        adj.get(con.from).push(con.to);
        adj.get(con.to).push(con.from);
    });
    return adj;
}

/**
 * Compute the eigenvector center of a graph. The eigenvector centrality is
 * approximated with the power method on the undirected adjacency matrix and
 * the node with the highest centrality score is considered the center.
 * @param {Graph} graph
 * @returns {string} - id of the node with the highest eigenvector centrality
 */
function computeEigenvectorCenter(graph) {
    const ids = graph.nodes.map((n) => n.id);
    const index = new Map();
    ids.forEach((id, i) => {
        index.set(id, i);
    });
    const size = ids.length;
    const adjMatrix = Array.from({ length: size }, () => new Array(size).fill(0));
    graph.connections.forEach((con) => {
        const from = index.get(con.from);
        const to = index.get(con.to);
        if (from === undefined || to === undefined || from === to) return;
        adjMatrix[from][to] += 1;
        adjMatrix[to][from] += 1;
    });
    let scores = new Array(size).fill(1);
    for (let iter = 0; iter < 100; iter += 1) {
        const next = new Array(size).fill(0);
        for (let i = 0; i < size; i += 1) {
            for (let j = 0; j < size; j += 1) {
                next[i] += adjMatrix[i][j] * scores[j];
            }
        }
        const norm = Math.sqrt(next.reduce((sum, v) => sum + v * v, 0));
        if (norm === 0) break;
        scores = next.map((v) => v / norm);
    }
    let centerIndex = 0;
    scores.forEach((v, i) => {
        if (v > scores[centerIndex]) {
            centerIndex = i;
        }
    });
    return ids[centerIndex];
}

/**
 * Create a DAG from a graph by numbering the nodes in a BFS-style manner.
 * @param {Graph} graph
 * @param {string} center - id of the node the BFS starts from
 * @returns {Graph} - the created DAG
 */
function createDagByBfsNumbering(graph, center) {
    const adj = buildUndirectedAdjacency(graph);
    const numbers = new Map();
    const roots = [center, ...graph.nodes.map((n) => n.id)];
    roots.forEach((root) => {
        if (numbers.has(root)) return;
        const queue = [root];
        numbers.set(root, numbers.size);
        while (queue.length > 0) {
            const current = queue.shift();
            adj.get(current).forEach((next) => {
                if (!numbers.has(next)) {
                    numbers.set(next, numbers.size);
                    queue.push(next);
                }
            });
        }
    });
    const connections = graph.connections
        .filter((con) => con.from !== con.to)
        .map((con) => {
            const fromFirst = numbers.get(con.from) <= numbers.get(con.to);
            return {
                ...con,
                from: fromFirst ? con.from : con.to,
                to: fromFirst ? con.to : con.from,
            };
        });
    return {
        ...graph,
        connections,
    };
}

/**
 * Check whether a graph is a DAG
 * @param {Graph} graph
 * @returns {boolean} - true if the graph is a DAG
 */
function isDag(graph) {
    const adj = new Map();
    graph.nodes.forEach((node) => {
        adj.set(node.id, []);
    });
    graph.connections.forEach((con) => {
        if (con.from === con.to) return;
        adj.get(con.from).push(con.to);
    });
    const sorted = topoSort(adj);
    return sorted.length === graph.nodes.length;
}

/**
 * Compute the positions of nodes. If the graph is not a DAG, it is converted
 * into one by numbering the nodes in a BFS-style manner starting from the
 * eigenvector center of the graph and then this approach is run on the
 * created DAG.
 * @param {Graph} graph
 * @param {(g: Graph) => Map<string, {x: number, y: number}>} coreLayout
 * @returns {Map<string, {x: number, y: number}>} -
 *   map of positions that should be assigned to nodes
 */
function dagCreationApproach(graph, coreLayout) {
    nodeHeights = undefined;
    const normalized = {
        ...graph,
        connections: graph.connections.filter((con) => con.from !== con.to),
    };

    if (isDag(normalized) && normalized.connections.length !== 0) {
        return coreLayout(normalized);
    }
    const center = computeEigenvectorCenter(normalized);
    const dag = createDagByBfsNumbering(normalized, center);
    return coreLayout(dag);
}
/**
 * Compute the positions of nodes. Treats each group as separate node, performing
 * coreLayout algorithm recursively for each group spearately.
 *
 * @param {Graph} graph
 * @param {(g: Graph) => Map<string, {x: number, y: number}>} coreLayout
 * @returns {Map<string, {x: number, y: number}>} -
 *   map of positions that should be assigned to nodes
 */
function layoutGroups(graph, coreLayout) {
    nodeHeights = undefined;
    const normalized = {
        ...graph,
        connections: graph.connections.filter((con) => con.from !== con.to),
    };
    const allPositions = new Map();
    const groupMetaPositions = new Map();
    const groupDims = new Map();
    const groupLayouts = new Map();

    normalized.groups.forEach((group) => {
        const groupNodeIds = new Set(group.nodes);
        const groupNodes = normalized.nodes.filter((n) => groupNodeIds.has(n.id));
        const groupConnections = normalized.connections.filter(
            (con) => groupNodeIds.has(con.from) && groupNodeIds.has(con.to),
        );

        if (groupNodes.length > 0) {
            const subgraph = {
                nodes: groupNodes,
                connections: groupConnections,
                groups: [],
            };
            // eslint-disable-next-line no-use-before-define
            const subLayout = dagCreationApproach(subgraph, coreLayout);
            groupLayouts.set(group.id, subLayout);
        }
    });

    const dummyNodeWidth = 300;
    // calculate groupDims
    normalized.groups.forEach((group) => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        group.nodes.forEach((nodeId) => {
            const tmpPos = groupLayouts.get(group.id).get(nodeId);
            if (tmpPos) {
                const node = normalized.nodes.find((n) => n.id === nodeId);
                const nodeWidth = node?.width || dummyNodeWidth;
                const nodeHeight = node?.height || dummyNodeHeight;
                minX = Math.min(minX, tmpPos.x);
                minY = Math.min(minY, tmpPos.y);
                maxX = Math.max(maxX, tmpPos.x + nodeWidth);
                maxY = Math.max(maxY, tmpPos.y + nodeHeight);
            }
        });

        if (minX === Infinity) {
            minX = 0;
            minY = 0;
            maxX = dummyNodeWidth;
            maxY = dummyNodeHeight;
        }

        groupDims.set(group.id, {
            width: maxX - minX,
            height: maxY - minY,
        });
    });

    // convert groups to nodes
    const groupNodes = normalized.groups.map((group) => ({
        id: group.id,
        width: groupDims.get(group.id)?.width || dummyNodeWidth,
        height: groupDims.get(group.id)?.height || dummyNodeHeight,
    }));

    const nonGroupNodes = normalized.nodes.filter(
        (n) => !normalized.groups.some((g) => g.nodes.includes(n.id)),
    );
    const individualNodes = [...groupNodes, ...nonGroupNodes];

    const groupConnections = [];
    // convert connections to lead to group nodes
    normalized.connections.forEach((con) => {
        let fromGroup = normalized.groups.find((g) => g.nodes.includes(con.from));
        if (fromGroup === undefined) {
            fromGroup = nonGroupNodes.find((n) => n.id === con.from);
        }
        let toGroup = normalized.groups.find((g) => g.nodes.includes(con.to));
        if (toGroup === undefined) {
            toGroup = nonGroupNodes.find((n) => n.id === con.to);
        }
        if (fromGroup && toGroup && fromGroup.id !== toGroup.id) {
            const edgeKey = `${fromGroup.id}->${toGroup.id}`;
            if (!groupConnections.find((c) => `${c.from}->${c.to}` === edgeKey)) {
                groupConnections.push({
                    from: fromGroup.id,
                    to: toGroup.id,
                });
            }
        }
    });

    const metaGraph = {
        nodes: individualNodes,
        connections: groupConnections,
    };

    // eslint-disable-next-line no-use-before-define
    const metaLayout = dagCreationApproach(metaGraph, coreLayout);
    metaLayout.forEach((p, groupId) => {
        groupMetaPositions.set(groupId, p);
    });

    normalized.groups.forEach((group) => {
        const metaPos = groupMetaPositions.get(group.id);
        if (metaPos) {
            const layout = groupLayouts.get(group.id);
            group.nodes.forEach((nodeId) => {
                const layoutPos = layout.get(nodeId);
                allPositions.set(nodeId, {
                    x: metaPos.x + layoutPos.x,
                    y: metaPos.y + layoutPos.y,
                });
            });
        }
    });
    nonGroupNodes.forEach((n) => {
        const metaPos = groupMetaPositions.get(n.id);

        allPositions.set(n.id, {
            x: metaPos.x,
            y: metaPos.y,
        });
    });
    return allPositions;
}

export default class FlowEngine extends BaseLayoutEngine {
    availableAlgorithms = ['size-port-aware', 'size-port-group-aware'];

    requireDag = [true, false, true];

    async calculate(graph) {
        if (graph?.nodes?.length === 0) return graph;
        if (!this.availableAlgorithms.includes(this.activeAlgorithm)) {
            return graph;
        }
        let positions = null;
        try {
            switch (this.activeAlgorithm) {
                case 'size-port-aware':
                    positions = dagCreationApproach(graph, sizePortApproach);
                    break;
                case 'size-port-group-aware':
                    positions = layoutGroups(graph, sizePortApproach);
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
            NotificationHandler.showToast('warning', 'This graph is not a DAG, this layout engine won\'t work.');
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
