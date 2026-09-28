<!-- eslint-disable vue/no-mutating-props -->
<template>
    <div
        class="baklava-checkbox"
        :class="{ '--checked': intf.value }"
        :style="{ cursor: intf.readonly ? 'default' : null }"
        :title="intf?.description"
        :placeholder="intf?.name"
        @click="changeValue"
        @keydown.enter="changeValue"
        :tabindex="intf.tabIndex"
    >
        <div class="__checkmark-container">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
                <path class="__checkmark" d="M 6 5 L 6 10 L 16 10" transform="rotate(-45 10 10)" />
            </svg>
        </div>
        <div class="__label">
            {{ intf.name }}
        </div>
    </div>
</template>

<script>
import { defineComponent, toRef } from 'vue';

export default defineComponent({
    props: {
        intf: {
            required: true,
        },
    },
    setup(props) {
        const intfRef = toRef(props, 'intf');
        const changeValue = (_) => {
            // eslint-disable-next-line
            intfRef.value.value = intfRef.value.readonly ? intfRef.value.value : !intfRef.value.value;
        };

        return { changeValue };
    },
});
</script>
