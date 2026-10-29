<!--
Copyright (c) 2022-2026 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<!--
Component defining connection label containing its description
-->

<template>
    <foreignObject
        v-if="isEditing"
        :x="labelPosition.x"
        :y="labelPosition.y"
        :width="labelWidth"
        :height="labelHeight"
    >
        <textarea
            ref="descriptionInput"
            v-model="editedDescription"
            xmlns="http://www.w3.org/1999/xhtml"
            :id="textAreaId"
            class="description-label description-textarea"
            @blur="endEditing"
            @keydown.esc="endEditing"
        />
    </foreignObject>
    <g v-else @dblclick.stop="startEditing">
        <rect
            :x="labelPosition.x"
            :y="labelPosition.y"
            :width="labelWidth"
            :height="labelHeight"
            :rx="rx"
            fill="#333"
            class="description-label"
        />
        <text
            v-for="(line, lineIndex) in labelLines"
            :key="lineIndex"
            :x="labelPosition.x + labelPaddingX"
            :y="labelPosition.y + 0.9 * labelFontSize + labelPaddingY"
            :dy="lineIndex * lineHeight"
            :font-size="labelFontSize"
            :font-family="labelFontFamily"
            fill="white"
        >
            {{ line }}
        </text>
    </g>
</template>

<script>
import {
    defineComponent, computed, useId, ref, nextTick,
} from 'vue';

export default defineComponent({
    props: {
        connection: { required: true, type: Object },
        connectionStyle: { required: true, type: String },
        unparsedPath: { required: true, type: [Array, String] },
        x1: { required: true, type: Number },
        y1: { required: true, type: Number },
        x2: { required: true, type: Number },
        y2: { required: true, type: Number },
    },
    emits: ['endEdit'],
    setup(props, { emit, expose }) {
        const editedDescription = ref(props.connection?.description ?? '');

        const labelLines = computed(() =>
            (editedDescription.value ?? '').split('\n'),
        );

        const isEditing = ref(false);
        const descriptionInput = ref(null);

        const startEditing = async () => {
            isEditing.value = true;

            await nextTick();

            descriptionInput.value?.focus();
        };

        const endEditing = () => {
            isEditing.value = false;
            emit('endEdit', editedDescription.value);
        };

        expose({
            startEditing,
        });

        const textAreaId = useId();

        const labelFontFamily = 'Montserrat';
        const labelFontSize = 14;
        const lineHeight = 1.1 * labelFontSize;
        const labelPaddingX = 0.5 * labelFontSize;
        const labelPaddingY = 0.5 * labelFontSize;
        const rx = labelFontSize / 3;

        const font = `${labelFontSize}px ${labelFontFamily}`;

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        context.font = font;

        const labelWidth = computed(() => {
            if (!context) return 0;

            return Math.max(
                50, // minimal width of the ConnectionLabel
                ...labelLines.value.map((line) => context.measureText(line).width),
            ) + 2 * labelPaddingX;
        });

        const labelHeight = computed(
            () => labelLines.value.length * lineHeight + 2 * labelPaddingY,
        );

        const labelPosition = computed(() => {
            if (['straight', 'curved'].includes(props.connectionStyle) || !props.unparsedPath?.length) {
                return {
                    x: (props.x1 + props.x2) / 2 - labelWidth.value / 2,
                    y: (props.y1 + props.y2) / 2 - labelHeight.value / 2,
                };
            }

            const unparsedPathLength = props.unparsedPath?.length;

            if (unparsedPathLength % 2 === 0) {
                const innerLeft = props.unparsedPath[unparsedPathLength / 2 - 1];
                const innerRight = props.unparsedPath[unparsedPathLength / 2];
                return {
                    x: (innerLeft.x + innerRight.x) / 2 - labelWidth.value / 2,
                    y: (innerLeft.y + innerRight.y) / 2 - labelHeight.value / 2,
                };
            }

            const inner = props.unparsedPath[(unparsedPathLength - 1) / 2];

            return {
                x: inner.x - labelWidth.value / 2,
                y: inner.y - labelHeight.value / 2,
            };
        });

        return {
            labelPosition,
            labelLines,
            lineHeight,
            labelHeight,
            labelWidth,
            labelPaddingX,
            labelPaddingY,
            labelFontSize,
            labelFontFamily,
            rx,
            isEditing,
            textAreaId,
            descriptionInput,
            editedDescription,
            startEditing,
            endEditing,
        };
    },
});
</script>
