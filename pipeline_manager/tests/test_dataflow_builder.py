# Copyright (c) 2022-2026 Antmicro <www.antmicro.com>
#
# SPDX-License-Identifier: Apache-2.0

"""Module with tests for dataflow building process."""

import json
import subprocess
import tempfile
from itertools import zip_longest
from pathlib import Path
from typing import Any, Dict, List, Tuple
from unittest.mock import Mock

import pytest

from pipeline_manager.dataflow_builder.data_structures import (
    ConnectionExistsError,
    ExtraNodeAttributeError,
    GraphRenamingError,
    GroupTooSmallError,
    InterfaceCountError,
    MultipleInterfacesSelectedError,
    OutOfSpecificationNodeError,
)
from pipeline_manager.dataflow_builder.dataflow_builder import GraphBuilder
from pipeline_manager.dataflow_builder.dataflow_graph import (
    AttributeType,
    DataflowGraph,
)
from pipeline_manager.dataflow_builder.entities import (
    Direction,
    NodeAttributeType,
    Property,
    Vector2,
)
from pipeline_manager.specification_builder import SpecificationBuilder

DEFAULT_SPECIFICATION_VERSION = "20250623.14"


@pytest.fixture
def builder() -> GraphBuilder:
    """Provide a graph builder from a sample specification."""
    return GraphBuilder(
        specification="examples/sample-specification.json",
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )


@pytest.fixture
def builder_with_shape() -> GraphBuilder:
    """Provide a graph builder from sample-with-shape-specification.json."""
    return GraphBuilder(
        specification="examples/sample-with-shape-specification.json",
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )


def test_creating_empty_graph(builder):
    """Test if an empty graph has a proper format after conversion to JSON."""
    graph = builder.create_graph()
    assert isinstance(graph, DataflowGraph)
    assert graph.to_json(as_str=False) == {
        "id": f"{graph._id}",
        "nodes": [],
        "connections": [],
    }


def test_graph_keeps_locks(builder):
    """Test if a loaded graph keeps its readonly and predefinedGraph flags."""
    dataflow = {
        "id": "readonly-graph",
        "readonly": True,
        "predefinedGraph": True,
        "nodes": [],
        "connections": [],
    }
    graph = DataflowGraph(builder._spec_builder, builder, dict(dataflow))
    assert graph.to_json(as_str=False) == dataflow


def test_adding_node_present_in_specification(builder):
    """Test if an node is added correctly to a dataflow graph."""
    graph = builder.create_graph()
    node = graph.create_node(
        name="LoadVideo",
        position=Vector2(0, 0),
        width=200,
        two_column=False,
    )

    prop = Property(name="filename", value="input.mp4")
    node.properties = [prop]

    assert graph.to_json(as_str=False) == {
        "id": f"{graph._id}",
        "nodes": [
            {
                "name": "LoadVideo",
                "id": node.id,
                "position": {
                    "x": 0,
                    "y": 0,
                },
                "width": 200,
                "twoColumn": False,
                "interfaces": [
                    {
                        "name": "frames",
                        "id": node.interfaces[0].id,
                        "direction": "output",
                    }
                ],
                "properties": [
                    {
                        "name": "filename",
                        "id": prop.id,
                        "value": "input.mp4",
                    }
                ],
                "enabledInterfaceGroups": [],
            },
        ],
        "connections": [],
    }


def test_adding_node_absent_in_specification(builder):
    """
    Tests if a provided node fails to add because it is not present
    in specification.
    """
    graph = builder.create_graph()

    with pytest.raises(OutOfSpecificationNodeError):
        graph.create_node(name="Name Not in Specification")


@pytest.mark.parametrize("n", [3, 5, 20, 50])
def test_adding_multiple_nodes(n: int, builder):
    """Test if an expected number of nodes is created."""
    graph = builder.create_graph()

    for _ in range(n):
        graph.create_node(name="LoadVideo")

    created_nodes = len(graph._nodes)
    assert created_nodes == n, (
        f"Expected to created {n} nodes but actually {created_nodes} nodes "
        "have been created in the internal representation."
    )
    nodes_created_in_json = len(graph.to_json(as_str=False)["nodes"])
    assert nodes_created_in_json == n, (
        f"Expected to created {n} nodes but actually {nodes_created_in_json} "
        "nodes have been created in the JSON output."
    )


