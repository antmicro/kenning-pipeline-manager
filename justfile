# Copyright (c) 2026 Antmicro <www.antmicro.com>
#
# SPDX-License-Identifier: Apache-2.0

tested_python_versions := "3.11 3.12 3.13 3.14 3.15"
frontend_dir := "pipeline_manager/frontend"

[private]
default:
	@just --list

# Install frontend npm dependencies
build-frontend:
	#!/usr/bin/env bash
	cd {{frontend_dir}} && npm install

# Build the static frontend with the sample specification and dataflow
_build-frontend-test:
	./build static-html examples/sample-specification.json examples/sample-dataflow.json --assets-directory docs/source/_static

# Run all Python tests in a fresh virtualenv for the given Python version
test-python version="3.11": build-frontend
	#!/usr/bin/env bash
	set -euo pipefail
	uv venv --clear --python {{version}} .venv-{{version}}
	uv pip install --python .venv-{{version}}/bin/python -e ".[test,backend-communication]"
	source .venv-{{version}}/bin/activate
	python -m pytest -n 8 --retries 2
	deactivate

test-all-python-versions:
	#!/usr/bin/env bash
	set -euo pipefail
	for version in {{tested_python_versions}}; do
		just test-python "$version"
	done

# Run Python tests in the current virtualenv
test-python-current-venv *args:
	python -m pytest pipeline_manager/tests {{args}}

# Run Playwright tests
test-frontend *args: _build-frontend-test
	cd {{frontend_dir}} && npx playwright test {{args}}

# Run both Python and Playwright tests in the current virtualenv
test-all: test-python-current-venv test-frontend

# Build documentation with the given Sphinx builder
docs target="html":
	cd docs && make {{target}}

# Run the frontend dev server with hot reload
dev: build-frontend
	#!/usr/bin/env bash
	set -euo pipefail
	cd {{frontend_dir}}
	mkdir -p assets
	npm run serve
