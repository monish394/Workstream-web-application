from typing import Optional, List, Dict
from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy import select, func, case, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.status import TaskStatus
from app.models.user import User
from app.dao.status_dao import get_public_status_slug
from app.schemas.analytics import (
    DashboardAnalyticsResponse,
    PriorityBreakdown,
    StatusDistributionItem,
)


class AnalyticsDAO:
    async def get_total_projects(
        self,
        db: AsyncSession,
        user: User,
        project_id: Optional[UUID] = None,
    ) -> int:
        is_admin = str(user.role).strip().lower() == "admin"

        if project_id is not None:
            if is_admin:
                stmt = select(func.count(Project.id)).where(
                    Project.id == project_id,
                    Project.is_deleted.is_(False),
                )
            else:
                stmt = (
                    select(func.count(Project.id))
                    .outerjoin(ProjectMember, ProjectMember.project_id == Project.id)
                    .where(
                        Project.id == project_id,
                        Project.is_deleted.is_(False),
                        or_(
                            Project.created_by == user.id,
                            and_(
                                ProjectMember.user_id == user.id,
                                ProjectMember.is_deleted.is_(False),
                            ),
                        ),
                    )
                )
            result = await db.execute(stmt)
            return int(result.scalar_one() or 0)

        # All projects
        if is_admin:
            stmt = select(func.count(Project.id)).where(Project.is_deleted.is_(False))
            result = await db.execute(stmt)
            return int(result.scalar_one() or 0)
        else:
            # Distinct projects where user is creator or member
            stmt = (
                select(func.count(func.distinct(Project.id)))
                .outerjoin(ProjectMember, ProjectMember.project_id == Project.id)
                .where(
                    Project.is_deleted.is_(False),
                    or_(
                        Project.created_by == user.id,
                        and_(
                            ProjectMember.user_id == user.id,
                            ProjectMember.is_deleted.is_(False),
                        ),
                    ),
                )
            )
            result = await db.execute(stmt)
            return int(result.scalar_one() or 0)

    async def get_dashboard_analytics(
        self,
        db: AsyncSession,
        user: User,
        project_id: Optional[UUID] = None,
    ) -> DashboardAnalyticsResponse:
        is_admin = str(user.role).strip().lower() == "admin"
        total_projects = await self.get_total_projects(db, user, project_id)

        # Base task filter conditions
        task_conditions = [Task.is_deleted.is_(False)]
        if project_id is not None:
            task_conditions.append(Task.project_id == project_id)
        if not is_admin:
            task_conditions.append(Task.assignee_id == user.id)

        now_utc = datetime.now(timezone.utc)
        public_status_slug = case(
            (
                TaskStatus.project_id.is_not(None),
                func.regexp_replace(TaskStatus.slug, r"-[0-9a-f]{8}$", ""),
            ),
            else_=TaskStatus.slug,
        )

        # Aggregation query for tasks
        task_agg_stmt = (
            select(
                func.count(Task.id).label("total_tasks"),
                func.coalesce(
                    func.sum(case((public_status_slug == "completed", 1), else_=0)), 0
                ).label("completed_tasks"),
                func.coalesce(
                    func.sum(case((public_status_slug == "in-progress", 1), else_=0)), 0
                ).label("in_progress_tasks"),
                func.coalesce(
                    func.sum(case((public_status_slug == "todo", 1), else_=0)), 0
                ).label("todo_tasks"),
                func.coalesce(
                    func.sum(
                        case(
                            (
                                and_(
                                    Task.due_date < now_utc,
                                    public_status_slug != "completed",
                                ),
                                1,
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ).label("overdue_tasks"),
                func.coalesce(
                    func.sum(case((Task.priority == "low", 1), else_=0)), 0
                ).label("priority_low"),
                func.coalesce(
                    func.sum(case((Task.priority == "medium", 1), else_=0)), 0
                ).label("priority_medium"),
                func.coalesce(
                    func.sum(case((Task.priority == "high", 1), else_=0)), 0
                ).label("priority_high"),
            )
            .join(TaskStatus, TaskStatus.slug == Task.status_slug)
            .where(*task_conditions)
        )

        agg_res = await db.execute(task_agg_stmt)
        agg_row = agg_res.one()

        # Group by status_slug for distribution
        status_group_stmt = (
            select(public_status_slug, func.count(Task.id))
            .join(TaskStatus, TaskStatus.slug == Task.status_slug)
            .where(*task_conditions)
            .group_by(public_status_slug)
        )
        group_res = await db.execute(status_group_stmt)
        counts_by_slug: Dict[str, int] = dict(group_res.all())

        # Retrieve active statuses ordered by order_num ASC
        statuses_stmt = (
            select(TaskStatus)
            .where(TaskStatus.is_deleted.is_(False))
            .order_by(TaskStatus.order_num.asc())
        )
        statuses_res = await db.execute(statuses_stmt)
        active_statuses = statuses_res.scalars().all()

        status_distribution_by_slug: Dict[str, StatusDistributionItem] = {}
        for s in active_statuses:
            public_slug = get_public_status_slug(s)
            status_distribution_by_slug.setdefault(
                public_slug,
                StatusDistributionItem(
                    slug=public_slug,
                    label=s.label,
                    count=counts_by_slug.get(public_slug, 0),
                    color=s.color or "#6366f1",
                ),
            )

        return DashboardAnalyticsResponse(
            total_projects=total_projects,
            total_tasks=int(agg_row.total_tasks),
            completed_tasks=int(agg_row.completed_tasks),
            in_progress_tasks=int(agg_row.in_progress_tasks),
            todo_tasks=int(agg_row.todo_tasks),
            overdue_tasks=int(agg_row.overdue_tasks),
            priority_breakdown=PriorityBreakdown(
                low=int(agg_row.priority_low),
                medium=int(agg_row.priority_medium),
                high=int(agg_row.priority_high),
            ),
            status_distribution=list(status_distribution_by_slug.values()),
        )


analytics_dao = AnalyticsDAO()
