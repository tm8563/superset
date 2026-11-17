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
"""add api_format to ai_studio_provider

Revision ID: f3a9c2d18e47
Revises: e9b61c3a7d52
Create Date: 2026-11-16 01:00:00.000000

Existing providers were all OpenAI-compatible, so they keep the value "openai".
"""

import sqlalchemy as sa
from alembic import op

revision = "f3a9c2d18e47"
down_revision = "e9b61c3a7d52"


def upgrade() -> None:
    op.add_column(
        "ai_studio_provider",
        sa.Column(
            "api_format",
            sa.String(length=32),
            nullable=False,
            server_default="openai",
        ),
    )


def downgrade() -> None:
    op.drop_column("ai_studio_provider", "api_format")
