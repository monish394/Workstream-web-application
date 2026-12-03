"""make hashed_password nullable for invited users

Revision ID: 7a1b2c3d4e5f
Revises: 64b8ec569f5f
Create Date: 2026-10-23
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '7a1b2c3d4e5f'
down_revision: Union[str, Sequence[str], None] = '64b8ec569f5f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.alter_column('users', 'hashed_password', existing_type=sa.String(length=255), nullable=True)

def downgrade() -> None:
    op.alter_column('users', 'hashed_password', existing_type=sa.String(length=255), nullable=False)
