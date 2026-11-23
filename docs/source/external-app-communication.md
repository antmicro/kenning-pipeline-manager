# Communication with an external application

The communication with an external application is based on [JSON-RPC](https://www.jsonrpc.org/specification) messages.

{{project}} supports two ways of defining external application:

* [External Backend Application](#external-backend-application)
* [External Frontend Application](#external-frontend-application)

## Communication protocol

The application layer protocol specifies two blocks:

* `size` - four first bytes form an unsigned integer and tell the size of the content of the message in bytes.
* `content` - the rest of the message holding additional data in JSON-RPC format described in [API Specification](#api-specification).

The `size` and `content` are stored in big-endian.

### External Backend Application

This is a core concept of `server-app` {{project}} mode.

{{project}} implements a TCP server that is listening on a specified port and waiting for the client to connect.
{{project}} frontend sends JSON-RPC requests to this server through SocketIO, which redirects messages to connected client for specific actions described in this chapter.
External application can also request actions from {{project}} in similar manner.

#### Frontend / Backend / External application

By default, {{project}} will wait for an external application to connect and then request the specification.
If the connection is established successfully, {{project}} frontend will check if external application is still connected every 0.5 second.
Apart from that, both {{project}} frontend and external application can send requests which pass through {{project}} backend.

```{md-mermaid}
sequenceDiagram
    Note over Frontend,Backend: Pipeline Manager (SocketIO)
    Note over External App: Pipeline Manager Backend Communication
    Frontend->>Backend: status_get
    Backend->>Frontend: status
    Frontend->>+Backend: external_app_connect
    Note over Backend,External App: BSD socket
    External App->>Backend: connect_socket
    Backend->>-Frontend: MessageType.OK
    Frontend->>+Backend: specification_get
    Backend->>External App: specification_get
    External App->>Backend: specification
    Backend->>-Frontend: MessageType.OK + specification
    loop Every 0.5s
        Frontend->>Backend: status_get
        Backend->>Frontend: status
    end
    par External App API
        Frontend->>+Backend: request
        Backend->>+External App: redirected request
        External App->>-Backend: response
        Backend->>-Frontend: redirected response
    and Frontend API
        External App->>+Backend: request
        Backend->>+Frontend: redirected request
        Frontend->>-Backend: response
        Backend->>-External App: redirected response
    end
```

As {{project}} part of communication is done with SocketIO, it is based on events, which are precisely defined for both sides and can trigger different actions.

Frontend listens to:

* **api** -- received messages are JSON-RPC requests, they are validated with [specification](#frontend-api), executed and generated responds are resend,
* **api-response** -- received messages are JSON-RPC responses, they are also validated and returned as result of previous request.

Backend implements the following events:

* **backend-api** -- receives all JSON-RPC requests, runs methods and responds,
* **external-api** -- redirects messages to external application through BSD socket.

On the other hand, communication between backend and external application is done through BSD socket.
To manage this, both sides run socket listener as separate coroutine task, which waits for messages and responds or redirects them.

(external-frontend-backend-external-app)=
#### External Frontend / {{project}}

If the {{project}} is wrapped with another frontend (see [Frontend Features](project:frontend-features.md#making-api-requests) for details),
the communication can be established with [POST requests](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage).

```{md-mermaid}
sequenceDiagram
    Note over External Frontend,Frontend: postMessage
    par Frontend API
        External Frontend->>Frontend: request
        Frontend->>External Frontend: response
    and Backend/External API
        External Frontend->>+Frontend: request
        Note over Frontend,Backend & External App: Pipeline Manager (SocketIO)
        Frontend->>+Backend & External App: redirected request
        Backend & External App->>-Frontend: response
        Frontend->>-External Frontend: redirected response
    end
```

#### Request structure

Following communication structure diagram below, we have:

* blue lines describing [Backend API](backend-api) request from frontend,
* red lines describing [External App API](external-app-api) request from frontend,
* purple lines describing [Frontend API](frontend-api) request from external application.

```{md-mermaid}
C4Deployment
    Deployment_Node(cf, "External Frontend", "") {
        Container(external-post-message, "postMessage")
    }
    Deployment_Node(pm, "Pipeline Manager", "") {
        Deployment_Node(front, "Frontend", "") {
            Container(front-post-message, "postMessage")
            Deployment_Node(socketio, "SocketIO", "") {
                Container(front-socket, "SocketIO")
                Deployment_Node(front-event, "Events", "") {
                    Container(front-api, "api")
                    Container(front-response-api, "api-response")
                }
            }
        }
        Deployment_Node(back, "Backend", "") {
            Deployment_Node(flask, "Python-SocketIO events", "") {
                Container(flask-backend-api, "backend-api")
                Container(flask-external-api, "external-api")
            }
            Deployment_Node(flask-task, "Coroutine task", "") {
                Container(back-socket, "BSD socket listener")
            }
        }
    }
    Deployment_Node(pmbc, "Pipeline Manager Backend Communication", "") {
        Deployment_Node(pmbc-socket, "Socket", "") {
            Container(pmbc-socket, "BSD socket")
            Deployment_Node(pmbc-task, "Coroutine task", "") {
                Container(pmbc-listener, "BSD socket listener")
            }
        }
    }
    %% frontend to frontend
    BiRel(external-post-message, front-post-message, "JSON-RPC requests and frontend responses")
    Rel(front-post-message, front-socket, "Redirected requests")
    Rel(front-response-api, external-post-message, "Redirected responses")
    UpdateRelStyle(external-post-message, front-post-message, $offsetX="-55", $offsetY="-30")
    UpdateRelStyle(front-post-message, front-socket, front-post-message, $offsetX="-55", $offsetY="-30")
    %% frontend to backend request
    Rel(front-socket, flask-backend-api, "JSON-RPC request")
    Rel(flask-backend-api, front-response-api, "JSON-RPC response")
    UpdateRelStyle(front-socket, flask-backend-api, $lineColor="var(--md-code-hl-keyword-color)", $textColor="var(--md-code-hl-keyword-color)", $offsetY="-15")
    UpdateRelStyle(flask-backend-api, front-response-api, $lineColor="var(--md-code-hl-keyword-color)", $textColor="var(--md-code-hl-keyword-color)", $offsetX="-50", $offsetY="55")
    %% frontend to external app request
    Rel(front-socket, flask-external-api, "JSON-RPC request")
    Rel(flask-external-api, pmbc-listener, "Redirected requests and responses")
    Rel(pmbc-listener, back-socket, "JSON-RPC response")
    Rel(back-socket, front-response-api, "Redirected response")
    UpdateRelStyle(front-socket, flask-external-api, $lineColor="var(--md-code-hl-number-color)", $textColor="var(--md-code-hl-number-color)")
    UpdateRelStyle(flask-external-api, pmbc-listener, $lineColor="var(--md-code-hl-name-color)", $textColor="var(--md-code-hl-name-color)", $offsetX="-10", $offsetY="-10")
    UpdateRelStyle(pmbc-listener, back-socket, $lineColor="var(--md-code-hl-number-color)", $textColor="var(--md-code-hl-number-color)", $offsetX="25", $offsetY="-25")
    UpdateRelStyle(back-socket, front-response-api, $lineColor="var(--md-code-hl-number-color)", $textColor="var(--md-code-hl-number-color)", $offsetX="-10", $offsetY="20")
    %% external app to frontend request
    Rel(pmbc-socket, back-socket, "JSON-RPC request")
    Rel(back-socket, front-api, "Redirected request")
    Rel(front-api, flask-external-api, "JSON-RPC response")
    Rel(pmbc-listener, pmbc-socket, "Received response")
    UpdateRelStyle(pmbc-socket, back-socket, $textColor="var(--md-code-hl-function-color)", $lineColor="var(--md-code-hl-function-color)", $offsetX="-10", $offsetY="15")
    UpdateRelStyle(back-socket, front-api, $textColor="var(--md-code-hl-function-color)", $lineColor="var(--md-code-hl-function-color)", $offsetX="45")
    UpdateRelStyle(front-api, flask-external-api, $textColor="var(--md-code-hl-function-color)", $lineColor="var(--md-code-hl-function-color)", $offsetX="-65", $offsetY="-30")
    UpdateRelStyle(pmbc-listener, pmbc-socket, $textColor="var(--md-code-hl-function-color)", $lineColor="var(--md-code-hl-function-color)", $offsetX="5", $offsetY="-30")

    UpdateLayoutConfig($c4ShapeInRow="1", $c4BoundaryInRow="3")
```

### External Frontend Application

If the {{project}} is used as an `iframe`, a website that wraps it can implement an [External Application](external-app-api).

Similartly to [External Frontend Communication](external-frontend-backend-external-app), data transfer relies on [POST requests](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage):
both requests and responses use [MessageEvent](https://developer.mozilla.org/en-US/docs/Web/API/Window/message_event) (see [Frontend Features](project:frontend-features.md#serving-external-application) for details).

This application type can be enabled dynamically via dedicated `register_external_frontend` [Frontend API](frontend-api) request. This is possible for both `static-html` and `server-app` modes.
Currently, in the latter case, external backend application will be overridden with the frontend one.

#### Request structure

```{md-mermaid}
sequenceDiagram
    Note over External Frontend,Pipeline Manager Frontend: postMessage
    par Frontend API
        External Frontend->>Pipeline Manager Frontend: request
        Pipeline Manager Frontend->>External Frontend: response
    and External API
        Pipeline Manager Frontend->>External Frontend: request
        External Frontend->>Pipeline Manager Frontend: response
    end
```

(message-type)=
## Response messages types - sent by the external application

(message-type-ok)=
### OK

Message of `type` `OK` (0) is used to indicate a success and optionally includes an answer to a previous request.
Its `content` may vary depending on the request type.

(message-type-error)=
### ERROR

Message of `type` `ERROR` (1) is used to indicate a failure and optionally includes an answer to a previous request.
Its `content` may vary depending on the answered request.

(message-type-progress)=
### PROGRESS

Message of optional `type` `PROGRESS` (2) is used to inform {{project}} about the status of a running dataflow.
The `PROGRESS` message type can only be used once a message of type `RUN` is received and can be sent multiple times before sending a final response message of type either `ERROR` or `OK` that indicates the end of the run.
The progress information is conveyed in `content` using a number ranging `0 - 100` encoded in UTF-8 that signals the percentage of completion of the run.
See [RUN](#external-dataflow-run) for more information.

### WARNING

Message of `type` `WARNING` (3) is used to indicate a success but also alerts of a condition that might cause a problem in the future.
It optionally includes an answer to a previous request.
Its `content` may vary depending on the answered request.


(api-specification)=
## API Specification

{{api_specification}}

(api-custom-procedure)=
### Custom procedures

#### Navbar

External application can define new remote procedures, which will be called by custom [Navbar button](#metadata-navbar-item).
To use it, procedure's name has to start with `custom_` prefix, e.g. `custom_simulate_design`.

Such remote procedures can be called from the frontend using custom Navbar buttons defined in the [metadata's `navbarItems` field](metadata-navbar-item), e.g.:

```json
{
    "name": "Simulate design",
    "stopName": "Stop simulation",
    "iconName": "Run",
    "procedureName": "custom_simulate_design"
}
```

Custom procedure has the same parameters and return type as [dataflow_run](#external-dataflow-run) method.

(api-context-menu-custom-procedure)=
#### Context menus

An external application can also define custom remote procedures to be called in the context menu of node.
There are three scopes for such an action: all nodes, subgraph nodes and a given node type.
They are specified by including a [Context menu item](#metadata-context-menu-item) in, respectively,
`customMenuActions` or `subgraphCustomMenuActions` fields of [metadata](#metadata) or in the `contextMenuActions`
field of a given [node](#specification-node).

Context menu procedures have only one parameter: `node_id`, which is the id of the clicked node.
The expected return type is [dataflow_export](#external-dataflow-export) for procedures with
the `custom_download` prefix in their name, and [dataflow_run](#external-dataflow-run) for all other procedures.

## Custom dialog box

### Custom dialog box definition
An external application can also define custom dialog boxes for various use cases.
When connection with {{project}} server is established it sends [dialog_boxes_get](#dialog_boxes_get) request to get user credentials with all custom dialog boxes used by the application.
Example dictionary defining simple form:
```json
 {
    "optimizationTask": {
        "title": "Optimization task",
        "confirmText": "Ok",
        "template": {
            "taskFile": {
                "name": "File to read",
                "type": "button",
                "requestName": "open",
            },
            "taskSaveFile": {
                "name": "File to save",
                "type": "button",
                "requestName": "save",
            },
            "taskName": {
                "name": "task",
                "type": "text",
                "default": "Foo"
            },
            "numberOfIterations": {
                "name": "iterations",
                "type": "int",
                "default": 10
            },
            "earlyStopping": {
                "name": "early stopping",
                "type": "bool",
                "default": false
            },
            "algorithmsSelect": {
                "name": "algorithms",
                "type": "select",
                "items": {
                    "CG": "cg",
                    "BFGS": "bfgs",
                    "Newton-CG": "newton"
                },
                "default": "newton"
            },
            "portDynamic": {
                "name": "dynamo",
                "type": "dynamic",
                "template": {
                    "intPort": {"name": "port", "type": "int"}
                }
            },
            "attrNested": {
                "name": "Additional attributes",
                "type": "nested",
                "template": {
                    "attrName": {"name": "name", "type": "text"},
                    "attrId": {"name": "id", "type": "int"}
                }
            }
        }
    }
}
```
Every entry in the dictionary defines an object with the name later used to open a dialog box, in this case it is the dialog box with name `optimizationTask`.
Each dialog definition consists of:
- `title` - a name of the dialog box's window
- `confirmText` - a title of the dialog box's confirm button
- `template` - a definition for every input in the dialog box.

The user dialog box `template` allows for defining input's name and its type.
Object name represents internal name of the input in which it will be returned, see [Read data from custom dialog box](#read-data-from-custom-dialog-box).
Nested `name` property represents a name of the input it will be shown in a dialog box's form and `type` represents type of the input, supported types:
* `text` - a standard text input
* `number` - a numerical input
* `int` - an integer input
* `bool` - a checkbox with two states true or false
* `select` - a dropdown selection input
* `nested` - a nested form
* `dynamic` - a dynamic form
* `button` - a button input

`default` properties in the template allows for setting an initial value in user data form.

The resulting specification gives us the dialog box that looks like that:

![Example custom dialog box](img/example_custom_user_dialog.png)

In case of an error with the provided template, an error message will be sent through `requestTerminalRead` on `dialogErrors` terminal, it can be handy for debugging purposes.

## Custom dialog input types description

* `text` - Represents a standard input that accepts text data.
* `number` - Represents a numerical input that supports float numbers and allows for settings maximum and minimum value through optional `max` and `min` parameters.
* `int` - Represents a numerical input that supports integer based data and allows for settings maximum and minimum value through optional `max` and `min` parameters.
* `bool` - Represents an input that accepts only two states `true` and `false` and is displayed as a checkbox in the dialog box.
* `select` - Represents an input as a dropdown selection list with options defined in `items` option.
    Defined as a simple dictionary in which the key represents a name of the entry, visible by user, and item's value is an internal value used by the application.
* `nested` - Represents a nested form input, which allows defining form inside other form, using `template` property which accepts the same generic template format like normal custom dialog's form.
    `default` parameter allows setting default values for each form in the nested form.
* `dynamic` - Represents a dynamic form, which allows defining virtually infinite number of forms defined in `template` property, which accepts standard generic template format for custom dialog's form.
    The number of forms is defined with additional integer input in the form.
    For dynamic form, `default` parameter have two functions:
    * when an integer value higher than 0 is set as default value, it is used to define initial amount of dynamic inputs.
    * when the default value is an array, it creates dynamic inputs based on values defined in the array.
    It allows for setting default value for each element in form.
* `button` - Represents a button input, which when pressed sends to `dialog_button_click` endpoint with message defined in `requestName`.
    It sends back text output received from `dialog_button_click` response.
    It allows for creating arbitrary actions from backend side, like custom file dialog box which is presented in `tester_client.py` test script.

Example usage of a default value in the dynamic input, based on a dialog box template presented below:

``` json
{
    "optimizationTask": {
        "title": "Power simulation",
        "confirmText": "OK",
        "template": {
            "parameters": {
                "name": "Parameters",
                "type": "dynamic",
                "default": [
                    {
                        "paramName": "Voltage",
                        "paramVal": "1800mV"
                    },
                    {
                        "paramName": "Current",
                        "paramVal": "500mA"
                    }
                ],
                "template": {
                        "paramName": {
                            "name": "Name",
                            "type": "text"
                        },
                        "paramVal": {
                            "name": "Value",
                            "type": "text"
                        }
                }
            }
        }
    }
}
```

This template will create the dialog box with two dynamic inputs with default values:

![Example custom dialog box with default values](img/dynamic_form_with_default_values.png)

It is also possible to add, overwrite or remove the dialog box during application execution, using `dialog_template_add` requests. Example input data used with request:
``` json
{
    "name": "optimizationTask",
    "box": {
        "title": "Task form",
        "confirmText": "Send",
        "template": {
            "taskName": {
                "name": "task",
                "type": "text",
                "default": "Foo"
            }
        }
    }
}
```

- `name` - a name of dialog box we wish to add or modify
- `box` - a template used to define custom dialog box

In this case it will create a dialog box with a single text input.
If `optimizationTask` is already registered, its template will be overridden with a new one.
When `optimizationTask` is registered but the provided template or a `box` parameter is empty, `optimizationTask` will be removed.
As a response `dialog_template_add` returns arrays with showing added, removed or overridden dialog boxes:
``` json
{
    "added": [ "optimizationTask" ],
    "removed": [],
    "overridden": []
}
```

### Open custom dialog box

To open this dialog box, external application sends [dialog_open](#dialog_open) request with a payload:
``` json
{
    "name": "optimizationTask"
}
```
In which `name` parameter is a name of the dialog box to open.

### Read data from custom dialog box

When confirm button, `OK` button in this case, is pressed, {{project}} sends [dialog_on_submit](#dialog_on_submit) request with data read from the dialog box in a form of simple json-like format:
``` json
{
    "taskName": "Foo"
}
```
In which `taskName` corresponds to `input_name` defined in `template` section of the dialog box.

Example usage of the custom dialog box is defined in a script [tester_client](https://github.com/antmicro/kenning-pipeline-manager/blob/main/pipeline_manager/frontend_tester/tester_client.py).

You can also test the custom dialog box using [Custom dialog box](resource:tester_api/index.html) demo which uses {{project}} embedded into HTML page.

## Implementing a Python-based client for {{project}}

The communication described above is necessary to integrate an application with {{project}}.
The client needs to be able to read requests coming from {{project}} and send proper responses.

For applications written in Python, you can use the [pipeline-manager-backend-communication](https://github.com/antmicro/kenning-pipeline-manager-backend-communication) library.
It implements an easy-to-use interface that is able to communicate with {{project}} along with helper structures and enumerations.

The main structures provided by the `pipeline-manager-backend-communication` library are:

* `CommunicationBackend` - class that implements the functionality for receiving and sending messages.
* `MessageType` - enum used to easily distinguish message types.
* `Status` - enum that describes the current state of the client.

The following code is an example of how to receive requests and send responses to {{project}}:
As {{project}} communication is based on JSON-RPC, application should implement method that can be requested.
They are described in [Backend API](backend-api).

```python
# Class containing all implemented methods
class RPCMethods:
    def specification_get(self) -> Dict:
        # ...
        return {'type': MessageType.OK.value, 'content': specification}

    # ...
```

Defined methods have to have appropriate (matching with specification) name, input and output.

```python
    # Function name matches with the dataflow_import endpoint from External App API
    def dataflow_import(self, external_application_dataflow: str, mime: str, base64: bool) -> Dict:
        # Function will receive one parameter, it's name has to be the same
        # as the one from API specification `params`.
        # Optional, but you can convert the received file to string format
        # with `convert_message_to_string`
        # from pipeline_manager_backend_communication.utils import (
        #     convert_message_to_string
        # )
        data_as_string = convert_message_to_string(
            external_application_dataflow,
            base64,
            mime
        )
        # ...
        # pipeline_manager_dataflow here is the converted input file to the
        # Pipeline Manager's graph representation
        return {
            'type': MessageType.OK.value,
            'content': pipeline_manager_dataflow
        }

    def dataflow_validate(self, dataflow: Dict) -> Dict:
        # ...
        # Returned object has to match API specification `returns`
        return {'type': MessageType.OK.value}

    def dataflow_run(self, **kwargs: Dict) -> Dict:
        # All params can also be retrieved as one dictionary
        print(kwargs['dataflow'])
        # ...
        return {'type': MessageType.OK.value}

    # Custom procedure example
    def custom_build(self, dataflow: Dict) -> Dict:
        # ...
        return {'type': MessageType.OK.value}
```

Moreover, every uncaught exception will be classified as error.

```python
    def dataflow_export(self, dataflow: Dict) -> Dict:
        # ...
        raise Exception('Something went very, very bad...')
```

RPC methods can also be asynchronous. It is automatically detected by server and awaited.

```python
    async def dataflow_stop(self) -> Dict:
        # ...
        return {'type': MessageType.OK.value}
```

Therefore, the following JSON-RPC error message will be returned to frontend application.

```json
{
    "id": 1,
    "jsonrpc": "2.0",
    "error": {
        "code": -3,
        "message": "Something went very, very bad...",
        "data": {}
    }
}
```

TCP client, that connects to {{project}} using `host` and `port` parameters provided has to be created.
It has to be initialized with object containing JSON-RPC methods.

```python
host = '127.0.0.1'
port = 5000

# Creating a client instance with host and port specified
client = CommunicationBackend(host, port)
# Registering implemented methods and
# connecting to Pipeline Manager
await client.initialize_client(RPCMethods())
```

Once the connection is established, the application can start listening for the incoming requests.

```python
await client.start_json_rpc_client()
```

These methods can be wrapped into the `async` function and run with `asyncio.run` function.

### Sending JSON-RPC requests to {{project}}

Sending requests is defined as coroutine which has to be awaited.

```python
response = await client.request('graph_get')
```

This method sends [graph-get](#frontend-graph-get) request to frontend application and receive following response:

```json
{
    "id": 1,
    "jsonrpc": "2.0",
    "result": {
        "dataflow": {
            // ...
        }
    }
}
```

