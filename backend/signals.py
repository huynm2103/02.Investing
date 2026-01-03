
from indicators import Indicators
import pandas as pd
import numpy as np

class SignalGenerator:
    @staticmethod
    def generate(stock_data: dict, history_df: pd.DataFrame):
        """
        Generates signal based on current stock data and historical dataframe.
        Enhanced with Volume Confirmation and Long-term Trend (MA200).
        """
        if history_df.empty or len(history_df) < 52:
            return {
                "type": "WAITING",
                "confidence": 0,
                "entry": "0 - 0",
                "target": "0",
                "stopLoss": "0",
                "targetDays": 0,
                "targetNote": "Insufficient Data",
                "reason": "Insufficient Data"
            }

        # Prepare Series from DF
        closes = history_df['close']
        highs = history_df['high']
        lows = history_df['low']
        volumes = history_df['volume']
        
        # Calculate Indicators
        rsi_series = Indicators.calculate_rsi(closes)
        macd, signal, hist = Indicators.calculate_macd(closes)
        ma20 = Indicators.calculate_ma(closes, 20)
        ma50 = Indicators.calculate_ma(closes, 50)
        ma200 = Indicators.calculate_ma(closes, 200)
        atr_series = Indicators.calculate_atr(highs, lows, closes)
        vol_avg = Indicators.calculate_vol_avg(volumes, 20)
        ichimoku_signal = Indicators.get_ichimoku(highs, lows, closes)
        adx, pos_di, neg_di = Indicators.calculate_adx(highs, lows, closes)
        
        # Get Latest Values
        current_price = stock_data.get('match_match_price') or stock_data.get('price') or closes.iloc[-1]
        
        # Recent indicator values
        last_rsi = rsi_series.iloc[-1]
        last_macd = macd.iloc[-1]
        last_signal = signal.iloc[-1]
        last_hist = hist.iloc[-1]
        last_ma20 = ma20.iloc[-1]
        last_ma50 = ma50.iloc[-1]
        last_ma200 = ma200.iloc[-1] if not ma200.empty else 0
        last_atr = atr_series.iloc[-1]
        last_vol_avg = vol_avg.iloc[-1]
        current_volume = stock_data.get('match_total_vol') or volumes.iloc[-1]
        last_adx = adx.iloc[-1]
        
        # --- SCORING LOGIC ---
        bull_score = 0
        bear_score = 0
        reasons = []
        
        # 0. Liquidity Check (Avoid dead stocks)
        if current_volume < last_vol_avg * 0.5:
             bear_score += 10; reasons.append("Low Vol")

        # 1. ADX Trend Strength (15 pts) - NEW
        if last_adx > 25:
            bull_score += 15
            bear_score += 15 # Trend helps both directions
            if last_adx > 40: reasons.append(f"Strong Trend (ADX {int(last_adx)})")
        elif last_adx < 20: 
             # Chop penalty
             reasons.append(f"Weak Trend (ADX {int(last_adx)})")

        # 2. MACD (20 pts)
        if last_macd > last_signal: # Golden Cross
            bull_score += 15
            if last_hist > 0: bull_score += 10; reasons.append("MACD Bullish")
        elif last_macd < last_signal: # Death Cross
            bear_score += 15
            if last_hist < 0: bear_score += 10; reasons.append("MACD Bearish")
            
        # 2. RSI (25 pts) - ENHANCED: Avoid overbought buys
        # Oversold = Strong buy opportunity
        if last_rsi < 30:
            bull_score += 25; reasons.append(f"RSI Oversold ({int(last_rsi)})")
        # Pullback zone (40-50) = Good entry for uptrend
        elif 40 <= last_rsi <= 55:
            bull_score += 15; reasons.append("RSI Pullback Zone")
        # Neutral (50-60) = Slight bullish
        elif 55 < last_rsi <= 60:
            bull_score += 5
        # Overbought (70+) = DON'T BUY, penalize bullish signals
        elif last_rsi > 70:
            bear_score += 15  # Reduced from 25 - still counts as bearish warning
            bull_score -= 10  # PENALTY: Don't enter when already overbought
            reasons.append(f"RSI Overbought ({int(last_rsi)}) - Avoid Entry")
        # Slightly overbought (60-70) = Caution
        elif last_rsi > 60:
            bear_score += 5
        # Below 40 = weak momentum
        else:
            bear_score += 5
            
        # 3. MA Alignment (20 pts)
        if current_price > last_ma20 and current_price > last_ma50:
            bull_score += 15
            if last_ma20 > last_ma50:
                 bull_score += 5; reasons.append("MA Strong Uptrend")
        elif current_price < last_ma20 and current_price < last_ma50:
            bear_score += 15
            if last_ma20 < last_ma50:
                 bear_score += 5; reasons.append("MA Strong Downtrend")
        else:
            if current_price > last_ma20: bull_score += 5
            else: bear_score += 5

        # 4. Long-term Trend (MA200) (15 pts) - NEW
        if last_ma200 > 0:
            if current_price > last_ma200:
                bull_score += 15
                if bull_score > 20: reasons.append("Above MA200") # Only mention if relevant
            else:
                bear_score += 15
                if bear_score > 20: reasons.append("Below MA200")
            
        # 5. Ichimoku (15 pts)
        if ichimoku_signal == 'BULLISH':
            bull_score += 15; reasons.append("Ichimoku Support")
        elif ichimoku_signal == 'BEARISH':
            bear_score += 15; reasons.append("Ichimoku Resist")
            
        # VOLUME BOOSTER (Multiplier)
        # High volume confirms trend
        if current_volume > last_vol_avg * 1.5:
             bull_score = int(bull_score * 1.2)
             bear_score = int(bear_score * 1.2)
             reasons.append(f"High Vol (1.5x) - Boost")
        elif current_volume > last_vol_avg * 1.1:
             bull_score = int(bull_score * 1.1)
             bear_score = int(bear_score * 1.1)

        # CONFIDENCE CALCULATION
        score_diff = abs(bull_score - bear_score)
        
        signal_type = 'NEUTRAL'
        if bull_score > bear_score and score_diff >= 10:
             # Strict check: Don't flip bullish if Volume is super low
             if current_volume > last_vol_avg * 0.5:
                signal_type = 'BULLISH'
        elif bear_score > bull_score and score_diff >= 10:
             signal_type = 'BEARISH'
            
        # Normalize Confidence (Cap at 99%)
        winning_score = max(bull_score, bear_score)
        # Assuming max possible raw score is around 120 (100 pts * 1.2)
        confidence = min(int((winning_score / 120) * 100), 99)
        
        if score_diff > 30: confidence = max(confidence, 75)
        
        # --- TARGET & ENTRY (ATR Based) ---
        scaled_atr = last_atr
        if scaled_atr < current_price * 0.005: # Scaling fix
             if (scaled_atr * 1000) > current_price * 0.005: scaled_atr *= 1000
             else: scaled_atr = current_price * 0.02
                  
        entry_min, entry_max, target, stop = current_price, current_price, current_price, current_price
        target_days = 7
        target_note = "Short-term"
        
        def fmt(val): return "{:,}".format(int(val))

        if signal_type == 'BULLISH':
            scaled_ma20 = last_ma20
            if scaled_ma20 < current_price * 0.1: scaled_ma20 *= 1000
                
            support = current_price
            if scaled_ma20 < current_price:
                support = max(scaled_ma20, current_price - scaled_atr)
            else:
                support = current_price - (0.5 * scaled_atr)
            
            entry_min = support
            entry_max = support + (0.3 * scaled_atr)
            # ENHANCED: Wider stoploss (2x ATR) to avoid early exits
            # Higher target (4x ATR) for better risk:reward
            target = entry_max + (4 * scaled_atr)  # Was 3x
            stop = entry_min - (2 * scaled_atr)    # Was 1.5x
            target_days = int(7 + (confidence/10))
            target_note = "TP: 4x ATR"
            
        elif signal_type == 'BEARISH':
            scaled_ma20 = last_ma20
            if scaled_ma20 < current_price * 0.1: scaled_ma20 *= 1000

            res = current_price
            if scaled_ma20 > current_price:
                res = min(scaled_ma20, current_price + scaled_atr)
            else:
                res = current_price + (0.5 * scaled_atr)
                
            entry_max = res
            entry_min = res - (0.3 * scaled_atr)
            # ENHANCED: Wider stoploss and target
            target = entry_min - (4 * scaled_atr)  # Was 3x
            stop = entry_max + (2 * scaled_atr)    # Was 1.5x
            target_days = int(5 + (confidence/15))
            target_note = "TP: 4x ATR"
            
        else: # NEUTRAL
            entry_min = current_price * 0.99
            entry_max = current_price * 1.01
            target = current_price
            stop = current_price * 0.98
            
        # Ensure order
        if entry_min > entry_max: entry_min, entry_max = entry_max, entry_min
        
        return {
            "type": signal_type,
            "confidence": confidence,
            "entry": f"{fmt(entry_min)} - {fmt(entry_max)}",
            "target": fmt(target),
            "stopLoss": fmt(stop),
            "targetDays": target_days,
            "targetNote": target_note,
            "reason": ", ".join(reasons),
            # NEW META DATA
            "adx": last_adx,
            "rsi": last_rsi,
            "volume_ratio": current_volume / last_vol_avg if last_vol_avg > 0 else 0
        }
