<!--
Copyright (c) 2022-2026 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<!--
Component defining connection between two different nodes
Inherits from baklavajs/renderer-vue/src/connection/ConnectionView.vue
-->

<template>
    <g v-if="Array.isArray(parsedNewD)">
        <path :d="parsedNewD" class="connection-wrapper baklava-connection"></path>
        <!-- The connection wrapper is rendered twice, once for
            easy highlight detection, and once for creating anchor points -->

        <!-- eslint-disable vue/valid-v-for -->
        <g
            v-for="(d, index) in parsedNewD"
            @pointerdown.left.exact="onMouseDown"
            @pointerdown.right.exact="(ev) => openContextMenuConnection(ev, null, index)"
            @pointerdown="(ev) => { if(ev.pointerType === 'touch') onMouseDown(ev) }"
            @pointerdown.left.ctrl.exact="(ev) => onMouseCtrlDown(ev, index)"
        >
        <path :d="d" class="connection-wrapper baklava-connection"></path>
        <path :d="d" class="baklava-connection" :class="cssClasses" :style="style"></path>
        </g>
        <template v-if="hasAnchors">
            <template v-if="hover || !editorManager.baklavaView.settings.hideAnchors">
                <Anchor
                    v-for="(anchor, index) in connection.anchors"
                    :key="anchor.id"
                    :position="anchor"
                    :connection="connection"
                    :index="index"
                    @pointerdown.right.exact="(ev) => openContextMenuConnection(ev, index)"
                    @pointerdown.left.ctrl.exact="() => removeAnchor(index)"
                />
            </template>
        </template>
        <g v-show="showDescription">
            <ConnectionLabel
                ref="connectionLabelRef"
                :connection="connection"
                :connectionStyle="connectionRenderStyle"
                :unparsedPath="newD"
                :x1="x1"
                :y1="y1"
                :x2="x2"
                :y2="y2"
                @pointerdown.right.exact="(ev) => openContextMenuConnection(ev)"
            />
        </g>
    </g>
    <g
        v-else
        @pointerdown.left.exact="onMouseDown"
        @pointerdown.right.exact="(ev) => openContextMenuConnection(ev)"
        @pointerdown="(ev) => { if(ev.pointerType === 'touch') onMouseDown(ev) }"
        @pointerdown.left.ctrl.exact="(ev) => onMouseCtrlDown(ev, 0)"
    >
        <path :d="parsedNewD" class="connection-wrapper baklava-connection"></path>
        <path :d="parsedNewD" class="baklava-connection" :class="cssClasses" :style="style"></path>
        <g v-show="showDescription">
            <ConnectionLabel
                ref="connectionLabelRef"
                :connection="connection"
                :connectionStyle="connectionRenderStyle"
                :unparsedPath="newD"
                :x1="x1"
                :y1="y1"
                :x2="x2"
                :y2="y2"
            />
        </g>
    </g>
</template>

<script>
import {
    defineComponent, computed, toRef, ref, nextTick, markRaw,
} from 'vue';
import { Components, useGraph, useViewModel } from '@baklavajs/renderer-vue';
import doubleClick from '../../core/doubleClick';
import Anchor from '../../components/Anchor.vue';
import EditorManager from '../../core/EditorManager';
import {
    startTransaction, commitTransaction,
} from '../../core/History.ts';
import ConnectionLabel from './ConnectionLabel.vue';
import icons from '../../icons/index';

