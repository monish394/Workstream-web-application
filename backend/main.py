import uvicorn
from app.core.config import settings

def start():
    uvicorn.run("app.main:app", host="0.0.0.0", port=settings.PORT, reload=True)

if __name__ == "__main__":
    start()
