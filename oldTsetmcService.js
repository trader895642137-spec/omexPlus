
/*
 * TSETMC legacy MarketWatch client
 *
 * Usage:
 *   import { getListOfTradedAssetsFromOLD_TSETMC } from './tsetmcMarketWatchService.js';
 *
 *   const assets = await getListOfTradedAssetsFromOLD_TSETMC();
 *
 * Returns the same raw shape expected by the existing getAssetsFromTSETMCService:
 *   lva, lvc, ztt, qtc, py, pdv, pcl, blDs[{ qmd, pmd, pmo, qmo }]
 *
 * The service keeps an in-memory snapshot. First call uses MarketWatchInit;
 * subsequent calls use MarketWatchPlus and merge incremental changes.
 */

const BASE_URL = 'https://old.tsetmc.com/tsev2/data/';
const INIT_URL = `${BASE_URL}MarketWatchInit.aspx?h=0&r=0`;
const PLUS_URL = `${BASE_URL}MarketWatchPlus.aspx`;

const DEFAULT_OPTIONS = {
    timeout: 15000,
    headers: {
        Referer: 'https://www.tsetmc.com/',
    },
};

const PRICE_COLUMNS = [
    'insCode', 'isin', 'l18', 'l30', 'heven',
    'pf', 'pc', 'pl', 'tno', 'tvol', 'tval',
    'pmin', 'pmax', 'py', 'eps', 'bvol',
    'visitcount', 'flow', 'cs', 'tmax', 'tmin',
    'z', 'yval', 'predtran', 'buyop', 'cgrvalcot',
];

const PRICE_UPDATE_COLUMNS = [
    'insCode', 'heven', 'pf', 'pc', 'pl',
    'tno', 'tvol', 'tval', 'pmin', 'pmax',
];

const BEST_LIMIT_COLUMNS = [
    'insCode', 'number', 'zo', 'zd',
    'pd', 'po', 'qd', 'qo',
];

const toNumber = value => {
    if (value === '' || value == null) return null;
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
};

function parseCsvRow(row, columns) {
    const values = row.split(',');
    if (values.length !== columns.length) return null;

    return Object.fromEntries(
        columns.map((column, index) => [column, values[index] ?? ''])
    );
}

function parseRows(raw, columns) {
    if (!raw) return [];

    return raw
        .split(';')
        .filter(Boolean)
        .map(row => parseCsvRow(row, columns))
        .filter(Boolean);
}

function parseResponse(raw) {
    const parts = String(raw ?? '').replace(/^\uFEFF/, '').split('@');

    if (parts.length !== 5) {
        throw new Error(
            `Unexpected TSETMC MarketWatch response: expected 5 sections, received ${parts.length}`
        );
    }

    return {
        messages: parts[0],
        marketState: parts[1],
        prices: parts[2],
        bestLimits: parts[3],
        refId: parts[4],
    };
}

function normalizePriceRow(row) {
    const result = { ...row };

    for (const key of [
        'heven', 'pf', 'pc', 'pl', 'tno', 'tvol', 'tval',
        'pmin', 'pmax', 'py', 'eps', 'bvol', 'visitcount',
        'flow', 'tmax', 'tmin', 'z', 'predtran', 'buyop',
    ]) {
        // در ردیف‌های افزایشی ممکن است بعضی ستون‌ها اصلاً وجود نداشته باشند.
        // نباید نبودن آن‌ها باعث پاک شدن مقادیر قبلی شود.
        if (Object.prototype.hasOwnProperty.call(result, key)) {
            result[key] = toNumber(result[key]);
        }
    }

    result.insCode = String(row.insCode);
    return result;
}

function normalizeBestLimit(row) {
    return {
        insCode: String(row.insCode),
        number: toNumber(row.number),
        zo: toNumber(row.zo) ?? 0,
        zd: toNumber(row.zd) ?? 0,
        pd: toNumber(row.pd) ?? 0,
        po: toNumber(row.po) ?? 0,
        qd: toNumber(row.qd) ?? 0,
        qo: toNumber(row.qo) ?? 0,
    };
}