@pytest.fixture
def single_connection_graph(
    builder
) -> Tuple[GraphBuilder, DataflowGraph, Dict]:
    """
    Fixture providing a valid graph with two node a single connection
    between them.
    """
    graph = builder.create_graph()

    source = graph.create_node(
        name="LoadVideo",
        position=Vector2(0, 0),
    )

    drain = graph.create_node(
        name="SaveVideo",
        position=Vector2(2100, 200),
    )

    connection = graph.create_connection(
        from_interface=source.interfaces[0],
        to_interface=drain.interfaces[0],
    )

    expected = {
        "id": f"{graph._id}",
        "nodes": [
            {
                "name": "LoadVideo",
                "id": source.id,
                "position": {
                    "x": 0,
                    "y": 0,
                },
                "width": 200,
                "twoColumn": True,
                "interfaces": [
                    {
                        "name": "frames",
                        "id": source.interfaces[0].id,
                        "direction": "output",
                    }
                ],
                "properties": [],
                "enabledInterfaceGroups": [],
            },
            {
                "id": drain.id,
                "position": {"x": 2100, "y": 200},
                "width": 200,
                "twoColumn": True,
                "interfaces": [
                    {
                        "name": "frames",
                        "id": drain.interfaces[0].id,
                        "direction": "input",
                    }
                ],
                "properties": [],
                "enabledInterfaceGroups": [],
                "name": "SaveVideo",
            },
        ],
        "connections": [
            {
                "from": source.interfaces[0].id,
                "id": connection.id,
                "to": drain.interfaces[0].id,
            },
        ],
    }

    return builder, graph, expected


def test_node_width_height_instantiation(builder_with_shape):
    """Test if an node is added correctly to a dataflow graph."""
    graph = builder_with_shape.create_graph()
    node = graph.create_node(
        name="SmallBox",
        position=Vector2(0, 0),
        two_column=False,
    )

    assert graph.to_json(as_str=False) == {
        "id": f"{graph._id}",
        "nodes": [
            {
                "name": "SmallBox",
                "id": node.id,
                "position": {
                    "x": 0,
                    "y": 0,
                },
                "width": 30,
                "height": 30,
                "twoColumn": False,
                "interfaces": [],
                "properties": [],
                "enabledInterfaceGroups": [],
            },
        ],
        "connections": [],
    }


@pytest.fixture
def subgraph_specification():
    """
    Fixture to provide a subgraph specification from a file in `examples`.
    directory.
    """
    return Path("./examples/sample-subgraph-specification.json")


@pytest.fixture
def subgraph_dataflow():
    """
    Fixture to provide a subgraph dataflow from a file in `examples` directory.
    """
    return Path("./examples/sample-subgraph-dataflow.json")


@pytest.fixture
def dummy_specification():
    """
    Fixture to provide an "empty" specification.
    """
    return {"version": "20250623.14", "nodes": [{"name": "Dummy"}]}


@pytest.fixture
def subgraph_dataflow_alt():
    """
    Fixture to provide a subgraph dataflow from a file in `examples` directory.
    """
    return {
        "graphs": [
            {
                "id": "6e5b3c61-63e8-4a3b-835a-6b178a2dec80",
                "name": "New Graph",
                "nodes": [],
                "connections": [],
            },
        ],
        "entryGraph": "6e5b3c61-63e8-4a3b-835a-6b178a2dec80",
        "version": "20250623.14",
        "metadata": {},
    }


def test_adding_connection(single_connection_graph):
    """Test if adding a connection between two existing nodes succeeds."""
    _, graph, expected = single_connection_graph
    assert graph.to_json(as_str=False) == expected


def test_if_adding_duplicate_connection_fails(single_connection_graph):
    """
    Test if adding a duplicate of an existing connection between two existing
    nodes fails.
    """
    _, graph, expected = single_connection_graph
    assert graph.to_json(as_str=False) == expected

    [from_node] = graph.get(AttributeType.NODE, name="LoadVideo")
    [to_node] = graph.get(AttributeType.NODE, name="SaveVideo")

    with pytest.raises(ConnectionExistsError):
        graph.create_connection(
            from_interface=from_node.interfaces[0],
            to_interface=to_node.interfaces[0],
        )


def test_passing_validation_with_simple_graph(single_connection_graph):
    """Test whether GraphBuilder with a simple graph passes validation."""
    builder, _, _ = single_connection_graph
    # If validation fails, an error will be raised.
    builder.validate()


def test_getting_nodes(single_connection_graph):
    """Test if nodes may be retrieved from a graph with `get` method."""
    _, graph, _ = single_connection_graph
    node_name = "LoadVideo"

    found = graph.get(AttributeType.NODE, name=node_name)

    assert (
        len(found) == 1
    ), f"Exactly one element should be found but found {len(found)}."
    assert found[0].name == node_name, (
        f"Retrieved a wrong node. Expected name `{node_name}` "
        f"but found `{found[0].name}`."
    )


def test_getting_node_by_id(single_connection_graph):
    """Test if a node may be retrieved by its id."""
    _, graph, _ = single_connection_graph
    nodes = [value for _, value in graph._nodes.items()]
    node = nodes[0]

    found = graph.get_by_id(AttributeType.NODE, node.id)

    assert found is not None, "A node was not found while it should be found."
    # Dataclasses equality is determined on attributes equality basis.
    assert found == node, "Retrieved a different node than expected."


