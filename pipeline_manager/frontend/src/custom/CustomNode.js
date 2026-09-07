/*
 * Copyright (c) 2022-2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Implements additional functions for CustomNode
 */

import { useViewModel, useGraph } from '@baklavajs/renderer-vue';
import { nextTick } from 'vue';

import notifyEvents from './notifyEvents.js';

/**
 * Hides unconnected interfaces from the list
 *
 * @param {Array} interfaces list of interfaces to search for unconnected.
 */
export function hideUnconnectedInterfaces(interfaces) {
    const buses = interfaces.filter(
        (intf) => intf.isBusInterface(),
    );
    buses.forEach((bus) => {
        if (bus.getBusStubs().length === 0) {
            bus.hidden = true; // eslint-disable-line no-param-reassign
        }
    });
    const filtered = interfaces.filter((intf) =>
        (!intf.isBusInterface() || intf.getBusStubs().length === 0)
        && !intf.isGrouped());
    filtered.forEach(
        (i) => {
            if (i.connectionCount === 0 && i.port === true) {
                i.hidden = true; // eslint-disable-line no-param-reassign
            }
        },
    );
}

/**
 * Squashes hidden interfaces in the node
 *
 * @param {object} nodeToSquash node in which interfaces should be squashed.
 */
export function squashInterfaces(nodeToSquash) {
    let interfaces = [...Object.values(nodeToSquash.inputs),
        ...Object.values(nodeToSquash.outputs)];
    interfaces = interfaces.filter((intf) => intf.port || intf.bus !== undefined);

    let hiddenInterfaces = interfaces.filter((intf) => intf.hidden);

    hiddenInterfaces.forEach((hi) => {
        if (hi.sidePosition < 0) return;

        const occupiedPositions = hiddenInterfaces.filter((io) => io.side === hi.side)
            .map((io) => io.sidePosition);

        // We use negative sidePositions to squash the interface
        // and preserve it's original position value
        let proposedPosition = -1 * hi.sidePosition - 1;

        while (occupiedPositions.includes(proposedPosition)) {
            proposedPosition -= 1;
        }
        hi.sidePosition = proposedPosition; // eslint-disable-line no-param-reassign
    },
    );

    // After 'removing' hidden interfaces we need to move up the remaining ones
    // They are sorted so that their relative order stays the same
    hiddenInterfaces = hiddenInterfaces.sort((a, b) => a.sidePosition - b.sidePosition);

    interfaces = interfaces.filter((intf) => !intf.hidden);
    interfaces = interfaces.sort((a, b) => a.sidePosition - b.sidePosition);

    const leftInterfaces = interfaces.filter((intf) => intf.side === 'left');
    const rightInterfaces = interfaces.filter((intf) => intf.side === 'right');

    let occupiedPositions = [];
    let idx = 0;

    function moveInterface(intf) {
        let proposedPosition = 0;
        while (occupiedPositions.includes(proposedPosition)
        && proposedPosition !== intf.sidePosition) {
            proposedPosition += 1;
        }
        // eslint-disable-next-line no-param-reassign
        intf.sidePosition = proposedPosition;
        occupiedPositions[idx] = proposedPosition;
        idx += 1;
    }

    occupiedPositions = leftInterfaces.map((io) => io.sidePosition);
    idx = 0;
    leftInterfaces.forEach((intf) => {
        moveInterface(intf);
    });

    occupiedPositions = rightInterfaces.map((io) => io.sidePosition);
    idx = 0;
    rightInterfaces.forEach((intf) => {
        moveInterface(intf);
    });
}

/**
 * Shows a hidden interface taking squashing into account
 *
 * @param {object} nodeToShow node in which the interface should be shown.
 * @param {object} intf interface to be shown.
 */
export const showInterface = (nodeToShow, intf) => {
    const { side } = intf;
    const wantedPosition = intf.sidePosition;

    let interfaces = [...Object.values(nodeToShow.inputs), ...Object.values(nodeToShow.outputs)];
    interfaces = interfaces.filter((io) => !io.hidden);

    interfaces = interfaces.filter((io) => io.side === side);
    const occupiedPositions = interfaces.map((io) => io.sidePosition);
    if (!occupiedPositions.includes(wantedPosition)) {
        intf.hidden = false; // eslint-disable-line no-param-reassign
        return;
    }

    // If the position the interface wants is occupied
    // it needs to be moved down to the first empty spot
    interfaces = interfaces.sort((a, b) => a.sidePosition - b.sidePosition);
    let prevS = -1;
    interfaces.forEach((io) => {
        if (io.sidePosition >= wantedPosition) {
            if (prevS === -1) {
                prevS = io.sidePosition;
                io.sidePosition += 1; // eslint-disable-line no-param-reassign
            } else if (io.sidePosition - prevS === 1) {
                io.sidePosition += 1; // eslint-disable-line no-param-reassign
                prevS += 1;
            }
        }
    });
    intf.hidden = false; // eslint-disable-line no-param-reassign
};

