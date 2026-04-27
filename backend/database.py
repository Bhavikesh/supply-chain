import os
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./resilio.db")

# psycopg2 uses 'postgresql://' but Supabase may provide 'postgres://' — normalise it
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

# SQLite needs check_same_thread; PostgreSQL needs a connect timeout
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
    engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
else:
    # Build URL via SQLAlchemy to handle special chars safely
    DB_USER = os.getenv("DB_USER", "")
    DB_PASS = os.getenv("DB_PASS", "")
    DB_HOST = os.getenv("DB_HOST", "")
    DB_PORT = os.getenv("DB_PORT", "")
    DB_NAME = os.getenv("DB_NAME", "")
    if DB_USER and DB_HOST:
        # psycopg2 strips dots from usernames in URL parsing.
        # Use raw psycopg2 DSN via creator to preserve dotted usernames (Supabase pooler).
        import psycopg2
        def _pg_creator():
            return psycopg2.connect(
                user=DB_USER,
                password=DB_PASS,
                host=DB_HOST,
                port=int(DB_PORT) if DB_PORT else 5432,
                dbname=DB_NAME or "postgres",
                connect_timeout=10,
            )
        engine = create_engine("postgresql://", creator=_pg_creator, pool_pre_ping=True)
    else:
        connect_args = {"connect_timeout": 10}
        engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
