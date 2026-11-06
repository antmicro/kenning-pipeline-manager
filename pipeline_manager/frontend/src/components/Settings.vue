<!--
Copyright (c) 2022-2026 Antmicro <www.antmicro.com>

SPDX-License-Identifier: Apache-2.0
-->

<template>
    <div class="settings-panel">
        <div class="setting-header">
            <span>Settings</span>
        </div>
        <div class="panel">
            <div v-for="option in settingOptions" :key="option.id">
                <component :is="option.component" :intf="option" tabindex="-1"></component>
            </div>

            <div class="__properties" v-show="disableLayersOptions.length !== 0">
                <div class="option-label">Hide Layers:</div>
                <div v-for="option in disableLayersOptions" :key="option.id">
                    <component :is="option.component" :intf="option" tabindex="-1"></component>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import { computed, ref, watch } from 'vue';
import getExternalApplicationManager from '../core/communication/ExternalApplicationManager';
import { LOG_LEVEL } from '../core/notifications';

import SelectInterface from '../interfaces/SelectInterface.js';
import CheckboxInterface from '../interfaces/CheckboxInterface.js';
import IntegerInterface from '../interfaces/IntegerInterface.js';
import ButtonInterface from '../interfaces/ButtonInterface.js';
import { loadingScreen, ConnectionStyles } from '../core/utils';
import metadataSchema from '../../../resources/schemas/metadata_schema.json' with { type: 'json' };
import { hideUnconnectedInterfaces, showHiddenInterfaces, squashInterfaces } from '../custom/CustomNode.js';

const getMetadataDescription = (key) => {
    let prop = metadataSchema.properties[key];
    if (prop?.$ref) {
        prop = metadataSchema.$defs[prop.$ref.split('/').pop()];
    }
    return prop?.description;
};

