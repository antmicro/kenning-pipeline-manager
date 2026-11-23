<!--
Copyright (c) 2026 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<!--
Component for handling buttons in user dialogs.
-->

<!-- eslint-disable vue/no-mutating-props -->
 <!-- eslint-disable no-param-reassign -->
<template>
    <div class="file-dialog-box">
        <div>{{ intf.name }}:</div>
        <div v-if="error === null">
            {{ resultButton }}
        </div>
        <div v-else>
            {{ error }}
        </div>
        <button @click="buttonClicked" class="baklava-button --block">Select file</button>
    </div>
</template>

<script>
import {
    computed,
    defineComponent,
    ref,
} from 'vue';

import EditorManager from '../../core/EditorManager.js';

export default defineComponent({
    props: {
        modelValue: {
            type: String,
            required: true,
        },
        intf: {
            type: Object,
            required: true,
        },
    },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
        const error = ref(null);

        const resultButton = computed(() => {
            if (props.modelValue === undefined) {
                return '';
            }

            return props.modelValue;
        });

        const buttonClicked = () => {
            const editorManager = EditorManager.getEditorManagerInstance();

            if (editorManager.externalApplicationManager !== undefined) {
                const { requestName } = props.intf;

                editorManager.externalApplicationManager.callButtonRequest(requestName)
                    .then((res) => {
                        const { result } = res;

                        emit('update:modelValue', result);
                    })
                    .catch((err) => {
                        error.value = 'internal error';
                        console.error(err);
                        emit('update:modelValue', '');
                    });
            }
        };

        return {
            resultButton, buttonClicked, error,
        };
    },
});
</script>

<style lang="scss">

.file-dialog-box div
{
    padding-top: 5px;
    padding-bottom: 5px;
}

</style>
