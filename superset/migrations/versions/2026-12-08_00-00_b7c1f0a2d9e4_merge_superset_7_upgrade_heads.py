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
"""merge all heads after the Superset 7 (2026-12-07 master) upgrade

Merging apache/superset master into this fork added two new master heads
(``a7d29bc4e681`` chart archive scope and ``e399e0f6519e`` semantic-view
soft delete) while the AI Studio / partition / OAuth2 chains still had
several unmerged heads. ``superset db upgrade`` aborts on multiple heads, so
this no-op merge revision unifies every current head into one.

The database was at ``e9b61c3a7d52`` (the AI Studio / master merge).
Upstream master added one independent branch ending at
``e399e0f6519e`` (semantic-view soft delete); its ancestors include the
chart archive scope, canvases, widgets and Teams bot migrations. The two
heads are therefore:

    e9b61c3a7d52  merge master databricks uri with AI Studio (current)
    e399e0f6519e  add deleted_at to semantic views (master)

Fork-only: re-create whenever a future master merge grows another head.
Never rewrite migration history; always add a merge revision.

Revision ID: b7c1f0a2d9e4
Revises: ('e9b61c3a7d52', 'e399e0f6519e')
Create Date: 2026-12-08 00:00:00.000000

"""

# revision identifiers, used by Alembic.
revision = "b7c1f0a2d9e4"
down_revision = ("e9b61c3a7d52", "e399e0f6519e")


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
