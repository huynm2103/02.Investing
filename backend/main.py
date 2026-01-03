from datetime import datetime
from typing import List, Optional
from fastapi import FastAPI, HTTPException, BackgroundTasks, Depends
from fastapi.middleware.cors import CORSMiddleware
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlmodel import Session, select
try:
    from vnstock import Vnstock, Trading
except ImportError:
    from vnstock import Vnstock

import pandas as pd
import pytz
import contextlib

from database import init_db, get_session, engine, SQLModel, Stock, TradeSignal, BacktestResult
from signals import SignalGenerator
from backtest import Backtester

# Sector Mapping
SECTORS = {
    "Banking": ["ACB", "BID", "CTG", "HDB", "MBB", "SHB", "STB", "TCB", "TPB", "VCB", "VIB", "VPB", "SSB"],
    "Real Estate": ["BCM", "VHM", "VIC", "VRE", "NVL", "KDH"],
    "Retail": ["MWG", "PNJ"],
    "Consumer Goods": ["MSN", "SAB", "VNM"],
    "Technology": ["FPT"],
    "Energy": ["GAS", "PLX", "POW"],
    "Financial Services": ["BVH", "SSI"],
    "Aviation": ["VJC"],
    "Industrial": ["GVR", "HPG"]
}

# Lifecycle Manager
@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    SQLModel.metadata.drop_all(engine) # Reset DB for schema change
    init_db()
    
    # Populate Stocks
    with Session(engine) as session:
        if not session.exec(select(Stock)).first():
            print("Initializing Stocks...")
            for sector, symbols in SECTORS.items():
                for sym in symbols:
                    if sym in VN30_SYMBOLS:
                        session.add(Stock(symbol=sym, sector=sector))
            session.commit()
            
    scheduler.start()
    
    # Trigger initial update
    import threading
    threading.Thread(target=fetch_stock_data, daemon=True).start()
    
    yield
    # Shutdown
    scheduler.shutdown()

app = FastAPI(lifespan=lifespan)

# Enable CORS for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# VN30 Stock List
VN30_SYMBOLS = [
    "ACB", "BCM", "BID", "BVH", "CTG", "FPT", "GAS", "GVR", "HDB", "HPG",
    "MBB", "MSN", "MWG", "PLX", "POW", "SAB", "SHB", "SSB", "SSI", "STB",
    "TCB", "TPB", "VCB", "VHM", "VIB", "VIC", "VJC", "VNM", "VPB", "VRE"
]

# ... (existing imports)

# Global Cache (Retained for fast price access)
class StockCache:
    data = []
    last_updated = None
    history = {} # {symbol: (timestamp, df)}

stock_cache = StockCache()

def get_cached_history(symbol: str) -> Optional[pd.DataFrame]:
    """
    Get history from cache or fetch new. Cache valid for 30 mins.
    """
    now = datetime.now()
    if symbol in stock_cache.history:
        ts, df = stock_cache.history[symbol]
        if (now - ts).total_seconds() < 1800: # 30 mins
            return df
            
    try:
        stock_tool = Vnstock(symbol=symbol, source='VCI').stock()
        start_date = (now - pd.Timedelta(days=730)).strftime("%Y-%m-%d")
        end_date = now.strftime("%Y-%m-%d")
        df = stock_tool.quote.history(start=start_date, end=end_date, interval='1D')
        
        if df is not None and not df.empty:
            if isinstance(df.columns, pd.MultiIndex):
                df.columns = ['_'.join(map(str, col)).strip() for col in df.columns]
            
            # Simple validation
            if 'close' in df.columns:
                stock_cache.history[symbol] = (now, df)
                return df
    except Exception as e:
        print(f"Error fetching history for {symbol}: {e}")
    return None

