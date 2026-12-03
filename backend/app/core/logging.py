import logging
import sys
from datetime import datetime


class StructuredColorFormatter(logging.Formatter):
    """
    Format logs with consistent timestamp (with milliseconds),
    padded log levels, colors, and clean column alignment:
    2026-10-28 12:56:40.579 | INFO    | workstream.http    | GET    /path | 200 | 4.2ms | ip=127.0.0.1
    """

    GREY = "\033[90m"
    CYAN = "\033[36m"
    GREEN = "\033[32m"
    YELLOW = "\033[33m"
    RED = "\033[31m"
    BOLD_RED = "\033[1;31m"
    RESET = "\033[0m"

    LEVEL_COLORS = {
        logging.DEBUG: CYAN,
        logging.INFO: GREEN,
        logging.WARNING: YELLOW,
        logging.ERROR: RED,
        logging.CRITICAL: BOLD_RED,
    }

    def formatTime(self, record, datefmt=None):
        ct = datetime.fromtimestamp(record.created)
        t = ct.strftime("%Y-%m-%d %H:%M:%S")
        return f"{t}.{int(record.msecs):03d}"

    def format(self, record: logging.LogRecord) -> str:
        color = self.LEVEL_COLORS.get(record.levelno, self.RESET)
        time_str = self.formatTime(record)
        level_padded = f"{record.levelname:<7}"
        logger_name = f"{record.name:<18}"

        prefix = (
            f"{self.GREY}{time_str}{self.RESET} | "
            f"{color}{level_padded}{self.RESET} | "
            f"{self.CYAN}{logger_name}{self.RESET} | "
        )

        message = record.getMessage()
        if record.exc_info:
            if not record.exc_text:
                record.exc_text = self.formatException(record.exc_info)
        if record.exc_text:
            message = f"{message}\n{record.exc_text}" if message else record.exc_text

        return f"{prefix}{message}"


def setup_logging(level: int = logging.INFO):
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(StructuredColorFormatter())

    # Configure root logger
    root_logger = logging.getLogger()
    root_logger.setLevel(level)
    root_logger.handlers = [handler]

    # Silence redundant default uvicorn access logger to eliminate duplicate request lines
    uvicorn_access = logging.getLogger("uvicorn.access")
    uvicorn_access.handlers = []
    uvicorn_access.propagate = False

    # Harmonize uvicorn error logger
    uvicorn_error = logging.getLogger("uvicorn.error")
    uvicorn_error.handlers = [handler]
    uvicorn_error.propagate = False


logger = logging.getLogger("workstream")
