<!--
Copyright (c) 2022-2025 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<template>
    <div
        class="baklava-num-input"
        :style="{ gridTemplateColumns: intf.readonly ? '0 1fr 0' : null}"
    >
        <div v-if="!intf.readonly" class="__button --dec" @click="decrement"
            @keydown.enter="decrement" :tabindex="intf.tabIndex">
            <i-arrow />
        </div>
        <div
            v-if="!editMode || intf.readonly"
            class="__content"
            :style="{
                borderRadius: intf.readonly ? 'var(--baklava-control-border-radius)' : null,
                cursor: intf.readonly ? 'default' : null,
            }"
            :title="intf?.description"
            :placeholder="intf?.name"
            @click="enterEditMode"
            @keydown.enter="enterEditMode"
            :tabindex="intf.tabIndex"
        >
            <div class="__label">
                {{ intf.name }}
            </div>
            <div class="__value">
                {{ stringRepresentation }}
            </div>
        </div>
        <div v-else class="__content">
            <input
                ref="inputEl"
                v-model="tempValue"
                type="number"
                class="baklava-input"
                :class="{ '--invalid': invalid }"
                :title="intf?.description"
                :placeholder="intf?.name"
                style="text-align: right"
                @blur="leaveEditMode"
                @keydown.enter="leaveEditMode"
                :tabindex="intf.tabIndex"
            >
        </div>
        <div v-if="!intf.readonly" class="__button --inc" @click="increment"
            @keydown.enter="increment" :tabindex="intf.tabIndex">
            <i-arrow />
        </div>
    </div>
</template>

<script>
import { defineComponent } from 'vue';
import { IntegerInterfaceComponent } from '@baklavajs/renderer-vue';

export default defineComponent({
    extends: IntegerInterfaceComponent,
    setup(props) {
        return IntegerInterfaceComponent.setup(props);
    },
});
</script>