/**
 * Calculates the position of interface after hiding
 *
 * @param {number} interface position before hiding.
 * @returns {number} interface positions after hiding.
 */
export function calculateHiddenPosition(pos) {
    return pos * (-1) - 1;
}

/**
 * Unhides unconnected interfaces from the list and checks
 * if they are not properties
 *
 * @param {Object} node - node of which interfaces we want to show.
 */
export function showHiddenInterfaces(node) {
    let hiddenInterfaces = [...Object.values(node.inputs),
        ...Object.values(node.outputs)];
    hiddenInterfaces = hiddenInterfaces.filter(
        (intf) => intf.port === true || intf.bus !== undefined);
    hiddenInterfaces = hiddenInterfaces.filter((intf) => intf.hidden);

    hiddenInterfaces.forEach((intf) => {
        if (intf.sidePosition >= 0) {
            intf.hidden = false; // eslint-disable-line no-param-reassign
        }
    });
    // If the side position is not 'normal'
    // the interface was squashed so we need to get the original position
    hiddenInterfaces = hiddenInterfaces.filter((intf) => intf.hidden);
    hiddenInterfaces.forEach((intf) => {
    // eslint-disable-next-line no-param-reassign
        intf.sidePosition = calculateHiddenPosition(intf.sidePosition);
    });
    hiddenInterfaces.sort((a, b) => a.sidePosition - b.sidePosition);
    hiddenInterfaces.forEach((intf) =>
        showInterface(node, intf),
    );
}

/**
 * Updates a side and optionally a sidePosition of an interface
 *
 * @param {object} node in which the interface is updated
 * @param {object} intf interface to update
 * @param {string} newSide new side of the interface
 * @param {number} newSidePosition new position of the interface. If it is occupied
 * @param {boolean} swap if true then if an interface is found in 'newSidePosition' then they
 * are swapped
 * then an old interface is moved.
 */
/* eslint-disable no-param-reassign */
export function updateInterfacePosition(
    node,
    intf,
    newSide,
    newSidePosition = undefined,
    swap = false,
    editNode = true,
) {
    if (editNode) {
        const { graph } = useGraph();
        graph.value.editNode(node);
    }

    const oldSidePosition = intf.sidePosition;
    const oldSide = intf.side;

    intf.side = newSide;
    if (intf.bus?.stubs !== undefined) {
        intf.bus.stubs.forEach((stub) => { stub.side = newSide; });
    }
    if (newSidePosition !== undefined) {
        intf.sidePosition = newSidePosition;
    }

    const found = [
        ...Object.values(node.inputs),
        ...Object.values(node.outputs),
    ].find(
        (io) => io.id !== intf.id &&
            io.sidePosition === intf.sidePosition &&
            io.side === intf.side,
    );

    if (found !== undefined) {
        if (newSidePosition !== undefined && swap) {
            found.sidePosition = oldSidePosition;
            found.side = oldSide;
        } else {
            const intfToMove = newSidePosition === undefined ? intf : found;

            // Finding the first non occupied side position on that side
            const sameSide = [
                ...Object.values(node.inputs),
                ...Object.values(node.outputs),
            ].filter((io) => io.side === intfToMove.side && !io.hidden);
            const occupiedPositions = sameSide.map((io) => io.sidePosition);

            let proposedPosition = 0;
            while (occupiedPositions.includes(proposedPosition)) {
                proposedPosition += 1;
            }

            intfToMove.sidePosition = proposedPosition;
        }
    }
}

/**
 * Wrapper for nodes removal
 *
 * @param node node to remove. Can be either a graph node or a regular node
 * @param unwrapGraph determines whether to unwrap the graph node contents
 * into the current graph. Can be used only when removing a graph node
 */
export function removeNode(node, unwrapGraph = false) {
    const { viewModel } = useViewModel();

    // get graph in which node is present
    const graphWithNode = Array.from(viewModel.value.editor.graphs)
        .find((graph) => graph.nodes.some((n) => n.id === node.id));

    const isGraphNode = viewModel.value.editor.isGraphNode(node.type);
    if (isGraphNode && unwrapGraph) {
        viewModel.value.editor.unwrapSubgraph(node);
    } else {
        const { graph } = useGraph();
        notifyEvents.removedNode.emit(node);
        graph.value.ungroupNode(node);
        graph.value.removeNode(node);
    }

    const { removeEmptySubgraphs } = viewModel.value.settings;

    if (graphWithNode?.nodes.length === 0 && viewModel.value.editor.isInSubgraph()
        && removeEmptySubgraphs) {
        viewModel.value.editor.unregisterGraph(graphWithNode);
        const { graphNode } = graphWithNode;
        viewModel.value.editor.backFromSubgraph();

        nextTick().then(() => {
            notifyEvents.subgraphDestroyed.emit({
                node: graphNode,
                subgraph: graphWithNode,
            });
        });
    }
}
