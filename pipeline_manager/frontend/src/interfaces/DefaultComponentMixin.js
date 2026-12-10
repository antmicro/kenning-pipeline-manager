/*
 * Copyright (c) 2022-2025 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { defineAsyncComponent, markRaw } from 'vue';

const DefaultComponentMixin = {
    setDefaultComponent() {
        delete this.defaultComponent;
        // markRaw: the component is stored on interface objects that Vue renders
        // through `<component :is>`, and making it reactive triggers a Vue warning.
        this.setComponent(
            markRaw(defineAsyncComponent(() => this.lazyComponent())),
        );
    },
};

export default DefaultComponentMixin;
