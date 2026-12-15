
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Resolve the MarkIQ project root.
PROJECT_ROOT = Path(__file__).resolve().parent.parent

# Explicitly load .env from the project root.
ENV_FILE = PROJECT_ROOT / ".env"
load_dotenv(dotenv_path=ENV_FILE)

class Base(DeclarativeBase):
    pass


DATABASE_URL = os.getenv("DATABASE_URL")

# Keep local development convenient while production remains PostgreSQL/Supabase.
if not DATABASE_URL:
    if os.getenv("APP_ENV", "development") != "development":
        raise RuntimeError(
            "DATABASE_URL is missing. Configure your database in .env."
        )
    DATABASE_URL = f"sqlite:///{PROJECT_ROOT / 'markiq_dev.db'}"

engine_options = {
    "pool_pre_ping": True,
    "pool_recycle": int(os.getenv("DB_POOL_RECYCLE", "300")),
}

if DATABASE_URL.startswith("postgresql"):
    if "sslmode=" not in DATABASE_URL:
        separator = "&" if "?" in DATABASE_URL else "?"
        DATABASE_URL += f"{separator}sslmode=require"

    engine_options["pool_size"] = int(os.getenv("DB_POOL_SIZE", "3"))
    engine_options["max_overflow"] = int(os.getenv("DB_MAX_OVERFLOW", "2"))

elif DATABASE_URL.startswith("sqlite"):
    engine_options["connect_args"] = {"check_same_thread": False}

else:
    raise RuntimeError("Unsupported DATABASE_URL database scheme.")

engine = create_engine(DATABASE_URL, **engine_options)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def get_db():
    """Provide one SQLAlchemy session per FastAPI request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
