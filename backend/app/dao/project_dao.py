import uuid
from typing import Optional, List, Set
from uuid import UUID
from datetime import datetime, timezone

from sqlalchemy import select, update, delete, and_, func
from sqlalchemy.orm import selectinload, joinedload
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import Activity
from app.models.comment import TaskComment
from app.models.project import Project, ProjectMember
from app.models.status import ProjectStatusOrder, TaskStatus
from app.models.task import Task
from app.models.user import User


class ProjectDAO:
    async def get_by_name(
        self,
        db: AsyncSession,
        name: str,
        exclude_id: Optional[UUID] = None,
        include_deleted: bool = False,
    ) -> Optional[Project]:
        clean = name.strip()
        conditions = [
            func.lower(Project.name) == func.lower(clean),
        ]
        if not include_deleted:
            conditions.append(Project.is_deleted.is_(False))
        if exclude_id is not None:
            conditions.append(Project.id != exclude_id)

        query = select(Project).where(and_(*conditions))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_id(
        self,
        db: AsyncSession,
        project_id: UUID,
        include_deleted: bool = False,
    ) -> Optional[Project]:
        query = (
            select(Project)
            .options(selectinload(Project.members).joinedload(ProjectMember.user))
            .where(Project.id == project_id)
        )
        if not include_deleted:
            query = query.where(Project.is_deleted.is_(False))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_all(
        self,
        db: AsyncSession,
        status_filter: Optional[str] = None,
        include_deleted: bool = False,
    ) -> List[Project]:
        query = (
            select(Project)
            .options(selectinload(Project.members).joinedload(ProjectMember.user))
            .order_by(Project.created_at.desc())
        )
        conditions = []
        if not include_deleted:
            conditions.append(Project.is_deleted.is_(False))
        if status_filter:
            conditions.append(Project.status == status_filter)

        if conditions:
            query = query.where(and_(*conditions))

        result = await db.execute(query)
        return list(result.scalars().all())

    async def get_member_ids(
        self,
        db: AsyncSession,
        project_id: UUID,
    ) -> List[UUID]:
        query = select(ProjectMember.user_id).where(
            and_(
                ProjectMember.project_id == project_id,
                ProjectMember.is_deleted.is_(False),
            )
        )
        result = await db.execute(query)
        return list(result.scalars().all())

    async def validate_users_exist(
        self,
        db: AsyncSession,
        user_ids: List[UUID],
    ) -> bool:
        """Verifies all user IDs exist and are active/non-deleted."""
        if not user_ids:
            return True
        query = select(User.id).where(
            and_(
                User.id.in_(user_ids),
                User.is_deleted.is_(False),
            )
        )
        result = await db.execute(query)
        found_ids: Set[UUID] = set(result.scalars().all())
        return set(user_ids).issubset(found_ids)

    async def get_active_task_assignees(
        self,
        db: AsyncSession,
        project_id: UUID,
        user_ids: List[UUID],
    ) -> List[UUID]:
        """Finds any users in user_ids who currently have active assigned tasks in the project."""
        if not user_ids:
            return []
        query = select(Task.assignee_id).where(
            and_(
                Task.project_id == project_id,
                Task.is_deleted.is_(False),
                Task.assignee_id.in_(user_ids),
            )
        )
        result = await db.execute(query)
        assignees = [uid for uid in result.scalars().all() if uid is not None]
        return list(set(assignees))

    async def create(
        self,
        db: AsyncSession,
        project_data: dict,
        member_ids: List[UUID],
    ) -> Project:
        project = Project(**project_data)
        db.add(project)
        await db.flush()  # Populates project.id

        # Insert project members
        unique_member_ids = list(dict.fromkeys(member_ids))
        for uid in unique_member_ids:
            member = ProjectMember(
                project_id=project.id,
                user_id=uid,
            )
            db.add(member)

        await db.commit()
        await db.refresh(project)

        # Re-fetch with selectinload to ensure relations are accessible
        return await self.get_by_id(db, project.id)  # type: ignore

    async def update(
        self,
        db: AsyncSession,
        project: Project,
        update_data: dict,
        new_member_ids: Optional[List[UUID]] = None,
    ) -> Project:
        for field, value in update_data.items():
            if hasattr(project, field) and value is not None:
                setattr(project, field, value)

        if new_member_ids is not None:
            unique_new_ids = set(new_member_ids)
            # Remove existing memberships that are not in new list
            await db.execute(
                delete(ProjectMember).where(
                    and_(
                        ProjectMember.project_id == project.id,
                        ProjectMember.user_id.notin_(unique_new_ids),
                    )
                )
            )

            # Query remaining to avoid duplicating
            existing_query = select(ProjectMember.user_id).where(
                ProjectMember.project_id == project.id
            )
            res = await db.execute(existing_query)
            already_members = set(res.scalars().all())

            for uid in unique_new_ids:
                if uid not in already_members:
                    db.add(ProjectMember(project_id=project.id, user_id=uid))

        if "is_deleted" in update_data:
            new_is_deleted = update_data["is_deleted"]
            project.is_deleted = new_is_deleted
            now = datetime.now(timezone.utc)
            project.updated_at = now
            await db.execute(
                update(ProjectMember)
                .where(ProjectMember.project_id == project.id)
                .values(is_deleted=new_is_deleted, updated_at=now)
            )
            await db.execute(
                update(Task)
                .where(Task.project_id == project.id)
                .values(is_deleted=new_is_deleted, updated_at=now)
            )

        await db.commit()
        await db.refresh(project)
        return await self.get_by_id(db, project.id, include_deleted=project.is_deleted)  # type: ignore

    async def soft_delete(
        self,
        db: AsyncSession,
        project: Project,
    ) -> None:
        project.is_deleted = True
        now = datetime.now(timezone.utc)
        project.updated_at = now

        # Cascade soft-delete to tasks linked to this project
        await db.execute(
            update(Task)
            .where(Task.project_id == project.id)
            .values(is_deleted=True, updated_at=now)
        )

        # Soft delete project member links
        await db.execute(
            update(ProjectMember)
            .where(ProjectMember.project_id == project.id)
            .values(is_deleted=True, updated_at=now)
        )

        await db.commit()

    async def permanently_delete(
        self,
        db: AsyncSession,
        project: Project,
    ) -> None:
        task_ids_result = await db.execute(
            select(Task.id).where(Task.project_id == project.id)
        )
        task_ids = list(task_ids_result.scalars().all())

        await db.execute(
            delete(Activity).where(Activity.project_id == project.id)
        )
        if task_ids:
            await db.execute(
                delete(Activity).where(Activity.task_id.in_(task_ids))
            )
            await db.execute(
                delete(TaskComment).where(TaskComment.task_id.in_(task_ids))
            )
        await db.execute(delete(Task).where(Task.project_id == project.id))
        await db.execute(
            delete(ProjectStatusOrder).where(
                ProjectStatusOrder.project_id == project.id
            )
        )
        await db.execute(
            delete(TaskStatus).where(TaskStatus.project_id == project.id)
        )
        await db.execute(
            delete(ProjectMember).where(ProjectMember.project_id == project.id)
        )
        await db.execute(delete(Project).where(Project.id == project.id))
        await db.commit()


project_dao = ProjectDAO()
