import pandas as pd
from signals import SignalGenerator

class Backtester:
    def __init__(self, stock_tool, history_df: pd.DataFrame):
        self.stock_tool = stock_tool
        self.history_df = history_df.sort_values('time').reset_index(drop=True)
        
    def run(self):
        """
        Simulate trading over the historical data.
        Strategy:
        - Buy when Signal is BULLISH.
        - Sell when Price hits Target (Profit) or Stoploss.
        - Hold max 1 concurrent trade.
        """
        if self.history_df.empty or len(self.history_df) < 100:
            return {"error": "Insufficient data"}

        trades = []
        active_trade = None
        logs = []
        
        # We need roughly 52 days for first indicators to calculate
        start_index = 60 
        
        # Simulation Loop
        for i in range(start_index, len(self.history_df)):
            # "Today" is row i. We simulate decision making using data up to i.
            # We must pass SLICED history up to i for SignalGenerator to prevent lookahead.
            # Ideally SignalGenerator takes a full DF and an index, but current API takes "history_df".
            # To optimize, we won't re-calculate indicators every loop if possible, 
            # but SignalGenerator is designed to take a DF.
            # For strict correctness: slice df. 
            
            # Optimization: Pre-calculate indicators on full DF? 
            # Current SignalGenerator calculates on the fly. 
            # For backtest speed, this might be slow for 700 loops.
            # Let's slice for correctness first. 
            
            current_date_row = self.history_df.iloc[i]
            current_price = current_date_row['close']
            current_date = current_date_row['time']
            
            # Check Active Trade Exit
            if active_trade:
                days_in_trade = (current_date - active_trade['entry_date']).days
                target_days = active_trade.get('target_days', 10)
                
                # Exit after target_days holding period
                if days_in_trade >= target_days:
                    exit_price = current_price  # Exit at today's close
                    active_trade['exit_price'] = round(exit_price, 2)
                    active_trade['exit_date'] = str(current_date)[:10]
                    active_trade['days_held'] = days_in_trade
                    
                    # Determine WIN/LOSS based on actual PnL
                    pnl = exit_price - active_trade['entry_price']
                    active_trade['pnl'] = round(pnl, 2)
                    active_trade['result'] = 'WIN' if pnl > 0 else 'LOSS'
                    
                    trades.append(active_trade)
                    active_trade = None
                    continue
                
                # Emergency stoploss: still exit if price crashes hard (optional safety)
                if current_date_row['low'] <= active_trade['stop_loss']:
                    active_trade['exit_price'] = round(active_trade['stop_loss'], 2)
                    active_trade['exit_date'] = str(current_date)[:10]
                    active_trade['result'] = 'LOSS'
                    active_trade['pnl'] = round(active_trade['exit_price'] - active_trade['entry_price'], 2)
                    active_trade['days_held'] = days_in_trade
                    trades.append(active_trade)
                    active_trade = None
                    continue
                
            # If No Active Trade, Check Entry Signal
            if not active_trade:
                # We need to simulate "what did we see at end of yesterday/start of today?"
                # Actually, SignalGenerator uses "history_df". 
                # If we pass data up to i, that corresponds to "End of Day i".
                # Signal is generated for *Tomorrow's* open.
                # So we generate signal using data up to i.
                
                sim_history = self.history_df.iloc[:i+1]
                
                # Mock stock_data dict required by API
                sim_stock_data = {
                    'match_match_price': current_price,
                    'price': current_price,
                    'match_match_vol': current_date_row['volume']
                }
                
                signal = SignalGenerator.generate(sim_stock_data, sim_history)
                
                if signal['type'] == 'BULLISH' and signal['confidence'] >= 70:
                    # PARSE ENTRY/TARGET/STOP
                    try:
                        if i + 1 >= len(self.history_df): break # No tomorrow
                        
                        next_day_open = self.history_df.iloc[i+1]['open']
                        entry_price = next_day_open
                        
                        # FIX: Calculate ATR-based targets from ACTUAL entry price
                        # Don't use signal's target (calculated from signal-time price)
                        from indicators import Indicators
                        atr_series = Indicators.calculate_atr(
                            sim_history['high'], 
                            sim_history['low'], 
                            sim_history['close']
                        )
                        atr = atr_series.iloc[-1]
                        
                        # Scale ATR if needed (same logic as signals.py)
                        if atr < entry_price * 0.005:
                            if (atr * 1000) > entry_price * 0.005:
                                atr *= 1000
                            else:
                                atr = entry_price * 0.02
                        
                        # Target = Entry + 4x ATR (Reward) - ENHANCED from 3x
                        # Stoploss = Entry - 2x ATR (Risk) - ENHANCED from 1.5x
                        target_price = entry_price + (4.0 * atr)
                        stop_price = entry_price - (2.0 * atr)
                        
                        active_trade = {
                            # Historical Context
                            'signal_date': str(current_date)[:10],  # Day signal was generated
                            'signal_price': round(current_price, 2),  # Price used for signal calc
                            'atr_used': round(atr, 2),  # ATR at signal time
                            # Trade Details
                            'entry_date': self.history_df.iloc[i+1]['time'],
                            'entry_price': round(entry_price, 2),
                            'target': round(target_price, 2),
                            'stop_loss': round(stop_price, 2),
                            'target_days': signal.get('targetDays', 10),  # Hold period
                            'confidence': signal['confidence'],
                            'reason': signal.get('reason', '')
                        }
                    except Exception as e:
                        print(f"Error parsing trade at {current_date}: {e}")

        # Metrics Calculation
        total_trades = len(trades)
        wins = len([t for t in trades if t['result'] == 'WIN'])
        losses = total_trades - wins
        win_rate = (wins / total_trades * 100) if total_trades > 0 else 0
        
        # PnL % sum and equity curve
        total_pnl = 0
        equity_curve = []  # For charting
        for t in trades:
            pnl_pct = (t['exit_price'] - t['entry_price']) / t['entry_price'] * 100
            total_pnl += pnl_pct
            t['pnl_pct'] = round(pnl_pct, 2)  # Add % to each trade
            equity_curve.append({
                'date': t['exit_date'],
                'cumulative_pnl': round(total_pnl, 2)
            })
        
        # Average days held
        avg_days = sum(t.get('days_held', 0) for t in trades) / total_trades if total_trades > 0 else 0
            
        return {
            "total_trades": total_trades,
            "wins": wins,
            "losses": losses,
            "win_rate": round(win_rate, 1),
            "total_return_pct": round(total_pnl, 1),
            "avg_days_held": round(avg_days, 1),
            "equity_curve": equity_curve,  # For chart
            "trades": trades  # All trades for table
        }
