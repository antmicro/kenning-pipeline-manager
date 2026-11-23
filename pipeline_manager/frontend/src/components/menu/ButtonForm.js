/*
 * Copyright (c) 2026 Antmicro <www.antmicro.com>
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import DefaultComponentMixin from '../../interfaces/DefaultComponentMixin.js';
import ButtonForm from './ButtonForm.vue';

export default class ButtonFormInterface {
    componentName = 'ButtonForm';

    constructor(name, value, requestName) {
        this.name = name;
        this.value = value;
        this.component = ButtonForm;
        this.requestName = requestName;
    }
}

Object.assign(ButtonFormInterface.prototype, DefaultComponentMixin);
