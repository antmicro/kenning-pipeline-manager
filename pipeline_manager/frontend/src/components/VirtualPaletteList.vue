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
    <!-- eslint-disable-next-line vue/no-multiple-template-root -->
    <div
        class="virtual-palette-list"
        v-bind="containerProps"
        :style="{
                height: `calc(100%)`
                }"
        @scroll="onScroll"
    >
        <PaletteEntry
            v-for="(item, index) in expandedList"
            :key="item.data.entry.id"
            :style="{
                position: 'absolute',
                transform: `translateY(${index * (itemHeight - 1)}px)`,
                left: 0,
                width: 'calc(100% - 1em)',
                zIndex: 20
            }"
            :entry="item.data.entry"
            :depth="item.data.depth"
            :clickable-arrow="clickableArrow"
            :disable_unrolling="disableUnrolling"
        />
        <div v-bind="wrapperProps" >
            <PaletteEntry
                v-for="item in list"
                :key="item.data.entry.id"
                :entry="item.data.entry"
                :depth="item.data.depth"
                :clickable-arrow="clickableArrow"
                :disable_unrolling="disableUnrolling"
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
    disableUnrolling?: boolean
}>(), {
    clickableArrow: false,
    disableUnrolling: false,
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

const overscan = 1;

const { list, containerProps, wrapperProps } = useVirtualList(flatEntries, {
    itemHeight,
    overscan,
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
                if (result.length) {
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
        const extResult = [];
        let depth = 0;
        ext.forEach((entry) => {
            extResult.push({
                data: {
                    depth,
                    entry,
                },
            });
            depth += 1;
        });

        return extResult;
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
    width: 100%;
}
</style>
