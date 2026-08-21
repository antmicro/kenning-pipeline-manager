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
                v-for="item in expandedList"
                :key="item.index"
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

const itemHeight = 49;

const scroll = ref(0);

const flatten = (entries: Entry[], depth: number, result: { entry: Entry; depth: number }[]) => {
    entries.forEach((entry) => {
        result.push({ entry, depth });
        if (isInternal(entry) && entry.showChildren) {
            flatten(entry.children, depth + 1, result);
        }
    });
};
const flatEntries = computed(() => {
    const result: { entry: Entry; depth: number }[] = [];

    flatten(props.entries, 0, result);
    return result;
});

const { list, containerProps, wrapperProps } = useVirtualList(flatEntries, {
    itemHeight,
    overscan: 5,
});
const getEntryPath = (entries: Entry[], target: Entry): Entry[] | null => {
    const search = (currentEntries: Entry[], path: Entry[]): Entry[] | null => {
        // eslint-disable-next-line no-restricted-syntax
        for (const entry of currentEntries) {
            if (entry === target) {
                return path;
            }
            const currentPath = [...path, entry];
            if (isInternal(entry) && entry.showChildren) {
                const result = search(entry.children, currentPath);
                if (result) {
                    return result;
                }
            }
        }
        return [];
    };
    return search(entries, []);
};
const expandedList = computed(() => {
    if (list?.value?.length) {
        const ext = getEntryPath(props.entries, list.value[0]?.data?.entry);
        const extResult: { entry: Entry; depth: number }[] = [];
        flatten(ext, 0, extResult);
        return [...extResult, ...list.value];
    }
    return [];
});

provide('palettescroll', scroll);

const onScroll = () => {
    scroll.value = containerProps.ref.value?.scrollTop ?? 0;
};

</script>

<style lang="scss" scoped>
.virtual-palette-list {
    height: 100%;
    width: 100%;
}
</style>
