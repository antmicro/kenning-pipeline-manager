<!--
Copyright (c) 2022-2024 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<!--
Interface that is used to display inputs, outputs and properties of a node.

The custom implementations introduces wrapper functions that prevent the user
from creating and deleting connections or altering nodes' values if the editor is read-only.

The rendering is split across components, one per interface kind:
`InterfaceBus` (bus), `InterfacePort` (normal interface),
`InterfaceComposite` (composite interface, collapsible into its sub-interfaces),
`InterfacePositioned` (custom shape / positioned interface) and
`InterfaceProperty` (properties). This component keeps the shared state and
the root element, and picks the right one for the given interface.
-->

<template>
    <div
        :id="intf.id"
        :data-port-name="intf.port ? intf.name : undefined"
        ref="el"
        no-drag="true"
        class="baklava-node-interface"
        :class="newClasses(intf)"
    >
        <InterfaceBus
            v-if="intf.port && intf.bus?.type"
            :intf="intf"
            :temporaryConnection="temporaryConnection"
            :nodeWidth="width"
            :highlighted="highlighted"
            :picked="picked"
            :hide-port="hidePort"
            :switchSides="switchSides"
            :is-exposed="isExposed"
            :hovered="hovered"
            :new-classes="newClasses"
            :start-hover-wrapper="startHoverWrapper"
            :end-hover-wrapper="endHoverWrapper"
            :on-mouse-down="onMouseDown"
        />
        <InterfacePort
            v-if="intf.port && !intf.bus?.size && !hidePort && !positioned && !isCompositeInterface"
            :intf="intf"
            :highlighted="highlighted"
            :picked="picked"
            :is-exposed="isExposed"
            :hovered="hovered"
            :display-arrow="displayArrow"
            :arrow-rotation="arrowRotation"
            :start-hover-wrapper="startHoverWrapper"
            :end-hover-wrapper="endHoverWrapper"
            :on-mouse-down="onMouseDown"
            :nested="nested"
        />
        <InterfacePositioned
            v-if="intf.port && !intf.bus?.size && !hidePort && positioned"
            :intf="intf"
            :highlighted="highlighted"
            :picked="picked"
            :is-exposed="isExposed"
            :hovered="hovered"
            :display-arrow="displayArrow"
            :arrow-rotation="arrowRotation"
            :start-hover-wrapper="startHoverWrapper"
            :end-hover-wrapper="endHoverWrapper"
            :on-mouse-down="onMouseDown"
        />
        <InterfaceProperty
            :intf="intf"
            :node="node"
            :positioned="positioned"
            :hiddenName="hiddenName"
            :show-component="showComponent"
            :tabindex-value="tabindexValue"
            :is-exposed="isExposed"
            :property-hovered="hovered"
            :sidebar="sidebar"
            :start-property-hover="startPropertyHover"
            :end-property-hover="endPropertyHover"
            :on-click="onClickedAction"
        />
        <InterfaceComposite
            v-if="intf.port && !intf.bus?.size && !hidePort && !positioned && isCompositeInterface"
            :intf="intf"
            :node="node"
            :graph="graph"
            :picked="picked"
            :highlighted="highlighted"
            :is-exposed="isExposed"
            :hovered="hovered"
            :display-arrow="displayArrow"
            :arrow-rotation="arrowRotation"
            :start-hover-wrapper="startHoverWrapper"
            :end-hover-wrapper="endHoverWrapper"
            :on-mouse-down="onMouseDown"
            :nested="nested"
        />
    </div>
</template>

<script>
import {
    defineComponent, ref, computed, watch,
} from 'vue';
import { useElementSize } from '@vueuse/core';
import {
    Components, useViewModel, useGraph,
} from '@baklavajs/renderer-vue';
import doubleClick from '../core/doubleClick';
import { useTemporaryConnection } from './temporaryConnection';
import { toggleCompositeInterfaces } from './compositeInterfaces';
import InterfaceBus from './InterfaceBus.vue';
import InterfacePort from './InterfacePort.vue';
import InterfaceComposite from './InterfaceComposite.vue';
import InterfacePositioned from './InterfacePositioned.vue';
import InterfaceProperty from './InterfaceProperty.vue';