@pytest.mark.parametrize(
    "search_criteria,results_count",
    (
        ({}, 2),
        ({"direction": Direction.INPUT}, 1),
        ({"direction": Direction.OUTPUT}, 1),
        ({"direction": Direction.INOUT}, 0),
    ),
)
def test_getting_interfaces_from_graph(
    search_criteria: Dict, results_count: int, single_connection_graph
):
    """Test if interfaces may be retrieved."""
    _, graph, _ = single_connection_graph

    all_interfaces = graph.get(type=AttributeType.INTERFACE, **search_criteria)

    assert (
        len(all_interfaces) == results_count
    ), f"Failed to retrieve {results_count} interfaces."


def test_getting_connections_from_graph(single_connection_graph):
    """Test if connections may be retrieved from a graph with `get` method."""
    _, graph, _ = single_connection_graph
    [node] = graph.get(AttributeType.NODE, name="LoadVideo")
    [found_interface] = node.get(NodeAttributeType.INTERFACE)

    [retrieved_connection] = graph.get(
        AttributeType.CONNECTION, from_interface=found_interface
    )

    [original_connection_id] = graph._connections
    original_connection = graph._connections[original_connection_id]
    assert (
        retrieved_connection == original_connection
    ), "Retrieved a different connection than expected."


def test_getting_connection_from_graph_by_id(single_connection_graph):
    """Test if a connection may be retrieved by its id."""
    _, graph, _ = single_connection_graph
    [original_connection] = list(graph._connections.values())

    retrieved_connection = graph.get_by_id(
        AttributeType.CONNECTION, id=original_connection.id
    )

    assert (
        retrieved_connection == original_connection
    ), "Retrieved a different connection than expected with id."


def test_adding_node_group(single_connection_graph):
    """Test if adding a node group succeeds."""
    _, graph, expected = single_connection_graph
    all_nodes = graph.get(AttributeType.NODE)
    all_node_ids = [n.id for n in all_nodes]
    graph.create_group(name="This is a new group", nodes=all_nodes)
    graph.create_group(name="This is another group", nodes=all_node_ids)

    assert (
        len(graph.get(AttributeType.GROUP)) == 2
    ), "Retrieved less groups than the number created."

    assert all(
        [len(g.nodes) == 2 for g in graph.get(AttributeType.GROUP)]
    ), "Retrieved nodes in groups than specified."


def test_adding_single_node_group(single_connection_graph):
    """Test if adding a single node group fails."""
    _, graph, expected = single_connection_graph
    node = graph.get(AttributeType.NODE)[0]
    with pytest.raises(GroupTooSmallError):
        graph.create_group(name="This is a new group", nodes=[node])


def test_node_group_visible_from_dataflow(single_connection_graph, builder):
    """Test if loading graph from dataflow loads groups also."""
    _, graph, expected = single_connection_graph
    id = "01ff7d26-3a40-41b0-97ca-fd33423a7beb"
    name = "Example Group"
    expected["groups"] = [
        {
            "name": name,
            "nodes": [
                expected["nodes"][0]["id"],
                expected["nodes"][1]["id"],
            ],
            "id": id,
        }
    ]
    graph = DataflowGraph(builder._spec_builder, builder, expected)
    assert len(graph.get(AttributeType.GROUP)) == 1
    assert graph.get_by_id(AttributeType.GROUP, id).name == name


def test_node_group_created_visible_in_dataflow(
    single_connection_graph, builder
):
    """Test if group created in python will be included in dataflow."""
    _, graph, expected = single_connection_graph
    nodes = graph.get(AttributeType.NODE)
    name = "This is a new group"
    graph.create_group(name=name, nodes=nodes)
    dic = graph.to_json(as_str=False)

    assert len(dic["groups"]) == 1
    assert dic["groups"][0]["name"] == name


# LoadVideo starts at (0, 0).
# SaveVideo starts at (2100, 200).
@pytest.mark.parametrize(
    "node_name,shift,expected_position",
    (
        ("LoadVideo", Vector2(200, 200), Vector2(200, 200)),
        ("SaveVideo", Vector2(200, 200), Vector2(2300, 400)),
        ("LoadVideo", Vector2(-1000, 0), Vector2(-1000, 0)),
        ("LoadVideo", Vector2(0, -(2**16) - 1), Vector2(0, -(2**16))),
        ("SaveVideo", Vector2(-9999999, 0), Vector2(-(2**16), 200)),
        ("SaveVideo", Vector2(0, -199), Vector2(2100, 1)),
    ),
)
def test_relative_node_motion(
    node_name: str,
    shift: Vector2,
    expected_position: Vector2,
    single_connection_graph,
):
    """Test if a node is moved relative to its previous position."""
    _, graph, _ = single_connection_graph
    [node] = graph.get(AttributeType.NODE, name=node_name)

    node.move(shift, relative=True)

    assert (
        node.position == expected_position
    ), "Failed to properly re-position a node."


