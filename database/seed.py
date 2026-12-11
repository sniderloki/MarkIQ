from sqlalchemy import select
from database.connection import SessionLocal
from database.models import MarketingChannel

DEFAULT_CHANNELS = [
    ("instagram", "Instagram"),
    ("facebook", "Facebook"),
    ("linkedin", "LinkedIn"),
    ("youtube", "YouTube"),
    ("x", "X"),
    ("tiktok", "TikTok"),
]


def seed_marketing_channels():
    with SessionLocal() as db:
        for code, name in DEFAULT_CHANNELS:
            existing = db.scalar(select(MarketingChannel).where(MarketingChannel.code == code))
            if not existing:
                db.add(MarketingChannel(code=code, display_name=name, is_supported=True))
        db.commit()


if __name__ == "__main__":
    seed_marketing_channels()
    print("MarkIQ marketing channels seeded.")