export default {
    props: {
        viewModel: {
            required: true,
        },
    },
    setup(props) {
        const externalApplicationManager = getExternalApplicationManager();
        const metadataChanged = (name, value) => {
            externalApplicationManager.notifyAboutChange('metadata_on_change', {
                metadata: {
                    [name]: value,
                },
            });
        };

        const connectionStyleOption = computed(() => {
            const items = Object.keys(ConnectionStyles).map((value) => ({ text: ConnectionStyles[value], value })); // eslint-disable-line max-len
            const option = new SelectInterface(
                'Connection style',
                props.viewModel.connectionRenderer.style,
                items,
            );
            option.description = getMetadataDescription('connectionStyle');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.connectionRenderer.style = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('connectionStyle', v);
            });
            return option;
        });

        const alignInterfaceSidesOption = computed(() => {
            const option = new CheckboxInterface(
                'Align interface sides',
                props.viewModel.connectionRenderer.alignInterfaceSides,
            );
            option.description = getMetadataDescription('alignInterfaceSides');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.connectionRenderer.alignInterfaceSides = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('alignInterfaceSides', v);
            });
            return option;
        });

        const showConnectionDescriptions = computed(() => {
            const option = new CheckboxInterface(
                'Show descriptions of connections',
                props.viewModel.connectionRenderer.visibleDescriptions,
            );
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.connectionRenderer.visibleDescriptions = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('visibleDescriptions', v);
            });
            return option;
        });

        const editableNodeTypes = computed(() => {
            const option = new CheckboxInterface(
                'Modify node types',
                props.viewModel.settings.editableNodeTypes,
            ).setPort(false);
            option.description = getMetadataDescription('editableTypes');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.editableNodeTypes = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('editableTypes', v);
            });
            option.componentName = 'CheckboxInterface';
            return option;
        });

        const hideAnchors = computed(() => {
            const option = new CheckboxInterface(
                'Hide anchors',
                props.viewModel.settings.hideAnchors,
            ).setPort(false);
            option.description = getMetadataDescription('hideAnchors');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.hideAnchors = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('hideAnchors', v);
            });
            option.componentName = 'CheckboxInterface';
            return option;
        });

        const showIds = computed(() => {
            const option = new CheckboxInterface(
                'Show IDs',
                props.viewModel.settings.showIds,
            ).setPort(false);
            option.description = getMetadataDescription('showIds');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.showIds = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('showIds', v);
            });
            option.componentName = 'CheckboxInterface';
            return option;
        });

        const removeEmptySubgraphs = computed(() => {
            const option = new CheckboxInterface(
                'Remove empty subgraphs',
                props.viewModel.settings.removeEmptySubgraphs,
            ).setPort(false);
            option.description = getMetadataDescription('removeEmptySubgraphs');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.removeEmptySubgraphs = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('removeEmptySubgraphs', v);
            });
            option.componentName = 'CheckboxInterface';
            return option;
        });

        const showHiddenProperties = computed(() => {
            const option = new CheckboxInterface(
                'Show hidden properties',
                props.viewModel.settings.showHiddenProperties,
            ).setPort(false);
            option.description = getMetadataDescription('showHiddenProperties');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.showHiddenProperties = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('showHiddenProperties', v);
            });
            option.componentName = 'CheckboxInterface';
            return option;
        });
        const squashEmptySpace = computed(() => {
            const option = new CheckboxInterface(
                'Squash empty space when hiding interfaces',
                props.viewModel.settings.squashEmptySpace,
            ).setPort(false);
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.squashEmptySpace = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('squashEmptySpace', v);
            });
            option.componentName = 'CheckboxInterface';
            return option;
        });

        const backgroundGridSize = computed(() => {
            const option = new IntegerInterface(
                'Background grid size',
                props.viewModel.settings.background.gridSize,
            );
            option.description = getMetadataDescription('backgroundSize');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.background.gridSize = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('backgroundSize', v);
            });
            return option;
        });

        const movementStep = computed(() => {
            const option = new IntegerInterface(
                'Node movement step',
                props.viewModel.movementStep,
            );
            option.description = getMetadataDescription('movementStep');
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.movementStep = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('movementStep', v);
            });
            return option;
        });

        const LayoutOption = computed(() => {
            const { layoutManager } = props.viewModel.editor;
            const items = layoutManager
                .getAvailableAlgorithms()
                .map((algorithmName) => ({ text: algorithmName, value: algorithmName }));
            const option = new SelectInterface(
                'Autolayout algorithm',
                layoutManager.usedAlgorithm,
                items,
            );
            option.description = getMetadataDescription('layout');
            option.events.setValue.subscribe(this, (v) => {
                layoutManager.useAlgorithm(v);
                metadataChanged('layout', v);
            });
            return option;
        });

        const LayoutApply = computed(() => {
            const button = new ButtonInterface('Apply autolayout', async () => {
                const apply = async () => {
                    await props.viewModel.editor.applyAutolayout(
                        true, props.viewModel.settings.swapInterfacesAfterAutolayout, true,
                    );
                };
                await loadingScreen(apply, props.viewModel.editor.events.setLoad);
            });
            button.description = 'Apply the selected autolayout algorithm to the graph in the editor';
            return button;
        });

        const swapInterfacesAfterAutolayout = computed(() => {
            const option = new CheckboxInterface(
                'Swap interfaces after autolayout',
                props.viewModel.settings.swapInterfacesAfterAutolayout,
            ).setPort(false);
            option.events.setValue.subscribe(this, (v) => {
                props.viewModel.settings.swapInterfacesAfterAutolayout = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                metadataChanged('swapInterfacesAfterAutolayout', v);
            });
            option.componentName = 'CheckboxInterface';
            option.description = getMetadataDescription('swapInterfacesAfterAutolayout');
            return option;
        });

        const swapInterfaces = computed(() => {
            const button = new ButtonInterface('Swap interfaces', async () => {
                const apply = async () => {
                    props.viewModel.editor.swapInterfaces();
                };
                await loadingScreen(apply, props.viewModel.editor.events.setLoad);
            });
            button.description = 'Change interfaces sides where applicable to improve graph layout';
            return button;
        });

        const hideUnconnectedButton = computed(() => {
            const button = new ButtonInterface('Hide unconnected interfaces', async () => {
                const apply = async () => {
                    let interfaces = [];
                    props.viewModel.editor.graph.nodes.forEach((n) => {
                        interfaces = interfaces.concat(
                            Object.entries(n.inputs).filter(([name, ni]) => !ni.hidden && !name.startsWith('property_')).map(([, ni]) => ni),
                            Object.values(n.outputs).filter((ni) => !ni.hidden),
                        );
                        hideUnconnectedInterfaces(interfaces);
                        if (props.viewModel.settings.squashEmptySpace) {
                            squashInterfaces(n);
                        }
                    });
                };
                await loadingScreen(apply, props.viewModel.editor.events.setLoad);
            });
            button.description = 'Hide interfaces that are not connected to any other interface';
            return button;
        });

        const showHiddenInterfacesButton = computed(() => {
            const button = new ButtonInterface('Show hidden interfaces', async () => {
                const apply = async () => {
                    props.viewModel.editor.graph.nodes.forEach((n) => {
                        showHiddenInterfaces(n);
                    });
                };
                await loadingScreen(apply, props.viewModel.editor.events.setLoad);
            });
            button.description = 'Show interfaces that were hidden previously';
            return button;
        });

        const clearEditor = computed(() => {
            const button = new ButtonInterface('Clear editor', () => {
                props.viewModel.editor.clear();
            });
            button.description = 'Remove the current specification and graph from the editor';
            return button;
        });

        const disableLayersOptions = computed(() => {
            const options = ref([]);
            const displayedGraphId = props.viewModel.displayedGraph.id;

            props.viewModel.layers.forEach((layer) => {
                const option = new CheckboxInterface(
                    layer.name,
                    (props.viewModel.ignoredLayers.get(
                        displayedGraphId,
                    ) ?? new Set()).has(layer.name),
                );
                if (option.defaultComponent !== undefined) {
                    option.setDefaultComponent();
                }
                option.events.setValue.subscribe(this, () => {
                    if (props.viewModel.ignoredLayers.get(
                        displayedGraphId,
                    ) === undefined) {
                        props.viewModel.ignoredLayers.set(
                            displayedGraphId,
                            new Set(),
                        );
                    }
                    const graphIgnoredLayers = props.viewModel.ignoredLayers.get(
                        displayedGraphId,
                    );
                    if (graphIgnoredLayers.has(layer.name)) {
                        graphIgnoredLayers.delete(layer.name);
                    } else {
                        graphIgnoredLayers.add(layer.name);
                    }
                });
                option.description = '';
                options.value.push(option);
            });

            return options.value;
        });

        const logLevel = computed(() => {
            const select = new SelectInterface(
                'Verbosity of notifications',
                props.viewModel.logLevel,
                Object.keys(LOG_LEVEL).map((s) => s.toUpperCase()),
            );
            select.description = getMetadataDescription('logLevel');
            select.events.setValue.subscribe(this, (v) => {
                props.viewModel.logLevel = v; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
            });
            return select;
        });

        const displayedGraphId = computed(
            () => props.viewModel.displayedGraph.id,
        );

        const viewsPresent = computed(() =>
            (props.viewModel.editor.renderViews.get(
                displayedGraphId.value,
            )?.length ?? 0) > 1,
        );

        const viewSelected = computed(() => {
            const option = new SelectInterface(
                'Selected view',
                props.viewModel.editor.currentViews.get(
                    displayedGraphId.value,
                ) ?? props.viewModel.editor.defaultView,
                props.viewModel.editor.renderViews.get(
                    displayedGraphId.value,
                ).map((view) =>
                    ({ text: view, value: view })),
            ).setPort(false);

            option.events.setValue.subscribe(this, (v) => {
                const { editor } = props.viewModel;
                editor.currentViews.set(
                    displayedGraphId.value,
                    v,
                );
                editor.centerZoom();
            });
            option.description = 'Switches between preconfigured views for the graph';

            return option;
        });

        const readonlyOptions = computed(() => {
            if (props.viewModel.editor.readonly) {
                const options = [];
                if (props.viewModel.editor.predefinedGraph) {
                    options.push(
                        logLevel.value,
                        connectionStyleOption.value,
                        backgroundGridSize.value,
                    );
                }
                if (viewsPresent.value) {
                    options.push(viewSelected.value);
                }
                return options;
            }
            const options = [
                logLevel.value,
                connectionStyleOption.value,
                LayoutOption.value,
            ];
            if (viewsPresent.value) {
                options.push(viewSelected.value);
            }
            options.push(
                ...[
                    LayoutApply.value,
                    swapInterfacesAfterAutolayout.value,
                    swapInterfaces.value,
                    hideUnconnectedButton.value,
                    showHiddenInterfacesButton.value,
                    backgroundGridSize.value,
                    clearEditor.value,
                    movementStep.value,
                    hideAnchors.value,
                    alignInterfaceSidesOption.value,
                    showIds.value,
                    showHiddenProperties.value,
                    squashEmptySpace.value,
                    showConnectionDescriptions.value,
                    removeEmptySubgraphs.value,
                ]);
            if (props.viewModel.settings.toggleableEditableTypes) {
                options.push(editableNodeTypes.value);
            }
            options.forEach((option) => {
                if (option.defaultComponent !== undefined) {
                    option.setDefaultComponent();
                }
            });
            return options;
        });

        watch(() => [readonlyOptions, disableLayersOptions], () => {
            // update settings set
            if (disableLayersOptions.value.length > 0 || readonlyOptions.value.length > 0) {
                props.viewModel.settings.hideSettings = false; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
                return;
            }

            props.viewModel.settings.hideSettings = true; // eslint-disable-line vue/no-mutating-props,max-len,no-param-reassign
        }, { deep: true });

        return { settingOptions: readonlyOptions, disableLayersOptions };
    },
};
</script>

<style lang="scss">
.settings-panel {
    $settings-width: 435px;
    $settings-maxwidth: calc(100vw - 2 * $spacing-l);

    background-color: #{$gray-600}E6;
    position: absolute;
    padding: $spacing-l;
    color: white;
    top: calc($navbar-height + 1px);
    right: -495px;
    width: $settings-width;
    // viewport - terminal - navbar - padding
    max-height: calc(100vh - $navbar-height - $terminal-container-height - 2 * $spacing-l);
    max-width: $settings-maxwidth;
    z-index: 4;
    overflow-y: auto;

    // Dropdowns have `position: absolute` by default, which gets them clipped
    // if they overflow. Making it static makes the panel grows instead.
    .baklava-select > .__dropdown {
        position: static;
    }

    & > .setting-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: $spacing-l;

        & > span {
            color: $white;
            font-size: $fs-large;
        }
    }

    & > .panel {
        display: grid;
        grid-row-gap: $spacing-l;
        user-select: none;

        & > div {
            max-width: $settings-maxwidth;
            & > .option-label {
                padding-bottom: $spacing-s;
                color: $white;
                font-size: $fs-medium;
            }
        }
    }
}
</style>
