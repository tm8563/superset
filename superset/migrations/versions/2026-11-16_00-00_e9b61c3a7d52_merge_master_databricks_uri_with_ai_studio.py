# Licensed to the Apache Software Foundation (ASF) under one
# or more contributor license agreements.  See the NOTICE file
# distributed with this work for additional information
# regarding copyright ownership.  The ASF licenses this file
# to you under the Apache License, Version 2.0 (the
# "License"); you may not use this file except in compliance
# with the License.  You may obtain a copy of the License at
#
#   http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing,
# software distributed under the License is distributed on an
# "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
# KIND, either express or implied.  See the License for the
# specific language governing permissions and limitations
# under the License.
"""merge master (partition filter mapping .. databricks connector uri) with AI Studio chain

Fourth occurrence of the same recurring situation (see
``2026-10-19_00-00_7d4b2f81c9ae_merge_master_semantic_layers_with_ai_studio.py``
and the two revisions it names): merging apache/superset master into this fork
leaves two alembic heads, so ``superset db upgrade`` aborts with "Multiple head
revisions are present for given argument 'head'" and the whole stack fails to
start (``superset``/``worker`` depend on ``superset-init`` completing).

Graph at the time of writing::

    c179af013f48 ──┬── 7d4b2f81c9ae                          (fork: AI Studio)
                   └── ... -> f72b6e9c104a -> b8f3a2c91d64   (master)

This no-op merge revision re-unifies them into a single head. It is
deliberately ADDITIVE: ``7d4b2f81c9ae`` keeps its parents, so that the master
revisions between ``c179af013f48`` and ``b8f3a2c91d64`` (partition filter
mapping and its two merge points, the restored pivot table tag, the legacy
password view permission sweep, the OAuth2 token management indexes and the
Databricks connector URI migration) are genuinely applied to a database that
already records ``7d4b2f81c9ae``. Never rewrite migration history to fix a
multi-head state; always add a merge revision.

Fork-only: re-create whenever master is merged in and both sides have grown a
new head (same pattern upstream uses in its ``*_merge_*`` revisions).

Revision ID: e9b61c3a7d52
Revises: ('7d4b2f81c9ae', 'b8f3a2c91d64')
Create Date: 2026-11-16 00:00:00.000000

"""

# revision identifiers, used by Alembic.
revision = "e9b61c3a7d52"
down_revision = ("7d4b2f81c9ae", "b8f3a2c91d64")


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
