import uuid
from sqlalchemy import String, Integer, Boolean, ForeignKey, Index, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
from app.models.base import TimestampAndSoftDeleteMixin

class TaskStatus(Base, TimestampAndSoftDeleteMixin):
    __tablename__ = "task_statuses"

    project_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    slug: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        index=True,
    )
    label: Mapped[str] = mapped_column(
        String(80),
        nullable=False,
    )
    color: Mapped[str] = mapped_column(
        String(30),
        default="#6366f1",
        nullable=False,
    )
    is_default: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    order_num: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        index=True,
    )

    # Relationships
    tasks = relationship("Task", back_populates="status")

    __table_args__ = (
        Index("idx_task_statuses_order", "order_num"),
    )


class ProjectStatusOrder(Base):
    __tablename__ = "project_status_orders"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("task_statuses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    order_num: Mapped[int] = mapped_column(Integer, nullable=False)

    __table_args__ = (
        UniqueConstraint("project_id", "status_id", name="uq_project_status_order"),
        UniqueConstraint("project_id", "order_num", name="uq_project_status_position"),
        Index("idx_project_status_orders_project_order", "project_id", "order_num"),
    )