export default defineComponent({
    extends: Components.NodeInterface,
    components: {
        InterfaceBus,
        InterfacePort,
        InterfaceComposite,
        InterfacePositioned,
        InterfaceProperty,
    },
    props: {
        picked: Boolean,
        positioned: { default: false, required: false },
        hiddenName: { default: false, required: false },
        switchSides: {},
        toggleGroup: { default: () => {}, required: false },
        updateDynamicInterfaces: { default: () => {}, required: false },
        sidebar: { default: false, required: false },
        hidePort: { default: false, required: false },
        tabindexValue: { default: -1, required: false },
        nested: { default: 0, required: false },
    },
    setup(props) {
        const {
            el, isConnected, showComponent, openSidebar,
        } =
            Components.NodeInterface.setup(props);

        const { width } = useElementSize(el);

        const { viewModel } = useViewModel();
        const { hoveredOver, temporaryConnection } = props.sidebar ?
            { hoveredOver: null, temporaryConnection: null } : useTemporaryConnection();

        const isPositionedInterface = props.intf.isPositioned();

        const isCompositeInterface = computed(
            () => props.intf.isCompositeInterface(),
        );

        const { graph } = useGraph();

        props.intf.events.beforeSetValue.unsubscribe(props.intf);
        props.intf.events.beforeSetValue.subscribe(props.intf, (value, prevent) => {
            if (viewModel.value.editor.arePropertiesLocked(props.node?.graph)) {
                prevent();
            }
            if (props.intf.dynamicCounter && viewModel.value.editor.predefinedGraph) {
                prevent();
            }

            if (
                (props.intf.min !== undefined && value < props.intf.min) ||
                (props.intf.max !== undefined && value > props.intf.max)
            ) {
                prevent();
            }
        });
        if (props.intf.isGrouped()) {
            props.toggleGroup(props.intf);
            props.intf.events.setValue.unsubscribe(props.intf);
            props.intf.events.setValue.subscribe(props.intf, () => props.toggleGroup(props.intf));
        }

        if (props.intf.dynamicCounter) {
            props.updateDynamicInterfaces(props.intf);
            props.intf.events.setValue.unsubscribe(props.intf);
            props.intf.events.setValue.subscribe(props.intf, () =>
                props.updateDynamicInterfaces(props.intf),
            );
        }

        const hovered = ref(false);
        const startHoverWrapper = (_) => {
            hovered.value = true;
            if (!viewModel.value.editor.readonly) {
                hoveredOver(props.intf);
            }
        };

        const endHoverWrapper = () => {
            hovered.value = false;
            if (!viewModel.value.editor.readonly) {
                hoveredOver(undefined);
            }
        };

        const propertyHovered = ref(false);
        const startPropertyHover = () => {
            propertyHovered.value = true;
        };

        const endPropertyHover = () => {
            propertyHovered.value = false;
        };

        /* eslint-disable vue/no-mutating-props,no-param-reassign */
        const onMouseDown = doubleClick(700, () => {
            const isNotBigBus = !props.intf.isTwoSidedBus();
            if (!viewModel.value.editor.readonly && isNotBigBus && !props.positioned) {
                props.switchSides(props.intf);
                hoveredOver(undefined);
            }
        });

        const displayArrow = props.intf.port && props.intf.direction !== 'inout';
        const arrowRotation = computed(() => {
            if (props.intf.direction === 'input') {
                if (props.intf.side === 'left') {
                    return 'right';
                }
                if (props.intf.side === 'right') {
                    return 'down';
                }
                if (props.intf.side === 'top') {
                    return 'left';
                }
                if (props.intf.side === 'bottom') {
                    return 'up';
                }
            }
            if (props.intf.direction === 'output') {
                if (props.intf.side === 'left') {
                    return 'down';
                }
                if (props.intf.side === 'right') {
                    return 'right';
                }
                if (props.intf.side === 'top') {
                    return 'up';
                }
                if (props.intf.side === 'bottom') {
                    return 'left';
                }
            }
            return 'down';
        });

        const renderTick = ref(0);

        const newClasses = (intf) => ({
            // intf may be a plain bus stub, which never carries a two-sided bus
            '--input': intf.side === 'left' && intf.bus?.type !== 'twoSided' && !props.positioned,
            '--output': intf.side === 'right' && intf.bus?.type !== 'twoSided' && !props.positioned,
            '--connected': renderTick.value >= 0 && intf.connectionCount > 0,
            '--positioned': props.positioned,
            '--composite-sub': intf?.isCompositeSub === true,
            '--composite-expanded': intf.isCompositeInterface?.() && intf?.compositeExpanded === true,
        });

        const isExposed = computed(() =>
            props.intf.externalName !== undefined,
        );

        const highlighted = ref(false);

        watch(temporaryConnection ?? ref(null), () => {
            if (temporaryConnection?.value?.from) {
                if (props.intf.port
                && props.intf !== temporaryConnection.value.from) {
                    const result = graph.value.checkConnection(
                        temporaryConnection.value.from,
                        props.intf,
                    );
                    if (!result.connectionAllowed) {
                        highlighted.value = true;
                    }
                }
            } else {
                highlighted.value = false;
            }
            renderTick.value += 1;
        });

        const toggleCompositeIntf = () => {
            if (isCompositeInterface.value) {
                toggleCompositeInterfaces(props.intf, graph.value);
            }
        };

        const onClickedAction = computed(() => (
            isCompositeInterface.value ? toggleCompositeIntf : undefined),
        );

        return {
            arrowRotation,
            displayArrow,
            el,
            endHoverWrapper,
            hovered,
            isConnected,
            newClasses,
            onMouseDown,
            openSidebar,
            showComponent,
            isExposed,
            isPositionedInterface,
            isCompositeInterface,
            startHoverWrapper,
            propertyHovered,
            startPropertyHover,
            endPropertyHover,
            temporaryConnection,
            graph,
            width,
            highlighted,
            onClickedAction,
        };
    },
});
</script>
