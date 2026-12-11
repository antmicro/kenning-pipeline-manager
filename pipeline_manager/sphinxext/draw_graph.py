# Copyright (c) 2025-2026 Antmicro <www.antmicro.com>
#
# SPDX-License-Identifier: Apache-2.0

"""
Sphinx extension for drawing graphs using Pipeline Manager.
"""

from __future__ import annotations

import errno
import os
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from typing import Optional
from urllib.parse import urlencode

from docutils import nodes
from docutils.parsers.rst.directives import flag, path, unchanged
from sphinx.addnodes import download_reference
from sphinx.application import Sphinx
from sphinx.errors import ExtensionError
from sphinx.util import logging
from sphinx.util.docutils import SphinxDirective
from sphinx.writers.html5 import HTML5Translator

KPM_PATH = "_static/pipeline-manager.html"
DEFAULT_ALT_TEXT = "An interactive KPM frame, where you can explore the block design for this section, is available here in the HTML version of this documentation."  # noqa: E501
LOGGER = logging.getLogger(__name__)


class KPMNode(nodes.container):
    """
    Docutils node introducing Pipeline Manager graph to docs.
    """

    def __init__(
        self,
        *,
        depth: int,
        preview: Optional[bool] = None,
        spec: Optional[str] = None,
        graph: Optional[str] = None,
        height: Optional[str] = None,
        alt: Optional[str] = None,
        width: Optional[str] = None,
        center_at_top: Optional[bool] = None,
        center_at: Optional[bool] = None,
    ) -> None:
        """Constructor for KPMNode."""
        # we're leveraging the builtin download_reference node
        # to automatically move necessary files from sources
        # into the build directory and have a path to them
        spec_node = graph_node = None
        if spec:
            spec_node = download_reference(
                "", "", reftarget=spec, disabled=True
            )
        if graph:
            graph_node = download_reference(
                "", "", reftarget=graph, disabled=True
            )

        super().__init__(
            "",
            *(node for node in (spec_node, graph_node) if node),
            self_ref=self,
        )
        self.spec_node = spec_node
        self.graph_node = graph_node
        self.rel_pfx = "../" * depth
        self.preview = preview if preview is not None else False
        self.height = height
        self.width = width
        self.alt = alt if alt is not None else DEFAULT_ALT_TEXT
        self.center_at_top = center_at_top
        self.center_at = center_at

    def _node_to_target(self, node: download_reference) -> str:
        if "filename" in node:
            return "relative://../_downloads/" + node["filename"]
        elif "refuri" in node:
            return node["refuri"]

        raise ValueError("The KPM file path is neither a valid file nor a URL")

    @staticmethod
    def visit_html(trans: HTML5Translator, node: KPMNode):
        """
        Node renderer method for HTML target.
        """
        params = {}
        if node.spec_node:
            params["spec"] = node._node_to_target(node.spec_node)
        if node.graph_node:
            params["graph"] = node._node_to_target(node.graph_node)
        if node.preview:
            params["preview"] = str(bool(node.preview)).lower()
        if node.center_at_top:
            params["center_at"] = "top"
        if node.center_at:
            params["center_at"] = str(node.center_at).lower()

        trans.body.append(
            f"""
<p align='center'>
    <iframe src='{node.rel_pfx}{KPM_PATH}?{urlencode(params)}'
        alt='{node.alt}'
        allow='fullscreen'
            style='
                width:{node.width if node.width else "100%"};
                {"height:" + node.height if node.height
                else "aspect-ratio:3/2"};
                border:none;
                display: block;
            '
    ></iframe>
</p>"""
        )

    @staticmethod
    def depart_node(*_):
        pass


