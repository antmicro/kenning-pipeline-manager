/*
 * Copyright (c) 2022-2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 */

import { Graph } from '@baklavajs/core';
import { v4 as uuidv4, v5 as uuidv5 } from 'uuid';
import { parseInterfaces, generateProperties } from '../core/interfaceParser.js';
import { updateInterfacePosition } from './CustomNode.js';
import { CustomNodeInterface } from './CustomNodeInterface.js';
import {
    CustomNode,
    newProperty,
    parseProperties,
    createProperties,
    createBaklavaInterfaces,
    updateSubgraphInterfaces,
    updateSubgraphProperties,
} from '../core/NodeFactory.js';
import { ir } from '../core/interfaceRegistry.ts';

import globalProperties from '../globalProperties.ts';

import { terminalStore } from '../core/stores.js';
import CombinedError from '../core/errors.js';

/**
  * Function used to update properties of the graph node based on its specification.
  *
  * @param {Object} graphNode graph node object
  *
  * @returns properties ready to be loaded
  */
function prepareProperties(prop) {
    const properties = prop ?? [];

    const parsedProperties = parseProperties(properties);
    if (Array.isArray(parsedProperties) && parsedProperties.length) {
        return [new CombinedError('Graph node invalid.', parsedProperties)];
    }
    return createProperties(parsedProperties);
}

/**
  * Function used to update interfaces of the graph node based on its specification.
  * This includes only interfaces of the node, not external interfaces of the subgraph.
  *
  * @param {Object} graphNode graph node object
  *
  * @returns interfaces ready to be loaded
  */
function prepareInterfaces(intfs) {
    const interfaces = intfs ?? [];

    const parsedInterfaces = parseInterfaces(interfaces, [], []);
    if (Array.isArray(parsedInterfaces) && parsedInterfaces.length) {
        return [new CombinedError('Graph node invalid.', parsedInterfaces)];
    }
    return createBaklavaInterfaces(parsedInterfaces);
}

// Namespace of IDs derived for subgraph instances
const INSTANCE_ID_NAMESPACE = '6f3c1f0e-8a1d-4f5e-9b5c-2d7e4a9c1b30';

/**
 * Derives an ID of an element of a subgraph instance, so that the same instance
 * always gets the same IDs.
 *
 * @param {string} ownerId ID of the graph node owning the instance
 * @param {string} id ID of the element in the template
 * @returns {string} Derived ID
 */
export const deriveId = (ownerId, id) => uuidv5(`${ownerId}/${id}`, INSTANCE_ID_NAMESPACE);

/**
 * Creates a state of a subgraph instance based on the template. IDs of nodes, interfaces
 * and connections are derived from the template IDs and `ownerId`. Exposed interfaces and
 * properties take IDs of the matching interfaces of the graph node, given in `outerIds`.
 *
 * @param {object} template - Graph template
 * @param {object} opts
 * @param {string} [opts.ownerId] - ID of the graph node owning the instance.
 * @param {Map<string, string>} [opts.outerIds] - Graph node interface key
 * (e.g. `input_clk`, `property_width`) -> its ID.
 * @param {'resolved' | 'spec'} [opts.mode] - Whether template nodes are parsed
 * or in the specification format.
 *
 * @returns {any} graph state ready to be loaded
 */