def fetch_stock_data():
    """
    Fetch real-time price board, update cache, AND generate/save daily signals.
    """
    print(f"[{datetime.now()}] Starting scheduled/manual stock data update & signal generation...")
    try:
        # 1. Fetch Price Board (Realtime)
        trading = Trading(source='VCI')
        df = trading.price_board(VN30_SYMBOLS)
        
        if df is not None and not df.empty:
            if isinstance(df.columns, pd.MultiIndex):
                df.columns = ['_'.join(map(str, col)).strip() for col in df.columns]
            else:
                df.columns = df.columns.astype(str)
                
            df = df.fillna(0)
            stock_cache.data = df.to_dict(orient="records")
            stock_cache.last_updated = datetime.now()
            print(f"[{datetime.now()}] Price board updated.")
            
            # 2. Generate Signals & Save to DB
            with Session(engine) as session:
                for stock in stock_cache.data:
                    symbol = stock.get('listing_symbol') or stock.get('ticker') or stock.get('symbol')
                    if not symbol: continue
                    
                    try:
                        # Use cached history or fetch
                        history_df = get_cached_history(symbol)
                        
                        if history_df is not None and not history_df.empty:
                            # Generate Signal
                            signal_result = SignalGenerator.generate(stock, history_df)
                            
                            # Save Record
                            record = TradeSignal(
                                symbol=symbol,
                                date=datetime.now(),
                                signal_type=signal_result['type'],
                                confidence=signal_result['confidence'],
                                entry_range=signal_result['entry'],
                                target_price=signal_result['target'],
                                stop_loss=signal_result['stopLoss'],
                                target_days=signal_result['targetDays'],
                                target_note=signal_result['targetNote'],
                                reason=signal_result['reason'],
                                price_at_signal=float(stock.get('match_match_price') or stock.get('price') or 0),
                                # New Fields
                                adx=float(signal_result['adx']) if signal_result.get('adx') is not None else None,
                                rsi=float(signal_result['rsi']) if signal_result.get('rsi') is not None else None,
                                volume_ratio=float(signal_result['volume_ratio']) if signal_result.get('volume_ratio') is not None else None
                            )
                            session.add(record)
                            
                    except Exception as e_inner:
                        print(f"Error processing {symbol}: {e_inner}")
                
                session.commit()
                print(f"[{datetime.now()}] Signals generated and saved to DB.")
                
        else:
            print(f"[{datetime.now()}] No data received from source.")
    except Exception as e:
        print(f"[{datetime.now()}] Error updating stock data: {e}")

# Scheduler Setup
scheduler = BackgroundScheduler()
# Schedule update at 15:00 Indochina Time (Asia/Ho_Chi_Minh)
trigger = CronTrigger(hour=15, minute=0, timezone=pytz.timezone('Asia/Ho_Chi_Minh'))
scheduler.add_job(fetch_stock_data, trigger)

@app.get("/api/stocks")
def get_stock_prices():
    """
    Return the latest cached price board.
    """
    if not stock_cache.data:
        return []
    return stock_cache.data

@app.get("/api/signals/latest")
def get_latest_signals_all(session: Session = Depends(get_session)):
    """
    Get the latest signal for every VN30 stock. 1 query per stock (fast enough).
    """
    latest_signals = []
    for symbol in VN30_SYMBOLS:
        # Get latest record
        statement = select(TradeSignal).where(TradeSignal.symbol == symbol).order_by(TradeSignal.date.desc()).limit(1)
        record = session.exec(statement).first()
        if record and record.signal_type != 'NEUTRAL': # Filter out NEUTRAL
            latest_signals.append(record)
            
    # Sort by Confidence Descending
    latest_signals.sort(key=lambda x: x.confidence, reverse=True)
    
    return latest_signals

