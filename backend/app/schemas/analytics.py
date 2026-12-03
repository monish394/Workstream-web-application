from typing import List
from pydantic import BaseModel

class StatusDistributionItem(BaseModel):
    slug: str
    label: str
    count: int
    color: str

class PriorityBreakdown(BaseModel):
    low: int = 0
    medium: int = 0
    high: int = 0

class DashboardAnalyticsResponse(BaseModel):
    total_projects: int
    total_tasks: int
    completed_tasks: int
    in_progress_tasks: int
    todo_tasks: int
    overdue_tasks: int
    priority_breakdown: PriorityBreakdown
    status_distribution: List[StatusDistributionItem]
