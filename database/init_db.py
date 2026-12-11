"""Create or upgrade all tables by running the Alembic migrations (same as `alembic upgrade head`)."""
from pathlib import Path

from alembic import command
from alembic.config import Config

ROOT = Path(__file__).resolve().parent.parent


def main():
    command.upgrade(Config(str(ROOT / "alembic.ini")), "head")
    print("MarkIQ database is up to date.")


if __name__ == "__main__":
    main()
