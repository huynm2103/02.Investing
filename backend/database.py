from typing import Optional
from sqlmodel import Field, SQLModel, create_engine, Session
from datetime import datetime
import os

# Database Connection
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://vn30user:vn30password@db:5432/vn30db")
engine = create_engine(DATABASE_URL)

class Stock(SQLModel, table=True):
    symbol: str = Field(primary_key=True)
    company_name: Optional[str] = None
    sector: Optional[str] = None
    exchange: str = Field(default="HOSE")

class TradeSignal(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    symbol: str = Field(foreign_key="stock.symbol", index=True)
    date: datetime = Field(default_factory=datetime.now)
    signal_type: str # BULLISH, BEARISH
    confidence: int
    price_at_signal: float
    entry_range: str
    target_price: str
    stop_loss: str
    target_days: int
    target_note: str
    reason: str
    # Enhanced Meta Data
    adx: Optional[float] = None
    rsi: Optional[float] = None
    volume_ratio: Optional[float] = None

class BacktestResult(SQLModel, table=True):
    symbol: str = Field(primary_key=True, foreign_key="stock.symbol")
    win_rate: float
    total_return: float
    total_trades: int
    avg_days_held: float
    last_updated: datetime = Field(default_factory=datetime.now)

def init_db():
    SQLModel.metadata.create_all(engine)

def get_session():
    with Session(engine) as session:
        yield session