class TsetmcMarketWatchService {
    constructor(options = {}) {
        this.options = {
            ...DEFAULT_OPTIONS,
            ...options,
            headers: {
                ...DEFAULT_OPTIONS.headers,
                ...(options.headers || {}),
            },
        };

        this.instruments = new Map();
        this.bestLimits = new Map();

        this.refId = 0;
        this.h = 0;
        this.initialized = false;
        this.inFlight = null;
        this.lastMessages = [];
        this.lastMarketState = '';
        this.lastUpdateAt = 0;
    }

    async _request(url) {
        const controller = new AbortController();
        const timeoutId = setTimeout(
            () => controller.abort(),
            this.options.timeout
        );

        try {
            const response = await fetch(url, {
                method: 'GET',
                credentials: 'omit',
                cache: 'no-store',
                headers: this.options.headers,
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error(`TSETMC HTTP ${response.status}`);
            }

            return await response.text();
        } finally {
            clearTimeout(timeoutId);
        }
    }

    async _initialize() {
        const raw = await this._request(INIT_URL);
        const response = parseResponse(raw);

        const priceRows = parseRows(response.prices, PRICE_COLUMNS);

        if (!priceRows.length) {
            throw new Error('TSETMC Init returned no instrument price rows.');
        }

        this.instruments.clear();
        this.bestLimits.clear();

        for (const row of priceRows) {
            const instrument = normalizePriceRow(row);
            this.instruments.set(instrument.insCode, instrument);
            this.h = Math.max(this.h, instrument.heven || 0);
        }

        this._mergeBestLimits(response.bestLimits);

        this.refId = toNumber(response.refId) ?? 0;
        this._setMeta(response);
        this.initialized = true;
        this.lastUpdateAt = Date.now();
    }

    _setMeta(response) {
        this.lastMessages = response.messages
            ? response.messages.split(',').filter(Boolean)
            : [];

        if (response.marketState) {
            this.lastMarketState = response.marketState;
        }
    }

    _mergeBestLimits(raw) {
        const rows = parseRows(raw, BEST_LIMIT_COLUMNS);

        for (const rawRow of rows) {
            const row = normalizeBestLimit(rawRow);

            if (row.number == null) continue;

            let levels = this.bestLimits.get(row.insCode);

            if (!levels) {
                levels = new Map();
                this.bestLimits.set(row.insCode, levels);
            }

            // در MarketWatchPlus فقط سطوح تغییرکرده ممکن است ارسال شوند.
            levels.set(row.number, row);
        }
    }

    _mergePrices(raw) {
        if (!raw) return;

        const rows = raw.split(';').filter(Boolean);

        for (const rawRow of rows) {
            const values = rawRow.split(',');

            if (values.length === PRICE_UPDATE_COLUMNS.length) {
                // ردیف افزایشی ۱۰ ستونی برای نماد موجود
                const update = normalizePriceRow(
                    Object.fromEntries(
                        PRICE_UPDATE_COLUMNS.map((column, index) => [
                            column,
                            values[index] ?? '',
                        ])
                    )
                );

                const previous = this.instruments.get(update.insCode);

                if (!previous) {
                    // اطلاعات هویتی نماد جدید در این ردیف وجود ندارد.
                    // برای دریافت آن باید مجدداً Init انجام شود.
                    continue;
                }

                this.instruments.set(update.insCode, {
                    ...previous,
                    ...update,
                });

                this.h = Math.max(this.h, update.heven || 0);
                continue;
            }

            // ردیف کامل نماد جدید ممکن است ۲۳ یا ۲۶ ستونی باشد.
            if (values.length === 26 || values.length === 23) {
                const columns = values.length === 26
                    ? PRICE_COLUMNS
                    : PRICE_COLUMNS.slice(0, 23);

                const row = parseCsvRow(rawRow, columns);

                if (!row) continue;

                const instrument = normalizePriceRow(row);

                this.instruments.set(instrument.insCode, {
                    ...this.instruments.get(instrument.insCode),
                    ...instrument,
                });

                this.h = Math.max(this.h, instrument.heven || 0);
            }
        }
    }

    async _pollPlus() {
        const requestRefId = this.refId;
        const params = new URLSearchParams({
            h: String(this.h),
            r: String(this.refId),
        });

        const raw = await this._request(
            `${PLUS_URL}?${params.toString()}`
        );

        const response = parseResponse(raw);

        this._mergePrices(response.prices);
        this._mergeBestLimits(response.bestLimits);

        const rawRefId = String(response.refId ?? '').trim();

        if (rawRefId !== '' && /^\d+$/.test(rawRefId)) {
            const nextRefId = Number(rawRefId);

            this.refId = nextRefId;
        }

        // console.log('[TSETMC] RefID:', {
        //     requestRefId: this.refId,
        //     responseRefId: response.refId,
        //     storedRefId: this.refId,
        // });

        this._setMeta(response);
        this.lastUpdateAt = Date.now();
    }

    _toRawAssets() {
        const result = [];

        for (const instrument of this.instruments.values()) {
            const levels = this.bestLimits.get(instrument.insCode);

            const blDs = levels
                ? [...levels.values()]
                    .sort((a, b) => a.number - b.number)
                    .map(level => ({
                        number: level.number,
                        qmd: level.qd,
                        pmd: level.pd,
                        pmo: level.po,
                        qmo: level.qo,
                        zo: level.zo,
                        zd: level.zd,
                    }))
                : [];

            result.push({
                insCode: instrument.insCode,

                // سازگار با mapper فعلی OMEX
                lva: instrument.l18,
                lvc: instrument.l30,
                ztt: instrument.tno,
                qtc: instrument.tvol,
                py: instrument.py,
                pdv: instrument.pl,
                pcl: instrument.pc,
                blDs,

                // فیلدهای اضافی
                heven: instrument.heven,
                pf: instrument.pf,
                tval: instrument.tval,
                pmin: instrument.pmin,
                pmax: instrument.pmax,
                eps: instrument.eps,
                bvol: instrument.bvol,
                flow: instrument.flow,
                cs: instrument.cs,
                tmax: instrument.tmax,
                tmin: instrument.tmin,
                z: instrument.z,
            });
        }

        return result;
    }

    async getAssets() {
        // جلوگیری از ارسال هم‌زمان چند درخواست Init/Plus
        if (this.inFlight) {
            await this.inFlight;
            return this._toRawAssets();
        }

        this.inFlight = (async () => {
            if (!this.initialized) {
                await this._initialize();
            } else {
                await this._pollPlus();
            }
        })();

        try {
            await this.inFlight;
            return this._toRawAssets();
        } catch (error) {
            // در صورت خطا، درخواست بعدی از Init شروع می‌شود.
            if (this.initialized) {
                this.initialized = false;
            }

            throw error;
        } finally {
            this.inFlight = null;
        }
    }

    async reset() {
        this.initialized = false;
        this.h = 0;
        this.refId = 0;
        this.instruments.clear();
        this.bestLimits.clear();
        this.lastMessages = [];
        this.lastMarketState = '';
    }

    getStatus() {
        return {
            initialized: this.initialized,
            instrumentCount: this.instruments.size,
            refId: this.refId,
            h: this.h,
            lastUpdateAt: this.lastUpdateAt,
            lastMessages: [...this.lastMessages],
            lastMarketState: this.lastMarketState,
        };
    }
}

// یک نمونه مشترک؛ اطلاعات بین فراخوانی‌ها در حافظه نگهداری می‌شود.
const marketWatchService = new TsetmcMarketWatchService();

export async function getListOfTradedAssetsFromOLD_TSETMC() {
    return marketWatchService.getAssets();
}

export function resetTSETMCMarketWatch() {
    return marketWatchService.reset();
}

export function getTSETMCMarketWatchStatus() {
    return marketWatchService.getStatus();
}

export { TsetmcMarketWatchService };
