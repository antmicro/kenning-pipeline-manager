/*
 * Copyright (c) 2022-2025 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/*
 * Module contains graph palette entries constructor.
 */

import { type Graph, useViewModel } from 'baklavajs';
import {
    computed,
    type Reactive,
    type Ref,
} from 'vue';
import PipelineManagerEditor from '../../custom/Editor';
import {
    type CustomGraph,
    type CustomNodeTypeInformation,
    type CustomViewModel,
    type IEntry,
    type IVEntry,
} from './types';
import usePalette from './base';
import { deriveId, listUnbuiltGraphNodes } from '../../custom/CustomGraphNode';

export default function useGraphPalette(
    nameFilterRef: Ref<string>,
    // Entries are gathered only while `active` is set, e.g. the palette tab is shown
    opts: { tree: boolean, active?: Ref<boolean> } = { tree: false },
): Reactive<IEntry[]> {
    const { viewModel } = useViewModel();
    const editor = viewModel.value.editor as unknown as PipelineManagerEditor;

    /**
     * Creates entries of unbuilt subgraphs of given graph nodes from their states.
     * A subgraph is built, together with the ones on the way to it, when it is selected.
     *
     * @param nodes Graph nodes, as listed by `listUnbuiltGraphNodes`
     * @param showIds Whether to show IDs of graphs
     * @param buildParent Returns the graph containing the nodes, building it if needed
     * @returns Entries of the subgraphs
     */
    const gatherUnbuilt = (
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        nodes: any[],
        showIds: boolean,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        buildParent: () => any,
    ): IVEntry[] => nodes.map((node) => {
        const graphId = node.subgraphState?.id ?? deriveId(node.id, 'graph');
        const build = () => buildParent()?.nodes
            .find((n: { id: string }) => n.id === node.id)?.buildSubgraph();
        return {
            id: graphId,
            data: {
                title: `${node.template.name} ${showIds ? `(${graphId})` : ''}`,
                onClick: () => {
                    build();
                    editor.switchToRelatedGraph(graphId);
                },
            },
            computed: computed(() => ({
                active: viewModel.value.displayedGraph.id === graphId,
            })),
            children: gatherUnbuilt(
                listUnbuiltGraphNodes(editor, node.id, node.template, node.subgraphState),
                showIds,
                build,
            ),
        };
    });

    const gatherGraphs = (
        graphs: Graph[],
        showIds: boolean,
        visited = new Set<Graph>(),
    ): IVEntry[] => graphs.flatMap((graph) => {
        if (visited.has(graph)) return [];
        visited.add(graph);

        const customGraph = graph as CustomGraph;

        // Title
        const titleName = [customGraph.name, customGraph.graphNode?.title, 'Anonymous'].find((title) => title && title !== '');
        const titleId = showIds ? `(${customGraph.id})` : '';
        const title = `${titleName} ${titleId}`;

        const computedValue = computed(() => ({
            active: viewModel.value.displayedGraph === graph,
        }));

        const baseEntry = {
            id: customGraph.id,
            data: {
                title,
                onClick: () => editor.switchToRelatedGraph(customGraph.id),
            },
            computed: computedValue,
        };

        if (!opts.tree) return [baseEntry];

        // Add children
        const children = customGraph.nodes.flatMap((n) => {
            const node = n as unknown as CustomNodeTypeInformation;
            if (node.subgraph !== undefined) return gatherGraphs([node.subgraph], showIds, visited);
            if (!node.lazySubgraph) return [];
            return gatherUnbuilt(
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                [node as any], showIds, () => customGraph,
            );
        });

        return [{ ...baseEntry, children }];
    });

    const entries = computed(() => (opts.active?.value === false ? [] : gatherGraphs(
        Array.from(viewModel.value.editor.graphs).filter((g:any) => g?.specGraph === undefined
        || !g.specGraph),
        Boolean((viewModel.value as CustomViewModel).settings.showIds),
    )));
    return usePalette(entries, nameFilterRef, undefined, false);
}