@pytest.mark.parametrize(
    "node_name,new_position,expected_position",
    (
        ("LoadVideo", Vector2(200, 200), Vector2(200, 200)),
        ("SaveVideo", Vector2(200, 200), Vector2(200, 200)),
        ("SaveVideo", Vector2(1, 2), Vector2(1, 2)),
        (
            "LoadVideo",
            Vector2(-(2**17), 0),
            Vector2(Vector2._minimal_value, 0),
        ),
        (
            "SaveVideo",
            Vector2(-(2**17), 0),
            Vector2(Vector2._minimal_value, 0),
        ),
        ("SaveVideo", Vector2(2**20, 0), Vector2(Vector2._maximal_value, 0)),
        ("LoadVideo", Vector2(2**20, 5), Vector2(Vector2._maximal_value, 5)),
    ),
)
def test_absolute_node_motion(
    node_name: str,
    new_position: Vector2,
    expected_position: Vector2,
    single_connection_graph,
):
    """Test if a node is moved independently of its previous position."""
    _, graph, _ = single_connection_graph
    [node] = graph.get(AttributeType.NODE, name=node_name)

    node.move(new_position, relative=False)

    assert (
        node.position == expected_position
    ), "Failed to properly re-position a node."


@pytest.fixture
def sample_specification_path():
    """Fixture providing path to a file with a sample specification."""
    return Path("examples/sample-specification.json")


@pytest.fixture
def sample_dataflow_path():
    """Fixture providing path to a file with a sample dataflow graph."""
    return Path("examples/sample-dataflow.json")


@pytest.fixture
def graph_builder_for_subgraphs(
    subgraph_specification, subgraph_dataflow
) -> GraphBuilder:
    """
    Fixture providing an instance of GraphBuilder with subgraph specification
    and dataflow loaded.
    """
    builder = GraphBuilder(
        subgraph_specification,
        DEFAULT_SPECIFICATION_VERSION,
    )
    builder.load_graphs(subgraph_dataflow)
    return builder


@pytest.fixture
def graph_builder_for_subgraphs_dataflow(
    dummy_specification, subgraph_dataflow_alt
) -> GraphBuilder:
    """
    Fixture providing an instance of GraphBuilder with subgraph specification
    purely in dataflow.
    """
    builder = GraphBuilder(
        dummy_specification,
        DEFAULT_SPECIFICATION_VERSION,
    )
    builder.load_graphs(subgraph_dataflow_alt)
    return builder


def test_using_sample_graphs(sample_specification_path, sample_dataflow_path):
    """
    Test if using a sample specification and a sample dataflow
    passes validation.
    """
    builder = GraphBuilder(
        specification=sample_specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )
    builder.load_graphs(dataflow_source=sample_dataflow_path)

    builder.validate()


def test_modifying_sample_graph(
    sample_specification_path, sample_dataflow_path
):
    """
    Test if adding a node and connecting it
    to a sample graph yields no errors.
    """
    builder = GraphBuilder(
        specification=sample_specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )
    builder.load_graphs(dataflow_source=sample_dataflow_path)
    graph = builder.graphs[0]
    builder.validate()

    second_storage = graph.create_node(name="SaveVideo")
    second_storage.move(Vector2(1500, 1000))

    [morphological_operation] = graph.get(
        AttributeType.NODE, name="Morphological operation"
    )
    [source] = morphological_operation.get(
        NodeAttributeType.INTERFACE, direction=Direction.OUTPUT
    )
    [drain] = second_storage.get(
        NodeAttributeType.INTERFACE, direction=Direction.INPUT
    )

    graph.create_connection(from_interface=source, to_interface=drain)

    builder.validate()


def test_raising_error_when_using_non_existent_keyword_argument(
    sample_specification_path, sample_dataflow_path
):
    """
    Test if an KeyError is raised when a non-existent
    keyword argument is used.
    """
    builder = GraphBuilder(
        specification=sample_specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )
    builder.load_graphs(dataflow_source=sample_dataflow_path)
    graph = builder.graphs[0]
    with pytest.raises(ExtraNodeAttributeError):
        graph.create_node(name="LoadVideo", non_existent_keyword_arg=123)


def test_disabling_layers(sample_specification_path, sample_dataflow_path):
    """
    Test if an KeyError is raised when a non-existent
    keyword argument is used.
    """
    builder = GraphBuilder(
        specification=sample_specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )
    builder.load_graphs(dataflow_source=sample_dataflow_path)
    LAYER1 = "IOs"
    LAYER2 = "Binary imaging"
    builder.disable_layers([LAYER1, LAYER2])
    builder.graphs[0].enable_layers(LAYER2)
    with tempfile.TemporaryDirectory() as temporary_directory:
        dataflow_path = Path(temporary_directory) / "dataflow.json"
        builder.save(json_file=dataflow_path, skip_validation=True)
        with open(dataflow_path) as f:
            dataflow = json.load(f)
        assert LAYER1 in dataflow["graphs"][0]["disabledLayers"]
    builder.validate()


