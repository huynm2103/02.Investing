
import pandas as pd
import numpy as np

class Indicators:
    @staticmethod
    def calculate_rsi(prices: pd.Series, period=14):
        delta = prices.diff()
        gain = (delta.where(delta > 0, 0)).rolling(window=period).mean()
        loss = (-delta.where(delta < 0, 0)).rolling(window=period).mean()

        # Improved Smoothing (Wilder's Smoothing) matches standard
        # However, for simplicity and matching the simpler JS rolling simple average:
        # We'll use simple moving average as first cut, but standard RSI uses EMA essentially.
        # Let's match typical pandas RSI implementation
        delta = prices.diff()
        gain = (delta.where(delta > 0, 0))
        loss = (-delta.where(delta < 0, 0))
        
        avg_gain = gain.rolling(window=period, min_periods=period).mean()
        avg_loss = loss.rolling(window=period, min_periods=period).mean()
        
        # Proper Wilder smoothing for RSI is usually:
        # avg = ((prev_avg * (period-1)) + current) / period
        # Let's try to match the JS 'Smoothed RS' logic exactly if possible, or use standard EMA
        # The JS code uses: avgGain = (avgGain * (period - 1) + gain) / period
        # This is exactly Wilder's Smoothing, which is EMA with alpha=1/period
        
        avg_gain = gain.ewm(alpha=1/period, adjust=False).mean()
        avg_loss = loss.ewm(alpha=1/period, adjust=False).mean()

        rs = avg_gain / avg_loss
        rsi = 100 - (100 / (1 + rs))
        return rsi.fillna(50)

    @staticmethod
    def calculate_macd(prices: pd.Series, fast=12, slow=26, signal=9):
        exp1 = prices.ewm(span=fast, adjust=False).mean()
        exp2 = prices.ewm(span=slow, adjust=False).mean()
        macd = exp1 - exp2
        signal_line = macd.ewm(span=signal, adjust=False).mean()
        histogram = macd - signal_line
        return macd, signal_line, histogram

    @staticmethod
    def calculate_ma(prices: pd.Series, period):
        return prices.rolling(window=period).mean()

    @staticmethod
    def calculate_vol_avg(volume: pd.Series, period=20):
        return volume.rolling(window=period).mean()

    @staticmethod
    def get_ichimoku(high: pd.Series, low: pd.Series, close: pd.Series):
        # Tenkan-sen (Conversion Line): (9-period high + 9-period low)/2))
        nine_period_high = high.rolling(window=9).max()
        nine_period_low = low.rolling(window=9).min()
        tenkan_sen = (nine_period_high + nine_period_low) / 2

        # Kijun-sen (Base Line): (26-period high + 26-period low)/2))
        twenty_six_period_high = high.rolling(window=26).max()
        twenty_six_period_low = low.rolling(window=26).min()
        kijun_sen = (twenty_six_period_high + twenty_six_period_low) / 2
        
        # Simplified signal matching JS: Price > Kijun and Tenkan > Kijun
        last_close = close.iloc[-1]
        last_tenkan = tenkan_sen.iloc[-1]
        last_kijun = kijun_sen.iloc[-1]
        
        if last_close > last_kijun and last_tenkan > last_kijun:
            return 'BULLISH'
        elif last_close < last_kijun and last_tenkan < last_kijun:
            return 'BEARISH'
        return 'NEUTRAL'

    @staticmethod
    def calculate_atr(high: pd.Series, low: pd.Series, close: pd.Series, period=14):
        # TR = Max((H-L), Abs(H-Cp), Abs(L-Cp))
        high_low = high - low
        high_close = np.abs(high - close.shift())
        low_close = np.abs(low - close.shift())
        
        ranges = pd.concat([high_low, high_close, low_close], axis=1)
        true_range = ranges.max(axis=1)
        
        # ATR is Wilder's Smoothed Moving Average of TR
        return true_range.ewm(alpha=1/period, adjust=False).mean()

    @staticmethod
    def calculate_adx(high: pd.Series, low: pd.Series, close: pd.Series, period=14):
        # 1. Calculate TR (True Range)
        high_low = high - low
        high_close = np.abs(high - close.shift())
        low_close = np.abs(low - close.shift())
        tr = pd.concat([high_low, high_close, low_close], axis=1).max(axis=1)
        
        # 2. Calculate DM (+ and -)
        diff_high = high.diff()
        diff_low = low.diff()
        
        pos_dm = np.where((diff_high > 0) & (diff_high > -diff_low), diff_high, 0)
        neg_dm = np.where((diff_low < 0) & (-diff_low > diff_high), -diff_low, 0)
        
        pos_dm = pd.Series(pos_dm, index=high.index)
        neg_dm = pd.Series(neg_dm, index=low.index)
        
        # 3. Smooth TR, +DM, -DM using Wilder's smoothing (alpha=1/period)
        tr_smooth = tr.ewm(alpha=1/period, adjust=False).mean()
        pos_dm_smooth = pos_dm.ewm(alpha=1/period, adjust=False).mean()
        neg_dm_smooth = neg_dm.ewm(alpha=1/period, adjust=False).mean()
        
        # 4. Calculate +DI and -DI
        pos_di = 100 * (pos_dm_smooth / tr_smooth)
        neg_di = 100 * (neg_dm_smooth / tr_smooth)
        
        # 5. Calculate DX
        dx = 100 * np.abs(pos_di - neg_di) / (pos_di + neg_di).replace(0, 1) # Avoid div/0
        
        # 6. Calculate ADX (Smoothed DX)
        adx = dx.ewm(alpha=1/period, adjust=False).mean()
        
        return adx, pos_di, neg_di
