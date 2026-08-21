<!--
Copyright (c) 2026 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->
<!--
    A list of PaletteSection entries.
-->
<template>
    <div>
        <VirtualPaletteList
            :entries="entries"
            :clickable-arrow="clickableArrow"
        />
        <transition name="fade">
            <div v-if="draggedEntry" class="baklava-dragged-node __dragged" :style="{
                    width: 'unset',
                    top: `${pointer.y}px`,
                    left: `${pointer.x}px`,
                }">
                <PaletteEntry :entry="draggedEntry" />
            </div>
        </transition>
        <CustomContextMenu
            v-model="showContextMenu"
            :x="contextMenuPosition.x"
            :y="contextMenuPosition.y"
            :items="contextMenuEntry?.computed?.items ?? []"
            :ignore-close="[entriesRef]"
            @click="(...args) => contextMenuEntry?.data?.onContextMenu?.(...args)"
        />
    </div>
</template>

<script lang="ts" setup generic="T extends IEntryData">

import {
    Ref,
    Reactive,
    ShallowRef,
    ComputedRef,
    defineModel,
    computed,
} from 'vue';

// eslint-disable-next-line no-unused-vars
import { type IEntry, type IEntryData } from '../core/palette/types';

import VirtualPaletteList from './VirtualPaletteList.vue';
import PaletteEntry from './PaletteEntry.vue';
import CustomContextMenu from '../custom/ContextMenu.vue';

// eslint-disable-next-line no-undef
type IPaletteEntryDataT = T;
type Entry = IEntry<IPaletteEntryDataT>;

const props = defineProps<{
    entries: Reactive<Entry[]>,
    draggedEntry: ShallowRef<Reactive<Entry> | null | undefined>,
    pointer: ComputedRef<{x: number, y: number}>,
    contextMenuPosition: Ref<{x: number, y: number}>,
    contextMenuEntry: ShallowRef<Reactive<IEntry> | null>,
    entriesRef: Readonly<ShallowRef<HTMLInputElement | null>>,
}>();

const showContextMenu = defineModel('showContextMenu');

const clickableArrow = computed(() => Boolean(props.draggedEntry?.value));

</script>

<style lang="scss" scoped>
.__dragged {
    z-index: 1000;

    .__link-menu-wrapper, .__child {
        display: none
    }

    .__entry {
        background-color: unset;
        border-width: 0;

        * {
            display: none;
        }

        & > .__entry-content {
            display: flex;
            border-radius: var(--baklava-node-border-radius);

            & > .__title-label {
                display: revert;
            }
        }
    }
}
</style>