@pytest.fixture
def dynamic_interfaces_specification():
    """
    Fixture providing the path to a specification utilizing dynamic
    interface feature.
    """
    return Path("examples/sample-dynamic-interfaces-specification.json")


@pytest.fixture
def dynamic_interfaces_dataflow():
    """
    Fixture providing the path to a dataflow utilizing dynamic interface
    feature.
    """
    return Path("examples/sample-dynamic-interfaces-dataflow.json")


@pytest.fixture
def graph_created_with_builders():
    spec = SpecificationBuilder(DEFAULT_SPECIFICATION_VERSION)
    node_name = "test1"
    with tempfile.TemporaryDirectory() as temporary_directory:
        working_directory = Path(temporary_directory)
        specification_path = working_directory / Path("spec.json")
        dataflow_path = working_directory / Path("flow.json")

        command = [
            "./build",
            "static-html",
            "--workspace-dir",
            temporary_directory,
        ]
        subprocess.Popen(
            args=command,
        ).communicate()

        spec.add_node_type(node_name, category="default")
        spec.add_node_type_interface(node_name, "intf1")
        spec.add_node_type_interface(node_name, "intf2")
        spec.create_and_validate_spec(
            dump_spec=specification_path, workspacedir=working_directory
        )
        assert specification_path.exists(), "A specification file is missing."

        graph_builder = GraphBuilder(
            specification=specification_path,
            specification_version=DEFAULT_SPECIFICATION_VERSION,
            workspace_directory=working_directory,
        )
        graph = graph_builder.create_graph()
        graph.create_node(node_name)
        graph_builder.save(dataflow_path)
        assert dataflow_path.exists(), "A dataflow file is missing."

        yield working_directory, specification_path, dataflow_path


def test_loading_graph_with_load_graphs_method(graph_created_with_builders):
    """
    Test whether loading a dataflow graph with `GraphBuilder.load_graphs`
    succeeds.
    """
    (
        working_directory,
        specification_path,
        dataflow_path,
    ) = graph_created_with_builders
    graph_builder = GraphBuilder(
        specification=specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
        workspace_directory=working_directory,
    )

    graph_builder.load_graphs(dataflow_path)

    graph_count = len(graph_builder.graphs)
    assert graph_count == 1, (
        "After loading graph from a file, graph_builder should contain 1 graph"
        f" but contains {graph_count} graphs."
    )
    graph_builder.validate()


def test_loading_graph_with_create_graph_method(graph_created_with_builders):
    """
    Test if loading a dataflow graph with `GraphBuilder.create_graph` succeeds.
    """
    (
        working_directory,
        specification_path,
        dataflow_path,
    ) = graph_created_with_builders
    graph_builder = GraphBuilder(
        specification=specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
        workspace_directory=working_directory,
    )

    graph_builder.create_graph(based_on=dataflow_path)

    graph_count = len(graph_builder.graphs)
    assert graph_count == 1, (
        "After loading graph from a file, graph_builder should contain 1 graph"
        f" but contains {graph_count} graphs."
    )
    graph_builder.validate()


def test_dynamic_interfaces():
    """
    Test if dynamic interfaces work with GraphBuilder and SpecificationBuilder.
    """
    with tempfile.TemporaryDirectory() as temporary_directory:
        specification_path = Path(temporary_directory) / "spec.json"
        dataflow_path = Path(temporary_directory) / "dataflow.json"
        node_name = "Interconnect"

        spec_builder = SpecificationBuilder(DEFAULT_SPECIFICATION_VERSION)
        spec_builder.add_node_type(node_name, category="Metanodes")
        spec_builder.add_node_type_interface(
            node_name, "manager", dynamic=True, direction=Direction.INPUT.value
        )
        spec_builder.create_and_validate_spec(dump_spec=specification_path)

        graph_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )
        graph = graph_builder.create_graph()
        _ = graph.create_node(node_name)
        graph_builder.save(dataflow_path)

        another_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )
        another_builder.load_graphs(dataflow_path)
        another_builder.validate()


def test_loading_subgraphs(graph_builder_for_subgraphs):
    """
    Test if loading a subgraph specification and dataflow to an instance
    of GraphBuilder and saving them to a file does not raise an error.
    """
    with tempfile.NamedTemporaryFile() as file:
        graph_builder_for_subgraphs.save(json_file=file.name)


def test_loading_subgraphs_from_dataflow(graph_builder_for_subgraphs_dataflow):
    """
    Test if loading a subgraph specification purely from dataflow works.
    """
    with tempfile.NamedTemporaryFile() as file:
        graph_builder_for_subgraphs_dataflow.save(json_file=file.name)