/* eslint-disable vue/no-mutating-props,no-param-reassign */
export default defineComponent({
    extends: Components.Connection,
    props: {
        isHighlighted: { default: false },
        connection: { required: true },
        draggedNode: { required: true },
        hover: { default: false },
    },
    components: { Anchor, ConnectionLabel },
    emits: ['openContextMenu'],
    setup(props, { emit }) {
        const { classes } = Components.Connection.setup(props);
        const { graph } = useGraph();
        const { viewModel } = useViewModel();
        const { interfaceTypes } = viewModel.value;
        const editorManager = EditorManager.getEditorManagerInstance();
        const hover = toRef(props, 'hover');

        const contextMenuInterfaceX = ref(0);
        const contextMenuInterfaceY = ref(0);
        const contextMenuClickPosition = ref({ x: 0, y: 0 });
        const contextMenuAnchorIndex = ref(null);
        const contextMenuSegmentIndex = ref(0);

        const connectionStyle = interfaceTypes.getConnectionStyle(
            props.connection.from,
            props.connection.to,
        );

        const connectionLabelRef = ref(null);

        const cssClasses = computed(() => ({
            ...classes.value,
            '--hover': props.isHighlighted || hover.value,
            '--dashed': connectionStyle.interfaceConnectionPattern === 'dashed',
            '--dotted': connectionStyle.interfaceConnectionPattern === 'dotted',
        }));

        const style = computed(() => ({
            '--color': connectionStyle.interfaceConnectionColor,
        }));

        const showEmptyDescription = ref(false);

        const connectionDescription = computed(() => props.connection?.description ?? '');

        const visibleDescriptions = computed(
            () => viewModel.value.connectionRenderer.visibleDescriptions,
        );

        const showDescription = computed(
            () => (
                connectionDescription.value.trim() || showEmptyDescription.value
            ) && visibleDescriptions.value,
        );

        const removeConnection = () => {
            startTransaction();
            const { from, to } = props.connection;
            graph.value.connections
                .filter((c) => c.from.id === from.id && c.to.id === to.id)
                .forEach((c) => graph.value.removeConnection(c));
            commitTransaction();
        };

        const addAnchor = () => {
            if (
                viewModel.value.editor.readonly ||
                !viewModel.value.connectionRenderer.supportsAnchors()
            ) return;
            const newAnchor = {
                ...contextMenuClickPosition.value,
                id: Date.now(),
            };
            graph.value.addAnchor(newAnchor, props.connection, contextMenuSegmentIndex.value);
        };

        const removeAnchor = (idx) => {
            if (viewModel.value.editor.readonly) return;
            graph.value.removeAnchor(props.connection, idx);
        };

        /* eslint-disable default-case */
        const contextMenuConnectionItems = computed(() => {
            const items = [];
            items.push({
                value: 'add-description',
                label: showDescription.value ? 'Edit description' : 'Add description',
                icon: showDescription.value ? icons.Pencil : icons.Plus,
            });
            if (showDescription.value) {
                items.push({
                    value: 'remove-description', label: 'Remove description', icon: icons.Bin, endSection: true,
                });
            }
            if (contextMenuAnchorIndex.value !== null) {
                items.push({
                    value: 'remove-anchor', label: 'Remove anchor', icon: icons.Bin, endSection: true,
                });
            } else if (viewModel.value.connectionRenderer.supportsAnchors()) {
                items.push({
                    value: 'add-anchor', label: 'Add anchor', icon: icons.Plus, endSection: true,
                });
            }
            items.push({ value: 'remove-connection', label: 'Remove connection', icon: icons.Disconnect });
            return items;
        });

        const onContextMenuConnectionClick = async (action) => {
            switch (action) {
                case 'add-description':
                    showEmptyDescription.value = true;

                    await nextTick();

                    connectionLabelRef.value?.startEditing();
                    break;
                case 'remove-description':
                    showEmptyDescription.value = false;
                    props.connection.description = '';
                    break;
                case 'add-anchor':
                    addAnchor();
                    break;
                case 'remove-anchor':
                    removeAnchor(contextMenuAnchorIndex.value);
                    break;
                case 'remove-connection':
                    removeConnection();
                    break;
            }
        };

        const showContextMenuConnection = ref(false);

        const openContextMenuConnection = async (ev, anchorIndex = null, segmentIndex = 0) => {
            if (viewModel.value.editor.readonly) return;
            showContextMenuConnection.value = false;

            await nextTick();

            showContextMenuConnection.value = true;
            contextMenuInterfaceX.value = ev.clientX + 10;
            contextMenuInterfaceY.value = ev.clientY + 12.5;
            contextMenuClickPosition.value = { x: ev.offsetX, y: ev.offsetY };
            contextMenuAnchorIndex.value = anchorIndex;
            contextMenuSegmentIndex.value = segmentIndex;

            emit(
                'openContextMenu',
                showContextMenuConnection,
                contextMenuInterfaceX,
                contextMenuInterfaceY,
                markRaw(contextMenuConnectionItems.value),
                onContextMenuConnectionClick,
            );
        };

        const onMouseDown = doubleClick(700, (ev) => {
            if (viewModel.value.editor.readonly) return;
            ev.preventDefault();
            removeConnection();
        });

        const onMouseCtrlDown = (ev, index) => {
            if (
                viewModel.value.editor.readonly ||
                !viewModel.value.connectionRenderer.supportsAnchors()
            ) return;
            ev.preventDefault();

            const newAnchor = {
                x: ev.offsetX,
                y: ev.offsetY,
                id: Date.now(),
            };
            graph.value.addAnchor(newAnchor, props.connection, index);
        };

        const newD = computed(() =>
            viewModel.value.connectionRenderer.render(
                props.x1,
                props.y1,
                props.x2,
                props.y2,
                props.connection,
                props.draggedNode,
            ),
        );

        const connectionRenderStyle = computed(
            () => viewModel.value.connectionRenderer.style,
        );

        const parsedNewD = computed(() => {
            const d = newD.value;

            if (Array.isArray(d) && d.length) {
                const parsedArray = [];
                for (let i = 0; i < d.length - 1; i += 1) {
                    parsedArray.push(`M ${d[i].x} ${d[i].y} L ${d[i + 1].x} ${d[i + 1].y}`);
                }
                return parsedArray;
            }
            return d;
        });

        const hasAnchors = computed(() =>
            props.connection.anchors !== undefined &&
            props.connection.anchors.length &&
            viewModel.value.connectionRenderer.supportsAnchors(),
        );

        return {
            cssClasses,
            parsedNewD,
            onMouseDown,
            openContextMenuConnection,
            onMouseCtrlDown,
            style,
            hasAnchors,
            removeAnchor,
            editorManager,
            connectionRenderStyle,
            newD,
            showDescription,
            connectionLabelRef,
        };
    },
});
</script>
