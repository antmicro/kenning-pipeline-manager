<!--
Copyright (c) 2026 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<!--
    Virtualized list of palette entries using useVirtualList.
    Flattens tree entries into a flat array with depth information,
    rendering only visible items.
-->
<template>
    <div
        class="virtual-palette-list"
        v-bind="containerProps"
        @scroll="onScroll"
    >
        <div v-bind="wrapperProps">
            <PaletteEntry
                v-for="item in list"
                :key="item.data.entry.id"
                :entry="item.data.entry"
                :depth="item.data.depth"
                :clickable-arrow="clickableArrow"
            />
        </div>
    </div>
</template>

<script lang="ts" setup generic="T extends IEntryData">
import {
    computed,
    ref,
    provide,
} from 'vue';
import { useVirtualList } from '@vueuse/core';

// eslint-disable-next-line no-unused-vars
import { type IEntry, type IEntryData, isInternal } from '../core/palette/types';
import PaletteEntry from './PaletteEntry.vue';

// eslint-disable-next-line no-undef
type IPaletteEntryDataT = T;
type Entry = IEntry<IPaletteEntryDataT>;

const props = withDefaults(defineProps<{
    entries: Entry[],
    clickableArrow?: boolean,
}>(), {
    clickableArrow: false,
});

const itemHeight = 65;

const scroll = ref(0);

const flatEntries = computed(() => {
    const result: { entry: Entry; depth: number }[] = [];

    const flatten = (entries: Entry[], depth: number) => {
        entries.forEach((entry) => {
            result.push({ entry, depth });
            if (isInternal(entry) && entry.showChildren) {
                flatten(entry.children, depth + 1);
            }
        });
    };

    flatten(props.entries, 0);
    return result;
});

const { list, containerProps, wrapperProps } = useVirtualList(flatEntries, {
    itemHeight,
    overscan: 5,
});

provide('palettescroll', scroll);

const onScroll = () => {
    scroll.value = containerProps.ref.value?.scrollTop ?? 0;
};
</script>

<style lang="scss" scoped>
.virtual-palette-list {
    overflow-y: auto;
    overflow-x: hidden;
    flex: 1;
    width: 100%;
}
</style>