def test_adding_subgraph_node(subgraph_specification):
    """Test if adding a subgraph node works as expected."""
    builder = GraphBuilder(
        subgraph_specification,
        DEFAULT_SPECIFICATION_VERSION,
    )

    graph1 = builder.create_graph()
    graph2 = builder.create_graph()
    graph1.create_node(name="Test node #1", subgraph_id=graph2.id, width=350)
    builder.validate()


def test_disallowing_for_changing_graph_id(sample_specification_path):
    """Test if modifying an ID of a graph is immutable."""
    builder = GraphBuilder(
        sample_specification_path,
        DEFAULT_SPECIFICATION_VERSION,
    )

    graph = builder.create_graph()
    with pytest.raises(GraphRenamingError):
        graph.id = "new_id"


def test_prevent_node_name_change(sample_specification_path):
    """
    Test if modifying a name of a graph fails when no such name
    is present in the specification.
    """
    graph_builder = GraphBuilder(
        sample_specification_path,
        DEFAULT_SPECIFICATION_VERSION,
    )
    graph = graph_builder.create_graph()
    node = graph.create_node(name="SaveVideo")

    with pytest.raises(OutOfSpecificationNodeError):
        node.name = "Non-existent Node Name"


def test_create_bus_interface(sample_specification_path):
    """
    Test if adding bus-type interface works.
    """
    with tempfile.TemporaryDirectory() as temporary_directory:
        specification_path = Path(temporary_directory) / "spec.json"
        dataflow_path = Path(temporary_directory) / "dataflow.json"
        node_name = "Driver"

        spec_builder = SpecificationBuilder(DEFAULT_SPECIFICATION_VERSION)
        spec_builder.add_node_type(node_name, category="Unit")
        spec_builder.add_node_type_interface(
            node_name,
            "i2c-bus",
            busType="twoSided",
            busSize=100,
            direction=Direction.INPUT.value,
        )
        spec_builder.create_and_validate_spec(dump_spec=specification_path)

        graph_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )
        graph = graph_builder.create_graph()
        g_id = graph.id
        old_node = graph.create_node(node_name)
        graph_builder.save(dataflow_path)

        another_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )
        another_builder.load_graphs(dataflow_path)
        new_graph = another_builder.get_graph_by_id(g_id)
        new_node = new_graph.get_by_id(AttributeType.NODE, old_node.id)
        interface = new_node.interfaces[0]
        assert (
            interface.bus is not None
            and interface.bus.size == 100
            and interface.bus.type == "twoSided"
        )
        another_builder.validate()


def test_connect_to_bus_interface(sample_specification_path):
    """
    Test if adding bus-type interface works.
    """
    with tempfile.TemporaryDirectory() as temporary_directory:
        specification_path = Path(temporary_directory) / "spec.json"
        dataflow_path = Path(temporary_directory) / "dataflow.json"
        node_name1 = "Driver"
        node_name2 = "Pedestrian"

        spec_builder = SpecificationBuilder(DEFAULT_SPECIFICATION_VERSION)
        spec_builder.add_node_type(node_name1, category="Unit")
        spec_builder.add_node_type_interface(
            node_name1,
            "i2c-bus",
            busType="twoSided",
            busSize=100,
            direction=Direction.OUTPUT.value,
        )

        spec_builder.add_node_type(node_name2, category="Unit")
        spec_builder.add_node_type_interface(
            node_name2, "i2c-signal", direction=Direction.INPUT.value
        )
        spec_builder.create_and_validate_spec(dump_spec=specification_path)

        graph_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )
        graph = graph_builder.create_graph()
        n1 = graph.create_node(node_name1)
        n2 = graph.create_node(node_name2)
        graph.create_connection(n1.interfaces[0], n2.interfaces[0])
        graph_builder.save(dataflow_path)

        another_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )
        another_builder.load_graphs(dataflow_path)
        another_builder.validate()


@pytest.fixture
def graph_with_all_attributes(sample_specification_path) -> DataflowGraph:
    """
    Fixture providing a dataflow graph with all the
    possible attributes present.
    """
    builder = GraphBuilder(
        specification=sample_specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )
    graph = builder.create_graph()
    # `id`, `nodes`, and `connections` are taken from a specification.
    graph.name = "Graph Name"
    graph.additional_data = {"more": "Additional data in JSON format"}
    graph.panning = Vector2(x=500, y=500)
    graph.scaling = 1.0
    return graph


