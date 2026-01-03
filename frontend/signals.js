/**
 * Enhanced Signal Generator
 * Based on research: MACD + RSI + MA Crossover Strategy
 * 
 * Scoring System (Max 100 points):
 * - MACD Crossover: 25 points
 * - RSI Extremes: 25 points  
 * - MA Alignment: 25 points
 * - Ichimoku Cloud: 15 points
 * - Volume Confirmation: 10 points
 */
class SignalGenerator {
    static generate(stockData, indicators) {
        const price = stockData.price || stockData.lastPrice || 0;

        let bullScore = 0;
        let bearScore = 0;
        let reasons = [];
        let maxPossibleScore = 0;

        // 1. MACD Analysis (25 points max)
        // Research: MACD line crossing signal line is primary signal
        if (indicators.macd) {
            maxPossibleScore += 25;
            const macdLine = indicators.macd.macd;
            const signalLine = indicators.macd.signal;
            const histogram = indicators.macd.histogram;

            // Golden Cross: MACD > Signal Line
            if (macdLine > signalLine) {
                bullScore += 15;
                // Histogram increasing = momentum building
                if (histogram > 0) {
                    bullScore += 10;
                    reasons.push("MACD Golden Cross");
                }
            } else if (macdLine < signalLine) {
                bearScore += 15;
                if (histogram < 0) {
                    bearScore += 10;
                    reasons.push("MACD Death Cross");
                }
            }
        }

        // 2. RSI Analysis (25 points max)
        // Research: RSI < 30 = oversold (buy), > 70 = overbought (sell)
        // Also use 50 as momentum confirmation line
        if (indicators.rsi) {
            maxPossibleScore += 25;
            const rsi = indicators.rsi;

            if (rsi < 30) {
                bullScore += 25; // Strong oversold - reversal likely
                reasons.push("RSI Oversold (" + rsi.toFixed(0) + ")");
            } else if (rsi < 40) {
                bullScore += 15; // Moderate oversold
                reasons.push("RSI Low Zone");
            } else if (rsi > 70) {
                bearScore += 25; // Strong overbought
                reasons.push("RSI Overbought (" + rsi.toFixed(0) + ")");
            } else if (rsi > 60) {
                bearScore += 15;
                reasons.push("RSI High Zone");
            } else if (rsi > 50) {
                bullScore += 5; // Bullish momentum
            } else {
                bearScore += 5; // Bearish momentum
            }
        }

        // 3. Moving Average Alignment (25 points max)
        // Research: Price > MA20 > MA50 = strong uptrend
        if (indicators.ma20 && indicators.ma50) {
            maxPossibleScore += 25;

            // Price above both MAs = strong bullish
            if (price > indicators.ma20 && price > indicators.ma50) {
                bullScore += 15;
                // Golden alignment (short MA > long MA)
                if (indicators.ma20 > indicators.ma50) {
                    bullScore += 10;
                    reasons.push("MA Golden Alignment");
                }
            } else if (price < indicators.ma20 && price < indicators.ma50) {
                bearScore += 15;
                if (indicators.ma20 < indicators.ma50) {
                    bearScore += 10;
                    reasons.push("MA Death Alignment");
                }
            } else {
                // Mixed signals - price between MAs
                if (price > indicators.ma20) bullScore += 5;
                else bearScore += 5;
            }
        } else if (indicators.ma20) {
            maxPossibleScore += 15;
            if (price > indicators.ma20) bullScore += 10;
            else bearScore += 10;
        }

        // 4. Ichimoku Cloud (15 points max)
        if (indicators.ichimoku && indicators.ichimoku.signal) {
            maxPossibleScore += 15;
            if (indicators.ichimoku.signal === 'BULLISH') {
                bullScore += 15;
                reasons.push("Above Ichimoku Cloud");
            } else if (indicators.ichimoku.signal === 'BEARISH') {
                bearScore += 15;
                reasons.push("Below Ichimoku Cloud");
            }
        }

        // 5. Volume Confirmation (10 points max)
        // High volume confirms the trend
        if (indicators.volAvg && stockData.volume) {
            maxPossibleScore += 10;
            const volumeRatio = stockData.volume / indicators.volAvg;
            if (volumeRatio > 1.5) {
                // High volume - confirms trend direction
                if (bullScore > bearScore) {
                    bullScore += 10;
                    reasons.push("High Volume Conf.");
                } else if (bearScore > bullScore) {
                    bearScore += 10;
                }
            } else if (volumeRatio > 1.0) {
                if (bullScore > bearScore) bullScore += 5;
                else bearScore += 5;
            }
        }

        // Calculate Final Signal
        let type = 'NEUTRAL';
        let confidence = 0;

        // Safety check
        if (!indicators.rsi && !indicators.macd) {
            return {
                type: 'WAITING',
                confidence: 0,
                entry: price.toLocaleString(),
                target: price.toLocaleString(),
                stopLoss: price.toLocaleString(),
                targetDays: 0,
                targetNote: "N/A",
                reason: "Insufficient Data"
            };
        }

        // Determine type based on score difference
        const scoreDiff = Math.abs(bullScore - bearScore);
        const winningScore = Math.max(bullScore, bearScore);

        if (bullScore > bearScore && scoreDiff >= 5) {
            type = 'BULLISH';
        } else if (bearScore > bullScore && scoreDiff >= 5) {
            type = 'BEARISH';
        }

        // Calculate confidence as percentage of max possible
        confidence = Math.min(Math.round((winningScore / Math.max(maxPossibleScore, 1)) * 100), 99);
        // Ensure minimum confidence for strong signals
        if (scoreDiff > 20) confidence = Math.max(confidence, 70);

        // ATR-based Entry Range Strategy
        // IMPORTANT: Historical data prices are in 1000s (21.0 = 21,000 VND)
        // Real-time prices are in actual VND (24,000)
        // So ATR from history is ~0.2 but should be ~200 in real VND terms
        // We need to scale ATR by 1000 to match real-time price units

        let atr = indicators.atr ? indicators.atr * 1000 : 0;

        // Fallback if ATR is still 0 or too small (less than 0.5% of price)
        if (!atr || atr < price * 0.005) {
            atr = price * 0.02; // Default 2% of price as ATR
        }

        let entryMin = price;
        let entryMax = price;
        let target = price;
        let stop = price;
        let targetDays = 14;
        let targetNote = "Swing";

        if (type === 'BULLISH') {
            // Buy Zone: Support level (MA20) or price minus 1 ATR
            // Scale MA20 as well since it's from historical data
            const scaledMA20 = indicators.ma20 ? indicators.ma20 * 1000 : price;

            let supportLevel = price;
            if (scaledMA20 < price) {
                // If MA20 is below current price, use it as support
                supportLevel = Math.max(scaledMA20, price - atr);
            } else {
                // Price is below MA, use price - 0.5 ATR
                supportLevel = price - (0.5 * atr);
            }

            entryMin = Math.round(supportLevel);
            entryMax = Math.round(supportLevel + (0.3 * atr));
            target = Math.round(entryMax + (3 * atr));  // 3:1 Risk Reward
            stop = Math.round(entryMin - (1.5 * atr));
            targetDays = Math.floor(7 + (confidence / 10));
            targetNote = "3x ATR Target";

        } else if (type === 'BEARISH') {
            const scaledMA20 = indicators.ma20 ? indicators.ma20 * 1000 : price;

            let resistanceLevel = price;
            if (scaledMA20 > price) {
                resistanceLevel = Math.min(scaledMA20, price + atr);
            } else {
                resistanceLevel = price + (0.5 * atr);
            }

            entryMax = Math.round(resistanceLevel);
            entryMin = Math.round(resistanceLevel - (0.3 * atr));
            target = Math.round(entryMin - (3 * atr));
            stop = Math.round(entryMax + (1.5 * atr));
            targetDays = Math.floor(5 + (confidence / 15));
            targetNote = "Bearish Target";
        } else {
            // Neutral - just use current price with small range
            entryMin = Math.round(price * 0.98);
            entryMax = Math.round(price * 1.02);
            target = Math.round(price);
            stop = Math.round(price * 0.95);
            targetDays = 0;
            targetNote = "N/A";
        }

        // Ensure min < max and all values are positive
        if (entryMin > entryMax) [entryMin, entryMax] = [entryMax, entryMin];
        stop = Math.max(stop, 0);
        target = Math.max(target, 0);

        return {
            type: type,
            confidence: confidence,
            entry: `${entryMin.toLocaleString()} - ${entryMax.toLocaleString()}`,
            target: target.toLocaleString(),
            stopLoss: stop.toLocaleString(),
            targetDays: targetDays,
            targetNote: targetNote,
            reason: reasons.length > 0 ? reasons.slice(0, 3).join(", ") : "Neutral Trend"
        };
    }
}