@app.get("/api/technical/{symbol}")
def get_technical_indicators(symbol: str):
    """
    Calculate and return latest technical indicators for a stock.
    """
    history = get_cached_history(symbol)
    if history is None or history.empty:
         raise HTTPException(status_code=404, detail="Data not found")
         
    closes = history['close']
    highs = history['high']
    lows = history['low']
    volumes = history['volume']
    
    # Calculate latest values using Indicators class
    # Note: Indicators methods return Series. We take last value.
    try:
        from indicators import Indicators # Local import to avoid circular if any
        
        rsi = Indicators.calculate_rsi(closes).iloc[-1]
        macd, signal, hist = Indicators.calculate_macd(closes)
        ma20 = Indicators.calculate_ma(closes, 20).iloc[-1]
        ma50 = Indicators.calculate_ma(closes, 50).iloc[-1]
        vol_avg = Indicators.calculate_vol_avg(volumes, 20).iloc[-1]
        ichimoku_signal = Indicators.get_ichimoku(highs, lows, closes) # returns string
        adx, _, _ = Indicators.calculate_adx(highs, lows, closes)
        adx_val = adx.iloc[-1]
        
        return {
            "rsi": float(rsi) if not pd.isna(rsi) else 0,
            "macd": float(macd.iloc[-1]) if not pd.isna(macd.iloc[-1]) else 0,
            "adx": float(adx_val) if not pd.isna(adx_val) else 0,
            "ma20": float(ma20) if not pd.isna(ma20) else 0,
            "ma50": float(ma50) if not pd.isna(ma50) else 0,
            "vol_avg": float(vol_avg) if not pd.isna(vol_avg) else 0,
            "ichimoku_signal": ichimoku_signal
        }
    except Exception as e:
        print(f"Calc Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/signals/{symbol}")
def get_signal_history(symbol: str, session: Session = Depends(get_session)):
    """
    Fetch signal history from DB for a stock.
    """
    statement = select(TradeSignal).where(TradeSignal.symbol == symbol).order_by(TradeSignal.date.desc()).limit(50)
    results = session.exec(statement).all()
    return results

@app.post("/api/manual-update")
async def manual_update(background_tasks: BackgroundTasks):
    """
    Trigger a manual update of the stock data & signals.
    """
    background_tasks.add_task(fetch_stock_data)
    return {"message": "Update triggered", "status": "processing"}

@app.get("/api/backtest/{symbol}")
def run_backtest(symbol: str):
    """
    Run a strategy backtest for the given symbol.
    """
    try:
        # 1. Try Cache
        history_df = get_cached_history(symbol)
        
        # 2. If no cache, fetch fresh
        if history_df is None or history_df.empty:
            stock_tool = Vnstock(symbol=symbol, source='VCI').stock()
            end_date = datetime.now().strftime("%Y-%m-%d")
            start_date = (datetime.now() - pd.Timedelta(days=730)).strftime("%Y-%m-%d")
            history_df = stock_tool.quote.history(start=start_date, end=end_date, interval='1D')
        
        if history_df is None or history_df.empty:
            return {"error": "No data found"}
            
        tester = Backtester(None, history_df)
        results = tester.run()
        
        # Save Summary to DB
        try:
            with Session(engine) as session:
                # Upsert (using delete + insert or check exist)
                # SQLModel doesn't have native upsert, so check existence
                existing = session.exec(select(BacktestResult).where(BacktestResult.symbol == symbol)).first()
                if existing:
                    existing.win_rate = float(results['win_rate'])
                    existing.total_return = float(results['total_return_pct'])
                    existing.total_trades = results['total_trades']
                    existing.avg_days_held = float(results['avg_days_held'])
                    existing.last_updated = datetime.now()
                    session.add(existing)
                else:
                    new_res = BacktestResult(
                        symbol=symbol,
                        win_rate=float(results['win_rate']),
                        total_return=float(results['total_return_pct']),
                        total_trades=results['total_trades'],
                        avg_days_held=float(results['avg_days_held'])
                    )
                    session.add(new_res)
                session.commit()
        except Exception as e_db:
            print(f"DB Save Error: {e_db}")
        
        return results
        
    except Exception as e:
        print(f"Backtest error for {symbol}: {e}")
        return {"error": str(e)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