@pytest.mark.parametrize(
    "attribute_name, set_to, expected_attribute_value",
    (
        ("panning", {"x": 20, "y": 0}, Vector2(x=20, y=0)),
        ("panning", Vector2(50, 30), Vector2(50, 30)),
        ("name", "my name", "my name"),
        ("scaling", "0.001", 0.001),
        ("scaling", 25.7, 25.7),
        ("scaling", 25, 25.0),
        ("additional_data", {"pipeline": "manager"}, {"pipeline": "manager"}),
        (
            "additional_data",
            {"nested": {"level": "one"}},
            {"nested": {"level": "one"}},
        ),
    ),
)
def test_setting_graph_attributes(
    attribute_name: str,
    set_to: Any,
    expected_attribute_value: Any,
    graph_with_all_attributes,
):
    """Test setting graph attributes."""
    graph = graph_with_all_attributes
    setattr(graph, attribute_name, set_to)
    assert getattr(graph, attribute_name) == expected_attribute_value


@pytest.mark.parametrize(
    "attribute_name",
    (
        "id",
        "name",
        "additionalData",
        "nodes",
        "connections",
        "panning",
        "scaling",
    ),
)
def test_if_graph_attribute_gets_serialized(
    attribute_name: str, graph_with_all_attributes
):
    """Test if graph attributes get serialized when they should."""
    graph: DataflowGraph = graph_with_all_attributes
    assert (
        attribute_name in graph.to_json()
    ), f"Attribute {attribute_name!r} has not been serialized."


def test_assigning_property_to_graph_node():
    """Test if assigning a property to a graph node is possible."""
    node_name = "test node"
    graph_name = "test subgraph"
    property_name = "text field"

    spec = SpecificationBuilder(DEFAULT_SPECIFICATION_VERSION)
    spec.add_node_type(node_name, "category")
    spec.add_node_type_property(node_name, property_name, "text", "")

    spec.add_subgraph_from_spec(
        {
            "name": graph_name,
            "nodes": [],
            "connections": [],
            # Graphs don't have properties. Only nodes do.
        }
    )

    specification = spec.create_and_validate_spec()

    dataflow_builder = GraphBuilder(
        specification, DEFAULT_SPECIFICATION_VERSION
    )
    outer_graph = dataflow_builder.create_graph()
    inner_graph = dataflow_builder.create_graph()

    node = outer_graph.create_node(node_name, subgraph_id=inner_graph.id)
    node.set_property(
        property_name=property_name, property_value="Hello, Pipeline Manager!"
    )

    dataflow_builder.validate()


def test_disabled_validation(sample_specification_path):
    """Test if a disabled validation does not invoke the validator."""
    dataflow_builder = GraphBuilder(
        specification=sample_specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )
    second_dataflow_builder = GraphBuilder(
        specification=sample_specification_path,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )

    dataflow_builder.validate = Mock()
    second_dataflow_builder.validate = Mock()

    graph = dataflow_builder.create_graph()
    names = ("LoadVideo", "SaveVideo")
    nodes = [graph.create_node(name) for name in names]
    graph.create_connection(nodes[0].interfaces[0], nodes[1].interfaces[0])

    with tempfile.NamedTemporaryFile() as fd_with_name:
        file_path = Path(fd_with_name.name)
        dataflow_builder.save(file_path, skip_validation=True)

        second_dataflow_builder.load_graphs(file_path, skip_validation=True)

    dataflow_builder.validate.assert_not_called()
    second_dataflow_builder.validate.assert_not_called()


def test_increasing_number_of_dynamic_interfaces():
    """Test if adding additional dynamic interfaces works as expected."""
    with tempfile.TemporaryDirectory() as temporary_directory:
        specification_path = Path(temporary_directory) / "spec.json"
        dataflow_path = Path(temporary_directory) / "dataflow.json"
        node_name = "Interconnect"
        interface_name = "manager"

        spec_builder = SpecificationBuilder(DEFAULT_SPECIFICATION_VERSION)
        spec_builder.add_node_type(node_name, category="Metanodes")
        spec_builder.add_node_type_interface(
            node_name,
            interface_name,
            dynamic=True,
            direction=Direction.INPUT.value,
        )
        spec_builder.create_and_validate_spec(dump_spec=specification_path)

        graph_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )
        graph = graph_builder.create_graph()
        node = graph.create_node(node_name)
        graph_builder.save(dataflow_path)

        assert node.get_number_of_dynamic_interfaces(interface_name) == 1

        node._increment_dynamic_interface_count(interface_name)
        assert node.get_number_of_dynamic_interfaces(interface_name) == 2

        node._increment_dynamic_interface_count(interface_name)
        assert node.get_number_of_dynamic_interfaces(interface_name) == 3


