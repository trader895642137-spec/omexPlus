
const WATCHER_DEBUG_CONFIG = {
    storageKey: 'watcherOffsetDebugLogs',
    maxEntries: 100,
    maxSize: 250_000, // حدود 500KB در UTF-16
    minInterval: 3000,
};

let watcherDebugLogs = [];
const watcherDebugLastSavedAt = new Map();

try {
    watcherDebugLogs = JSON.parse(
        localStorage.getItem(WATCHER_DEBUG_CONFIG.storageKey) || '[]'
    );

    if (!Array.isArray(watcherDebugLogs)) {
        watcherDebugLogs = [];
    }
} catch {
    watcherDebugLogs = [];
}

const getSafeScalarFields = (obj) => {
    const result = {};

    for (const [key, value] of Object.entries(obj || {})) {
        if (
            typeof value === 'string' ||
            typeof value === 'number' ||
            typeof value === 'boolean' ||
            value === null
        ) {
            result[key] = value;
        }
    }

    return result;
};

export const persistWatcherDebugLog = (strategyGroupInfo) => {
    try {
        const strategyName = strategyGroupInfo.strategyName;
        const now = Date.now();

        // جلوگیری از ذخیره بیش از حد برای هر استراتژی
        if (
            now - (watcherDebugLastSavedAt.get(strategyName) || 0)
            < WATCHER_DEBUG_CONFIG.minInterval
        ) {
            return;
        }

        const positions = strategyGroupInfo.strategyPositions.map(sp => {
            let currentQuantity;
            let strategyQuantity;
            let bestOffsetPrice;

            try {
                currentQuantity = sp.getCurrentPositionQuantity();
                strategyQuantity = sp.getQuantity();
                bestOffsetPrice = sp.getBestOffsetPrice();
            } catch (error) {
                bestOffsetPrice = `ERROR: ${error.message}`;
            }

            return {
                ...getSafeScalarFields(sp),

                matched: sp._watcherPriceMatched,
                marketPrice: sp._watcherMarketPrice,

                currentQuantity,
                strategyQuantity,
                bestOffsetPrice,

                instrumentName: sp.instrumentName,
                isBuy: sp.isBuy,
                isOption: sp.isOption,
            };
        });

        const offset = strategyGroupInfo.offsetProfitOfStrategy || {};

        const entry = {
            timestamp: new Date(now).toISOString(),
            strategyName,
            stockPrice: strategyGroupInfo.stockPrice,

            positions,

            offset: {
                totalCurrentPositionCost: offset.totalCurrentPositionCost,
                totalOffsetGainOfCurrentPositionObj:
                    offset.totalOffsetGainOfCurrentPositionObj,
                profitLossByOffsetOrdersPercent:
                    offset.profitLossByOffsetOrdersPercent,
                unreliableTotalCostOfCurrentPositions:
                    offset.unreliableTotalCostOfCurrentPositions,
                profitPercentOfCurrentPositionsByNearSettlementPrices:
                    offset.profitPercentOfCurrentPositionsByNearSettlementPrices,
            }
        };

        watcherDebugLogs.push(entry);

        // محدودیت تعداد رکوردها
        if (watcherDebugLogs.length > WATCHER_DEBUG_CONFIG.maxEntries) {
            watcherDebugLogs = watcherDebugLogs.slice(
                -WATCHER_DEBUG_CONFIG.maxEntries
            );
        }

        let serialized = JSON.stringify(watcherDebugLogs);

        // محدودیت حجم
        while (
            serialized.length > WATCHER_DEBUG_CONFIG.maxSize &&
            watcherDebugLogs.length > 1
        ) {
            watcherDebugLogs.shift();
            serialized = JSON.stringify(watcherDebugLogs);
        }

        localStorage.setItem(
            WATCHER_DEBUG_CONFIG.storageKey,
            serialized
        );

        watcherDebugLastSavedAt.set(strategyName, now);

    } catch (error) {
        console.error('[WATCHER DEBUG STORAGE ERROR]', error);
    }
};