export function prepareSubgraphInstance(
    template,
    { ownerId = uuidv4(), outerIds = new Map(), mode = 'resolved' } = {},
) {
    // Ensure subgraph nodes have IDs to distinguish instances in nested layers
    const predicate = (node) => node.subgraph !== undefined && node.id === undefined;
    if (template.nodes.some(predicate)) {
        return { errors: [new Error('Node defining a nested graph in a subgraph template should have their own ID')] };
    }

    const derive = (id) => deriveId(ownerId, id);
    // Template interface ID -> instance interface ID
    const newIntfIds = new Map();
    // Instance ID -> template ID, used to label errors
    const specIds = new Map();

    const mapInterface = (intf, key, nodeId) => {
        const outerKey = key.startsWith('property_')
            ? `property_${intf.externalName}`
            : `${intf.direction}_${intf.externalName}`;
        const id = (intf.externalName !== undefined && outerIds.get(outerKey))
            || derive(intf.id ?? `${nodeId}/${key}`);
        if (intf.id !== undefined) {
            newIntfIds.set(intf.id, id);
            specIds.set(id, intf.id);
        }
        return { ...intf, id };
    };

    const nodes = template.nodes.map((node, i) => {
        const id = derive(node.id ?? `node-${i}`);
        if (node.id !== undefined) specIds.set(id, node.id);
        const mapInterfaces = (interfaces) => Object.fromEntries(Object.entries(interfaces)
            .map(([key, intf]) => [key, mapInterface(intf, key, node.id ?? i)]));
        return mode === 'resolved'
            ? {
                ...node,
                id,
                inputs: mapInterfaces(node.inputs),
                outputs: mapInterfaces(node.outputs),
            } : {
                ...node,
                id,
                interfaces: node.interfaces
                    .map((intf) => mapInterface(intf, `${intf.direction}_${intf.name}`, node.id ?? i)),
            };
    });

    const connections = template.connections.map((c, i) => {
        const id = derive(c.id ?? `connection-${i}`);
        if (c.id !== undefined) specIds.set(id, c.id);
        return {
            ...c, id, from: newIntfIds.get(c.from) ?? c.from, to: newIntfIds.get(c.to) ?? c.to,
        };
    });

    return {
        state: {
            id: derive('graph'),
            name: template.name,
            additionalData: template.additionalData,
            readonly: template.readonly,
            predefinedGraph: template.predefinedGraph,
            nodes,
            connections,
            specIds,
        },
        errors: [],
    };
}

// Summaries of templates, keyed by template nodes, which are shared between template copies
let templateSummaries = new WeakMap();

/**
 * Builds a subgraph state one level deep to find interfaces and properties it exposes,
 * together with the state that the graph node interfaces share with them.
 * Nested graph nodes are not built, they use their own summaries.
 *
 * @param {object} editor PipelineManagerEditor instance
 * @param {object} state Subgraph state
 * @returns {{inputs: Array, outputs: Array, properties: Array, errors: Array}} Summary
 */
function computeSummary(editor, state) {
    const graph = new Graph(editor);
    const errors = graph.load(state);
    const summary = {
        inputs: [], outputs: [], properties: [], errors,
    };
    const interfaces = updateSubgraphInterfaces(graph.nodes, [], [], false);
    const properties = updateSubgraphProperties(graph.nodes, false);
    if (Array.isArray(interfaces)) {
        errors.push(...interfaces);
    } else {
        const inner = new Map(graph.nodes
            .flatMap((n) => [...Object.values(n.inputs), ...Object.values(n.outputs)])
            .map((intf) => [intf.id, intf]));
        const withSharedState = (entry) => {
            const {
                type, maxConnectionsCount, connectionCount, bus,
            } = inner.get(entry.id);
            return {
                ...entry,
                type,
                maxConnectionsCount,
                connectionCount,
                bus: bus && { size: bus.size, type: bus.type },
            };
        };
        summary.inputs = interfaces.inputs.map(withSharedState);
        summary.outputs = interfaces.outputs.map(withSharedState);
    }
    errors.push(...properties.filter((p) => typeof p === 'string'));
    summary.properties = properties.filter((p) => typeof p !== 'string');
    graph.destroy();
    return summary;
}

/**
 * Returns a summary of the template, see `computeSummary`.
 *
 * @param {object} template Graph template
 * @returns {object} Summary
 */
