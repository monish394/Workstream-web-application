from pydantic import BaseModel


class HealthCheckResponse(BaseModel):
    status: str
    database: str
    redis: str
    uptime_seconds: int
    timestamp: str