@pytest.fixture
def dynamic_interface_builders():
    """
    Fixture providing both a specification and graph builder for dynamic
    interfaces scenario.
    """
    with tempfile.TemporaryDirectory() as temporary_directory:
        specification_path = Path(temporary_directory) / "spec.json"
        dynamic_node_name = "Interconnect"
        interface_name = "manager"

        spec_builder = SpecificationBuilder(DEFAULT_SPECIFICATION_VERSION)
        spec_builder.add_node_type(dynamic_node_name, category="Metanodes")
        spec_builder.add_node_type_interface(
            dynamic_node_name,
            interface_name,
            dynamic=True,
            direction=Direction.INPUT.value,
        )
        spec_builder.create_and_validate_spec(dump_spec=specification_path)

        graph_builder = GraphBuilder(
            specification_path, DEFAULT_SPECIFICATION_VERSION
        )

        yield spec_builder, graph_builder, interface_name, dynamic_node_name


def test_decreasing_number_of_interfaces(dynamic_interface_builders):
    """Test both decreasing and increasing a number of dynamic interfaces."""
    (
        _,
        graph_builder,
        interface_name,
        dynamic_node_name,
    ) = dynamic_interface_builders
    graph = graph_builder.create_graph()
    dynamic_node = graph.create_node(dynamic_node_name)

    assert dynamic_node.get_number_of_dynamic_interfaces(interface_name) == 1
    for i in range(2, 5):
        dynamic_node._increment_dynamic_interface_count(interface_name)
        assert (
            dynamic_node.get_number_of_dynamic_interfaces(interface_name) == i
        )

    for i in reversed(range(2, 5)):
        assert (
            dynamic_node.get_number_of_dynamic_interfaces(interface_name) == i
        )
        dynamic_node._decrement_dynamic_interface_count(interface_name)

    assert dynamic_node.get_number_of_dynamic_interfaces(interface_name) == 1
    graph_builder.validate()


@pytest.mark.parametrize(
    "pattern,expected_names",
    [
        (r"non_existent_node", []),
        (r"regular-intf", ["regular-intf"]),
        (r"regular.+", ["regular-intf"]),
        (
            r"test-interface-1.+",
            ["test-interface-1[0]", "test-interface-1[1]"],
        ),
        (
            r".*\[[0-9]+\]$",
            [
                "test-interface-1[0]",
                "test-interface-1[1]",
                "test-interface-2[0]",
                "test-interface-2[1]",
            ],
        ),
    ],
)
def test_getting_interfaces_by_regex(
    pattern: str,
    expected_names: List[str],
    dynamic_interfaces_specification,
    dynamic_interfaces_dataflow,
):
    """Test if getting interfaces of a node by regex works as expected."""
    graph_builder = GraphBuilder(
        specification=dynamic_interfaces_specification,
        specification_version=DEFAULT_SPECIFICATION_VERSION,
    )
    graph_builder.load_graphs(dynamic_interfaces_dataflow)
    [graph] = graph_builder.graphs

    node_with_dynamic_interfaces = graph.get_by_id(
        AttributeType.NODE, "54353727-05f6-431d-bcde-8e8f5861440d"
    )
    interfaces = node_with_dynamic_interfaces.get_interfaces_by_regex(pattern)
    interface_names = [interface.name for interface in interfaces]

    for expected_name, actual_name in zip_longest(
        sorted(expected_names), sorted(interface_names)
    ):
        assert expected_name == actual_name, (
            f"Expected to find interface named `{expected_name}` but found "
            f"`{actual_name}` instead."
        )


def test_setting_number_of_dynamic_interfaces(dynamic_interface_builders):
    """
    Test if setting a number of dynamic interfaces for valid values
    produces correct results.
    """
    (
        _,
        graph_builder,
        interface_name,
        dynamic_node_name,
    ) = dynamic_interface_builders
    graph = graph_builder.create_graph()
    dynamic_node = graph.create_node(dynamic_node_name)
    assert dynamic_node.get_number_of_dynamic_interfaces(interface_name) == 1

    dynamic_node.set_number_of_dynamic_interfaces(interface_name, 5)
    assert dynamic_node.get_number_of_dynamic_interfaces(interface_name) == 5
    graph_builder.validate()

    dynamic_node.set_number_of_dynamic_interfaces(interface_name, 2)
    assert dynamic_node.get_number_of_dynamic_interfaces(interface_name) == 2
    graph_builder.validate()


def test_setting_number_of_dynamic_interfaces_to_invalid_value_fails(
    dynamic_interface_builders
):
    """
    Test if setting a number of dynamic interfaces results in raising an error.
    """
    (
        _,
        graph_builder,
        interface_name,
        dynamic_node_name,
    ) = dynamic_interface_builders
    graph = graph_builder.create_graph()
    dynamic_node = graph.create_node(dynamic_node_name)

    with pytest.raises(InterfaceCountError):
        dynamic_node.set_number_of_dynamic_interfaces(interface_name, -1)
    with pytest.raises(InterfaceCountError):
        dynamic_node.set_number_of_dynamic_interfaces(interface_name, 0)
    with pytest.raises(MultipleInterfacesSelectedError):
        dynamic_node.set_number_of_dynamic_interfaces(
            "non-existent interface", 2
        )
