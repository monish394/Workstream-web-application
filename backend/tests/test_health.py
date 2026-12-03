import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app


@pytest.mark.asyncio
async def test_health_check_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Test versioned API endpoint
        res = await client.get("/task_management/api/v1/health")
        assert res.status_code == 200
        data = res.json()

        assert data["status"] == "healthy"
        assert data["database"] == "connected"
        assert data["redis"] == "connected"
        assert isinstance(data["uptime_seconds"], int)
        assert data["uptime_seconds"] >= 0
        assert "timestamp" in data
        assert "Z" in data["timestamp"] or "+" in data["timestamp"]

        # 2. Test root endpoint
        root_res = await client.get("/health")
        assert root_res.status_code == 200
        root_data = root_res.json()
        assert root_data["status"] == "healthy"
        assert root_data["database"] == "connected"
        assert root_data["redis"] == "connected"