function templateSummary(template) {
    if (!templateSummaries.has(template.nodes)) {
        // The built graph is only inspected, so it keeps IDs of the template
        templateSummaries.set(template.nodes, computeSummary(template.editor, {
            id: uuidv4(),
            name: template.name,
            nodes: template.nodes.map((node) => ({ ...node })),
            connections: template.connections.map((connection) => ({ ...connection })),
        }));
    }
    return templateSummaries.get(template.nodes);
}

/**
 * Lists graph nodes of an unbuilt subgraph without building it, with IDs
 * that they get when it is built.
 *
 * @param {object} editor PipelineManagerEditor instance
 * @param {string} ownerId ID of the graph node owning the subgraph
 * @param {object} template Template of the subgraph
 * @param {object | undefined} subgraphState State of the subgraph, if it differs from the template
 * @returns {object[]} Graph nodes, as `{id, template, subgraphState}`
 */
export function listUnbuiltGraphNodes(editor, ownerId, template, subgraphState) {
    return (subgraphState ?? template).nodes.flatMap((n, i) => {
        const nodeTemplate = editor.nodeTypes.get(n.name)?.type.template;
        if (nodeTemplate === undefined) return [];
        return [{
            id: subgraphState === undefined ? deriveId(ownerId, n.id ?? `node-${i}`) : n.id,
            template: nodeTemplate,
            subgraphState: n.graphState,
        }];
    });
}

/**
 * Finds an unbuilt subgraph of the given ID and builds it, together with the subgraphs
 * on the way to it.
 *
 * @param {object} editor PipelineManagerEditor instance
 * @param {string} graphId ID of the subgraph
 * @returns {object | undefined} The subgraph, if found
 */
export function buildSubgraphById(editor, graphId) {
    const find = (nodes, buildParent) => {
        for (const node of nodes) {
            const build = () => buildParent()?.nodes
                .find((n) => n.id === node.id)?.buildSubgraph();
            if ((node.subgraphState?.id ?? deriveId(node.id, 'graph')) === graphId) return build();
            const found = find(
                listUnbuiltGraphNodes(editor, node.id, node.template, node.subgraphState),
                build,
            );
            if (found !== undefined) return found;
        }
        return undefined;
    };
    for (const graph of editor.graphs) {
        const found = find(graph.nodes.filter((node) => node.lazySubgraph), () => graph);
        if (found !== undefined) return found;
    }
    return undefined;
}

/**
 * Updates summaries of unbuilt subgraphs after node types changed.
 *
 * @param {object} editor PipelineManagerEditor instance
 */
export function refreshUnbuiltGraphNodes(editor) {
    templateSummaries = new WeakMap();
    [...editor.graphs].flatMap((graph) => graph.nodes)
        .filter((node) => node.lazySubgraph)
        .forEach((node) => node.refreshSummary());
}

