from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
try:
    from vnstock import Vnstock, Trading
except ImportError:
    # Fallback or try importing submodules if package structure is different
    # Initial install might need reload or specific import
    from vnstock import Vnstock
    # Trading might need to be imported differently or instantiated differently
    
import pandas as pd
from datetime import datetime, timedelta

app = FastAPI()

# Enable CORS for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# VN30 Stock List (as of latest update)
VN30_SYMBOLS = [
    "ACB", "BCM", "BID", "BVH", "CTG", "FPT", "GAS", "GVR", "HDB", "HPG",
    "MBB", "MSN", "MWG", "PLX", "POW", "SAB", "SHB", "SSB", "SSI", "STB",
    "TCB", "TPB", "VCB", "VHM", "VIB", "VIC", "VJC", "VNM", "VPB", "VRE"
]

@app.get("/")
def read_root():
    return {"message": "VN30 Real-time Stock API is running"}

@app.get("/api/stocks")
def get_realtime_prices():
    """
    Fetch real-time price board for VN30 stocks using vnstock Trading module.
    """
    try:
        # Use VCI source for stability as per recommendation
        # Trading API might expect a list of symbols
        trading = Trading(source='VCI')
        # symbols as list
        df = trading.price_board(VN30_SYMBOLS)
        
        # Convert DataFrame to JSON compatible list of dicts
        if df is not None and not df.empty:
            # Check if columns are MultiIndex and flatten if necessary
            if isinstance(df.columns, pd.MultiIndex):
                df.columns = ['_'.join(map(str, col)).strip() for col in df.columns]
            else:
                df.columns = df.columns.astype(str)
                
            # Fill NaN
            df = df.fillna(0)
            return df.to_dict(orient="records")
        else:
            return []
    except Exception as e:
        # Log error for debugging
        print(f"Error fetching prices: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/history/{symbol}")
def get_stock_history(symbol: str, days: int = 200):
    """
    Fetch historical data for a specific stock for technical analysis.
    """
    if symbol not in VN30_SYMBOLS:
         raise HTTPException(status_code=404, detail="Stock symbol not in VN30 list")

    try:
        # stock_historical_data is likely not top-level anymore.
        # Use Vnstock object interface
        stock = Vnstock(symbol=symbol, source='VCI').stock()
        
        end_date = datetime.now().strftime("%Y-%m-%d")
        start_date = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d")
        
        # Determine correct method for history. 
        # Based on introspection: stock.quote.history which typically takes start/end
        # Check introspection result: history(start, end, interval, resolution)
        
        # Attempt standard params
        df = stock.quote.history(start=start_date, end=end_date, interval='1D')
        
        if df is not None and not df.empty:
            # Flatten columns if MultiIndex (just in case) or ensure string
            if isinstance(df.columns, pd.MultiIndex):
                df.columns = ['_'.join(map(str, col)).strip() for col in df.columns]
            else:
                df.columns = df.columns.astype(str)
                
            return df.to_dict(orient="records")
        else:
            return []
    except Exception as e:
        print(f"Error fetching history: {e}")
        # Return empty list on error to prevent frontend crash, or 500
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
