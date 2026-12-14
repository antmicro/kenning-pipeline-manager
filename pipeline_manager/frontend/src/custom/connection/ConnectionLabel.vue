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
            class="description-textarea description-clickable"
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
            class="description-rect description-clickable"
            @mouseover="maximize = true"
            @mouseleave="maximize = false"
        />
        <text
            v-for="(line, lineIndex) in visibleLabelLines"
            :key="lineIndex"
            :x="labelPosition.x + labelPaddingX"
            :y="labelPosition.y + 0.9 * labelFontSize + labelPaddingY"
            :dy="lineIndex * lineHeight"
            class="description-text"
        >
            {{ line }}
        </text>
    </g>
</template>

<script>
import {
    defineComponent, computed, useId, ref, nextTick, inject,
} from 'vue';
import { useViewModel } from '@baklavajs/renderer-vue';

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
    setup(props, { expose }) {
        const { viewModel } = useViewModel();
        const readonly = computed(() =>
            viewModel.value.editor.readonly,
        );

        const maximize = ref(false);

        const editedDescription = ref(props.connection?.description ?? '');

        const labelLines = computed(() =>
            (editedDescription.value ?? '').split('\n'),
        );

        const isEditing = ref(false);
        const descriptionInput = ref(null);

        const startEditing = async () => {
            if (readonly.value) return;
            isEditing.value = true;
            maximize.value = false;
            await nextTick();
            editedDescription.value = props.connection?.description ?? '';
            descriptionInput.value?.focus();
        };

        const connRenameEvent = inject('connectionDescriptionUpdated');

        const endEditing = () => {
            isEditing.value = false;
            maximize.value = false;
            connRenameEvent(props.connection, editedDescription.value);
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
        const labelBorderRadius = labelFontSize / 3;

        const font = `${labelFontSize}px ${labelFontFamily}`;

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if (context) {
            context.font = font;
        }

        const labelWidth = computed(() => {
            if (!context) return 0;

            const width = Math.max(
                50, // minimal width of the ConnectionLabel
                ...labelLines.value.map((line) => context.measureText(line).width),
            ) + 2 * labelPaddingX;

            // if not maximized, make upper bound
            return maximize.value ? width : Math.min(200, width);
        });

        const labelHeight = computed(
            () => {
                const height = labelLines.value.length * lineHeight + 2 * labelPaddingY;
                // if not maximized, make upper bound
                return maximize.value ? height : Math.min(120, height);
            },
        );

        const truncateLine = (line, maxWidth) => {
            if (context.measureText(line).width <= maxWidth) {
                return line;
            }

            let left = 0;
            let right = line.length;

            while (left < right) {
                const middle = Math.ceil((left + right) / 2);
                const substring = line.slice(0, middle);

                if (context.measureText(substring.concat('⋯')).width <= maxWidth) {
                    left = middle;
                } else {
                    right = middle - 1;
                }
            }

            return line.slice(0, left).concat('⋯');
        };

        const truncatedLabelLines = computed(() => {
            const allLinesFit = labelLines.value.length * lineHeight <= labelHeight.value;
            const maxLines = Math.floor(labelHeight.value / lineHeight) - (allLinesFit ? 0 : 1);

            const result = labelLines.value
                .slice(0, maxLines)
                .map((labelLine) =>
                    truncateLine(labelLine, labelWidth.value - 2 * labelPaddingX),
                );
            if (!allLinesFit) {
                result.push('⁝');
            }
            return result;
        });

        const visibleLabelLines = computed(() =>
            (maximize.value ? labelLines.value : truncatedLabelLines.value),
        );

        const labelPosition = computed(() => {
            if ((props.connectionStyle === 'orthogonal' || props.connectionStyle === 'alternativeOrthogonal') && props.connection?.anchors?.length && props?.unparsedPath !== undefined) {
                const points = props.unparsedPath;
                const pointsLength = points.length;

                let pointLeft;
                let pointRight;

                if (pointsLength % 2 === 0) {
                    pointLeft = points[pointsLength / 2 - 1];
                    pointRight = points[pointsLength / 2];
                } else {
                    pointLeft = points[(pointsLength - 3) / 2];
                    pointRight = points[(pointsLength - 1) / 2];
                }

                let xOffset = labelWidth.value / 2;
                let yOffset = labelHeight.value / 2;

                // Detect horizontal or vertical connection
                if (pointLeft.x === pointRight.x) {
                    const { x } = pointLeft;
                    const y = (pointLeft.y + pointRight.y) / 2;

                    if (Math.abs(pointLeft.y - pointRight.y) < labelHeight.value) {
                        // count points on each side.
                        const leftSide = points.filter((p) => p.x < x).length;
                        const rightSide = points.filter((p) => p.x > x).length;

                        if (leftSide > rightSide) {
                            xOffset = -labelWidth.value / 4;
                        } else {
                            xOffset = 1.25 * labelWidth.value;
                        }
                    }

                    // Vertical connection
                    return {
                        x: x - xOffset,
                        y: y - yOffset,
                    };
                }

                const x = (pointLeft.x + pointRight.x) / 2;
                const { y } = pointLeft;

                if (Math.abs(pointLeft.x - pointRight.x) < labelWidth.value) {
                    // count points on each side.
                    const topSide = points.filter((p) => p.y < y).length;
                    const bottomSide = points.filter((p) => p.y > y).length;

                    if (topSide > bottomSide) {
                        yOffset = -labelHeight.value / 4;
                    } else {
                        yOffset = 1.25 * labelHeight.value;
                    }
                }

                // Horizontal connection
                return {
                    x: x - xOffset,
                    y: y - yOffset,
                };
            }

            if (props.connectionStyle === 'straight' && props.connection?.anchors?.length) {
                const points = [{ x: props.x1, y: props.y1 }];
                (props.connection?.anchors ?? []).forEach((anchor) => {
                    points.splice(anchor.index + 1, 0, { x: anchor.x, y: anchor.y });
                });
                points.push({ x: props.x2, y: props.y2 });

                const pointsLength = points.length;

                if (pointsLength % 2 === 0) {
                    const pointLeft = points[pointsLength / 2 - 1];
                    const pointRight = points[pointsLength / 2];

                    return {
                        x: (pointLeft.x + pointRight.x) / 2 - labelWidth.value / 2,
                        y: (pointLeft.y + pointRight.y) / 2 - labelHeight.value / 2,
                    };
                }

                const pointLeft = points[(pointsLength - 3) / 2];
                const pointRight = points[(pointsLength - 1) / 2];

                return {
                    x: (pointLeft.x + pointRight.x) / 2 - labelWidth.value / 2,
                    y: (pointLeft.y + pointRight.y) / 2 - labelHeight.value / 2,
                };
            }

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
            visibleLabelLines,
            lineHeight,
            labelHeight,
            labelWidth,
            labelPaddingX,
            labelPaddingY,
            labelFontSize,
            labelFontFamily,
            labelBorderRadius,
            isEditing,
            textAreaId,
            descriptionInput,
            editedDescription,
            startEditing,
            endEditing,
            maximize,
        };
    },
});
</script>

<style lang="scss">
.description-clickable {
    pointer-events: all !important;
}

.description-rect {
    rx: v-bind('labelBorderRadius + "px"');
    fill: #333;
    stroke: #5A5A5A;
    stroke-width: 2px;
}

.description-textarea {
    font-family: v-bind(labelFontFamily);
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    resize: none;
    background-color: #333;
    color: white;
    scrollbar-width: none; /* Firefox */
    -ms-overflow-style: none; /* older Internet Explorer */
    border: 2px solid #5A5A5A;
    font-size: v-bind('labelFontSize + "px"');
    padding-left: 0.4em;
    padding-top: 0.4em;
    line-height: v-bind('lineHeight + "px"');
    &, &:focus-visible {
        border-radius: v-bind('labelBorderRadius + "px"');
        outline: none;
    }
    &:focus-visible {
        border-color: $green;
    }
}

.description-textarea::-webkit-scrollbar {
    display: none; /* Chrome, Safari, Edge */
}

.description-text {
    fill: white;
    font-size: v-bind('labelFontSize + "px"');
    font-family: v-bind(labelFontFamily);
}
</style>
