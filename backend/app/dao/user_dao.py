from typing import Optional, List
from uuid import UUID
from sqlalchemy import select, and_, or_, func, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.user import User
from app.models.project import Project
from app.models.task import Task

class UserDAO:
    async def get_by_id(
        self,
        db: AsyncSession,
        user_id: UUID,
        include_deleted: bool = False,
    ) -> Optional[User]:
        conditions = [User.id == user_id]
        if not include_deleted:
            conditions.append(User.is_deleted.is_(False))
        query = select(User).where(and_(*conditions))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_email(self, db: AsyncSession, email: str, include_deleted: bool = False) -> Optional[User]:
        clean = email.strip().lower()
        conditions = [func.lower(User.email) == clean]
        if not include_deleted:
            conditions.append(User.is_deleted.is_(False))
        query = select(User).where(and_(*conditions))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_invite_token(self, db: AsyncSession, token: str) -> Optional[User]:
        query = select(User).where(
            and_(User.invite_token == token, User.is_deleted.is_(False))
        )
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_invite_token_or_email(self, db: AsyncSession, identifier: str) -> Optional[User]:
        clean = identifier.strip().lower()
        query = select(User).where(
            and_(
                or_(
                    User.invite_token == identifier.strip(),
                    and_(func.lower(User.email) == clean, User.status == "pending"),
                ),
                User.is_deleted.is_(False),
            )
        )
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_all_active(self, db: AsyncSession) -> List[User]:
        query = (
            select(User)
            .where(User.is_deleted.is_(False))
            .order_by(User.created_at.asc(), User.id.asc())
        )
        result = await db.execute(query)
        return list(result.scalars().all())

    async def get_all_deleted(self, db: AsyncSession) -> List[User]:
        query = (
            select(User)
            .where(User.is_deleted.is_(True))
            .order_by(User.updated_at.desc(), User.id.asc())
        )
        result = await db.execute(query)
        return list(result.scalars().all())

    async def create(self, db: AsyncSession, user_data: dict) -> User:
        user = User(**user_data)
        db.add(user)
        try:
            await db.commit()
            await db.refresh(user)
            return user
        except IntegrityError:
            await db.rollback()
            from app.exceptions import EmailAlreadyExistsException
            raise EmailAlreadyExistsException("An account with this email address already exists.")

    async def update(self, db: AsyncSession, user: User, update_data: dict) -> User:
        for field, value in update_data.items():
            if hasattr(user, field):
                setattr(user, field, value)
        await db.commit()
        await db.refresh(user)
        return user

    async def get_created_content_counts(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> tuple[int, int]:
        projects_result = await db.execute(
            select(func.count(Project.id)).where(Project.created_by == user_id)
        )
        tasks_result = await db.execute(
            select(func.count(Task.id)).where(Task.created_by == user_id)
        )
        return projects_result.scalar_one(), tasks_result.scalar_one()

    async def permanently_delete(self, db: AsyncSession, user: User) -> None:
        await db.execute(delete(User).where(User.id == user.id))
        await db.commit()

user_dao = UserDAO()