export default function CreateCustomGraphNodeType(template, graphNode, editorManager) {
    const intfsInherited = editorManager.findInheritedInterfaces(graphNode.name).filter((intf) =>
        !graphNode.interfaces?.find((i) => i.name === intf.name))
        ?.map((intf) => ({ ...intf, inherited: true }));
    const propsInherited = editorManager.findInheritedProperties(graphNode.name).filter((prop) =>
        !graphNode.properties?.find((p) => p.name === prop.name))
        ?.map((prop) => ({ ...prop, inherited: true }));

    const [nodeInputs, newNodeOutputs] = prepareInterfaces(
        [...graphNode.interfaces ?? [], ...intfsInherited],
    );
    const dynamicProperties = generateProperties(graphNode.interfaces ?? []);

    const properties = prepareProperties(
        [...graphNode.properties ?? [], ...propsInherited, ...dynamicProperties.value ?? []],
    );
    const newNodeInputs = {
        ...nodeInputs,
        ...properties,
    };

    return class CustomGraphNodeType extends CustomNode {
        static template = template;

        type = graphNode.name;

        title = graphNode.name;

        template = template;

        nodeInterfaces = { ...newNodeInputs, ...newNodeOutputs };

        // Set while the subgraph is not built. Exposed interfaces and properties come from
        // `subgraphSummary` then, the subgraph is built by `buildSubgraph` when needed.
        lazySubgraph = false;

        subgraphSummary = undefined;

        // State of the subgraph instance if it differs from the template, e.g. it was edited
        subgraphState = undefined;

        get subgraphInstanceId() {
            return this.subgraph?.id ?? this.subgraphState?.id ?? deriveId(this.id, 'graph');
        }

        constructor() {
            super(
                graphNode.name,
                graphNode.layer,
                newNodeInputs,
                newNodeOutputs,
                graphNode.twoColumn ?? editorManager.baklavaView.twoColumn ?? false,
                graphNode.description ?? '',
                graphNode.extends ?? [],
                graphNode.extending ?? [],
                graphNode.siblings ?? [],
                graphNode.width ?? 0,
                graphNode.relatedGraphs,
            );
        }

        save() {
            const state = super.save();
            // if subgraph was not edited, use the id from type specification
            if (this.subgraph?.isEdited ?? this.subgraphState !== undefined) {
                state.subgraph = this.subgraphInstanceId;
                state.graphState = this.subgraph?.save() ?? this.subgraphState;
            }
            return state;
        }

        /* eslint-disable no-param-reassign */
        load(state, privatize = false) {
            this.hooks.beforeLoad.execute(state);

            const out = parseInterfaces(state.interfaces ?? [], [], []);
            if (Array.isArray(out) && out.length) {
                return out;
            }
            let { inputs, outputs } = out;
            inputs = Object.values(inputs);
            outputs = Object.values(outputs);

            if (state.graphState !== undefined) {
                // The instance differs from the template, its own state is used instead
                // eslint-disable-next-line no-unused-vars
                const { interfaces, ...graphState } = state.graphState;
                this.subgraph?.destroy();
                this.subgraphState = graphState;
                const errors = this.applySummary(
                    computeSummary(this.template.editor, graphState), state.id, privatize,
                );
                if (errors.length) {
                    return errors;
                }
            }

            this.updateExposedInterfaces(inputs, outputs, privatize);
            // Default position should be undefined instead of (0, 0) so that it can be set
            // by autolayout
            this.position = state.position;
            this.title = state.instanceName ?? '';

            const errors = super.load(state);

            this.events.loaded.emit(this);
            return errors;
        }

        /**
         * Function used to update exposed interfaces and properties of the graph node based on the
         * nodes inside the graph, their interfaces and their external names.
         *
         * @param {Array} inputs inputs of the graph node. If not provided, the function
         * will use the current inputs of the graph node.
         * @param {Array} outputs outputs of the graph node. If not provided, the function
         * will use the current outputs of the graph node.
         * @param {boolean} privatize whether to check for privatized (removed) interfaces
         */
        updateExposedInterfaces(inputs = undefined, outputs = undefined, privatize = false) {
            // Interfaces of an unbuilt subgraph come from its summary
            if (this.lazySubgraph) return;

            // when subgraph is detached remove all exposed interfaces
            if (this.subgraph === undefined) {
                const currentInterfaces = { ...this.inputs, ...this.outputs };

                const defaultInterfaces = [
                    ...Object.entries(newNodeInputs),
                    ...Object.entries(newNodeOutputs),
                ];
                this.privatizeInterfaces(defaultInterfaces, currentInterfaces);
                return;
            }

            // Update interfaces based on subgraph interfaces and their external names
            const evaluatedIntf = updateSubgraphInterfaces(
                this.subgraph.nodes,
                inputs ?? Object.values(this.inputs),
                outputs ?? Object.values(this.outputs),
            );
            if (Array.isArray(evaluatedIntf) && evaluatedIntf.length) {
                throw new CombinedError(
                    'Internal error occurred while exposing an interface.',
                    evaluatedIntf,
                );
            }
            const evaluatedProp = updateSubgraphProperties(
                this.subgraph.nodes,
                inputs ?? Object.values(this.inputs),
            );

            // After resolving exposed interfaces, the graph node is updated accordingly.
            this.updateGraphNodeInterfaces(evaluatedIntf.inputs, evaluatedIntf.outputs, privatize);
            this.updateProperties(evaluatedProp);
        }

        /**
         * Function called when the node is created using the nodePalette
         *
         * @param {string | undefined} nodeId ID of the graph node, if it is loaded.
         */
        onPlaced(nodeId) {
            this.initialize(nodeId);
        }

        /**
         * Sets up the graph node from its template, without building the subgraph.
         *
         * @param {string | undefined} nodeId ID of the graph node, if it is loaded.
         */
        initialize(nodeId) {
            this.subgraph?.destroy();
            this.subgraphState = undefined;
            // Interfaces of a previous subgraph may share its state, they are created anew
            this.privatizeInterfaces([], { ...this.inputs, ...this.outputs });
            const errors = this.applySummary(templateSummary(this.template), nodeId);
            // When soft load is enabled ignore it
            if (errors.length && !globalProperties.softLoad) {
                throw new CombinedError(
                    `Internal error occurred while initializing ${this.type} graph.`,
                    errors,
                );
            } else if (errors.length) {
                terminalStore.addParsed(`Internal error occurred while initializing ${this.type} graph.`,
                    `Reason: ${errors.join('. ')}`);
            }

            this._title = this.template.name; // eslint-disable-line no-underscore-dangle
            this.events.update.emit(null);
        }

        /**
         * Updates exposed interfaces and properties to the ones from the summary
         * of an unbuilt subgraph. State of the existing ones, such as positions,
         * connections and values, is kept.
         *
         * @param {object} summary Summary of the subgraph, see `computeSummary`
         * @param {string} nodeId ID of the graph node, used to derive interface IDs
         * @param {boolean} privatize whether to remove interfaces missing in the summary
         * @returns {Array} Errors of the summary
         */
        applySummary(summary, nodeId = this.id, privatize = true) {
            const current = new Map(Object.values({ ...this.inputs, ...this.outputs })
                .map((intf) => [intf.id, intf]));
            // Connections inside the subgraph counted by the previous summary
            const previousCounts = new Map(
                [...this.subgraphSummary?.inputs ?? [], ...this.subgraphSummary?.outputs ?? []]
                    .map((entry) => [`${entry.direction}_${entry.name}`, entry.connectionCount]),
            );
            const interfaces = [...summary.inputs, ...summary.outputs].map((entry) => {
                const key = `${entry.direction}_${entry.name}`;
                const id = deriveId(nodeId, key);
                const intf = current.get(id);
                const updated = { ...entry, id, bus: entry.bus && { ...entry.bus } };
                return intf === undefined ? updated : {
                    ...updated,
                    side: intf.side,
                    sidePosition: intf.sidePosition,
                    connectionCount: entry.connectionCount
                        + intf.connectionCount - (previousCounts.get(key) ?? 0),
                };
            });
            const exposedProperties = summary.properties.map((p) => {
                const id = deriveId(nodeId, `property_${p.name}`);
                return { ...p, id, value: current.get(id)?.value ?? p.value };
            });
            this.subgraphSummary = summary;
            this.lazySubgraph = true;
            if (privatize) {
                this.privatizeInterfaces(
                    [...interfaces, ...exposedProperties], { ...this.inputs, ...this.outputs },
                );
            }
            this.updateGraphNodeInterfaces(interfaces, []);
            this.updateProperties(exposedProperties);
            return summary.errors;
        }

        /**
         * Updates the summary of an unbuilt subgraph using the currently registered template,
         * e.g. after node types changed.
         */
        refreshSummary() {
            this.template = this.graph?.editor?.nodeTypes.get(this.type)?.type.template
                ?? this.template;
            const errors = this.applySummary(this.subgraphState === undefined
                ? templateSummary(this.template)
                : computeSummary(this.template.editor, this.subgraphState));
            if (errors.length) {
                terminalStore.addParsed(`Internal error occurred while updating ${this.type} graph.`,
                    `Reason: ${errors.join('. ')}`);
            }
        }

        /**
         * Builds the subgraph if it is not built yet. Its own graph nodes stay unbuilt.
         * Exposed interfaces of the subgraph take IDs of the graph node interfaces
         * and take over the state shared with them.
         *
         * @returns {object | undefined} The subgraph
         */
        buildSubgraph() {
            if (!this.lazySubgraph) return this.subgraph;
            const interfaces = { ...this.inputs, ...this.outputs };
            let state = this.subgraphState;
            const errors = [];
            if (state === undefined) {
                const outerIds = new Map(Object.entries(interfaces)
                    .map(([key, intf]) => [key, intf.id]));
                const prepared = prepareSubgraphInstance(
                    this.template, { ownerId: this.id, outerIds },
                );
                errors.push(...prepared.errors);
                ({ state } = prepared);
            }
            const graph = new Graph(this.template.editor);
            if (!errors.length) errors.push(...graph.load(state));
            if (errors.length && !globalProperties.softLoad) {
                graph.destroy();
                throw new CombinedError(`Internal error occurred while building ${this.type} graph.`, errors);
            } else if (errors.length) {
                terminalStore.addParsed(`Internal error occurred while building ${this.type} graph.`,
                    `Reason: ${errors.join('. ')}`);
            }
            graph.template = this.template;
            graph.graphNode = this;
            graph.isEdited = this.subgraphState !== undefined;
            // Follows the parent graph when choosing graphs to save
            graph.toSave = this.graph?.toSave ?? true;
            graph.groups = (state.groups ?? []).map((group) => ({ ...group }));
            this.subgraph = graph;
            this.lazySubgraph = false;

            const exposed = new Map(graph.nodes
                .flatMap((n) => [...Object.values(n.inputs), ...Object.values(n.outputs)])
                .filter((intf) => intf.externalName !== undefined)
                .map((intf) => [intf.id, intf]));
            // Connections inside the subgraph, already counted in the summary
            const innerCounts = new Map(
                [...this.subgraphSummary.inputs, ...this.subgraphSummary.outputs]
                    .map((entry) => [`${entry.direction}_${entry.name}`, entry.connectionCount]),
            );
            Object.entries(interfaces).forEach(([key, outer]) => {
                const inner = exposed.get(outer.id);
                if (inner === undefined) return;
                const isProperty = key.startsWith('property_');
                if (isProperty) {
                    inner.value = outer.value;
                } else {
                    inner.connectionCount += outer.connectionCount - (innerCounts.get(key) ?? 0);
                }
                // Interfaces of the graph node may already share state of its parent graph
                if (ir.isRegistered(inner.id)) {
                    Object.assign(ir.getRegisteredInterface(inner.id), {
                        sharedInterface: inner, sharedInterfaceGraphId: graph.id,
                    });
                } else {
                    ir.registerInterface(inner, graph.id);
                }
                // Graph IDs are ordered from the innermost one
                ir.getRegisteredInterface(inner.id).graphIds.unshift(graph.id);
                if (!isProperty) {
                    // The graph node interface held the shared state itself until now
                    /* eslint-disable no-param-reassign */
                    delete outer.type;
                    delete outer.maxConnectionsCount;
                    delete outer.connectionCount;
                    delete outer.bus?.type;
                    delete outer.bus?.size;
                    /* eslint-enable no-param-reassign */
                    ir.createSharedInterface(outer);
                }
            });
            return graph;
        }

        /**
         * Function used to check which interfaces had been privatized from within
         * the subgraph and need to be removed as a result.
         *
         * @param {Array} newInterfaces interfaces to be added to the graph node
         * @param {Array} currentInterfaces interfaces already in the graph node
         */
        privatizeInterfaces(newInterfaces, currentInterfaces) {
            Object.entries(currentInterfaces).forEach(([nodeKey, nodeIntf]) => {
                // If current interface cannot be found in `newInterfaces`, it means that
                // it was removed.
                if (newInterfaces.find((intf) => intf.id === nodeIntf.id) === undefined) {
                    // Only remove subgraph interfaces, not properties or node interfaces
                    if (!Object.keys(this.nodeInterfaces).some((key) => key === nodeKey)) {
                        const container = nodeIntf.direction === 'output' ? 'output' : 'input';
                        this.removeInterface(container, nodeKey);
                    }
                }
            });
        }

        /**
         * Function used to update interfaces of the graph node. It makes use of InterfaceRegistry
         * object to create interfaces that share part of the state of the exposed interfaces.
         *
         * @param {Array} newInputs inputs to be added to the graph node
         * @param {Array} newOutputs outputs to be added to the graph node
         * @param {boolean} privatize whether to check for privatized (removed) interfaces
         */
        updateGraphNodeInterfaces(newInputs, newOutputs, privatize = false) {
            const newInterfaces = [...newInputs, ...newOutputs];
            let currentInterfaces = { ...this.inputs, ...this.outputs };

            if (privatize) {
                this.privatizeInterfaces(newInterfaces, currentInterfaces);
            }

            newInterfaces.forEach((nodeIntf) => {
                // If new interface cannot be found in the current interfaces, it means that
                // it has to be created
                const foundIntf = Object.values(currentInterfaces).find(
                    (intf) => intf.id === nodeIntf.id,
                );

                if (foundIntf === undefined) {
                    const ni = new CustomNodeInterface(nodeIntf.name, nodeIntf);
                    // Interfaces of an unbuilt subgraph hold the shared state themselves
                    if (this.subgraph !== undefined) {
                        ir.pushGraphIdToRegistry(ni.id, this.subgraph.id);
                        ir.createSharedInterface(ni);
                    }

                    const container = nodeIntf.direction === 'output' ? 'output' : 'input';
                    this.addInterface(container, `${nodeIntf.direction}_${nodeIntf.name}`, ni);
                } else {
                    const nodeKey = Object.entries(currentInterfaces)
                        .find(([, intf]) => intf.id === nodeIntf.id)?.[0];

                    Object.assign(foundIntf, nodeIntf);

                    const key = `${nodeIntf.direction}_${nodeIntf.name}`;
                    this.updateInterfaceKey(nodeIntf.direction, foundIntf, nodeKey, key);
                }
            });
            currentInterfaces = { ...this.inputs, ...this.outputs };

            Object.values(currentInterfaces).forEach((nodeIntf) => {
                updateInterfacePosition(this, nodeIntf, nodeIntf.side, undefined, false, false);
            });
        }

        /**
         * Function used to update interfaces of the graph node. It makes use of InterfaceRegistry
         * object to create interfaces that share part of the state of the exposed interfaces.
         *
         * @param {Array} newInputs inputs to be added to the graph node
         * @param {Array} newOutputs outputs to be added to the graph node
         * @param {boolean} privatize whether to check for privatized (removed) interfaces
         */
        updateProperties(newProperties, privatize = false) {
            if (privatize) {
                this.privatizeInterfaces(newProperties, this.inputs);
            }

            newProperties.forEach((property) => {
                const foundProperty = Object.values(this.inputs).find(
                    (prop) => prop.id === property.id,
                );

                if (foundProperty === undefined) {
                    const np = newProperty(property);
                    Object.assign(np, property);
                    this.addInput(`property_${property.name}`, np);
                } else {
                    Object.assign(foundProperty, property);
                }
            });
        }
    };
}
