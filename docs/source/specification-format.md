# Specification format

{{project}} requires a JSON specification that defines the working environment.
It specifies all nodes, properties, available connections, and metadata for the editor.
It can be either provided from a file or fetched from an [external application](external-app-communication).

Such a specification defining the nodes needs to be loaded through the front end in order for you to be able to load any dataflow.

## Format description

The specification needs to be provided in a JSON file.
The specification consists of:

* `metadata` - object of type [Metadata](#metadata) that specifies editor styling and metadata
* `nodes` - array that specifies valid nodes, where every element is of type [Node](#node).
* `graphs` - array of dataflow-like objects defining graph nodes, of type [Graph](project:dataflow-format.md#graph).
* `include` - array of string objects pointing to a remote url to the specifications to include.
* `includeGraphs` - array of objects of type [Included Graph](#included-graphs), that specifies graph instances to be included in the specification from a remote url.
* `entryGraph` - ID of the graph that should be loaded with the specification. A graph can be chosen from `include` or `includeGraphs`.
* `version` - string determining version of the specification.
  Should be set to the newest version described in [Changelogs](#changelogs).
  {{project}} uses that value to check the compatibility of the specification with the current implementation, giving warnings about inconsistency in versions.
* `urloverrides` - override metadata URLs in provided specification. Lets the user change the locations of icons and other items stored in the [metadata](#metadata).

```{note}
Graph node named `New Graph Node` is available by default after loading a specification.
It can be used to create new, custom graphs.
That is why using this name for a graph will result in an error.
```

(specification-format-metadata)=
### Metadata

This object specifies additional editor options and contains the following optional properties:

* `interfaces` - a dictionary which defines interface and connection styling for particular interface types.
  The key in the dictionary is the name of the interface type, and the value is of type [Interface style](#interface-style).
* `allowLoopbacks` - boolean value that determines whether connections with endpoints at the same node are allowed.
  Default value is `false`.
* `readonly` - boolean value determining whether the editor is in read-only mode.
  In read-only mode, the user cannot create or remove nodes and connections.
  Modification of any properties is also disabled.
  The user is only allowed to load existing dataflows.
  Default value is `false`.
* `predefinedGraph` - boolean value determining whether the editor is in predefined-graph mode.
  This is a partial read-only mode where the user cannot create or remove nodes and connections.
  Modification of property values and editor settings is enabled.
  Default value is `false`.
* `twoColumn` - boolean value.
  If set to true, the interfaces on opposite sides will be arranged parallel to each other.
  Otherwise, each interface will be positioned on a separate line.
  Default value is `false`.
* `connectionStyle` - string value that determines the connection style.
  Can choose one out of the two options: `curved` or `orthogonal`.
  Default value is `curved`
* `hideHud` - boolean value determining whether UI elements should be hidden. Components affected by this flag are: popup notifications, navigation bar and terminal window.
  Default value is `false`
* `layers` - layers specifying groups of interfaces and nodes that can be hidden in the viewer from settings level.
  The entries are of type [Layer](#layer).
  By default there are no layers.
* `urls` - list of URL classes present in the specification and flow.
  It is a dictionary, where key is the name of the URL class, and value is of type [URL class specification](#url-class).
  The given URL classes can be referred to later in [Nodes](#node) with proper link suffix.
* `collapseSidebar` - boolean value determining whether nodes sidebar should be collapsed by default.
  Default value is `true`
* `movementStep` - defines offset to which nodes snap in the grid.
  Default value is `1`.
* `backgroundColor` - specifies the color of the background.
  Default value is `#0f0f0f`.
* `backgroundSize` - defines the size of the background grid.
  Default value is `100`.
* `layout` - string specifying the name of autolayout algorithm used in placing nodes from dataflow
  Default value is `NoLayout`
* `icons` - contains definition of icon classes.
  Icon classes are key-value pairs, where key is the name of the icon class, and value is the URL prefix that is used to compute the actual path.
* `nodeLists` - definitions of jq queries used to filter nodes.
  Key in the dict represents name of a node list, and the value is a string representing jq query executed on `nodes`.
  Example:
  ```
  nodeLists: {
    "All nodes": ".",
    "Custom nodes": "[.[] | select(.tag? == \"custom\")]"
  }
  ```
* `styles` - a dictionary that defines node styles.
  The key in the dictionary is the name of the style, and the value is of type [Node style](#node-style).
* `welcome` - boolean value determining whether a welcome text should appear on empty editor. This feature is enabled by default.
* `navbarItems` - list of buttons that are displayed in the navbar in `server-app` mode, that allow for calling custom procedures.
  The entries are of type [Navbar item](#navbar-item).
* `contextMenuActions` - list of actions that are displayed in the context menu of every node, that allow for calling custom procedure.
  The entries are of type [Context menu item](#context-menu-item).
* `subgraphContextMenuActions` - list of actions that are displayed in the context menu of subgraph nodes, that allow for calling custom procedure.
  The entries are of type [Context menu item](#context-menu-item).
* `logLevel` - string specifying minimum level of verbosity notification has to have to be displayed.
  It can be one of `INFO`, `WARNING`, `ERROR`.
* `tag` - string value assigned to each node type defined in the current specification (not in included subspecifications)
* `editableTypes` - boolean specifying whether nodes can be edited.
  It may be changed later in the UI (given that `toggleableEditableTypes` is enabled in the specification).
  The default value is `false`.
* `toggleableEditableTypes` - boolean value determining whether node editibility can be toggled from the frontend.
  The default value is `true`.
* `newGraphNode` - boolean value telling whether anonymous graphs should be available for the given specification or not.
* `newNodeType` - boolean value that controls whether the button for creation of new node types should be displayed or not.
  The default value is `true`.
* `notifyWhenChanged` - boolean value specifying whether the frontend should send requests with information about changed values.
  This option is only effective when Pipeline Manager is run in server-app mode.
  Notifications include events from the [list of available events](project:external-app-communication.md#external-app-api) ending with `_on_change`.
* `hideAnchors` - boolean value determining whether anchors in all connections should be hidden and only visible on hover.
  The default value is `false`.
* `showIds` - boolean value determining whether node IDs and graph IDs should be visible in the editor.
  The default value is `false`.
* `showHiddenProperties` - boolean value determining whether properties marked with `hideOnDefault` should be visible regardless of their value.
  The default value is `false`.
* `disableInterfaceExpose` - boolean value which blocks option to expose node's interfaces. The default value is `false`.
* `removeEmptySubgraphs` - boolean value determining whether subgraphs with no nodes should be removed automatically.
  The default value is `false`.
* `alignInterfaceSides` - boolean value determining whether interface sides are automatically switched to ensure optimal layout when moving nodes.
  The default value is `false`.
* `disableInterfaceExpose` - Boolean value which blocks option to expose node's interfaces. The default value is `false`.
* `squashEmptySpace` - Boolean value determining whether empty space should be squashed after hiding unconnected interfaces. The default value is `false`.
* `swapInterfacesAfterAutolayout` - Boolean value specifying whether the interfaces should be switched when the autolayout is applied.

An example:

```json
"metadata": {
    "interfaces": {
        "Dataset": {
            "interfaceColor": "#FF00FF",
            "interfaceConnectionPattern": "dashed",
            "interfaceConnectionColor": "#FF0000"
        }
    },
    "allowLoopbacks": false,
    "readonly": true,
    "connectionStyle": "orthogonal",
    "hideHud": false,
    "layers": [
        {
            "name": "Example Layer",
            "nodeLayers": ["processing"],
            "nodeInterfaces": ["BinaryImage"]
        }
    ],
    "layout": "NoLayout"
}
```

#### Layer

Layer is used to describe a set of types of nodes and interfaces.
Layers can be used to hide nodes of given types.
They can be also used to hide interfaces with given types.

The layers can be enabled or disabled in editor settings. Their state can be specified for each graph individually.

Every layer has three properties (at least `name` and one of `nodeLayers` or `nodeInterfaces` need to be defined):

* `name` - name of the layer displayed in the editor,
* `nodeLayers` (optional) - array of names of node types that belong to the layer,
* `nodeInterfaces` (optional) - array of names of interface types that belong to the layer.

#### URL class

URL class provides links with additional information for a given node.
They are represented in nodes as icons leading to a URL with additional information on nodes.

The name of the URL class is specified as key in `urls` entry in metadata.

The URL class parameters are following:

* `name` - name of the URL class, appears as hint on hover over the icon,
* `icon` - path to the icon representing the URL class,
* `url` - base URL for URL class.
  The suffixes for URLs are present in [Node](#node) parameters.

#### Interface style

Interface style describes how interfaces of a given type should look like, as well as its input or output connections.
It consists of the following properties:

* `interfaceColor` - describes the color of the interface, should be a hexadecimal number representing RGB values.
  An interface of several types takes the style of the first of them that has one.
* `interfaceConnectionPattern` - describes how the connection line should look like.
  The possible variants are `solid`, `dashed` and `dotted`.
* `interfaceConnectionColor` - describes the color of connection lines, should be a hexadecimal number representing RGB values.
  A connection takes the style of the first type of its source that both its ends have and that has a style.
* `x` - relative x position to node width, in percentages used with `shape` node style attribute.
* `y` - relative y position to node width, in percentages used with `shape` node style attribute.

#### Node style
Node style defines how nodes of a given style should look like. Currently, the following elements are supported:

* `color` - color of the node unless a node sets its own `color`,
* `icon` - secondary icon of the node, which is displayed separately from [Node](#node) `icon`,
* `pill` - pill of the node unless a node sets its own `pill`.
* `minimal` - flag informing whether to use special minimized style for the node. Note that icon and title card won't be visible when this is enabled.
* `shape` - a link or path to SVG file, allowing to define custom shape for node.
* `clean` - flag informing whether to use special clean style for the node. Only title and port endpoints will be visible in this style. Interface names and properties will be hidden.
* `title` - a section that allows for settings node title behaviour.
  * `fit` - a node width depends on title length
  * `hideSubTitle` - when set, sub title remains hidden
  * `position` - allows to set arbitrary position of title relative to node top-left corner, defined by `x` and `y` attributes with percentage values related to node's size.
  * `offset` - allows to set a offset position of title relative to node top-left corner, defined by `x` and `y` attributes in pixels.
  * `padding` - allows to set shape size offset, defined by `x` and `y` attributes in pixels.

There are also entries that allow for further customization of specific node elements:
* `nodes` - specifies custom CSS attributes for node as a whole. Top-most key value must be one of:
  * `title` - object with CSS attributes for title of node only.
  * `content` - object with CSS attributes for content of a node.
  * `body` - object with CSS attributes for the whole node.
* `interfaces` - is a dictionary of objects. Each key signals type of interface (within a node that has this specific style) and the value is a dictionary of CSS
  properties for this specific interface.
* `properties` - is a dictionary of objects. Each key represents type of property (see [Property](#property)) and the value is a dictionary of CSS attributes for
  the specified property within a node of that style.

Note that when specifying `interface` or `property` type above a star `*` may be used to match all other (non specified) types.

Example of a valid style using CSS attribute setting:

```json
"experimental": {
    "interfaces": {
        "*": {
            "--baklava-control-color-foreground": "transparent"
        }
    },
    "properties": {
        "text": {
            "--baklava-control-color-hover": "olive",
            "--baklava-control-color-background": "green",
            "--baklava-control-color-foreground": "lime"
        }
    },
    "nodes": {
        "title": {
            "justify-content": "center"
        },
        "body": {
            "min-width": "0px",
            "width": "auto"
        }
    }
}
```

Field values are defined the same way as in [Node](#node) specification, however, `icon` can obtain [Navbar item](#navbar-item) `iconName` values as well.

There exist special styles:
* `__new` - managed automatically and does not persist specification saves and loads,
* `__edited` - added to the node type which was modified.

##### Specificity

[Node type](#node) can define multiple styles and styling of type-specific elements (e.g. `icon`).
Moreover, [an instance](project:dataflow-format.md#node) can do this as well, although it is currently limited to the `color` option.

The following order of specificity is used when evaluating the actual style of a given element (the first - the most important):

1. Node instance styling
2. Node type styling
3. Styles defined by the node type

##### Cascading

Appearance of a given element is determined by the the most specific rule that defines the element.

```{note}
Value `null` is a regular style value (i.e. undergoes the same merging procedure). It discards any lower-precedence styling of an element.
```

##### Example

For example, given:
* styles:

```json
{
    "style1": {
        "options": {
            "color": "#0000FF",,
            "icon": "Cogwheel",
            "pill": {
                "text": "options"
            }
        },
        "miscellaneous": {
            "color": null,
            "pill": {
                "text": "misc"
            }
        }
        "constant": {
            "minimal": true,
            "pill": {
                "text": "const"
            }
        }
    }
}
```

* a node type:

```json
{
    "name": "Node",
    "style": ["options", "miscellaneous"],
    "pill": null
}
```

* a node instance:

```json
{
    "id": "401aff7b-fbb7-44cb-8f77-c78c80deefff",
    "position": {
        "x": 0,
        "y": 0
    },
    "width": 300,
    "twoColumn": false,
    "interfaces": [],
    "properties": [],
    "enabledInterfaceGroups": [],
    "name": "Node",
    "instanceName": "Node",
    "color": "#000000"
},
```

would resolve in the following way:

Element | Style `options` | Style `miscellaneous` | Node type | Node instance | Resolved value |
| - | - | - | - | - | - |
| `color` | `##0000FF` | `null` | `undefined` | `#000000` | `#000000` |
| `icon` | `Cogwheel` | `undefined` | `undefined` | -- | `Cogwheel` |
| `pill` | `{"text": "options"}` | `{"text": "misc"}` | `null` | -- | `null`

(metadata-navbar-item)=
#### Navbar item

Describes a list of custom buttons displayed in the navbar.
Every element consists of the following properties:

* `name` - displayed as a tooltip to the user when the button is hovered.
  Names have to be unique.
* `stopName` - name displayed in the tooltip when the corresponding procedure is running and is stoppable.
  If not specified simply 'Stop' is added as a prefix to the name.
* `iconName` - name of the icon that is used.
  It can be either a file in the assets directory, or an icon described in `/pipeline-manager/pipeline_manager/frontend/src/icons/index.ts`.
* `procedureName` - name of the procedure (either a built-in [API procedure](#api-specification) or a [custom procedure](#api-custom-procedure)) to be called.
  It is assumed that the procedure accepts a does not need any arguments, or takes one argument which is the currently displayed dataflow (similarly to [dataflow_run(#external-dataflow-run)]).
* `allowToRunInParallelWith` - a list of procedure names that can be started in parallel to the currently running job.

Example of a button that is used to run the current graph using a dedicated procedure `dataflow_run` looks as follows:

```json
{
    "name": "Run",
    "stopName": "Stop",
    "iconName": "Run",
    "procedureName": "dataflow_run",
    "allowToRunInParallelWith": [
        "dataflow_validate",
        "custom_lint_files"
    ]
}
```

This will create a button called Run, with the `Run` icon (available built-in icon), which upon clicking will run `dataflow_run` method.
During execution of the `dataflow_run` method, we can run in parallel `dataflow_validate` and `custom_lint_files` procedures.

```{note}
By default, only single action can be called from NavBar at a time.
```

```{warning}
`allowToRunInParallelWith` is a one-way relation.
This means that if we have two actions that can be started when the other one is running, then `allowToRunInParallelWith` needs to be defined in both actions.
```

(metadata-context-menu-item)=
#### Context menu item
Describes a list of custom actions available for nodes in the custom menu (depending on where
the item is specified either all nodes, only subgraph nodes or only nodes of given type).
Every element consists of the following properties:

* `name` - displayed as a tooltip to the user when the node is clicked.
  Names have to be unique,
* `iconName` - name of the icon that is used.
  It can be either a file in the assets directory, or an icon described in `/pipeline-manager/pipeline_manager/frontend/src/icons/index.ts`.
* `procedureName` - name of the [custom procedure](#api-context-menu-custom-procedure) to be called.
  It is assumed that the procedure takes one argument, which is the id of the clicked node.
  The response is validated against [dataflow_export](#external-dataflow-export) if  `procedureName` starts with `custom_download` or [dataflow_run](#external-dataflow-run) otherwise
* `requiredResponse` - whether the response from the external application should be awaited when running the procedure

An example of an action that is used to run a dedicated `custom_show_info` procedure looks as follows:

```json
{
    "name": "Show Info",
    "iconName": "Magnifier",
    "procedureName": "custom_show_info",
    "requireResponse": true
}
```

This will create a button called Show Info, with the `Magnifier` icon (available built-in icon), which upon clicking will run `custom_show_info` method and pass the id of the clicked node to it.

(specification-node)=
### Node

This object specifies a single node.

* `name` - name displayed in the editor.
* `layer` - layer type used for styling and toggling the node visibility in the editor.
* `category` - context menu category displayed in the editor.
* `icon` - name of an SVG icon that is going to be displayed next to the name of the node.
  The value of `icon` can be:

  * `string` containing the path to the icon relative to the `assets` directory, e.g. `filter.svg` for `pipeline_manager/frontend/dist/assets/filter.svg`
  * `string` containing the URL to the remote image file
  * `{"key": "value"}` pair, where `key` is the name of the icon class created in `icons`, in [Metadata](#metadata), and `value` is a suffix of the URL.
  ``````{note}
  The `assets` directory can be created and filled manually or added by `build` script with `--assets-directory <path-to-directory-with-icons>`, e.g.:
  ```bash
  ./build --assets-directory examples/sample-assets static-html static-html examples/sample-specification.json
  ```
  ``````
* `style` - node style name described in `styles` in [Metadata](#metadata). The value of `style` can be:
  * `string` - single style,
  * `array` - multiple styles, each subsequent style overrides the previous one.
* `interfaces` - array representing inputs, outputs and bidirectional ports for nodes.
  The entries are of type [Interface](#interface).
* `properties` - array with elements of type [Property](#property),
* `interfaceGroups` - array with elements of type [Interface Groups](#interface-groups),
* `defaultInterfaceGroups` - array of objects that specifies which interface groups are enabled by default.
  Every object should contain a `name` and `direction` of an [Interface Groups](#interface-groups).
* `urls` - a dictionary of [URL class](#url-class) and URL suffixes pairs.
  The key should be a URL class key from `urls` in `metadata`.
  The value of the entry is appended to the URL base from the URL class.
* `abstract` - boolean determining whether the node type is abstract or not.
  Abstract node types are used only for inheritance purposes, they do not appear in the final list of available nodes.
  They only have one mandatory field - `name`.
  The rest of the fields can be provided to introduce some common properties of classes inheriting from it.
* `contextMenuActions` - list of actions that are displayed in the context menu of every node of this type, that allow for calling custom procedures.
  The entries are of type [Context menu item](#context-menu-item).

* `additionalData` - can be any JSON-like object (array, dictionary, number, string, ...), it is only used for storing some additional, node-specific data, such as comments etc.
* `description` - description of the node in markdown format that is displayed in a sidebar node.
* `isCategory` - determines whether the node is both a category and a node.
  If set to true, then the `name` of the node is inferred from the last text segment in the `category` parameter.
  If any node has a node category in its `category` path then it has to extend from the nearest ancestor category node.
  Additionally, if a node extends from a category node, then it has to be in its subtree.
* `color` - a hexadecimal color that will be used as the node background in the editor.
  If not provided, the default Kenning Pipeline Manager color scheme will be used.
* `tag` - Tag assigned to a node type during specification resolving.
  Used to filter node types with queries defined in `nodeLists` object defined in [Metadata](#metadata).
* `width` - a default width, in pixels, of a node in the editor.
* `twoColumn` - boolean value.
  If set to `true`, the interfaces on opposite sides will be arranged parallel to each other.
  Otherwise, each interface will be positioned on a separate line.
* `pill` - a dictionary that defines an additional node tag displayed in the top right corner of the node. It has the following entries:
  * `text` - content of the pill,
  * `color` (optional) - background color. The default color is white.
* `height` - a default height, in pixels, of a node in the editor. Most relevant with [Custom shape nodes](./custom-shaped-node.md).

Some or all of the properties above (except for `name`) can be derived from existing node types using the `extends` list - check [Node type inheritance](#node-type-inheritance).

Here is an example of a node:

```json
{
    "name": "Filter2D",
    "layer": "filters",
    "category": "Filters",
    "icon": "filter.svg",
    "description": "Node that applies a *2D* filter.",
    "properties": [
        {
            "name": "iterations",
            "type": "integer",
            "default": 1
        },
        {
            "name": "border type",
            "type": "select",
            "values": ["constant", "replicate", "wrap", "reflect"],
            "default": "constant"
        }
    ],
    "interfaces": [
        {
            "name": "image",
            "type": "Image",
            "direction": "input"
        },
        {
            "name": "kernel",
            "type": "Image",
            "direction": "input"
        },
        {
            "name": "output",
            "type": "Image",
            "direction": "output"
        }
    ],
    "color": "#4e096f"
}
```

#### Interface

An object that specifies a single input, output or inout interface of node.
Every interface object has following properties:

* `name` - name of the input displayed in the editor
* `type` - type of the input used for styling and validation purposes.
  Can be either a list of strings or a single string.
  If two interfaces have at least one matching type, they can be connected.
  The first type in the list is a "base" type - it is used to color the interface based on [Interface style](#interface-style).
  If only one type between two interfaces is matching, the connection style matches the one defined for this particular type.
  Otherwise, if multiple types are matching, a white solid line for connection is rendered.
  Type may also be a [composite](#interface-composites). When a type is listed in `interfaceComposites` list it will be reprenseted
  in the editor as a togglable group.
* `direction` (optional) - type of the interface in terms of direction, it can be:

    * `input` - interface accepts input data,
    * `output` - interface returns output data.
    * `inout` - interface can both produce outputs and receive inputs.

  The default value is `inout`.

* `maxConnectionsCount` (optional) - specifies the maximum allowed number of connections for a given port.
  Value less than 0 means no limit for connections for a given interface.
  Value equal to 0 means default behavior - one allowed connection to inputs, many allowed connections from outputs.
  The default value is 0.
* `side` (optional) - specifies the side on which the interface is rendered.
  Value can be either `left` or `right`.
  Interfaces with `direction` set to `input` or `inout` are by default rendered on the left side of the node.
  Interfaces with `direction` set to `output` are by default rendered on the right side of the node.
* `dynamic` (optional) - determines whether the interface should be dynamic, which means that the number of interfaces created of this definition can be changed in the editor.
  For each dynamic interface definition, a new property is added to the node that allows the user to change the number of interfaces.
  The name of the property is determined by the `name` and `direction` of the dynamic interface.
  The format is `{name} {direction}`.
  The property also has the optional attribute `dynamicCounter` set to `true`.
  The name of the dynamic interfaces is `{name}[{i}]`, where `i` is the index of the interface.
  `dynamic` property can be either `true`, then the maximum number of interfaces is not limited, or an array in a form of `[min, max]` that specifies the range of interfaces.
  All created interfaces share the same `maxConnectionCount` and `type` values.
* `array` (optional) - special keyword to easily define a range of interfaces.
  Value has to be a list with two integer values that specify the range of interfaces.
  For example, for an `example` interface with `array: [0, 2]` two interfaces called `example[0]` and `example[1]` are created.
* `sidePosition` (optional) - specifies the row on which the interface is rendered.
  Values for interfaces of the same `side` value have to be unique.
  If the value is not provided then rows are automatically provided by iterating from the first upper row.
  This value does not work for `array` keyword, as it produces more than one interface.
* `externalName` (optional) - used for graph nodes only, to expose an interface of a node within the graph.
  It specifies the name of the interface of the graph.
  Both the interface of the graph node and the interface of the node within the graph must have the same `id` and `direction` fields.
  Note that values of `externalName` of the graph node have to be unique.
* `bus` (optional) - interfaces can be changed to represent a bus:
    * `bus.type` - sets the interface to behave like a bus. Can be either set to `"oneSided"` or `"twoSided"` resulting in bigger or smaller variation of the bus.
    * `bus.size` - sets the size of the bus in pixels.


```{note}
Only interfaces of the same `type` can be connected together.
```

#### Property

An object that specifies a single property.
Every project object has three required base properties:
* `name` - name of the property.
* `type` - type of the property.
* `default` - specifies a default selected value
  Its type depends on the `type` chosen.
* `hidden` - determines whether the property should be rendered in the node.
  This can be [overridden](dataflow-format.md#property) by the node instance.

There are 13 possible values for the `type` property.
* `text` - property is a string.
  A text field is displayed to the user.
* `multiline` - property is a multi-line string.
  It allows to format the text in Markdown format.
* `constant` - property is a string.
  A non-modifiable text field is displayed to the user.
* `number` - property is a float.
  A number field is displayed to the user.
* `integer` - property is an int.
  A number field that only accepts integers is displayed to the user.
* `select` - property is a string with a defined range.
  It requires a `values` property.
* `bool` - property is a bool.
  A bool representing boolean value
* `slider` - property is a float with a specified range.
  It requires `min` and `max` properties.
* `list` - property is a list of arguments of the same type, which can be specified using `dtype`.
* `hex` - property is a string representing base-16 number which has to match the following regex: `/0x[a-fA-F0-9]`.
* `button-url` - property is a button which opens a new tab with a given URL.
* `button-api` - property is a button which triggers `button_click` [External App API](external-app-api) request, providing property `id` and `value`.
* `button-graph` - property is a button which opens a subgraph with a given URL.


Additional properties:

* `min` - specifies the left end of a range or minimal value of the base-16 number.
* `max` - specifies the right end of a range or maximal value of the base-16 number.
* `values` - specifies a range of possible values for `select`.
* `dtype` - specifies data type of elements in a `list`.
  Supported values are `string`, `number`, `integer`, `boolean`.
* `description` - description of the property.
  In some cases, it can be displayed to the user.
* `group` - object of type [Group](#group).
* `override` - boolean value determining whether the property should be overridden.
* `readonly` - boolean value determining whether the property should be read-only.
* `hideOnDefault` - boolean value determining whether the property should be kept hidden if it has default or no value assigned.

##### Group

Array with elements of type [Property](#property).
It defines properties that are toggled by the property.
`group` can only be used with property of type `bool`.

Example group of properties:
```json
{
    "name": "Group", "type": "bool", "default": true, "group": [
        {"name": "prop-a", "type": "integer", "default": 1},
        {"name": "prop-b", "type": "text", "default": ""}
    ]
}
```

#### Node type inheritance

It is possible to inherit:

* `layer`
* `category`
* `icon`
* `interfaces`
* `properties`
* `urls`

From existing node types using the `extends` parameter.
The parameter accepts a list of node types.
The node type is computed by iteratively updating node type definition structures, going through all node types in the `extends` list (in the specified order), and then applying parameters from the current node type.

Below is a sample specification with used inheritance mechanism:

```json
{
    "nodes": [
        {
            "name": "Type A",
            "layer": "class",
            "category": "Classes",
            "properties": [
                {"name": "prop-a", "type": "text", "default": ""}
            ],
            "interfaces": [
                {"name": "output-a", "type": "Interface", "direction": "output"}
            ]
        },
        {
            "name": "Type B",
            "extends": ["Type A"],
            "properties": [
                {"name": "prop-b", "type": "text", "default": ""}
            ],
            "interfaces": [
                {"name": "output-b", "type": "Interface", "direction": "output"}
            ]
        },
        {
            "name": "Type C",
            "layer": "class",
            "category": "Classes",
            "properties": [
                {"name": "prop-c", "type": "text", "default": ""}
            ],
            "interfaces": [
                {"name": "input-c", "type": "Interface", "direction": "input"}
            ]
        },
        {
            "name": "Type D",
            "extends": ["Type B", "Type C"],
            "properties": [
                {"name": "prop-d", "type": "text", "default": ""}
            ],
            "interfaces": [
                {"name": "inout-d", "type": "Interface", "direction": "inout"}
            ]
        }
    ]
}
```

```{warning}
Node types can not be repeated (explicitly in list or implicitly through inheritance) in the `extends` list.
```

Moreover, it is possible to override inherited properties and interfaces.
This mechanism requires using the same name and `"override"` attribute set to `true`.
Only attributes used in the child node are overridden, others are inherited without change.
For instance:

```json
        {
            "name": "Type D",
            "extends": ["Type B", "Type C"],
            "properties": [
                {"name": "prop-a", "type": "number", "default": 1.4, "override": true},
                {"name": "prop-c", "type": "integer", "default": 5, "override": true},
                {"name": "prop-d", "type": "text", "default": ""}
            ],
            "interfaces": [
                {"name": "inout-d", "type": "Interface", "direction": "inout"},
                {"name": "output-a", "type": "Interface", "direction": "inout", "override": true}
            ]
        }
```

### Interface Groups

Object similar to a single interface but reserves a range of interfaces.
`name`, `type`, `direction`, `maxConnectionsCount` and `side` are the same as in a regular [Interface](#interface).
The only difference is that a range of interfaces has to be defined which describes constraints of an interface.
For example two interface groups can be defined that consist of common interfaces and thus cannot coexist.

```json
"interfaceGroups": [
  {
    "name": "1",
    "type": "test",
    "direction": "input",
    "interfaces": [
      {"name": "1[1]", "direction": "output"},
      {"name": "1", "array": [3, 15], "direction": "output"},
      {"name": "1", "array": [35, 48], "direction": "output"}
    ]
  }
]
```

The interface group called `1` consists of three ranges of interfaces: `1[1]`, interfaces `1[3], 1[4], ..., 1[14]` and `1[35], 1[36], ..., 1[47]`.

### Interface composites

Is a mechanism of composing several interfaces into one master interface. Each composite is defined
only by a list of it's subtypes paired with displayed names.
It differs from [Interface Groups](#interface-groups) by the fact that many types may be represented by one composite.
Additionally composite may include other composite types recursively.
For example defining an `axi` connector:

```json
"interfaceComposites": {
    "axi": [
        {
            "name": "AW",
            "type": "aw"
        },
        {
            "name": "W",
            "type": "signal"
        }
    ]
}
```

Then if you would like to also define sub-group for address channels `AW`:
```json
"aw": [
    {
        "name": "ID",
        "type": "awid"
    },
    {
        "name": "ADDR",
        "type": "awaddr"
    }
]
```

And every type will be recursively resolved.

### Included Graphs

Object that specifies a graph instance to be included in the specification.
The included graphs are available in the node palette and can be used in the editor.

```{note}
Included graphs cannot consist of more than one graph.
```

Included graphs can be specified using the `includeGraphs` keyword.

They have the following properties:

* `name` - name of the included graph, if not passed, the name of the graph is inferred from the graph.
* `category` - category in which the included graph is placed in the node palette, uses `/` as a delimiter.
  By default, the category is set to `default`.
* `url` - URL, where the graph file is located.
  The file has to be in a valid [dataflow](project:dataflow-format.md) format.

Graphs included in the node palette can also be described directly in the specification.

To do that, use the `graphs` keyword and describe the graph using the [dataflow](project:dataflow-format.md) format.

Keep in mind that the node used to represent the graph has to be declared in the specification as well.

The node needs to have `subgraphId` that matched the `id` of the graph.

It is possible to attach one graph to multiple nodes.

```json
{
    "name": "Test subgraph node #2",
    "category": "Second Category",
    "color": "#6f091a",
    "subgraphId": "129c6246-d874-48cd-a33c-2927961d42e8"
},
{
    "name": "Test subgraph node #3",
    "category": "Second Category",
    "color": "#4e096f",
    "subgraphId": "129c6246-d874-48cd-a33c-2927961d42e8"
}
```

## Example

Below, you can see a sample specification containing a hypothetical definition of nodes for image processing purposes:

```json
{
    "nodes": [
        {
            "name": "LoadVideo",
            "layer": "filesystem",
            "category": "Filesystem",
            "properties": [
                {"name": "filename", "type": "text", "default": ""}
            ],
            "interfaces": [{"name": "frames", "type": "Image", "direction": "output"}]
        },
        {
            "name": "SaveVideo",
            "layer": "filesystem",
            "category": "Filesystem",
            "properties": [
                {"name": "filename", "type": "text", "default": ""}
            ],
            "interfaces": [
                {"name": "color", "type": "Image", "direction": "input"},
                {"name": "binary", "type": "BinaryImage", "direction": "input"}
            ]
        },
        {
            "name": "GaussianKernel",
            "layer": "kernel",
            "category": "Generators",
            "properties": [
                {"name": "size", "type": "integer", "default": 5},
                {"name": "sigma", "type": "number", "default": 1.0}
            ],
            "interfaces": [{"name": "kernel", "type": "Image", "direction": "output"}]
        },
        {
            "name": "StructuringElement",
            "layer": "kernel",
            "category": "Generators",
            "properties": [
                {"name": "size", "type": "integer", "default": 5},
                {
                    "name": "shape",
                    "type": "select",
                    "values": ["Rectangle", "Cross", "Ellipse"],
                    "default": "Cross"
                }
            ],
            "interfaces": [{"name": "kernel", "type": "BinaryImage", "direction": "output"}]
        },
        {
            "name": "Filter2D",
            "layer": "processing",
            "category": "Processing",
            "properties": [
                {"name": "iterations", "type": "integer", "default": 1},
                {
                    "name": "border type",
                    "type": "select",
                    "values": ["constant", "replicate", "wrap", "reflect"],
                    "default": "constant"
                }
            ],
            "interfaces": [
                {"name": "image", "type": "Image", "direction": "input"},
                {"name": "kernel", "type": "Image", "direction": "input"},
                {"name": "output", "type": "Image", "direction": "output"}
            ]
        },
        {
            "name": "Threshold",
            "layer": "processing",
            "category": "Processing",
            "properties": [
                {"name": "threshold_value", "type": "integer", "default": 1},
                {
                    "name": "threshold_type",
                    "type": "select",
                    "values": ["Binary", "Truncate", "Otsu"],
                    "default": "constant"
                }
            ],
            "interfaces": [
                {"name": "image", "type": "Image", "direction": "input"},
                {"name": "output", "type": "BinaryImage", "direction": "output"}
            ]
        },
        {
            "name": "Morphological operation",
            "layer": "processing",
            "category": "Processing",
            "properties": [
                {
                    "name": "Enable operations", "type": "bool", "default": true, "group": [
                        {"name": "iterations", "type": "integer", "default": 1},
                        {
                            "name": "border type",
                            "type": "select",
                            "values": ["constant", "replicate", "wrap", "reflect"],
                            "default": "constant"
                        },
                        {
                            "name": "operation type",
                            "type": "select",
                            "values": ["dilation", "erosion", "closing", "opening"],
                            "default": "dilation"
                        }
                    ]
                }
            ],
            "interfaces": [
                {"name": "image", "type": "BinaryImage", "direction": "input"},
                {"name": "kernel", "type": "BinaryImage", "direction": "input"},
                {"name": "output", "type": "BinaryImage", "direction": "output"}
            ]
        }
    ],
    "metadata": {
        "interfaces": {
            "Image": "#00FF00",
            "BinaryImage": "#FF0000"
        }
    },
    "version": "20230830.10"
}
```

Thanks to the flexibility of the specification format, you can use any combination of properties and interfaces to create a custom node.
It is also readable and divided into distinct parts, so you can implement a process of automated specification generation into an external application.
See the [External App Communication](external-app-communication) section to find out more.

A sample node created from the specification above:

![Sample node created from specification](img/example_specification.png)
