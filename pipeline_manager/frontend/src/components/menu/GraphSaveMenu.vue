<!--
Copyright (c) 2026 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<!--
Popup menu for choosing which graphs to save.
-->

<template>
    <div>
        <div>Graphs to save:</div>
        <div class="graph_list">
            <VirtualPaletteList
                :entries="currentEntries"
                :clickable-arrow="false"
                :disable-unrolling="true"
            />
        </div>
    </div>
</template>

<script>
import {
    defineComponent, computed, ref,
} from 'vue';

import VirtualPaletteList from '../VirtualPaletteList.vue';
import usePalette from '../../core/palette/base.ts';
import { deriveId, listUnbuiltGraphNodes } from '../../custom/CustomGraphNode.js';

export default defineComponent({
    components: {
        VirtualPaletteList,
    },
    props: {
        graphs: {
            type: Object,
            required: true,
        },
    },
    setup(props) {
        const setToSaveInGraph = (v, graph) => {
            graph.setToSave(v);

            graph.nodes.forEach((node) => {
                if (node.subgraph !== undefined) {
                    setToSaveInGraph(v, node.subgraph);
                }
            });
        };

        // Unbuilt subgraphs follow their parent graph, they are built when selected
        const gatherUnbuilt = (editor, nodes, buildParent, parentToSave) => nodes.map((node) => {
            const build = () => buildParent()?.nodes
                .find((n) => n.id === node.id)?.buildSubgraph();
            return {
                id: node.subgraphState?.id ?? deriveId(node.id, 'graph'),
                data: {
                    title: node.template.name,
                    onCheckboxState: (value) => {
                        const graph = build();
                        if (graph !== undefined) setToSaveInGraph(value, graph);
                    },
                },
                computed: computed(() => ({
                    active: parentToSave(),
                    showChildren: !parentToSave(),
                })),
                children: gatherUnbuilt(
                    editor,
                    listUnbuiltGraphNodes(editor, node.id, node.template, node.subgraphState),
                    build,
                    parentToSave,
                ),
            };
        });

        const gatherGraphs = (
            graphs,
            visited = new Set(),
        ) => graphs.flatMap((graph) => {
            if (graph.specGraph) return [];
            if (visited.has(graph.id)) return [];
            visited.add(graph.id);

            const titleName = [graph.name, graph.graphNode?.title, 'Anonymous'].find((title) => title && title !== '');
            const title = `${titleName}`;

            const computedValue = computed(() => ({
                active: graph.toSave,
                showChildren: !graph.toSave,
            }));

            const baseEntry = {
                id: graph.id,
                data: {
                    title,
                    onCheckboxState: (value) => {
                        setToSaveInGraph(value, graph);
                    },
                },
                showChildren: !graph.toSave,
                computed: computedValue,
            };

            const children = graph.nodes.flatMap((node) => {
                if (node.subgraph !== undefined) return gatherGraphs([node.subgraph], visited);
                if (!node.lazySubgraph) return [];
                return gatherUnbuilt(
                    graph.editor,
                    [node],
                    () => graph,
                    () => graph.toSave,
                );
            });

            return [{ ...baseEntry, children }];
        },
        );

        const entries = computed(() => gatherGraphs(Array.from(props.graphs)));

        const searchRef = ref('');
        const currentEntries = computed(() => usePalette(entries, searchRef, undefined, false));

        return { currentEntries };
    },
});
</script>

<style lang="scss">

.graph_list
{
    overflow-y: auto;
    max-height:300px;
    margin-left: 0px;
    margin-top: 5px;
    width: 100%;
    height: fit-content;

    .virtual-palette-list
    {
        width: 100%;
    }

    .__entry
    {
        border: none;
        background-color: transparent;
        cursor: inherit;
    }

    .__entry-content
    {
        background-color: transparent;

        & > .indent
        {
            border: none !important;
        }

        & > .baklava-checkbox {
            padding: 0;
            height: 100%;

            .__label {
                font-size: $fs-medium;
            }
        }

        &:hover {
            color: $white;
        }
    }
}

</style>
