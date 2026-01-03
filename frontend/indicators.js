class Indicators {
    static calculateRSI(prices, period = 14) {
        if (!prices || prices.length < period + 1) return 50;

        // Use closing prices
        const closes = prices.map(p => p.close || p.price);

        let gains = 0;
        let losses = 0;

        // Init average gain/loss
        for (let i = 1; i <= period; i++) {
            const change = closes[i] - closes[i - 1];
            if (change > 0) gains += change;
            else losses += Math.abs(change);
        }

        let avgGain = gains / period;
        let avgLoss = losses / period;

        let rsi = 0;

        // Smoothed RS
        for (let i = period + 1; i < closes.length; i++) {
            const change = closes[i] - closes[i - 1];
            const gain = change > 0 ? change : 0;
            const loss = change < 0 ? Math.abs(change) : 0;

            avgGain = (avgGain * (period - 1) + gain) / period;
            avgLoss = (avgLoss * (period - 1) + loss) / period;
        }

        const rs = avgGain / avgLoss;
        rsi = 100 - (100 / (1 + rs));

        return isNaN(rsi) ? 50 : rsi;
    }

    static calculateEMA(values, period) {
        if (!values || values.length === 0) return 0;
        const k = 2 / (period + 1);
        let ema = values[0];
        // Standard EMA calc
        // For accurate results, should ideally start with SMA, but first val is ok for long series
        for (let i = 1; i < values.length; i++) {
            ema = values[i] * k + ema * (1 - k);
        }
        return ema;
    }

    static calculateEMAArray(values, period) {
        if (!values || values.length === 0) return [];
        const k = 2 / (period + 1);
        const emaArray = [values[0]];
        for (let i = 1; i < values.length; i++) {
            emaArray.push(values[i] * k + emaArray[i - 1] * (1 - k));
        }
        return emaArray;
    }

    static calculateMACD(prices) {
        if (!prices || prices.length < 26) return { macd: 0, signal: 0, histogram: 0 };
        const closes = prices.map(p => p.close || p.price);

        const ema12 = this.calculateEMAArray(closes, 12);
        const ema26 = this.calculateEMAArray(closes, 26);

        const macdLine = [];
        for (let i = 0; i < closes.length; i++) {
            macdLine.push(ema12[i] - ema26[i]);
        }

        // Signal line is 9-day EMA of MACD line
        // We need the last 9 values of MACD line primarily
        // But to be accurate we run EMA on the macdLine
        const signalLine = this.calculateEMAArray(macdLine, 9);

        const lastIndex = closes.length - 1;

        // Safety check
        if (lastIndex < 0 || !macdLine[lastIndex] || !signalLine[lastIndex]) {
            return { macd: 0, signal: 0, histogram: 0 };
        }

        return {
            macd: macdLine[lastIndex],
            signal: signalLine[lastIndex],
            histogram: macdLine[lastIndex] - signalLine[lastIndex]
        };
    }

    static calculateMA(prices, period) {
        if (!prices || prices.length < period) return 0;
        const slice = prices.slice(prices.length - period);
        const sum = slice.reduce((a, b) => a + (b.close || b.price), 0);
        return sum / period;
    }

    static calculateVol(prices, period = 20) {
        if (!prices || prices.length < period) return 0;
        const slice = prices.slice(prices.length - period);
        const sum = slice.reduce((a, b) => a + (b.volume || 0), 0);
        return sum / period;
    }

    static getIchimoku(prices) {
        // Tenkan-sen (9), Kijun-sen (26), Senkou Span B (52)
        // Needs High/Low history
        if (!prices || prices.length < 52) return { signal: 'NEUTRAL', passed: false };

        const getHighLow = (period) => {
            const slice = prices.slice(prices.length - period);
            const highs = slice.map(p => p.high);
            const lows = slice.map(p => p.low);
            return {
                high: Math.max(...highs),
                low: Math.min(...lows)
            };
        };

        const tenkanHL = getHighLow(9);
        const tenkan = (tenkanHL.high + tenkanHL.low) / 2;

        const kijunHL = getHighLow(26);
        const kijun = (kijunHL.high + kijunHL.low) / 2;

        const lastClose = prices[prices.length - 1].close;

        // Basic signal: Price > Cloud (simplified to Price > Kijun for now)
        // Or Tenkan > Kijun (Golden Cross)
        if (lastClose > kijun && tenkan > kijun) return { signal: 'BULLISH', passed: true };
        if (lastClose < kijun && tenkan < kijun) return { signal: 'BEARISH', passed: true };

        return { signal: 'NEUTRAL', passed: true };
    }

    static calculateATR(data, period = 14) {
        if (!data || data.length < period + 1) return 0;

        let tr = [];
        for (let i = 1; i < data.length; i++) {
            const high = data[i].high || data[i].match_highest || 0;
            const low = data[i].low || data[i].match_lowest || 0;
            const closePrev = data[i - 1].close || data[i - 1].match_match_price || data[i - 1].price || 0;

            const tr1 = high - low;
            const tr2 = Math.abs(high - closePrev);
            const tr3 = Math.abs(low - closePrev);

            tr.push(Math.max(tr1, tr2, tr3));
        }

        // Standard ATR is smoothed. First value is SMA, subsequent are smoothed.
        let atr = 0;
        // SMA for first 'period' elements as initial ATR
        for (let i = 0; i < period && i < tr.length; i++) {
            atr += tr[i];
        }
        atr /= period;

        // Smoothing for the rest
        for (let i = period; i < tr.length; i++) {
            atr = ((atr * (period - 1)) + tr[i]) / period;
        }

        return atr;
    }
}
