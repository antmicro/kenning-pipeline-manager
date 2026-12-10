/*
 * Copyright (c) 2022-2025 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { toRaw } from 'vue';
import { GraphTemplate as BaklavaGraphTemplate } from '@baklavajs/core';

export default class GraphTemplate extends BaklavaGraphTemplate {
    _name = '';

    readonly = false;

    predefinedGraph = false;

    constructor(state, editor) {
        super(state, editor);
        if (state.name) this.name = state.name;
        this.additionalData = structuredClone(toRaw(state.additionalData));
        if (state.readonly) this.readonly = state.readonly;
        if (state.predefinedGraph) this.predefinedGraph = state.predefinedGraph;
    }

    save() {
        const state = super.save();
        state.additionalData = this.additionalData;
        if (this.readonly) state.readonly = this.readonly;
        if (this.predefinedGraph) state.predefinedGraph = this.predefinedGraph;
        return state;
    }
}
