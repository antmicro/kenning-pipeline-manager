# Copyright (c) 2026 Antmicro <www.antmicro.com>
#
# SPDX-License-Identifier: Apache-2.0

tested_python_versions := "3.11 3.12 3.13 3.14 3.15"
frontend_dir := "pipeline_manager/frontend"
server_app_dir := "pipeline_manager/frontend_tester/build/server-app"

[private]
default:
	@just --list

# Install frontend npm dependencies
install-frontend-deps:
	#!/usr/bin/env bash
	cd {{frontend_dir}} && npm install

# Build the frontend as a server app
build-server-app:
	./build server-app --output-directory {{server_app_dir}}

# Build the static frontend with the sample specification and dataflow
_build-frontend-test:
	./build static-html examples/sample-specification.json examples/sample-dataflow.json --assets-directory docs/source/_static

# Run all Python tests in a fresh virtualenv for the given Python version
test-python version="3.11" workers="8" retries="2": install-frontend-deps
	#!/usr/bin/env bash
	set -euo pipefail
	uv venv --clear --python {{version}} .venv-{{version}}
	uv pip install --python .venv-{{version}}/bin/python -e ".[test,backend-communication]"
	source .venv-{{version}}/bin/activate
	python -m pytest -n {{workers}} --retries {{retries}}
	deactivate

test-all-python-versions:
	#!/usr/bin/env bash
	set -euo pipefail
	for version in {{tested_python_versions}}; do
		just test-python "$version"
	done

# Run Python tests in the current virtualenv
[positional-arguments]
test-python-current-venv *args:
	python -m pytest pipeline_manager/tests "$@"

# Run Playwright tests
[positional-arguments]
test-frontend *args: _build-frontend-test
	cd {{frontend_dir}} && ./tests/utils/test_frontend.sh "$@"

# Run both Python and Playwright tests in the current virtualenv
test-all: test-python-current-venv test-frontend

# Build documentation with the given Sphinx builder
docs target="html":
	cd docs && make {{target}}

# Run the frontend dev server with hot reload
dev: install-frontend-deps
	#!/usr/bin/env bash
	set -euo pipefail
	cd {{frontend_dir}}
	mkdir -p assets
	npm run serve

# Run two mirrored Pipeline Manager instances at localhost:5000 and localhost:5001
[positional-arguments]
tester-mirror *args: build-server-app
	python -m pipeline_manager.frontend_tester.tester_mirror --frontend-path {{server_app_dir}} "$@"

# Run Pipeline Manager at localhost:5000 with the tester client as its backend
[positional-arguments]
tester-client *args: build-server-app
	#!/usr/bin/env bash
	set -euo pipefail
	./run --frontend-directory {{server_app_dir}} &
	server_pid=$!
	trap 'kill $server_pid 2>/dev/null' EXIT
	until curl -s -o /dev/null http://127.0.0.1:5000; do
		kill -0 $server_pid 2>/dev/null || { echo "Pipeline Manager server exited" >&2; exit 1; }
		sleep 0.5
	done
	python -m pipeline_manager.frontend_tester.tester_client "$@"