class KPMDirective(SphinxDirective):
    """
    Sphinx directive for pipeline_manager.
    """

    option_spec: dict[str, type] = {
        "spec": path,
        "graph": path,
        "preview": flag,
        "height": unchanged,
        "alt": unchanged,
        "width": unchanged,
        "center_at_top": unchanged,
        "center_at": unchanged,
    }

    def run(self) -> list[nodes.Node]:
        """
        Creates nodes for the directive.
        This method is called for each graph encountered.
        """
        workspace_dir = (
            Path(self.env.app.builder.outdir).parent / "pm-workspace"
        )
        build_pipeline_manager_once(self.env.app, workspace_dir)

        # For these builders create interactive preview
        if self.env.app.builder.name in {"html", "linkcheck"}:
            # by default None is returned if flag is correct
            for option in ("preview", "center_at_top"):
                if option in self.options:
                    self.options[option] = True

            return [KPMNode(depth=self.env.docname.count("/"), **self.options)]

        # For other builders create image instead
        return [self.build_image_node(workspace_dir)]

    def build_image_node(self, workspace_dir: Path) -> nodes.Node:
        """
        Build a PNG image of the graph and return a node
        for the current builder.
        """
        from tempfile import NamedTemporaryFile

        from pipeline_manager.frontend_builder import (
            build_frontend,
            copy_frontend_to_workspace,
        )
        from pipeline_manager.html_to_img import html_to_png

        # Build HTML
        curr_file_path = Path(self.env.doc2path(self.env.docname)).resolve()
        spec_path = (
            curr_file_path.parent / self.options["spec"]
            if "spec" in self.options
            else None
        )
        dataflow_path = (
            curr_file_path.parent / self.options["graph"]
            if "graph" in self.options
            else None
        )
        if spec_path:
            spec_path = spec_path.resolve()
        if dataflow_path:
            dataflow_path = dataflow_path.resolve()
        frontend_changed = True
        if workspace_dir.exists():
            frontend_changed = copy_frontend_to_workspace(
                workspace_directory=workspace_dir,
            )
        status = 0
        if frontend_changed:
            status = build_frontend(
                build_type="static-html",
                workspace_directory=workspace_dir,
                skip_install_deps=True,
                skip_frontend_copying=True,
            )
        if status != 0:
            raise ExtensionError(
                f"Failed to build frontend for Pipeline Manager in ({status})"
            )

        # Create a unique path for the rendered graph image
        pm_graphs_dir = Path(self.env.app.builder.outdir) / "_static/pm-graphs"
        pm_graphs_dir.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(
            prefix="pipeline-manager-",
            suffix=".png",
            delete=False,
            dir=pm_graphs_dir,
        ) as file:
            graph_path = Path(file.name).resolve()

        # Render image by loading spec and dataflow via URL params
        out_html = (workspace_dir / "frontend/dist/index.html").resolve()
        try:

            class Handler(SimpleHTTPRequestHandler):
                def __init__(self, *args, **kwargs):
                    super().__init__(
                        *args, directory=out_html.parent, **kwargs
                    )

            port = 1024
            found = False
            while not found:
                # Find first unused port
                if port > 65535:
                    break
                try:
                    httpd = HTTPServer(("localhost", port), Handler)
                except OSError:
                    port += 1
                    continue
                found = True
            if not found:
                raise ExtensionError("Cannot find available port")
            LOGGER.info(f"Serving Pipeline Manager on port {port}")

            def serve_forever(httpd):
                # Ensure httpd.server_close is called
                with httpd:
                    try:
                        httpd.serve_forever()
                    except Exception as e:
                        LOGGER.warn(
                            f"Exception when serving Pipeline Manager: {e}"
                        )
                        return

            thread = Thread(target=serve_forever, daemon=True, args=(httpd,))
            thread.start()

            def symlink_force(target, link_name):
                try:
                    os.symlink(target, link_name)
                except OSError as e:
                    if e.errno == errno.EEXIST:
                        os.remove(link_name)
                        os.symlink(target, link_name)

            symlink_force(spec_path, out_html.parent / spec_path.name)
            symlink_force(dataflow_path, out_html.parent / dataflow_path.name)

            html_to_png(
                f"localhost:{port}",
                graph_path,
                spec_path.name,
                dataflow_path.name,
            )

            httpd.shutdown()

        except ImportError:
            raise ExtensionError(
                "html2image module is missing for converting HTML graphs to "
                "images, please install it."
            )

        uri = os.path.relpath(graph_path, curr_file_path.parent)
        return nodes.image(uri=uri, alt=f"{uri}")


def build_pipeline_manager_once(app, workspace_dir: Path) -> None:
    """
    Builds Pipeline Manager frontend on builder's initialization only once.
    """
    # Build the frontend only once
    if app._pipeline_manager_built:
        return

    from pipeline_manager.frontend_builder import (
        build_frontend,
        copy_frontend_to_workspace,
    )

    assets_dir = None
    if app.config.pipeline_manager_assets_directory:
        assets_dir = Path(app.config.pipeline_manager_assets_directory)
    static_dir = Path(app.builder.outdir) / "_static"

    static_dir.mkdir(parents=True, exist_ok=True)
    frontend_changed = True
    if workspace_dir.exists():
        frontend_changed = copy_frontend_to_workspace(
            workspace_directory=workspace_dir,
        )

    if not frontend_changed:
        if not (workspace_dir / "frontend" / ".env.static.local").exists():
            frontend_changed = True
        else:
            with open(
                workspace_dir / "frontend" / ".env.static.local"
            ) as config:
                if "VUE_APP_SINGLEHTML_BUILD=true" not in config.read():
                    frontend_changed = True

    if frontend_changed:
        status = build_frontend(
            build_type="static-html",
            workspace_directory=workspace_dir,
            single_html=static_dir / "pipeline-manager.html",
            assets_directory=assets_dir,
        )
        if status != 0:
            raise ExtensionError(
                f"Failed to build frontend for Pipeline Manager in {static_dir} ({status})"  # noqa: E501
            )
    app._pipeline_manager_built = True


def setup(app: Sphinx):
    """
    Method setting up a Pipeline Manager extension.
    """
    app.add_config_value(
        name="pipeline_manager_assets_directory", default="", rebuild="env"
    )
    app.add_node(
        KPMNode,
        html=(KPMNode.visit_html, KPMNode.depart_node),
    )
    app.add_directive("pipeline_manager", KPMDirective)

    app._pipeline_manager_built = False

    return {
        "version": "0.1",
        "parallel_read_safe": True,
        "parallel_write_safe": True,
    }
