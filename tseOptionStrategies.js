import {moment} from './jalali-moment.browser.js'

import './hookFetch.js'
import './desktopNotificationCheck.js'


import { COMMISSION_FACTOR,isTaxFree,getCommissionFactor,mainTotalOffsetGainCalculator,getNearSettlementPrice,totalCostCalculator as totalCostCalculatorCommon, hasGreaterRatio, calculateOptionMargin, settlementProfitCalculator, settlementGainCalculator, showNotification, someOfNokoolGainCalculator, isHourMinGreaterThan, profitPercentCalculator, ETF_LIST, isBuyQueue, findClosestPrice } from './common.js';
import { findBreakevenList } from './findBreakevens.js';
import { generateObjConfigByText, isStrategyIgnored } from './ignoreRule.js';
import { getListOfTradedAssetsFromTSETMC } from './tsetmcService.js';


import {
    initSyntheticMarketMonitor
} from "./synthetic-market-monitor.js";
import { getListOfTradedKalaAssetsFromOmex } from './omexKalaService.js';
import { getListOfTradedAssetsFromOLD_TSETMC } from './oldTsetmcService.js';




// https://github.com/turuslan/HackTimer/blob/master/HackTimer.min.js
(function(s) {
    var w, f = {}, o = window, l = console, m = Math, z = 'postMessage', x = 'HackTimer.js by turuslan: ', v = 'Initialisation failed', p = 0, r = 'hasOwnProperty', y = [].slice, b = o.Worker;
    function d() {
        do {
            p = 0x7FFFFFFF > p ? p + 1 : 0
        } while (f[r](p));
        return p
    }
    if (!/MSIE 10/i.test(navigator.userAgent)) {
        try {
            s = o.URL.createObjectURL(new Blob(["var f={},p=postMessage,r='hasOwnProperty';onmessage=function(e){var d=e.data,i=d.i,t=d[r]('t')?d.t:0;switch(d.n){case'a':f[i]=setInterval(function(){p(i)},t);break;case'b':if(f[r](i)){clearInterval(f[i]);delete f[i]}break;case'c':f[i]=setTimeout(function(){p(i);if(f[r](i))delete f[i]},t);break;case'd':if(f[r](i)){clearTimeout(f[i]);delete f[i]}break}}"]))
        } catch (e) {}
    }
    if (typeof (b) !== 'undefined') {
        try {
            w = new b(s);
            o.setInterval = function(c, t) {
                var i = d();
                f[i] = {
                    c: c,
                    p: y.call(arguments, 2)
                };
                w[z]({
                    n: 'a',
                    i: i,
                    t: t
                });
                return i
            }
            ;
            o.clearInterval = function(i) {
                if (f[r](i))
                    delete f[i],
                    w[z]({
                        n: 'b',
                        i: i
                    })
            }
            ;
            o.setTimeout = function(c, t) {
                var i = d();
                f[i] = {
                    c: c,
                    p: y.call(arguments, 2),
                    t: !0
                };
                w[z]({
                    n: 'c',
                    i: i,
                    t: t
                });
                return i
            }
            ;
            o.clearTimeout = function(i) {
                if (f[r](i))
                    delete f[i],
                    w[z]({
                        n: 'd',
                        i: i
                    })
            }
            ;
            w.onmessage = function(e) {
                var i = e.data, c, n;
                if (f[r](i)) {
                    n = f[i];
                    c = n.c;
                    if (n[r]('t'))
                        delete f[i]
                }
                if (typeof (c) == 'string')
                    try {
                        c = new Function(c)
                    } catch (k) {
                        l.log(x + 'Error parsing callback code string: ', k)
                    }
                if (typeof (c) == 'function')
                    c.apply(o, n.p)
            }
            ;
            w.onerror = function(e) {
                l.log(e)
            }
            ;
            l.log(x + 'Initialisation succeeded')
        } catch (e) {
            l.log(x + v);
            l.error(e)
        }
    } else
        l.log(x + v + ' - HTML5 Web Worker is not supported')
}
)('HackTimerWorker.min.js');

// TODO: place in CONSTS
const cSize =1000;
const baseQuantity = 10 * cSize;

const CONSTS = {

    DEFAULTS: {
        MIN_VOL: 0,
    },

    COMMISSION_FACTOR: {
        OPTION: {
            BUY: 0.00103,
            SELL: 0.00103,
            SETTLEMENT: {
                BUY: 0.0005,
                SELL: 0.0055,
                TAX_FREE_SELL: 0.0005,
            }
        },
        STOCK: {
            BUY: 0.003712,
            SELL: 0.0088,
            TAX_FREE_SELL: 0.0005,
        },
        ETF: {
            BUY: 0.00116,
            SELL: 0.001875
        }
    },
    PRICE_TYPE: {
        BEST_PRICE: "BEST_PRICE",
        LAST_PRICE: "LAST_PRICE",
    },
    i18n: {
        BEST_PRICE: "سرخط",
        LAST_PRICE: "آخرین"
    }
}


export const STRATEGY_DIRECTION = Object.freeze({
    BULLISH: 'bullish',
    BEARISH: 'bearish',
    NEUTRAL: 'neutral',
    RISK_FREE_BUS: 'riskFreeBUS',
    RISK_FREE_BES: 'riskFreeBES',
    RISK_FREE_NUT: 'riskFreeNUT',
});

let notifiedStrategyList = [];
let isSilentModeActive = false;
let tempIgnoredNotifList = [];
const isETF = (symbol) => ETF_LIST.some(_etfName => symbol === _etfName);

let prevListSymbolMap = {};

let generalConfig = {
    max_time_to_settlement: 60 * 24 * 3600000,
    expectedProfitPerMonth: 0.06,
    minProfitToFilter: 0.006,
    BUCSSOptionListIgnorer: ({option, minVol}) => {
        return (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض')  )
    }
    ,
    BECSSOptionListIgnorer: ({option, minVol}) => {
        return (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض') )
    },
    BUPSOptionListIgnorer: ({option, minVol}) => {
        return (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ط')  )
    }
}









const isProfitEnough = ({ strategy, profitPercent, profitPercentAtSettlement }) => {

    if (strategy.isProfitEnough) return true;

    profitPercent = Math.max(
        ...[profitPercent, profitPercentAtSettlement]
            .filter(Number.isFinite)
    );

    if (!Number.isFinite(profitPercent) || profitPercent < 0) return false;

    if (
        profitPercent <
        (strategy.minProfitToFilter ?? generalConfig.minProfitToFilter)
    ) {
        return false;
    }

    const percentPerMonth = calcPercentPerMoth(strategy, profitPercent);

    if (percentPerMonth === null) {
        console.error(
            'مقدار settlementTimeDiff ندارد',
            strategy.option.settlementTimeDiff
        );
        return false;
    }

    return percentPerMonth >
        (strategy.expectedProfitPerMonth ?? generalConfig.expectedProfitPerMonth);
};





const calcOffsetGainOfPositions = ({ strategyPositions, stockPrice }) => {
    return mainTotalOffsetGainCalculator({
        strategyPositions,
        getBestPriceCb: (_strategyPosition) => getNearSettlementPrice({ strategyPositions,strategyPosition: _strategyPosition, stockPrice }),
        getReservedMargin: _strategyPosition => {
            return (_strategyPosition.getRequiredMargin ? (_strategyPosition.getRequiredMargin() * _strategyPosition.getQuantity()):0) || 0;
        }
    });
}


const setPrivateIgnoreListText = (text) => {

    const textarea = document.querySelector(
        '.amin-filter-cnt textarea.amin-ignoreList.amin-ignoreList--private'
    );

    if (textarea) {
        textarea.value = text;
    }
}


const getIgnoreStrategyNames = ()=>{

     const privateIgnoreListText =
            document.querySelector(
                '.amin-filter-cnt textarea.amin-ignoreList.amin-ignoreList--private'
            )?.value || '';
    
        const generalIgnoreListText = getGeneralIgnoreText() || '';
    
        const ignoreListText = `${privateIgnoreListText} ${generalIgnoreListText}`.trim();
    
        if (!ignoreListText) {
            return [];
        }


        return generateObjConfigByText(ignoreListText)
}



const showNotificationForOpportunities = (opportunities) => {
    const foundSpecialProfit = opportunities.find(o => o.hasSpecialProfit);
    const foundFreeRiskProfit = opportunities.find(o => o.hasFreeRiskProfit);

    // اولویت با سود ویژه
    const opportunity = foundSpecialProfit || foundFreeRiskProfit;

    if (opportunity) {
        const strategyFullName =
            `${opportunity.strategyTypeTitle}@${opportunity.positions
                .map(opt => opt.symbol)
                .join('-')}`;

        showNotification({
            title: foundSpecialProfit ? 'سود ویژه' : 'سود فری‌ریسک',
            body: `${opportunity.strategyTypeTitle}@${opportunity.name} %${(
                opportunity.profitPercent * 100
            ).toFixed()}`,
            copyToClipboardText: strategyFullName,
            tag: 'profit',
        });

        console.log(strategyFullName);
    } else {
        showNotification({
            title: 'سود فیلتر',
            tag: 'profit'
        });
    }
};



const checkProfitsAnNotif = ({ sortedStrategies }) => {

    if (isSilentModeActive) {
        return;
    }

    const getMaxProfitPercent = strategy => Math.max(
        Number.isFinite(strategy.profitPercent) ? strategy.profitPercent : -Infinity,
        Number.isFinite(strategy.profitPercentAtSettlement) ? strategy.profitPercentAtSettlement : -Infinity
    );

    const foundStrategy = sortedStrategies.find(strategy =>
        strategy.expectedProfitNotif && getMaxProfitPercent(strategy) > 0
    );

    if (!foundStrategy)
        return;

    const filterSymbolList = getFilterSymbols();
    const ignoreStrategyList = getIgnoreStrategyNames();

    const opportunities = sortedStrategies.filter(strategy => {

        if (!strategy.expectedProfitNotif)
            return false;

        if (tempIgnoredNotifList.includes(strategy.name))
            return false;

        const profitPercent = getMaxProfitPercent(strategy);

        if (profitPercent <= 0)
            return false;

        if (filterSymbolList.length &&
            !filterSymbolList.some(filteredSymbol => strategy.name.includes(filteredSymbol)))
            return false;

        if (isStrategyIgnored(strategy, ignoreStrategyList))
            return false;

        return true;
    });

    if (!opportunities.length)
        return;

    notifiedStrategyList = [].concat(opportunities);

    showNotificationForOpportunities(opportunities);
};



const configsToHtmlTitle = ({strategyName, strategySubName, priceType, min_time_to_settlement, max_time_to_settlement, minStockPriceDistanceInPercent, maxStockPriceDistanceInPercent, minVol, customLabels}) => {

    const _priceType = CONSTS.i18n[priceType];
    const minToSettlement = min_time_to_settlement && ("minD:" + (min_time_to_settlement / 3600000 / 24).toFixed(0));
    const maxToSettlement = max_time_to_settlement && max_time_to_settlement !== Infinity && ("maxD:" + (max_time_to_settlement / 3600000 / 24).toFixed(0));
    const _minStockPriceDistanceInPercent = typeof minStockPriceDistanceInPercent !== 'undefined' && minStockPriceDistanceInPercent !== null && minStockPriceDistanceInPercent !== -Infinity && `coverMin:${((minStockPriceDistanceInPercent) * 100).toFixed(0)}%`;
    const _maxStockPriceDistanceInPercent = maxStockPriceDistanceInPercent && maxStockPriceDistanceInPercent !== Infinity && `coverMax:${((maxStockPriceDistanceInPercent) * 100).toFixed(0)}%`;

    return `
        <h5 style="margin:2px">${strategyName} ${strategySubName ? strategySubName : ''} ${_priceType}</h5> 
        <div  style="font-size: 12px;">${[_minStockPriceDistanceInPercent, _maxStockPriceDistanceInPercent].filter(Boolean).join(" - ")} ${customLabels?.length ? customLabels.map(labelInfo => labelInfo.label + ':' + labelInfo.value).join(" - ") : ''}</div>
        <div  style="font-size: 12px;">${[minToSettlement, maxToSettlement].filter(Boolean).join(" - ")}</div>`

}

const htmlStrategyListCreator = ({ strategyList, title, expectedProfitNotif }) => {
    const hasStrategies = strategyList?.length > 0;

    const hasSpecialProfit = strategyList.some(s => s.hasSpecialProfit);
    const hasFreeRiskProfit = strategyList.some(s => s.hasFreeRiskProfit);

    return `
        <div
            class="strategy-filter-list-cnt ${expectedProfitNotif ? 'expected-profit' : ''} ${expectedProfitNotif && hasStrategies ? 'has-expected-profit' : ''}"
            data-base-strategy-type="${strategyList[0]?.strategyTypeTitle ?? ''}"
        >
            <div class="strategy-filter-list-title ${expectedProfitNotif ? 'expected-profit-title' : ''}">
                ${title}
            </div>

            <div class="strategy-filter-list-content
                ${expectedProfitNotif ? 'expected-profit-content' : ''}
                ${expectedProfitNotif && hasStrategies ? 'has-expected-profit-border' : ''}
                ${hasSpecialProfit ? 'has-special-profit' : ''}
                ${hasFreeRiskProfit ? 'has-free-risk-profit' : ''}"
            >
                ${strategyList.map(_strategyObj => {
                    const strategyFullSymbolNames = _strategyObj.positions
                        .map(opt => opt.symbol)
                        .join('-');

                    return `
                        <div class="strategy-item">
                            <span
                                class="strategy-name"
                                data-base-strategy-type="${_strategyObj.strategyTypeTitle}"
                                data-base-strategy-full-symbol-names="${strategyFullSymbolNames}"
                            >${_strategyObj.name}</span>

                            <span class="strategy-profit ${_strategyObj.profitPercent > 0 ? 'profit-positive' : 'profit-negative'}">
                                %${(_strategyObj.profitPercent * 100).toFixed(1)}
                            </span>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
};

const parseStringToNumber = (str) => {
    str = str.trim().replace(/,/g, '');

    let number = parseFloat(str);

    if (str.endsWith('M') || str.endsWith('m')) {
        number *= 1e6;
    } else if (str.endsWith('B') || str.endsWith('b')) {
        number *= 1e9;
    }

    return number;
};

const convertStringToInt = (stringNumber) => {
    if (!stringNumber)
        return NaN
    return parseInt(stringNumber.replaceAll(',', '').trim());
}

const createStrategyName = (options) => {
    let prevOptionSymBolWithoutDigits;
    return `${options.map(_option => {
        
        const symbolWithoutDigits = _option.symbol.replace(/[0-9]/g, '');
        if (prevOptionSymBolWithoutDigits === symbolWithoutDigits) {
            return _option.symbol.replace(symbolWithoutDigits, '');
        } else {
            prevOptionSymBolWithoutDigits = symbolWithoutDigits;
            return _option.symbol
        }
    }
    ).join('-')}`
}

const getAllPossibleStrategiesSorted = (_enrichedList) => {
    let allPossibleStrategies = _enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean);

    allPossibleStrategies = allPossibleStrategies.sort( (strategyObjA, strategyObjB) => {
        if (strategyObjA.profitPercent < strategyObjB.profitPercent) {
            return 1;
        } else if (strategyObjA.profitPercent > strategyObjB.profitPercent) {
            return -1;
        }
        // a must be equal to b
        return 0;
    }
    )

    return allPossibleStrategies;

}

const isTaxFreeStock = (option) => {
    
    return ETF_LIST.some(taxFreeSymbol => option.optionDetails.stockSymbolDetails.symbol === taxFreeSymbol)
}

const getSettlementCommission = ({option, positionSide, settlementOn}) => {

    // settlementOn STOCK|OPTION

    if (option.isCall) {

        if (positionSide === 'BUY') {
            return settlementOn === 'OPTION' ? CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.BUY : CONSTS.COMMISSION_FACTOR.STOCK.BUY;
        } else if (positionSide === 'SELL') {
            const settlementOnOption = isTaxFreeStock(option) ? CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.TAX_FREE_SELL : CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.SELL;
            return settlementOn === 'OPTION' ? settlementOnOption : isETF(option.optionDetails.stockSymbolDetails.symbol) ? CONSTS.COMMISSION_FACTOR.ETF.SELL : CONSTS.COMMISSION_FACTOR.STOCK.SELL;
        }

    }

    if (option.isPut) {
        if (positionSide === 'BUY') {
            const settlementOnOption = isTaxFreeStock(option) ? CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.TAX_FREE_SELL : CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.SELL;
            return settlementOn === 'OPTION' ? settlementOnOption : CONSTS.COMMISSION_FACTOR.STOCK.SELL;

        } else if (positionSide === 'SELL') {
            return settlementOn === 'OPTION' ? CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.BUY : CONSTS.COMMISSION_FACTOR.STOCK.BUY;

        }

    }

}

// const getSettlementCommission = (option, positionSide) => {

//     if (option.isCall) {
//         return positionSide === 'BUY' ? CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.BUY : isTaxFreeStock(option) ? CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.TAX_FREE_SELL : CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.SELL
//     }

//     if (option.isPut) {
//         return positionSide === 'SELL' ? CONSTS.COMMISSION_FACTOR.STOCK.BUY : isTaxFreeStock(option) ? CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.TAX_FREE_SELL : CONSTS.COMMISSION_FACTOR.OPTION.SETTLEMENT.SELL
//     }

// }

const getPriceOfAsset = ({asset, priceType, sideType}) => {
   
    return priceType === CONSTS.PRICE_TYPE.LAST_PRICE ? asset.last : priceType === CONSTS.PRICE_TYPE.BEST_PRICE ? sideType === 'BUY' ? asset.bestSell : asset.bestBuy : 0;
}

const totalCostCalculator = ({buyOptions, buyStocks, sellOptions, priceType}) => {


    const totalBuyCost = [buyOptions, buyStocks].filter(Boolean).flatMap(list => list).reduce( (_totalBuyCost, asset) => {

        const price = getPriceOfAsset({
            asset,
            priceType,
            sideType: 'BUY'
        });

        if (!price)
            return (_totalBuyCost + Infinity)
        return _totalBuyCost + ((price) * (1 + getCommissionFactor(asset).BUY));
    }
    , 0);

    const totalSellCost = sellOptions.reduce( (_totalSellCost, asset) => {

        const price = getPriceOfAsset({
            asset,
            priceType,
            sideType: 'SELL'
        });

        if (!price)
            return (_totalSellCost + Infinity)

        return _totalSellCost + (price / (1 + getCommissionFactor(asset).SELL));
    }
    , 0);
    return totalSellCost - totalBuyCost
}

const totalSettlementGain = (positionInfoList) => {

    return positionInfoList.reduce( (_totalSettlementGain, positionInfo) => {

        const option = positionInfo.option;
        const positionSide = positionInfo.positionSide;
        const choosePriceType = positionInfo.choosePriceType;
        const strikePrice = option.optionDetails.strikePrice;
        const stockPrice = option.optionDetails.stockSymbolDetails.last;

        const settlementOn = choosePriceType === 'MIN' ? (strikePrice < stockPrice ? "OPTION" : "STOCK") : choosePriceType === 'MAX' ? (strikePrice > stockPrice ? "OPTION" : "STOCK") : "OPTION"
        const settlementPrice = settlementOn === "OPTION" ? strikePrice : stockPrice;
        const _getCommissionFactor = (_positionSide) => (1 + getSettlementCommission({
            option,
            positionSide: _positionSide,
            settlementOn
        }))

        if (option.isCall) {

            if (positionSide === 'BUY') {

                const commissionFactor = _getCommissionFactor(positionSide);

                return _totalSettlementGain - (settlementPrice * commissionFactor);

            } else if (positionSide === 'SELL') {

                const commissionFactor = _getCommissionFactor(positionSide);

                return _totalSettlementGain + (settlementPrice / commissionFactor)
            }
        } else if (option.isPut) {
            if (positionSide === 'BUY') {

                const commissionFactor = _getCommissionFactor(positionSide);

                return _totalSettlementGain + (settlementPrice / commissionFactor);

            } else if (positionSide === 'SELL') {

                const commissionFactor = _getCommissionFactor(positionSide);

                return _totalSettlementGain - (settlementPrice * commissionFactor)
            }

        }

    }
    , 0)

}

// const totalSettlementGain = ({ buyOption, sellOption, choosePriceType }) => {

//     if ((!buyOption || buyOption.isCall) && (!sellOption || sellOption.isCall)) {

//         const sellPrice = choosePriceType === 'MIN' ? Math.min(sellOption.optionDetails.strikePrice, sellOption.optionDetails.stockSymbolDetails.last) : sellOption.optionDetails.strikePrice;
//         const sellGainWithCommission = (sellPrice / (1 + getSettlementCommission({option:sellOption, positionSide:'SELL', settlementOn:"OPTION"})))

//         return sellGainWithCommission - (buyOption ? (buyOption.optionDetails.strikePrice * (1 + getSettlementCommission({option:buyOption, positionSide:'BUY', settlementOn:"OPTION"}))) : 0);

//     } else if ((!buyOption || buyOption.isPut) && (!sellOption || sellOption.isPut)) {
//         const buyPrice = choosePriceType === 'MAX' ? Math.max(sellOption.optionDetails.strikePrice, sellOption.optionDetails.stockSymbolDetails.last) : sellOption.optionDetails.strikePrice;

//         const buyCostWithCommission = buyPrice * (1 + getSettlementCommission({option:sellOption, positionSide:'SELL', settlementOn:"OPTION"}));
//         return (buyOption ? (buyOption.optionDetails.strikePrice * (1 + getSettlementCommission({option:buyOption, positionSide:'BUY', settlementOn:"OPTION"}))) : 0) - buyCostWithCommission

//     }

// }




const calcBOXStrategies = (list, {priceType, expectedProfitPerMonth,
     min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
     minVol=CONSTS.DEFAULTS.MIN_VOL,
     minProfitToFilter, 
     filteredList,
            optionsGroupedByStock,
     expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = []
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض') )
                    return option


                const optionPrice = getPriceOfAsset({
                        asset: option,
                        priceType,
                        sideType: 'BUY'
                });

                if(optionPrice===0) return option

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => _option.symbol !== option.symbol && _option.symbol.startsWith('ض')  && _option.optionDetails?.strikePrice > option.optionDetails?.strikePrice);

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, higherStrikeOption) => {



                    const higherStrikeOptionPrice = getPriceOfAsset({
                        asset: higherStrikeOption,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(higherStrikeOptionPrice===0) return _allPossibleStrategies


                    const sameLowStrikePut = optionListOfSameDate.find(__option => __option.symbol === option.symbol.replace('ض', 'ط')  && __option.bestBuy);
                    const sameHighStrikePut = optionListOfSameDate.find(__option => __option.symbol === higherStrikeOption.symbol.replace('ض', 'ط')  && __option.bestSell);

                  

                    if (!sameLowStrikePut || !sameHighStrikePut)
                        return _allPossibleStrategies
                   

                    const sameLowStrikePutPrice = getPriceOfAsset({
                        asset: sameLowStrikePut,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sameLowStrikePutPrice===0) return _allPossibleStrategies



                    const sameHighStrikePutPrice = getPriceOfAsset({
                        asset: sameHighStrikePut,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(sameHighStrikePutPrice===0) return _allPossibleStrategies





                    const strategyPositions = [
                        {
                            ...option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...higherStrikeOption,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...sameLowStrikePut,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...sameHighStrikePut,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        }
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });



                    const offsetPrice =  Math.max(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;
                    
                    
                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});;
                    

                    const profitPercent = profit / Math.abs(totalCost);

                    const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})

                    const profitOfSettlement = totalCost + settlementGain;
                    const profitPercentOfSettlement = profitOfSettlement / Math.abs(totalCost);

                    if(profitPercentOfSettlement<-0.20) return _allPossibleStrategies
                    
                    const strategyObj = {
                        // TODO:remove option prop
                        option: {
                            ...option
                        },
                        positions:[option,higherStrikeOption, sameLowStrikePut,sameHighStrikePut],
                        strategyTypeTitle: "BOX",
                        strategyPositions,
                        currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        isWholeProfitable:profit>=0, 
                        settlementTimeDiff : option.settlementTimeDiff,
                        name: createStrategyName([option, higherStrikeOption]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                // allPossibleStrategies = allPossibleStrategies.sort((strategyObjA, strategyObjB) => {
                //     if (strategyObjA.profitPercent < strategyObjB.profitPercent) {
                //         return 1;
                //     } else if (strategyObjA.profitPercent > strategyObjB.profitPercent) {
                //         return -1;
                //     }
                //     // a must be equal to b
                //     return 0;
                // }
                // )

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }
    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BOX",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_NUT,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BOX",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}


const calcBOX_BUPS_BECSStrategies = (list, {priceType, expectedProfitPerMonth,
    minProfitToFilter, 
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    

    let enrichedList = []
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ط'))
                    return option


                const optionPrice = getPriceOfAsset({
                        asset: option,
                        priceType,
                        sideType: 'BUY'
                });

                if(optionPrice===0) return option

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => _option.symbol !== option.symbol && _option.symbol.startsWith('ط')  && _option.optionDetails?.strikePrice > option.optionDetails?.strikePrice);

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, higherStrikeOption) => {


                    const higherStrikeOptionPrice = getPriceOfAsset({
                        asset: higherStrikeOption,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(higherStrikeOptionPrice===0) return _allPossibleStrategies

                    const sameLowStrikeCall = optionListOfSameDate.find(__option => __option.symbol === option.symbol.replace('ط', 'ض')  && __option.bestBuy);
                    const sameHighStrikeCall = optionListOfSameDate.find(__option => __option.symbol === higherStrikeOption.symbol.replace('ط', 'ض')  && __option.bestSell);
                    
                    if (!sameLowStrikeCall || !sameHighStrikeCall)
                        return _allPossibleStrategies

                    const sameLowStrikeCallPrice = getPriceOfAsset({
                        asset: sameLowStrikeCall,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sameLowStrikeCallPrice===0) return _allPossibleStrategies


                    const sameHighStrikeCallPrice = getPriceOfAsset({
                        asset: sameHighStrikeCall,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(sameHighStrikeCallPrice===0) return _allPossibleStrategies









                    const diffOfBUPS_Strikes = higherStrikeOption.optionDetails.strikePrice - option.optionDetails.strikePrice;
                    const diffOfBECS_Strikes = sameHighStrikeCall.optionDetails.strikePrice - sameLowStrikeCall.optionDetails.strikePrice;


                    const strategyPositions = [
                        {
                            ...option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...higherStrikeOption,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => diffOfBUPS_Strikes
                        },
                        {
                            ...sameLowStrikeCall,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => diffOfBECS_Strikes
                        },
                        {
                            ...sameHighStrikeCall,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        }
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });
                    
                   

                    const offsetPrice = Math.max(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;

                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});;
                    

                    const profitPercent = profit  /  Math.abs(totalCost);










                    const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})

                    const profitOfSettlement = totalCost + settlementGain;
                    const profitPercentOfSettlement = profitOfSettlement / Math.abs(totalCost);

                    if(profitPercentOfSettlement<-0.20) return _allPossibleStrategies

                    
                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, higherStrikeOption,sameHighStrikeCall,sameLowStrikeCall],
                        strategyTypeTitle: "BOX_BUPS_BECS",
                        strategyPositions,
                        currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        isWholeProfitable:profit>=0, 
                        name: createStrategyName([option, higherStrikeOption]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

              

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }
    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BOX_BUPS_BECS",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_NUT,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BOX_BUPS_BECS",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}


const calcLongGUTS_STRANGLEStrategies = (list, {priceType, expectedProfitPerMonth, 
    minProfitToFilter,
    settlementGainChoosePriceType="MIN", strategySubName,
    filteredList,
    optionsGroupedByStock, 
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceDistanceFromHigherStrikeInPercent=-Infinity, maxStockPriceDistanceFromHigherStrikeInPercent=Infinity, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {


   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

               
                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض') )
                    return option

                const putList = optionListOfSameDate.filter(_option => {

               

                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ط') )
                        return false
                   


                    return true

                }
                );

                let allPossibleStrategies = putList.reduce( (_allPossibleStrategies, _option) => {




                




                    const strategyPositions = [
                        {
                            ...option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ..._option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                    ]

                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });
                    let stockPriceToHighSarBeSarPercent,stockPriceToLowSarBeSarPercent,lowBreakeven,highBreakeven;
                    if(breakevenList?.length){
                        lowBreakeven = Math.min(...breakevenList);
                        highBreakeven = Math.max(...breakevenList);
                        stockPriceToLowSarBeSarPercent = (lowBreakeven / option.optionDetails.stockSymbolDetails.last) - 1;
                        stockPriceToHighSarBeSarPercent = (highBreakeven / option.optionDetails.stockSymbolDetails.last) - 1;

                    }




                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    // const offsetPrice = (option.strikePrice + _option.strikePrice)/2;
                    const offsetPrice = _option.optionDetails?.stockSymbolDetails?.close;


                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});



                    const profitPercent = profit / Math.abs(totalCost);


                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option],
                        strategyTypeTitle: "LongGUTS_STRANGLE",

                        strategyPositions,
                        currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        

                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        isWholeProfitable : !breakevenList?.length,
                        stockPriceToLowSarBeSarPercent,
                        stockPriceToHighSarBeSarPercent,
                        lowBreakeven,
                        highBreakeven,
                        name: createStrategyName([option, _option]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "LongGUTS_STRANGLE",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_NUT,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "LongGUTS_STRANGLE",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && minStockPriceDistanceFromHigherStrikeInPercent !== null && minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                label: "minToHigh",
                value: `${((minStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof maxStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && maxStockPriceDistanceFromHigherStrikeInPercent !== null && maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                label: "maxToHigh",
                value: `${((maxStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, ].filter(Boolean),
            minVol
        })
    }

}


const calcShortGUTSStrategies = (list, {priceType,minProfitToFilter, expectedProfitPerMonth, settlementGainChoosePriceType="MIN",
     strategySubName, callListIgnorer, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
     minStockPriceToLowBreakevenPercent=-Infinity, maxStockPriceToLowBreakevenPercent=Infinity, 
     minStockPriceToHighBreakevenPercent=-Infinity, maxStockPriceToHighBreakevenPercent=0, 
     minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    const filteredList = list.filter(item => {
        if (!item.isOption)
            return
        const settlementTimeDiff = item.settlementTimeDiff;
        return settlementTimeDiff > min_time_to_settlement && settlementTimeDiff < max_time_to_settlement
    }
    )

    const optionsGroupedByStock = Object.groupBy(filteredList, ({optionDetails}) => optionDetails.stockSymbol);

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (callListIgnorer && callListIgnorer({
                    option,
                    minVol
                }))
                    return option

                const sellingCallPrice = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'SELL'
                });

                if (sellingCallPrice === 0) return option


                const putListWithHigherStrikePriceThanStock = optionListOfSameDate.filter(_option => {


                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false


                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ط') )
                        return false
                    if (_option.optionDetails?.strikePrice <= _option.optionDetails.stockSymbolDetails.last)
                        return false

                    
                    return true

                }
                );

                let allPossibleStrategies = putListWithHigherStrikePriceThanStock.reduce( (_allPossibleStrategies, _option) => {

                    

                     const sellingPutPrice = getPriceOfAsset({
                        asset: _option,
                        priceType,
                        sideType: 'SELL'
                    });

                    if (sellingPutPrice === 0) return _allPossibleStrategies



                    if (
                        hasGreaterRatio({
                            num1: sellingCallPrice,
                            num2: sellingPutPrice,
                            properRatio: 20
                        })
                    ) {
                        return _allPossibleStrategies
                    }



                    const strategyPositions = [
                        {
                            ...option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin:()=>option.calculatedRequiredMargin/1000
                        },
                        {
                            ..._option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin:()=>_option.calculatedRequiredMargin/1000
                        },
                      
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });


                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    let stockPriceToLowSarBeSarPercent, stockPriceToHighSarBeSarPercent,lowBreakeven,highBreakeven;

                    if (breakevenList?.length) {
                        lowBreakeven = Math.min(...breakevenList);
                        highBreakeven = Math.max(...breakevenList);
                        stockPriceToLowSarBeSarPercent = (lowBreakeven / option.optionDetails.stockSymbolDetails.last) - 1;
                        stockPriceToHighSarBeSarPercent = (highBreakeven / option.optionDetails.stockSymbolDetails.last) - 1;

                    }






                    const offsetPrice = (option.strikePrice + _option.strikePrice)/2;

                  


                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});


                    const profitPercent = profit / Math.abs(totalCost) ;
                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option],
                        strategyTypeTitle: "SHORT_GUTS",
                        
                        expectedProfitNotif,
                        minProfitToFilter,
                        stockPriceToLowSarBeSarPercent,
                        stockPriceToHighSarBeSarPercent,
                        lowBreakeven,
                        highBreakeven,
                        expectedProfitPerMonth,
                        name: createStrategyName([option, _option]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "SHORT_GUTS",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "SHORT_GUTS",
            strategySubName,
            priceType,
            customLabels: [
                typeof minStockPriceToLowBreakevenPercent !== 'undefined' && minStockPriceToLowBreakevenPercent !== null && minStockPriceToLowBreakevenPercent !== -Infinity && {
                    label: "minToLow",
                    value: `${((minStockPriceToLowBreakevenPercent) * 100).toFixed(0)}%`
                },
                typeof maxStockPriceToHighBreakevenPercent !== 'undefined' && maxStockPriceToHighBreakevenPercent !== null && maxStockPriceToHighBreakevenPercent !== Infinity && {
                    label: "maxToHigh",
                    value: `${((maxStockPriceToHighBreakevenPercent) * 100).toFixed(0)}%`
                },].filter(Boolean),
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}
const calcShortSTRANGLEStrategies = (list, {priceType,minProfitToFilter, expectedProfitPerMonth, settlementGainChoosePriceType="MIN", 
    strategySubName, callListIgnorer, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    toLowBreakevenPercent=-Infinity, maxStockPriceToLowBreakevenPercent=Infinity, 
    minStockPriceToHighBreakevenPercent=-Infinity, maxStockPriceToHighBreakevenPercent=0, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    const filteredList = list.filter(item => {
        if (!item.isOption)
            return
        const settlementTimeDiff = item.settlementTimeDiff;
        return settlementTimeDiff > min_time_to_settlement && settlementTimeDiff < max_time_to_settlement
    }
    )

    const optionsGroupedByStock = Object.groupBy(filteredList, ({optionDetails}) => optionDetails.stockSymbol);

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (callListIgnorer && callListIgnorer({
                    option,
                    minVol
                }))
                    return option

                const sellingCallPrice = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'SELL'
                });

                if(sellingCallPrice===0) return option

                const putList = optionListOfSameDate.filter(_option => {

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ط') )
                        return false
                    if (_option.optionDetails?.strikePrice >= _option.optionDetails.stockSymbolDetails.last)
                        return false

                    

                    return true

                }
                );

                let allPossibleStrategies = putList.reduce( (_allPossibleStrategies, _option) => {

                    const sellingPutPrice = getPriceOfAsset({
                        asset: _option,
                        priceType,
                        sideType: 'SELL'
                    });

                    if (sellingPutPrice === 0) return _allPossibleStrategies



                    if (
                        hasGreaterRatio({
                            num1: sellingCallPrice,
                            num2: sellingPutPrice,
                            properRatio: 20
                        })
                    ) {
                        return _allPossibleStrategies
                    }

                     const strategyPositions = [
                        {
                            ...option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin:()=>option.calculatedRequiredMargin/1000
                        },
                        {
                            ..._option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin:()=>_option.calculatedRequiredMargin/1000
                        },
                      
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });


                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    let stockPriceToLowSarBeSarPercent, stockPriceToHighSarBeSarPercent,lowBreakeven,highBreakeven;

                    if (breakevenList?.length) {
                        lowBreakeven = Math.min(...breakevenList);
                        highBreakeven = Math.max(...breakevenList);
                        stockPriceToLowSarBeSarPercent = (lowBreakeven / option.optionDetails.stockSymbolDetails.last) - 1;
                        stockPriceToHighSarBeSarPercent = (highBreakeven / option.optionDetails.stockSymbolDetails.last) - 1;

                    }

                    const offsetPrice = (option.strikePrice + _option.strikePrice)/2



                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});
                 


                    const profitPercent = profit / Math.abs(totalCost);
                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option],
                        strategyTypeTitle: "SHORT_STRANGLE",
                        expectedProfitNotif,
                        
                        minProfitToFilter,
                        stockPriceToLowSarBeSarPercent, 
                        stockPriceToHighSarBeSarPercent,
                        lowBreakeven,
                        highBreakeven,
                        expectedProfitPerMonth,
                        name: createStrategyName([option, _option]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    





    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "SHORT_STRANGLE",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "SHORT_STRANGLE",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [
                typeof minStockPriceToLowBreakevenPercent !== 'undefined' && minStockPriceToLowBreakevenPercent !== null && minStockPriceToLowBreakevenPercent !== -Infinity && {
                    label: "minToLow",
                    value: `${((minStockPriceToLowBreakevenPercent) * 100).toFixed(0)}%`
                },
                typeof maxStockPriceToHighBreakevenPercent !== 'undefined' && maxStockPriceToHighBreakevenPercent !== null && maxStockPriceToHighBreakevenPercent !== Infinity && {
                    label: "maxToHigh",
                    value: `${((maxStockPriceToHighBreakevenPercent) * 100).toFixed(0)}%`
                },].filter(Boolean),
            minVol
        })
    }

}


const calcShortStraddleStrategies = (list, { priceType, minProfitToFilter, expectedProfitPerMonth, settlementGainChoosePriceType = "MIN",
    strategySubName,  min_time_to_settlement = -Infinity, max_time_to_settlement = generalConfig.max_time_to_settlement,
    toLowBreakevenPercent = -Infinity, maxStockPriceToLowBreakevenPercent = Infinity,
    filteredList,
    optionsGroupedByStock,
    minStockPriceToHighBreakevenPercent = -Infinity, maxStockPriceToHighBreakevenPercent = 0,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {


    let enrichedList = [];
    for (let [stockSymbol, optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({ optionDetails }) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap(([date, optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(sellingCall => {


                if (!sellingCall.isCall) return sellingCall

                if(!sellingCall?.optionDetails?.stockSymbolDetails?.last) return sellingCall


                const sellingCallPrice = getPriceOfAsset({
                    asset: sellingCall,
                    priceType,
                    sideType: 'SELL'
                });

                if (sellingCallPrice === 0) return sellingCall

                const putList = optionListOfSameDate.filter(_option =>
                    _option.isPut &&
                    _option.optionDetails?.strikePrice === sellingCall.optionDetails?.strikePrice
                );

                let allPossibleStrategies = putList.reduce((_allPossibleStrategies, sellingPut) => {

                    const sellingPutPrice = getPriceOfAsset({
                        asset: sellingPut,
                        priceType,
                        sideType: 'SELL'
                    });

                    if (sellingPutPrice === 0) return _allPossibleStrategies


                    const strategyPositions = [
                        {
                            ...sellingCall,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => sellingCall.calculatedRequiredMargin / 1000
                        },
                        {
                            ...sellingPut,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => sellingPut.calculatedRequiredMargin / 1000
                        },

                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });


                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    let stockPriceToLowSarBeSarPercent, stockPriceToHighSarBeSarPercent, lowBreakeven, highBreakeven;


                    const stockPrice = sellingCall.optionDetails.stockSymbolDetails.last;
                    if (breakevenList?.length) {
                        lowBreakeven = Math.min(...breakevenList);
                        highBreakeven = Math.max(...breakevenList);
                        stockPriceToLowSarBeSarPercent = (lowBreakeven / stockPrice) - 1;
                        stockPriceToHighSarBeSarPercent = (highBreakeven / stockPrice) - 1;

                    }

                    const profit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: stockPrice });



                    const profitPercent = profit / Math.abs(totalCost);
                    const strategyObj = {
                        option: {
                            ...sellingCall
                        },
                        positions: [sellingCall, sellingPut],
                        strategyTypeTitle: "SHORT_STRADDLE",
                        expectedProfitNotif,
                        strategyPositions,
                        currentStockPrice: stockPrice,
                        totalCost,
                        settlementTimeDiff: sellingCall.settlementTimeDiff,
                        minProfitToFilter,
                        stockPriceToLowSarBeSarPercent,
                        stockPriceToHighSarBeSarPercent,
                        lowBreakeven,
                        highBreakeven,
                        expectedProfitPerMonth,
                        name: createStrategyName([sellingCall, sellingPut]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                    , []);

                return {
                    ...sellingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }







    return {

        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "SHORT_STRADDLE",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "SHORT_STRADDLE",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [
                typeof minStockPriceToLowBreakevenPercent !== 'undefined' && minStockPriceToLowBreakevenPercent !== null && minStockPriceToLowBreakevenPercent !== -Infinity && {
                    label: "minToLow",
                    value: `${((minStockPriceToLowBreakevenPercent) * 100).toFixed(0)}%`
                },
                typeof maxStockPriceToHighBreakevenPercent !== 'undefined' && maxStockPriceToHighBreakevenPercent !== null && maxStockPriceToHighBreakevenPercent !== Infinity && {
                    label: "maxToHigh",
                    value: `${((maxStockPriceToHighBreakevenPercent) * 100).toFixed(0)}%`
                },].filter(Boolean),
            minVol
        })
    }

}

const calcBUCSStrategies = (list, {priceType,minProfitToFilter, expectedProfitPerMonth, settlementGainChoosePriceType="MIN", strategySubName, BUCSSOptionListIgnorer=generalConfig.BUCSSOptionListIgnorer, 
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement,
    filteredList, 
    optionsGroupedByStock,
    minStockPriceDistanceFromHigherStrikeInPercent=-Infinity, maxStockPriceDistanceFromHigherStrikeInPercent=Infinity, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    
    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BUCSSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ض') )
                        return false
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    if (stockPriceHigherStrikeRatio > minStockPriceDistanceFromHigherStrikeInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceFromHigherStrikeInPercent) {} else {
                        return false
                    }

                    
                    
                    return true

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, _option) => {

                    const strategyPositions = [
                        {
                            ...option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ..._option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                     
                    ]




                     const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    const breakeven = breakevenList[0];



                    const stockPriceToSarBeSarPercent = (breakeven / option.optionDetails.stockSymbolDetails.last) - 1;

                    if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar) {
                        return _allPossibleStrategies
                    }



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    

                   


                    const settlementOn = settlementGainChoosePriceType === 'MIN' ? (_option.strikePrice < _option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : settlementGainChoosePriceType === 'MAX' ? (_option.strikePrice > _option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : "OPTION"
                    const offsetPrice = settlementOn === "OPTION" ? _option.strikePrice*1.2 : _option.optionDetails.stockSymbolDetails.last;



                    const priceThatCauseMaxProfit = Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3;
                    const priceThatCauseMaxLoss = Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.3;



                    const maxProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxProfit });
                    const maxLoss = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxLoss });


                    const profitLossRatio = maxProfit / (maxProfit - maxLoss);

                   

                    const offsetProfitPercent = profitPercentCalculator(
                        {
                            costWithSign:totalCost, 
                            gainWithSign:calcOffsetGainOfPositions({ strategyPositions, stockPrice: offsetPrice })
                        }) / 100;


                    const settlementGain = settlementGainCalculator({ strategyPositions, stockPrice: option.optionDetails?.stockSymbolDetails?.close })
                    const profitAtSettlement = totalCost + settlementGain;
                    const profitPercentAtSettlement = profitAtSettlement / Math.abs(totalCost);


                    const profitPercent = Math.max(offsetProfitPercent,profitPercentAtSettlement)
                
                    
                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option],
                        strategyTypeTitle: "BUCS",
                        strategyPositions,
                        currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        stockPriceToSarBeSarPercent,
                        breakeven,
                        isWholeProfitable:!breakeven,
                        profitLossRatio,
                        settlementTimeDiff : option.settlementTimeDiff,
                        name: createStrategyName([option, _option]),
                        profitPercentAtSettlement,
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUCS",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUCS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && minStockPriceDistanceFromHigherStrikeInPercent !== null && minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                label: "minToHigh",
                value: `${((minStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof maxStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && maxStockPriceDistanceFromHigherStrikeInPercent !== null && maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                label: "maxToHigh",
                value: `${((maxStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, ].filter(Boolean),
            minVol
        })
    }

}


const calcBUPSStrategies = (list, {priceType,minProfitToFilter, expectedProfitPerMonth, settlementGainChoosePriceType="MIN", 
    strategySubName, BUPSOptionListIgnorer=generalConfig.BUPSOptionListIgnorer, 
    filteredList,
    optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {


    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BUPSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option


                const optionPrice = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'BUY'
                });

                if(optionPrice===0) return option
               

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ط'))
                        return false
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return false
                    
                    return true

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, _option) => {




                    const _optionPrice = getPriceOfAsset({
                        asset: _option,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(_optionPrice===0) return _allPossibleStrategies




                    





                    const diffOfBUPS_Strikes = _option.optionDetails.strikePrice - option.optionDetails.strikePrice



                    const strategyPositions = [
                        {
                            ...option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ..._option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => diffOfBUPS_Strikes
                        },
                       
                    ]



                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    const breakeven = breakevenList[0];



                    const stockPriceToSarBeSarPercent = (breakeven /option.optionDetails.stockSymbolDetails.last ) - 1;

                    if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar) {
                        return _allPossibleStrategies
                    }



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });


                    const settlementOn = settlementGainChoosePriceType === 'MIN' ? (_option.strikePrice < _option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : settlementGainChoosePriceType === 'MAX' ? (_option.strikePrice > _option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : "OPTION"
                    const offsetPrice = settlementOn === "OPTION" ? _option.strikePrice*1.2 : _option.optionDetails.stockSymbolDetails.last;



                    const priceThatCauseMaxProfit = Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3;
                    const priceThatCauseMaxLoss = Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.3;



                    const maxProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxProfit });
                    const maxLoss = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxLoss });


                    const profitLossRatio = maxProfit / (maxProfit - maxLoss);




                     const profitPercent = profitPercentCalculator(
                        {
                            costWithSign: totalCost, 
                            gainWithSign: calcOffsetGainOfPositions({ strategyPositions, stockPrice: offsetPrice })
                        }) / 100




                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option],
                        strategyTypeTitle: "BUPS",
                        strategyPositions,
                        currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        stockPriceToSarBeSarPercent,
                        breakeven,
                        isWholeProfitable:!breakeven,
                        profitLossRatio,
                        settlementTimeDiff : option.settlementTimeDiff,
                        name: createStrategyName([option, _option]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUPS",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUPS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}




const calcSyntheticCoveredCallStrategies = (list, 
    {priceType, strategySubName, 
        minProfitToFilter,
        filteredList,
            optionsGroupedByStock,
        minStockPriceToSarBeSar=-Infinity,
        maxStockPriceToSarBeSar=Infinity,
        BUCSSOptionListIgnorer=generalConfig.BUCSSOptionListIgnorer, min_time_to_settlement=-Infinity, 
        max_time_to_settlement=generalConfig.max_time_to_settlement, 
        minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingCall => {

                if (!buyingCall.optionDetails?.stockSymbolDetails || !buyingCall.isCall )
                return buyingCall

               


                const buyingCallPrice = getPriceOfAsset({
                    asset: buyingCall,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingCallPrice===0) return buyingCall


                const sameStrikePut = optionListOfSameDate.find(__option => __option.symbol === buyingCall.symbol.replace('ض', 'ط') );
                if(!sameStrikePut) return buyingCall
                const sameStrikePutPrice = getPriceOfAsset({
                    asset: sameStrikePut,
                    priceType,
                    sideType: 'SELL'
                });
                if(sameStrikePutPrice===0) return buyingCall


                const sellingCallList = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingCall.symbol || !_option.isCall )
                        return false

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    return true

                }
                );

                let allPossibleStrategies = sellingCallList.reduce( (_allPossibleStrategies, sellingCall) => {

                    
                    const sellingCallPrice = getPriceOfAsset({
                        asset: sellingCall,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingCallPrice===0) return _allPossibleStrategies



                    const strategyPositions = [
                        {
                            ...buyingCall,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => 0
                        },
                        {
                            ...sameStrikePut,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => {
                                return (calculateOptionMargin({
                                    priceSpot: sameStrikePut.optionDetails.stockSymbolDetails.last,
                                    strikePrice: sameStrikePut.optionDetails.strikePrice,
                                    contractSize: 1000,
                                    optionPremium: sameStrikePut.last,
                                    optionType: sameStrikePut.isCall ? "call" : "put"
                                })?.required || 0) / 1000;
                            }
                        },
                        {
                            ...sellingCall,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => {

                                if(sellingCall.optionDetails.strikePrice > buyingCall.optionDetails.strikePrice) return 0

                                return (buyingCall.optionDetails.strikePrice - sellingCall.optionDetails.strikePrice);
                               
                            }
                        },
                    ]



                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    const breakeven = breakevenList[0];


                    if(!breakeven) return _allPossibleStrategies
                    if(!sellingCall?.optionDetails?.stockSymbolDetails?.last) return _allPossibleStrategies


                    const stockPriceToSarBeSarPercent = (breakeven /sellingCall.optionDetails.stockSymbolDetails.last ) - 1;
                    



                    if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                        return _allPossibleStrategies



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });






                    const priceThatCauseMaxProfit = Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3;



                    const maxProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxProfit });



                    const profitPercent = maxProfit / Math.abs(totalCost);


                    const strategyObj ={
                        option: {
                            ...buyingCall
                        },
                        positions: [buyingCall, sameStrikePut, sellingCall],
                        strategyTypeTitle: "SYNTHETIC_COVERED_CALL",

                        strategyPositions,
                        currentStockPrice: buyingCall.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        expectedProfitNotif,
                        minProfitToFilter,
                        stockPriceToSarBeSarPercent,
                        breakeven,
                        isWholeProfitable:!breakeven,
                        name: createStrategyName([buyingCall, sameStrikePut, sellingCall]),
                        profitPercent: profitPercent,
                        // percentToShow: stockPriceToSarBeSarPercent
                    }

                    

                    if(!isProfitEnough({strategy:strategyObj,profitPercent:profitPercent})) return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])


                }
                , []);

                return {
                    ...buyingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "SYNTHETIC_COVERED_CALL",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        
        htmlTitle: configsToHtmlTitle({
            strategyName: "SYNTHETIC_COVERED_CALL",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol,
            customLabels: [
                maxStockPriceToSarBeSar !== Infinity && {
                    label: "maxToSar",
                    value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
                }
            ].filter(Boolean),
        })
    }

}




const calcCALL_BUTT_CONDORStrategies = (list, {
    minProfitToFilter,
    priceType, settlementGainChoosePriceType="MIN", strategySubName, 
    isProfitEnoughFn,
    filteredList,
    optionsGroupedByStock,
    BUCSSOptionListIgnorer=generalConfig.BUCSSOptionListIgnorer, 
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, minStockPriceDistanceFromHigherStrikeInPercent=-Infinity, maxStockPriceDistanceFromHigherStrikeInPercent=Infinity, minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, MIN_BUCS_BECS_diffStrikesRatio=0, MAX_BUCS_BECS_diffStrikesRatio=Infinity, minStockStrike4DistanceInPercent=-Infinity, maxStockStrike4DistanceInPercent=Infinity, minStockMiddleDistanceInPercent=-Infinity, maxStockMiddleDistanceInPercent=Infinity, minVol=CONSTS.DEFAULTS.MIN_VOL, minProfitLossRatio=.7, expectedProfitNotif=false, ...restConfig}) => {

   

    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BUCSSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option


                const priceOfOptionWithLowStrike = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'BUY'
                });

                if(priceOfOptionWithLowStrike===0) return option

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {

                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ض') )
                        return false
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return false

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    if (stockPriceHigherStrikeRatio > minStockPriceDistanceFromHigherStrikeInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceFromHigherStrikeInPercent) {} else {
                        return false
                    }

                    
                    const highStrikePrice = getPriceOfAsset({
                        asset: _option,
                        priceType,
                        sideType: 'SELL'
                    });
                    

                     // TODO: use breakeven function 

                    const sarBeSar = option.optionDetails?.strikePrice + (priceOfOptionWithLowStrike - highStrikePrice);

                    

                    const stockPriceSarBeSarRatio = (_option.optionDetails.stockSymbolDetails.last / sarBeSar) - 1;

                    if (stockPriceSarBeSarRatio > minStockPriceToSarBeSar && stockPriceSarBeSarRatio < maxStockPriceToSarBeSar) {} else {
                        return false
                    }

                    return true

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, option2) => {


                    const option2Price = getPriceOfAsset({
                        asset: option2,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(option2Price===0) return _allPossibleStrategies


                    

                    let __allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (___allPossibleStrategies, option3) => {

                        const option3Price = getPriceOfAsset({
                            asset: option3,
                            priceType,
                            sideType: 'SELL'
                        });
                        if(option3Price===0) return ___allPossibleStrategies

                        const optionListWithHigherStrikePriceThanO3 = optionListWithHigherStrikePrice.filter(o => {
                            if (o.symbol === option2.symbol || o.symbol === option3.symbol)
                                return false

                            if (o.optionDetails?.strikePrice <= option3.optionDetails?.strikePrice)
                                return false

                            return true

                        }
                        );
                        let strategies = optionListWithHigherStrikePriceThanO3.reduce( (___allPossibleStrategies, option4) => {

                           


                            const option4Price = getPriceOfAsset({
                                asset: option4,
                                priceType,
                                sideType: 'BUY'
                            });
                            if(option4Price===0) return ___allPossibleStrategies
                            const middlePrice = option2.optionDetails?.strikePrice === option3.optionDetails?.strikePrice ? option2.optionDetails?.strikePrice : (option3.optionDetails?.strikePrice + option2.optionDetails?.strikePrice) / 2;

                            const stockPriceMiddleRatio = (option4.optionDetails.stockSymbolDetails.last / middlePrice) - 1;
                            if (stockPriceMiddleRatio > maxStockMiddleDistanceInPercent || stockPriceMiddleRatio < minStockMiddleDistanceInPercent)
                                return ___allPossibleStrategies

                            const stockPriceStrike4Ratio = (option4.optionDetails.stockSymbolDetails.last / option4.optionDetails?.strikePrice) - 1;

                            if (stockPriceStrike4Ratio > maxStockStrike4DistanceInPercent || stockPriceStrike4Ratio < minStockStrike4DistanceInPercent)
                                return ___allPossibleStrategies

                            // if (option.optionDetails.stockSymbolDetails.last  > option4.optionDetails?.strikePrice) return ___allPossibleStrategies
                            if (option4.optionDetails?.strikePrice < option2.optionDetails?.strikePrice)
                                return ___allPossibleStrategies


                            const diffOfBUCS_Strikes = option2.optionDetails?.strikePrice - option.optionDetails?.strikePrice;
                            const diffOfBECS_Strikes = option4.optionDetails?.strikePrice - option3.optionDetails?.strikePrice;

                            const BUCS_BECS_diffStrikesRatio = diffOfBUCS_Strikes / diffOfBECS_Strikes;

                            if (BUCS_BECS_diffStrikesRatio < MIN_BUCS_BECS_diffStrikesRatio || BUCS_BECS_diffStrikesRatio > MAX_BUCS_BECS_diffStrikesRatio)
                                return ___allPossibleStrategies

                            const isButterFly = diffOfBUCS_Strikes === diffOfBECS_Strikes &&  option2.optionDetails?.strikePrice === option3.optionDetails?.strikePrice;
                            const strategyPositions = [
                                {
                                    ...option,
                                    isBuy: true,
                                    getQuantity: () => baseQuantity,
                                    getRequiredMargin() { }
                                },
                                {
                                    ...option2,
                                    isSell: true,
                                    getQuantity: () => baseQuantity,
                                    getRequiredMargin() { }
                                },
                                {
                                    ...option3,
                                    isSell: true,
                                    getQuantity: () => baseQuantity * BUCS_BECS_diffStrikesRatio,
                                    getRequiredMargin: () => isButterFly ? 0 : diffOfBECS_Strikes
                                },
                                {
                                    ...option4,
                                    isBuy: true,
                                    getQuantity: () => baseQuantity * BUCS_BECS_diffStrikesRatio,
                                    getRequiredMargin() { }
                                }
                            ]



                            const totalCost = totalCostCalculatorCommon({
                                strategyPositions,
                                getPrice: (strategyPosition) => getPriceOfAsset({
                                    asset: strategyPosition,
                                    priceType,
                                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                                })
                            });




                          

                            const priceThatCauseMaxLoss = Math.max(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;



                            const minProfitLossOfButterfly = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:priceThatCauseMaxLoss});



                            let priceThatCauseMaxProfit
                            if (BUCS_BECS_diffStrikesRatio > 1) {
                                priceThatCauseMaxProfit = option3.optionDetails?.strikePrice;

                            } else {
                                priceThatCauseMaxProfit = option2.optionDetails?.strikePrice;
                            }
                            let maxGainOfButterfly = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:priceThatCauseMaxProfit});

                            let profitLossRatio

                            if (minProfitLossOfButterfly > 0) {
                                profitLossRatio = 1
                            } else {

                                profitLossRatio = Math.abs(maxGainOfButterfly) / (Math.abs(maxGainOfButterfly) + Math.abs(minProfitLossOfButterfly))
                            }
                            if (profitLossRatio < minProfitLossRatio)
                                return ___allPossibleStrategies


                            const minProfitPercent = minProfitLossOfButterfly/Math.abs(totalCost);

                            const maxStrike = Math.max(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice));
                            const stockPrice = option.optionDetails.stockSymbolDetails.last;


                          

                            const strategyObj = {
                                option: {
                                    ...option
                                },
                                positions:[option, option2, option3, option4],
                                strategyTypeTitle: "CALL_BUTT_CONDOR",
                                expectedProfitNotif,
                                minProfitToFilter,
                                isWholeProfitable: minProfitLossOfButterfly >= 0,
                                name: createStrategyName([option, option2, option3, option4]),
                                isProfitEnough : isProfitEnoughFn && isProfitEnoughFn({minProfitPercent,profitLossRatio}),
                                isButterFly,
                                // profitPercent: totalCost>=0 ? 1 : minProfitPercent
                                profitPercent:  minProfitPercent
                            }

                            return ___allPossibleStrategies.concat([strategyObj])

                        }
                        , []);

                        return ___allPossibleStrategies.concat(strategies)

                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "CALL_BUTT_CONDOR",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "CALL_BUTT_CONDOR",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && minStockPriceDistanceFromHigherStrikeInPercent !== null && minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                label: "minToHigh",
                value: `${((minStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof maxStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && maxStockPriceDistanceFromHigherStrikeInPercent !== null && maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                label: "maxToHigh",
                value: `${((maxStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, ].filter(Boolean),
            minVol
        })
    }

}



















const IRON_BUTTERFLY_CONDOR_strategyObjCreator = (
    option,
    option2,
    option3,
    option4,
    {
        strategyKind = 'BUCS',
        minStockMiddleDistanceInPercent,
        maxStockMiddleDistanceInPercent,
        minProfitToFilter,
        minStockPriceDistanceFromOption4StrikeInPercent,
        maxStockPriceDistanceFromOption4StrikeInPercent,
        MIN_BUCS_BEPS_diffStrikesRatio = 0,
        MAX_BUCS_BEPS_diffStrikesRatio = Infinity,
        MIN_BUPS_BECS_diffStrikesRatio = 0,
        MAX_BUPS_BECS_diffStrikesRatio = Infinity,
        expectedProfitNotif,
        priceType,
        minProfitLossRatio = 0.7,
        isProfitEnoughFn,
        BUCS_BEPS_COST_notProperRatio = 25,
        strategyTypeTitle = `IRON_BUT_CONDOR_${strategyKind}`,
    }
) => {
    if (
        !option?.optionDetails ||
        !option2?.optionDetails ||
        !option3?.optionDetails ||
        !option4?.optionDetails
    ) {
        return;
    }

    

    const isBUCS = strategyKind === 'BUCS';

    // فیلتر اختصاصی BUCS: تعادل قیمت Call و Put
    const buyingOption1Price = getPriceOfAsset({
        asset: option,
        priceType,
        sideType: 'BUY',
    });

    const sellingOption2Price = getPriceOfAsset({
        asset: option2,
        priceType,
        sideType: 'SELL',
    });

    const sellingOption3Price = getPriceOfAsset({
        asset: option3,
        priceType,
        sideType: 'SELL',
    });

    const buyingOption4Price = getPriceOfAsset({
        asset: option4,
        priceType,
        sideType: 'BUY',
    });

    const BUSTotalPrice = buyingOption1Price - sellingOption2Price;
    const BESTotalPrice = buyingOption4Price - sellingOption3Price;

    if (
        hasGreaterRatio({
            num1: BUSTotalPrice,
            num2: BESTotalPrice,
            properRatio: 30,
        })
    ) {
        return;
    }

    const strike1 = option.optionDetails.strikePrice;
    const strike2 = option2.optionDetails.strikePrice;
    const strike3 = option3.optionDetails.strikePrice;
    const strike4 = option4.optionDetails.strikePrice;

    const middlePrice =
        strike2 === strike3
            ? strike2
            : (strike2 + strike3) / 2;

    const stockPrice =
        option4.optionDetails.stockSymbolDetails.last;

    const stockPriceMiddleRatio =
        stockPrice / middlePrice - 1;

    if (
        stockPriceMiddleRatio > maxStockMiddleDistanceInPercent ||
        stockPriceMiddleRatio < minStockMiddleDistanceInPercent
    ) {
        return;
    }

    const stockPriceStrike4Ratio =
        stockPrice / strike4 - 1;

    if (
        stockPriceStrike4Ratio >
            maxStockPriceDistanceFromOption4StrikeInPercent ||
        stockPriceStrike4Ratio <
            minStockPriceDistanceFromOption4StrikeInPercent
    ) {
        return;
    }

    if (strike4 < strike2) {
        return;
    }

    const diffOfFirstStrikes = strike2 - strike1;
    const diffOfSecondStrikes = strike4 - strike3;

    const strikeRatio =
        diffOfFirstStrikes / diffOfSecondStrikes;

    const minStrikeRatio = isBUCS
        ? MIN_BUCS_BEPS_diffStrikesRatio
        : MIN_BUPS_BECS_diffStrikesRatio;

    const maxStrikeRatio = isBUCS
        ? MAX_BUCS_BEPS_diffStrikesRatio
        : MAX_BUPS_BECS_diffStrikesRatio;

    if (
        !Number.isFinite(strikeRatio) ||
        strikeRatio < minStrikeRatio ||
        strikeRatio > maxStrikeRatio
    ) {
        return;
    }

    const strategyPositions = [
        {
            ...option,
            isBuy: true,
            getQuantity: () => baseQuantity,
            getRequiredMargin() {},
        },
        {
            ...option2,
            isSell: true,
            getQuantity: () => baseQuantity,
            getRequiredMargin: isBUCS
                ? function () {}
                : () => diffOfFirstStrikes,
        },
        {
            ...option3,
            isSell: true,
            getQuantity: () => baseQuantity * strikeRatio,
            getRequiredMargin: isBUCS
                ? function () {}
                : () => diffOfSecondStrikes,
        },
        {
            ...option4,
            isBuy: true,
            getQuantity: () => baseQuantity * strikeRatio,
            getRequiredMargin() {},
        },
    ];

    const getPrice = (position) =>
        getPriceOfAsset({
            asset: position,
            priceType,
            sideType: position.isBuy ? 'BUY' : 'SELL',
        });

    const totalCost = totalCostCalculatorCommon({
        strategyPositions,
        getPrice,
    });

    const priceThatCauseMaxLoss =
        Math.max(...strategyPositions.map(
            position => position.strikePrice
        )) * 1.2;

    const minProfitLossOfButterfly =
        totalCost +
        calcOffsetGainOfPositions({
            strategyPositions,
            stockPrice: priceThatCauseMaxLoss,
        });

    const minProfitPercent =
        minProfitLossOfButterfly / Math.abs(totalCost);

    // فیلتر اختصاصی BUCS
    if (isBUCS) {
        const strategyPositionsBUCS = [
            {
                ...option,
                isBuy: true,
                getQuantity: () => baseQuantity,
                getRequiredMargin() {},
            },
            {
                ...option2,
                isSell: true,
                getQuantity: () => baseQuantity,
                getRequiredMargin() {},
            },
        ];

        const strategyPositionsBEPS = [
            {
                ...option3,
                isSell: true,
                getQuantity: () => baseQuantity,
                getRequiredMargin() {},
            },
            {
                ...option4,
                isBuy: true,
                getQuantity: () => baseQuantity,
                getRequiredMargin() {},
            },
        ];

        const totalCostBUCS = totalCostCalculatorCommon({
            strategyPositions: strategyPositionsBUCS,
            getPrice,
        });

        const totalCostBEPS = totalCostCalculatorCommon({
            strategyPositions: strategyPositionsBEPS,
            getPrice,
        });

        if (
            hasGreaterRatio({
                num1: totalCostBUCS,
                num2: totalCostBEPS,
                properRatio: BUCS_BEPS_COST_notProperRatio,
            }) &&
            minProfitPercent < 0.02
        ) {
            return;
        }
    }

    const priceThatCauseMaxProfit =
        diffOfFirstStrikes > diffOfSecondStrikes
            ? strike3
            : strike2;

    const maxGainOfButterfly =
        totalCost +
        calcOffsetGainOfPositions({
            strategyPositions,
            stockPrice: priceThatCauseMaxProfit,
        });

    const profitLossRatio =
        minProfitLossOfButterfly > 0
            ? 1
            : Math.abs(maxGainOfButterfly) /
              (
                  Math.abs(maxGainOfButterfly) +
                  Math.abs(minProfitLossOfButterfly)
              );

    if (profitLossRatio < minProfitLossRatio) {
        return;
    }

    const maxStrike = Math.max(
        ...strategyPositions.map(position => position.strikePrice)
    );

    if (
        isBUCS &&
        stockPrice > maxStrike * 1.1 &&
        minProfitPercent < 0.02
    ) {
        return;
    }

    return {
        option: { ...option },
        positions: [option, option2, option3, option4],
        strategyTypeTitle,
        minProfitToFilter,
        expectedProfitNotif,
        isWholeProfitable: minProfitLossOfButterfly >= 0,
        name: createStrategyName([
            option,
            option2,
            option3,
            option4,
        ]),
        isProfitEnough:
            isProfitEnoughFn &&
            isProfitEnoughFn({
                minProfitPercent,
                profitLossRatio,
            }),
        profitPercent:
            totalCost >= 0 ? 1 : minProfitPercent,
    };
};




const calcIRON_BUTT_CONDOR_BUCS_Strategies = (list, {priceType, settlementGainChoosePriceType="MIN", showLeftRightProfitType="LEFT&RIGHT", strategySubName,
    isProfitEnoughFn,
    minProfitToFilter,
     BUCSSOptionListIgnorer, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
     minStockPriceDistanceFromHigherStrikeInPercent=-Infinity, maxStockPriceDistanceFromHigherStrikeInPercent=Infinity, 
     minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity,
     minStockPriceDistanceFromOption2StrikeInPercent=-Infinity, maxStockPriceDistanceFromOption2StrikeInPercent=Infinity, 
     minStockPriceDistanceFromOption3StrikeInPercent=-Infinity, maxStockPriceDistanceFromOption3StrikeInPercent=Infinity, 
     minStockPriceDistanceFromOption4StrikeInPercent=-Infinity, 
     maxStockPriceDistanceFromOption4StrikeInPercent=Infinity, 
     minStockMiddleDistanceInPercent=-Infinity, maxStockMiddleDistanceInPercent=Infinity, 
     MIN_BUCS_BEPS_diffStrikesRatio=0, MAX_BUCS_BEPS_diffStrikesRatio=Infinity, 
     BUCS_BEPS_COST_notProperRatio,
     minProfitLossRatio=.7, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    const filteredList = list.filter(item => {
        if (!item.isOption)
            return
        const settlementTimeDiff = item.settlementTimeDiff;
        return settlementTimeDiff > min_time_to_settlement && settlementTimeDiff < max_time_to_settlement
    }
    )

    const optionsGroupedByStock = Object.groupBy(filteredList, ({optionDetails}) => optionDetails.stockSymbol);

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BUCSSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option


                const priceOfOptionWithLowStrike = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'BUY'
                });

                if(priceOfOptionWithLowStrike===0) return option

                const callListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {

                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ض') )
                        return false
                    if (_option.optionDetails?.strikePrice <= option.optionDetails?.strikePrice)
                        return false

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    if (stockPriceHigherStrikeRatio > minStockPriceDistanceFromOption2StrikeInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceFromOption2StrikeInPercent) {} else {
                        return false
                    }

                    return true

                }
                );

                let allPossibleStrategies = callListWithHigherStrikePrice.reduce( (_allPossibleStrategies, option2) => {


                    const option2Price = getPriceOfAsset({
                        asset: option2,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(option2Price===0) return _allPossibleStrategies

                    

                    // TODO: create lower/higher strike price filter function in utils to reuse 

                    const putListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {

                        if ( _option.isCall)
                            return false
                        if (_option.optionDetails?.strikePrice <= option.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails?.stockSymbolDetails?.last)
                            return false

                        

                        return true

                    }
                    );

                    let __allPossibleStrategies = putListWithHigherStrikePrice.reduce( (___allPossibleStrategies, option3) => {


                        const option3Price = getPriceOfAsset({
                            asset: option3,
                            priceType,
                            sideType: 'SELL'
                        });
                        if(option3Price===0) return ___allPossibleStrategies


                        const stockPricePut1StrikeRatio = (option3.optionDetails.stockSymbolDetails.last / option3.optionDetails?.strikePrice) - 1;

                        if (stockPricePut1StrikeRatio < minStockPriceDistanceFromOption3StrikeInPercent || stockPricePut1StrikeRatio > maxStockPriceDistanceFromOption3StrikeInPercent) {
                            return ___allPossibleStrategies
                        }

                        const optionListWithHigherStrikePriceThanO3 = putListWithHigherStrikePrice.filter(o => {
                            // if (o.symbol === option2.symbol || o.symbol === option3.symbol)
                            //     return false
                            // if (o.optionDetails?.strikePrice === option2.optionDetails?.strikePrice)
                            //     return false

                            if (o.optionDetails?.strikePrice <= option3.optionDetails?.strikePrice)
                                return false

                            return true

                        }
                        );




                       

                        let strategies = optionListWithHigherStrikePriceThanO3.reduce( (___allPossibleStrategies, option4) => {

                           


                            const option4Price = getPriceOfAsset({
                                asset: option4,
                                priceType,
                                sideType: 'BUY'
                            });
                            if(option4Price===0) return ___allPossibleStrategies
                            const strategyObj = IRON_BUTTERFLY_CONDOR_strategyObjCreator(option, option2, option3, option4, {
                                strategyKind: 'BUCS',
                                minStockMiddleDistanceInPercent, maxStockMiddleDistanceInPercent,
                                isProfitEnoughFn,
                                minProfitToFilter,
                                minStockPriceDistanceFromOption4StrikeInPercent, maxStockPriceDistanceFromOption4StrikeInPercent,
                                MIN_BUCS_BEPS_diffStrikesRatio, MAX_BUCS_BEPS_diffStrikesRatio, expectedProfitNotif, priceType, minProfitLossRatio,
                                BUCS_BEPS_COST_notProperRatio,
                                strategyTypeTitle:"IRON_BUTT_CONDOR_BUCS"
                            });

                            if (!strategyObj) {
                                return ___allPossibleStrategies;
                            }

                            
                            return ___allPossibleStrategies.concat([strategyObj])

                        }
                        , []);

                        return ___allPossibleStrategies.concat(strategies)

                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "IRON_BUTT_CONDOR_BUCS",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "IRON_BUTT_CONDOR_BUCS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && minStockPriceDistanceFromHigherStrikeInPercent !== null && minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                label: "minToHigh",
                value: `${((minStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof maxStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && maxStockPriceDistanceFromHigherStrikeInPercent !== null && maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                label: "maxToHigh",
                value: `${((maxStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, ].filter(Boolean),
            minVol
        })
    }

}






const calcIRON_BUTT_CONDOR_BUPS_Strategies = (list, {priceType, 
    isProfitEnoughFn,
    minProfitToFilter,
    settlementGainChoosePriceType="MIN", showLeftRightProfitType="LEFT&RIGHT", strategySubName,
     BUCSSOptionListIgnorer, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
     minStockPriceDistanceFromHigherStrikeInPercent=-Infinity, maxStockPriceDistanceFromHigherStrikeInPercent=Infinity, 
     minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity,
     minStockPriceDistanceFromOption2StrikeInPercent=-Infinity, maxStockPriceDistanceFromOption2StrikeInPercent=Infinity, 
     minStockPriceDistanceFromOption3StrikeInPercent=-Infinity, maxStockPriceDistanceFromOption3StrikeInPercent=Infinity, 
     minStockPriceDistanceFromOption4StrikeInPercent=-Infinity, maxStockPriceDistanceFromOption4StrikeInPercent=Infinity, minStockMiddleDistanceInPercent=-Infinity, maxStockMiddleDistanceInPercent=Infinity, MIN_BUPS_BECS_diffStrikesRatio=0, MAX_BUPS_BECS_diffStrikesRatio=Infinity, minProfitLossRatio=.7, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    const filteredList = list.filter(item => {
        if (!item.isOption)
            return
        const settlementTimeDiff = item.settlementTimeDiff;
        return settlementTimeDiff > min_time_to_settlement && settlementTimeDiff < max_time_to_settlement
    }
    )

    const optionsGroupedByStock = Object.groupBy(filteredList, ({optionDetails}) => optionDetails.stockSymbol);

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                // if (BUCSSOptionListIgnorer({
                //     option,
                //     minVol
                // }))
                //     return option

                if (!option.optionDetails?.stockSymbolDetails || !option.isPut )
                    return option

                const priceOfOptionWithLowStrike = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'BUY'
                });

                if(priceOfOptionWithLowStrike===0) return option

                const putListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {

                    if (_option.symbol === option.symbol || !_option.isPut )
                        return false
                    if (_option.optionDetails?.strikePrice <= option.optionDetails?.strikePrice)
                        return false

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    if (stockPriceHigherStrikeRatio > minStockPriceDistanceFromOption2StrikeInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceFromOption2StrikeInPercent) {} else {
                        return false
                    }

                    return true

                }
                );

                let allPossibleStrategies = putListWithHigherStrikePrice.reduce( (_allPossibleStrategies, option2) => {


                    const option2Price = getPriceOfAsset({
                        asset: option2,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(option2Price===0) return _allPossibleStrategies

                    

                    // TODO: create lower/higher strike price filter function in utils to reuse 

                    const callListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {

                        if ( _option.isPut)
                            return false
                        if (_option.optionDetails?.strikePrice <= option.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails?.stockSymbolDetails?.last)
                            return false

                        

                        return true

                    }
                    );

                    let __allPossibleStrategies = callListWithHigherStrikePrice.reduce( (___allPossibleStrategies, option3) => {


                        const option3Price = getPriceOfAsset({
                            asset: option3,
                            priceType,
                            sideType: 'SELL'
                        });
                        if(option3Price===0) return ___allPossibleStrategies


                        const stockPricePut1StrikeRatio = (option3.optionDetails.stockSymbolDetails.last / option3.optionDetails?.strikePrice) - 1;

                        if (stockPricePut1StrikeRatio < minStockPriceDistanceFromOption3StrikeInPercent || stockPricePut1StrikeRatio > maxStockPriceDistanceFromOption3StrikeInPercent) {
                            return ___allPossibleStrategies
                        }

                        const optionListWithHigherStrikePriceThanO3 = callListWithHigherStrikePrice.filter(o => {
                            // if (o.symbol === option2.symbol || o.symbol === option3.symbol)
                            //     return false
                            // if (o.optionDetails?.strikePrice === option2.optionDetails?.strikePrice)
                            //     return false

                            if (o.optionDetails?.strikePrice <= option3.optionDetails?.strikePrice)
                                return false

                            return true

                        }
                        );




                       

                        let strategies = optionListWithHigherStrikePriceThanO3.reduce( (___allPossibleStrategies, option4) => {

                           


                            const option4Price = getPriceOfAsset({
                                asset: option4,
                                priceType,
                                sideType: 'BUY'
                            });
                            if(option4Price===0) return ___allPossibleStrategies
                            const middlePrice = option2.optionDetails?.strikePrice === option3.optionDetails?.strikePrice ? option2.optionDetails?.strikePrice : (option3.optionDetails?.strikePrice + option2.optionDetails?.strikePrice) / 2;

                            const stockPriceMiddleRatio = (option4.optionDetails.stockSymbolDetails.last / middlePrice) - 1;
                            if (stockPriceMiddleRatio > maxStockMiddleDistanceInPercent || stockPriceMiddleRatio < minStockMiddleDistanceInPercent)
                                return ___allPossibleStrategies

                            const stockPriceStrike4Ratio = (option4.optionDetails.stockSymbolDetails.last / option4.optionDetails?.strikePrice) - 1;

                            if (stockPriceStrike4Ratio > maxStockPriceDistanceFromOption4StrikeInPercent || stockPriceStrike4Ratio < minStockPriceDistanceFromOption4StrikeInPercent)
                                return ___allPossibleStrategies

                            // if (option.optionDetails.stockSymbolDetails.last  > option4.optionDetails?.strikePrice) return ___allPossibleStrategies
                            if (option4.optionDetails?.strikePrice < option2.optionDetails?.strikePrice)
                                return ___allPossibleStrategies

                        

                            const diffOfBUPS_Strikes = option2.optionDetails?.strikePrice - option.optionDetails?.strikePrice;
                            const diffOfBECS_Strikes = option4.optionDetails?.strikePrice - option3.optionDetails?.strikePrice;

                            const BUPS_BECS_diffStrikesRatio = diffOfBUPS_Strikes / diffOfBECS_Strikes;

                            if (BUPS_BECS_diffStrikesRatio < MIN_BUPS_BECS_diffStrikesRatio || BUPS_BECS_diffStrikesRatio > MAX_BUPS_BECS_diffStrikesRatio)
                                return ___allPossibleStrategies


                            const strategyObj = IRON_BUTTERFLY_CONDOR_strategyObjCreator(
                                option,
                                option2,
                                option3,
                                option4,
                                {
                                    strategyKind: 'BUPS',

                                    minStockMiddleDistanceInPercent,
                                    maxStockMiddleDistanceInPercent,

                                    minStockPriceDistanceFromOption4StrikeInPercent,
                                    maxStockPriceDistanceFromOption4StrikeInPercent,

                                    MIN_BUPS_BECS_diffStrikesRatio,
                                    MAX_BUPS_BECS_diffStrikesRatio,

                                    minProfitToFilter,
                                    expectedProfitNotif,
                                    priceType,
                                    minProfitLossRatio,
                                    isProfitEnoughFn,

                                    strategyTypeTitle: 'IRON_BUTT_CONDOR_BUPS',
                                }
                            );

                            if (!strategyObj) {
                                return ___allPossibleStrategies;
                            }

                            return ___allPossibleStrategies.concat(strategyObj);


                        }
                        , []);

                        return ___allPossibleStrategies.concat(strategies)

                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "IRON_BUTT_CONDOR_BUPS",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "IRON_BUTT_CONDOR_BUPS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && minStockPriceDistanceFromHigherStrikeInPercent !== null && minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                label: "minToHigh",
                value: `${((minStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof maxStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && maxStockPriceDistanceFromHigherStrikeInPercent !== null && maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                label: "maxToHigh",
                value: `${((maxStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, ].filter(Boolean),
            minVol
        })
    }

}




const calcPUT_BUTT_CONDORStrategies = (list, {priceType, 
    settlementGainChoosePriceType="MIN", strategySubName, BUCSSOptionListIgnorer=generalConfig.BUCSSOptionListIgnorer, 
    isProfitEnoughFn,
    minProfitToFilter,
    filteredList,
    optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceDistanceFromHigherStrikeInPercent=-Infinity, maxStockPriceDistanceFromHigherStrikeInPercent=Infinity, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    MIN_BUPS_BEPS_diffStrikesRatio=0, MAX_BUPS_BEPS_diffStrikesRatio=Infinity, 
    minStockStrike4DistanceInPercent=-Infinity, maxStockStrike4DistanceInPercent=Infinity, 
    minStockMiddleDistanceInPercent=-Infinity, maxStockMiddleDistanceInPercent=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, minProfitLossRatio=.7, expectedProfitNotif=false, ...restConfig}) => {


    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BUCSSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option

                const optionPrice = getPriceOfAsset({
                        asset: option,
                        priceType,
                        sideType: 'BUY'
                });

                if(optionPrice===0) return option

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {

                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ط') )
                        return false
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return false

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    if (stockPriceHigherStrikeRatio > minStockPriceDistanceFromHigherStrikeInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceFromHigherStrikeInPercent) {} else {
                        return false
                    }

                    const lowStrikePrice = getPriceOfAsset({
                        asset: option,
                        priceType,
                        sideType: 'BUY'
                    });
                    const highStrikePrice = getPriceOfAsset({
                        asset: _option,
                        priceType,
                        sideType: 'SELL'
                    });

                     // TODO: use breakeven function 
                    const sarBeSar = option.optionDetails?.strikePrice + (lowStrikePrice - highStrikePrice);

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceSarBeSarRatio = (_option.optionDetails.stockSymbolDetails.last / sarBeSar) - 1;

                    if (stockPriceSarBeSarRatio > minStockPriceToSarBeSar && stockPriceSarBeSarRatio < maxStockPriceToSarBeSar) {} else {
                        return false
                    }

                    return true

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, option2) => {


                    const option2Price = getPriceOfAsset({
                        asset: option2,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(option2Price===0) return _allPossibleStrategies
                    

                    

                    let __allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (___allPossibleStrategies, option3) => {


                        const option3Price = getPriceOfAsset({
                            asset: option3,
                            priceType,
                            sideType: 'SELL'
                        });

                        if(option3Price===0) return ___allPossibleStrategies

                        const optionListWithHigherStrikePriceThanO3 = optionListWithHigherStrikePrice.filter(o => {
                            if (o.symbol === option2.symbol || o.symbol === option3.symbol)
                                return false

                            if (o.optionDetails?.strikePrice <= option3.optionDetails?.strikePrice)
                                return false

                            return true

                        }
                        );
                        let strategies = optionListWithHigherStrikePriceThanO3.reduce( (___allPossibleStrategies, option4) => {

                            const option4Price = getPriceOfAsset({
                                asset: option4,
                                priceType,
                                sideType: 'BUY'
                            });

                            if(option4Price===0) return ___allPossibleStrategies

                            const middlePrice = option2.optionDetails?.strikePrice === option3.optionDetails?.strikePrice ? option2.optionDetails?.strikePrice : (option3.optionDetails?.strikePrice + option2.optionDetails?.strikePrice) / 2;

                            const stockPriceMiddleRatio = (option4.optionDetails.stockSymbolDetails.last / middlePrice) - 1;
                            if (stockPriceMiddleRatio > maxStockMiddleDistanceInPercent || stockPriceMiddleRatio < minStockMiddleDistanceInPercent)
                                return ___allPossibleStrategies

                            const stockPriceStrike4Ratio = (option4.optionDetails.stockSymbolDetails.last / option4.optionDetails?.strikePrice) - 1;

                            if (stockPriceStrike4Ratio > maxStockStrike4DistanceInPercent || stockPriceStrike4Ratio < minStockStrike4DistanceInPercent)
                                return ___allPossibleStrategies

                            // if (option.optionDetails.stockSymbolDetails.last  > option4.optionDetails?.strikePrice) return ___allPossibleStrategies
                            if (option4.optionDetails?.strikePrice < option2.optionDetails?.strikePrice)
                                return ___allPossibleStrategies



                            const diffOfBUPS_Strikes = option2.optionDetails?.strikePrice - option.optionDetails?.strikePrice;
                            const diffOfBEPS_Strikes = option4.optionDetails?.strikePrice - option3.optionDetails?.strikePrice;

                            const BUPS_BEPS_diffStrikesRatio = diffOfBUPS_Strikes / diffOfBEPS_Strikes;

                            if (BUPS_BEPS_diffStrikesRatio < MIN_BUPS_BEPS_diffStrikesRatio || BUPS_BEPS_diffStrikesRatio > MAX_BUPS_BEPS_diffStrikesRatio)
                                return ___allPossibleStrategies



                            const isButterFly = diffOfBUPS_Strikes === diffOfBEPS_Strikes &&  option2.optionDetails?.strikePrice === option3.optionDetails?.strikePrice
                            


                            const strategyPositions = [
                                {
                                    ...option,
                                    isBuy: true,
                                    getQuantity: () => baseQuantity,
                                    getRequiredMargin() { }
                                },
                                {
                                    ...option2,
                                    isSell: true,
                                    getQuantity: () => baseQuantity,
                                    getRequiredMargin: () => isButterFly ? 0 : diffOfBUPS_Strikes
                                },
                                {
                                    ...option3,
                                    isSell: true,
                                    getQuantity: () =>  baseQuantity * BUPS_BEPS_diffStrikesRatio,
                                    getRequiredMargin() { }
                                },
                                {
                                    ...option4,
                                    isBuy: true,
                                    getQuantity: () => baseQuantity * BUPS_BEPS_diffStrikesRatio,
                                    getRequiredMargin() { }
                                }
                            ]



                            const totalCost = totalCostCalculatorCommon({
                                strategyPositions,
                                getPrice: (strategyPosition) => getPriceOfAsset({
                                    asset: strategyPosition,
                                    priceType,
                                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                                })
                            });







                            
                            const priceThatCauseMaxLoss = Math.min(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))/ 1.2;



                            const minProfitLossOfButterfly = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:priceThatCauseMaxLoss});


                            const minProfitPercent = minProfitLossOfButterfly/Math.abs(totalCost);

                           

                            

                            if(option2.symbol!==option3.symbol  && minProfitPercent <0.02){
                                return ___allPossibleStrategies
                            }
                            if(option2.symbol===option3.symbol && BUPS_BEPS_diffStrikesRatio!==1  && minProfitPercent <0.02){
                                return ___allPossibleStrategies
                            }

                            let priceThatCauseMaxProfit
                            if (BUPS_BEPS_diffStrikesRatio > 1) {
                                priceThatCauseMaxProfit = option3.optionDetails?.strikePrice;

                            } else {
                                priceThatCauseMaxProfit = option2.optionDetails?.strikePrice;

                            }
                            let maxGainOfButterfly = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:priceThatCauseMaxProfit});

                            let profitLossRatio

                            if (minProfitLossOfButterfly > 0) {
                                profitLossRatio = 1
                            } else {

                                profitLossRatio = Math.abs(maxGainOfButterfly) / (Math.abs(maxGainOfButterfly) + Math.abs(minProfitLossOfButterfly))
                            }

                            if (profitLossRatio < minProfitLossRatio)
                                return ___allPossibleStrategies

                           
                            const strategyObj = {
                                option: {
                                    ...option
                                },
                                positions:[option, option2, option3, option4],
                                strategyTypeTitle: "PUT_BUTT_CONDOR",
                                expectedProfitNotif,
                                minProfitToFilter,
                                isButterFly,
                                isWholeProfitable: minProfitLossOfButterfly,
                                name: createStrategyName([option, option2, option3, option4]),
                                isProfitEnough : isProfitEnoughFn && isProfitEnoughFn({minProfitPercent,profitLossRatio}),
                                // profitPercent: totalCost>=0 ? 1 : minProfitPercent
                                profitPercent: totalCost>=0 ? 1 : minProfitPercent
                            }

                            return ___allPossibleStrategies.concat([strategyObj])

                        }
                        , []);

                        return ___allPossibleStrategies.concat(strategies)

                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "PUT_BUTT_CONDOR",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "PUT_BUTT_CONDOR",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && minStockPriceDistanceFromHigherStrikeInPercent !== null && minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                label: "minToHigh",
                value: `${((minStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof maxStockPriceDistanceFromHigherStrikeInPercent !== 'undefined' && maxStockPriceDistanceFromHigherStrikeInPercent !== null && maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                label: "maxToHigh",
                value: `${((maxStockPriceDistanceFromHigherStrikeInPercent) * 100).toFixed(0)}%`
            }, typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, ].filter(Boolean),
            minVol
        })
    }

}

const calcBUCSRatioStrategies = (list, {priceType, strategySubName, minQuantityFactorOfBUCS=0.6,  
    maxQuantityFactorOfBUCS=3, 
    BUCSSOptionListIgnorer=generalConfig.BUCSSOptionListIgnorer, 
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity,maxStockPriceToSarBeSar=Infinity,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingCall => {

                if (BUCSSOptionListIgnorer({
                    option:buyingCall,
                    minVol
                }))
                    return buyingCall


                const buyingCallPrice = getPriceOfAsset({
                    asset: buyingCall,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingCallPrice===0) return buyingCall

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingCall.symbol || !_option.isCall )
                        return false
                    if (_option.optionDetails?.strikePrice <= buyingCall.optionDetails?.strikePrice)
                        return false


                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false


                    return true
                    

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, sellingCall) => {



                    
                    const sellingCallPrice = getPriceOfAsset({
                        asset: sellingCall,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingCallPrice===0) return _allPossibleStrategies



                    let __allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (___allPossibleStrategies, anotherSellingCall) => {


                        const anotherSellingCallPrice = getPriceOfAsset({
                            asset: anotherSellingCall,
                            priceType,
                            sideType: 'SELL'
                        });
                        if(anotherSellingCallPrice===0) return ___allPossibleStrategies



                        const maxProfitOfSellingCall = anotherSellingCallPrice;

                        const strategyPositionsOfBUCS = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                        ]
                        const totalCostOfBUCS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUCS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxLossOfBUCS = Math.min(...strategyPositionsOfBUCS.map(strategyPosition=>strategyPosition.strikePrice))/ 1.2;
                        const priceThatCauseMaxPofitOfBUCS = Math.max(...strategyPositionsOfBUCS.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;



                        const maxLossOfBUCS = totalCostOfBUCS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS, stockPrice:priceThatCauseMaxLossOfBUCS});
                        const maxProfitOfBUCS = totalCostOfBUCS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS, stockPrice:priceThatCauseMaxPofitOfBUCS});



                        const quantityFactorOfBUCS = Math.abs(maxProfitOfSellingCall/maxLossOfBUCS);


                        if (quantityFactorOfBUCS < minQuantityFactorOfBUCS  || quantityFactorOfBUCS > maxQuantityFactorOfBUCS)
                            return ___allPossibleStrategies




                        const strategyPositionsOfBUCS_RATIO = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBUCS/1.3,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1*quantityFactorOfBUCS/1.3,
                                getRequiredMargin() { }
                            },
                            {
                                ...anotherSellingCall,
                                isSell: true,
                                getQuantity: () => 1,

                                getRequiredMargin: () => {
                                    return (calculateOptionMargin({
                                        priceSpot: anotherSellingCall.optionDetails.stockSymbolDetails.last,
                                        strikePrice: anotherSellingCall.optionDetails.strikePrice,
                                        contractSize: 1000,
                                        optionPremium: anotherSellingCall.last,
                                        optionType: anotherSellingCall.isCall ? "call" : "put"
                                    })?.required || 0) / 1000;
                                }
                            },
                        ]


                        const totalCostOfBUCS_RATIO = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUCS_RATIO,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxLossOfBUCS_RATIO = Math.max(...strategyPositionsOfBUCS_RATIO.map(strategyPosition=>strategyPosition.strikePrice)) * 1.3;
                        const priceThatCauseMaxProfitOfBUCS_RATIO = anotherSellingCall.optionDetails.strikePrice;
                        const priceThatCauseMinProfitOfBUCS_RATIO = Math.min(...strategyPositionsOfBUCS_RATIO.map(strategyPosition=>strategyPosition.strikePrice)) / 1.3;



                        

                      

                        const maxLossOfBUCS_RATIO = totalCostOfBUCS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS_RATIO, stockPrice:priceThatCauseMaxLossOfBUCS_RATIO});
                        const maxProfitOfBUCS_RATIO = totalCostOfBUCS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS_RATIO, stockPrice:priceThatCauseMaxProfitOfBUCS_RATIO});
                        const minProfitOfBUCS_RATIO = totalCostOfBUCS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS_RATIO, stockPrice:priceThatCauseMinProfitOfBUCS_RATIO});


                        const maxProfitPercentOfBUCS_RATIO = maxProfitOfBUCS_RATIO / Math.abs(totalCostOfBUCS_RATIO);
                        const minProfitPercentOfBUCS_RATIO = minProfitOfBUCS_RATIO / Math.abs(totalCostOfBUCS_RATIO);

                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBUCS_RATIO, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const breakeven = breakevenList[0];


                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && maxLossOfBUCS_RATIO>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return _allPossibleStrategies
                        }else{
                            if(!anotherSellingCall?.optionDetails?.stockSymbolDetails?.last) return _allPossibleStrategies

                            stockPriceToSarBeSarPercent = (breakeven /anotherSellingCall.optionDetails.stockSymbolDetails.last ) - 1;

                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return _allPossibleStrategies
                        }

                        

                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingCall
                            },
                            positions:[buyingCall, sellingCall, anotherSellingCall],
                            strategyTypeTitle: "BUCS_RATIO",
                            expectedProfitNotif,
                            minProfitToFilter,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBUCS_RATIO),
                            name: createStrategyName([buyingCall, sellingCall, anotherSellingCall]),
                            // profitPercent: isFullBodyProfitable ? 1: -stockPriceToSarBeSarPercent 
                            profitPercent: isFullBodyProfitable ? 10: minProfitPercentOfBUCS_RATIO 
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUCS_RATIO",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUCS_RATIO",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}




const calcBUPSRatioStrategies = (list, {priceType, strategySubName, minQuantityFactorOfBUPS=0.6, 
    minStockPriceToSarBeSar=-Infinity,
    maxStockPriceToSarBeSar=Infinity,
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {
    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingPut => {
                if (!buyingPut.optionDetails?.stockSymbolDetails || !buyingPut.isPut){
                    return buyingPut
                }

                const buyingPutPrice = getPriceOfAsset({
                    asset: buyingPut,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingPutPrice===0) return buyingPut


              
                const putListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingPut.symbol || !_option.isPut )
                        return
                    if (_option.optionDetails?.strikePrice < buyingPut.optionDetails?.strikePrice)
                        return


                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    return stockPriceHigherStrikeRatio > minStockPriceDistanceInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceInPercent

                }
                );

                const callListHigherStrikeThanBuyingPut = optionListOfSameDate.filter(_option => {
                    if (!_option.isCall )
                        return false
                    if (_option.optionDetails?.strikePrice < buyingPut.optionDetails?.strikePrice)
                        return false


                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    return true

                }
                );

                let allPossibleStrategies = putListWithHigherStrikePrice.reduce( (_allPossibleStrategies, sellingPut) => {



                  

                    const sellingPutPrice = getPriceOfAsset({
                        asset: sellingPut,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingPutPrice===0) return _allPossibleStrategies
                   


                    let __allPossibleStrategies = callListHigherStrikeThanBuyingPut.reduce( (___allPossibleStrategies, sellingCall) => {


                     


                        const sellingCallPrice = getPriceOfAsset({
                            asset: sellingCall,
                            priceType,
                            sideType: 'SELL'
                        });
                        if (sellingCallPrice === 0) return ___allPossibleStrategies


                        const maxProfitOfSellingCall = sellingCallPrice;


                        const diffOfBUPS_Strikes = sellingPut.optionDetails?.strikePrice - buyingPut.optionDetails?.strikePrice;
                        const strategyPositionsOfBUPS = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => diffOfBUPS_Strikes
                            },
                        ]



                        const totalCostOfBUPS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUPS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxLossOfBUPS = Math.min(...strategyPositionsOfBUPS.map(strategyPosition=>strategyPosition.strikePrice))/ 1.2;



                        const maxLossOfBUPS = totalCostOfBUPS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUPS, stockPrice:priceThatCauseMaxLossOfBUPS});



                        const quantityFactorOfBUPS = Math.abs(maxProfitOfSellingCall/maxLossOfBUPS);


                        if (quantityFactorOfBUPS < minQuantityFactorOfBUPS)
                            return ___allPossibleStrategies


                        // TODO: sellingCall margin
                        const strategyPositionsOfBUPS_RATIO = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBUPS/1.3,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1*quantityFactorOfBUPS/1.3,
                                getRequiredMargin: () => diffOfBUPS_Strikes
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => {
                                    return (calculateOptionMargin({
                                        priceSpot: sellingCall.optionDetails.stockSymbolDetails.last,
                                        strikePrice: sellingCall.optionDetails.strikePrice,
                                        contractSize: 1000,
                                        optionPremium: sellingCall.last,
                                        optionType: sellingCall.isCall ? "call" : "put"
                                    })?.required || 0) / 1000;
                                }
                            },
                        ]

                        const totalCostOfBUPS_RATIO = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUPS_RATIO,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxLossOfBUPS_RATIO = Math.max(...strategyPositionsOfBUPS_RATIO.map(strategyPosition=>strategyPosition.strikePrice)) * 1.3;
                        const priceThatCauseMaxProfitOfBUPS_RATIO = sellingCall.optionDetails.strikePrice;
                        const priceThatCauseMinProfitOfBUPS_RATIO = Math.min(...strategyPositionsOfBUPS_RATIO.map(strategyPosition=>strategyPosition.strikePrice)) / 1.3;


                        const maxLossOfBUPS_RATIO = totalCostOfBUPS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUPS_RATIO, stockPrice:priceThatCauseMaxLossOfBUPS_RATIO});
                        const maxProfitOfBUPS_RATIO = totalCostOfBUPS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUPS_RATIO, stockPrice:priceThatCauseMaxProfitOfBUPS_RATIO});
                        const minProfitOfBUPS_RATIO = totalCostOfBUPS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUPS_RATIO, stockPrice:priceThatCauseMinProfitOfBUPS_RATIO});

                        const maxProfitPercentOfBUPS_RATIO = maxProfitOfBUPS_RATIO / Math.abs(totalCostOfBUPS_RATIO);
                        const minProfitPercentOfBUPS_RATIO = minProfitOfBUPS_RATIO / Math.abs(totalCostOfBUPS_RATIO);

                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBUPS_RATIO, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const breakeven = breakevenList[0];


                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && maxLossOfBUPS_RATIO>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return _allPossibleStrategies
                        }else{
                            if(!sellingCall?.optionDetails?.stockSymbolDetails?.last) return _allPossibleStrategies

                            stockPriceToSarBeSarPercent = (breakeven /sellingCall.optionDetails.stockSymbolDetails.last ) - 1;

                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return _allPossibleStrategies
                        }


                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingPut
                            },
                            positions:[buyingPut, sellingPut, sellingCall],
                            strategyTypeTitle: "BUPS_Ratio",
                            expectedProfitNotif,
                            minProfitToFilter,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBUPS_RATIO),
                            name: createStrategyName([buyingPut, sellingPut, sellingCall]),
                            profitPercent: isFullBodyProfitable ? 10 : minProfitPercentOfBUPS_RATIO
                            // profitPercent: isFullBodyProfitable ? 1 : -stockPriceToSarBeSarPercent
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingPut,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUPS_Ratio",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUPS_Ratio",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}



// Jade Lizard
const calcBECSRatioStrategies = (list, {priceType, strategySubName, minQuantityFactorOfBECS=1.1, 
    minStockPriceToSarBeSar=-Infinity,
    maxStockPriceToSarBeSar=Infinity,
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {
    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingCall => {
                if (!buyingCall.optionDetails?.stockSymbolDetails || !buyingCall.isCall ){
                    return buyingCall
                }

                const buyingCallPrice = getPriceOfAsset({
                    asset: buyingCall,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingCallPrice===0) return buyingCall


              
                const callListWithLowerStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingCall.symbol || !_option.isCall )
                        return
                    if (_option.optionDetails?.strikePrice >= buyingCall.optionDetails?.strikePrice)
                        return


                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceLowerStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    return stockPriceLowerStrikeRatio > minStockPriceDistanceInPercent && stockPriceLowerStrikeRatio < maxStockPriceDistanceInPercent

                }
                );

                const putListLowerStrikeThanBuyingCall = optionListOfSameDate.filter(_option => {
                    if (!_option.isPut )
                        return false
                    if (_option.optionDetails?.strikePrice > buyingCall.optionDetails?.strikePrice)
                        return false


                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    return true

                }
                );

                let allPossibleStrategies = callListWithLowerStrikePrice.reduce( (_allPossibleStrategies, sellingCall) => {



                  

                    const sellingCallPrice = getPriceOfAsset({
                        asset: sellingCall,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingCallPrice===0) return _allPossibleStrategies
                   


                    let __allPossibleStrategies = putListLowerStrikeThanBuyingCall.reduce( (___allPossibleStrategies, sellingPut) => {


                     


                        const sellingPutPrice = getPriceOfAsset({
                            asset: sellingPut,
                            priceType,
                            sideType: 'SELL'
                        });
                        if (sellingPutPrice === 0) return ___allPossibleStrategies


                        const maxProfitOfSellingPut = sellingPutPrice;


                        const diffOfBECS_Strikes = buyingCall.optionDetails?.strikePrice - sellingCall.optionDetails?.strikePrice;
                        const strategyPositionsOfBECS = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => diffOfBECS_Strikes
                            },
                        ]



                        const totalCostOfBECS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBECS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxLossOfBECS = Math.max(...strategyPositionsOfBECS.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;


                        const maxLossOfBECS = totalCostOfBECS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBECS, stockPrice:priceThatCauseMaxLossOfBECS});


                        const quantityFactorOfBECS = Math.abs(maxProfitOfSellingPut/maxLossOfBECS);


                        if (quantityFactorOfBECS < minQuantityFactorOfBECS)
                            return ___allPossibleStrategies



                        // TODO: selling put margin
                        const strategyPositionsOfBECS_RATIO = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBECS/1.3,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1*quantityFactorOfBECS/1.3,
                                getRequiredMargin: () => diffOfBECS_Strikes
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => {
                                    return (calculateOptionMargin({
                                        priceSpot: sellingPut.optionDetails.stockSymbolDetails.last,
                                        strikePrice: sellingPut.optionDetails.strikePrice,
                                        contractSize: 1000,
                                        optionPremium: sellingPut.last,
                                        optionType: sellingPut.isCall ? "call" : "put"
                                    })?.required || 0) / 1000;
                                }
                            },
                        ]



                        


                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBECS_RATIO, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                         const totalCostOfBECS_RATIO = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBECS_RATIO,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMinProfitOfBECS_RATIO = Math.max(...strategyPositionsOfBECS_RATIO.map(strategyPosition=>strategyPosition.strikePrice)) * 1.3;

                        const minProfitOfBECS_RATIO = totalCostOfBECS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBECS_RATIO, stockPrice:priceThatCauseMinProfitOfBECS_RATIO});


                        const minProfitPercentOfBECS_RATIO = minProfitOfBECS_RATIO / Math.abs(totalCostOfBECS_RATIO);


                        const breakeven = breakevenList[0];

                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && minProfitOfBECS_RATIO>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return _allPossibleStrategies
                        }else{

                            stockPriceToSarBeSarPercent = (breakeven /sellingPut.optionDetails.stockSymbolDetails.last ) - 1;
                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return _allPossibleStrategies
                        }


                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingCall
                            },
                            positions:[buyingCall, sellingCall, sellingPut],
                            strategyTypeTitle: "BECS_Ratio",
                            minProfitToFilter,
                            expectedProfitNotif,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBECS_RATIO),
                            name: createStrategyName([buyingCall, sellingCall, sellingPut]),
                            // profitPercent: isFullBodyProfitable? 1: stockPriceToSarBeSarPercent
                            profitPercent: isFullBodyProfitable? 10: minProfitPercentOfBECS_RATIO
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BECS_Ratio",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BECS_Ratio",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}


const calcBEPSRatioStrategies = (list, {priceType, strategySubName, minQuantityFactorOfBEPS=0.6, 
    minStockPriceToSarBeSar=-Infinity,
    maxStockPriceToSarBeSar=Infinity,
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {
    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingPut => {
                if (!buyingPut.optionDetails?.stockSymbolDetails || !buyingPut.isPut ){
                    return buyingPut
                }

                const buyingPutPrice = getPriceOfAsset({
                    asset: buyingPut,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingPutPrice===0) return buyingPut


              
                const putListWithLowerStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingPut.symbol || !_option.isPut )
                        return
                    if (_option.optionDetails?.strikePrice >= buyingPut.optionDetails?.strikePrice)
                        return


                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false


                    return true

                  
                }
                );

                

                let allPossibleStrategies = putListWithLowerStrikePrice.reduce( (_allPossibleStrategies, sellingPut) => {

                    const stockPriceLowerStrikeRatio = (sellingPut.optionDetails.stockSymbolDetails.last / sellingPut.optionDetails?.strikePrice) - 1;

                    if(stockPriceLowerStrikeRatio < minStockPriceDistanceInPercent || stockPriceLowerStrikeRatio > maxStockPriceDistanceInPercent){
                        return _allPossibleStrategies
                    }


                  

                    const sellingPutPrice = getPriceOfAsset({
                        asset: sellingPut,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingPutPrice===0) return _allPossibleStrategies
                   


                    let __allPossibleStrategies = putListWithLowerStrikePrice.reduce( (___allPossibleStrategies, anotherSellingPut) => {


                     


                        const anotherSellingPutPrice = getPriceOfAsset({
                            asset: anotherSellingPut,
                            priceType,
                            sideType: 'SELL'
                        });
                        if (anotherSellingPutPrice === 0) return ___allPossibleStrategies


                        const maxProfitOfSellingPut = anotherSellingPutPrice;


                        const diffOfBEPS_Strikes = buyingPut.optionDetails?.strikePrice - anotherSellingPut.optionDetails?.strikePrice;
                        const strategyPositionsOfBEPS = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                        ]



                        const totalCostOfBEPS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBEPS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxLossOfBEPS = Math.max(...strategyPositionsOfBEPS.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;



                        const maxLossOfBEPS = totalCostOfBEPS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBEPS, stockPrice:priceThatCauseMaxLossOfBEPS});



                        const quantityFactorOfBEPS = Math.abs(maxProfitOfSellingPut/maxLossOfBEPS);

                         if (quantityFactorOfBEPS < minQuantityFactorOfBEPS)
                            return ___allPossibleStrategies



                        const strategyPositionsOfBEPS_RATIO = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBEPS/1.3,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1*quantityFactorOfBEPS/1.3,
                                getRequiredMargin() { }
                            },
                            {
                                ...anotherSellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => {
                                    return (calculateOptionMargin({
                                        priceSpot: anotherSellingPut.optionDetails.stockSymbolDetails.last,
                                        strikePrice: anotherSellingPut.optionDetails.strikePrice,
                                        contractSize: 1000,
                                        optionPremium: anotherSellingPut.last,
                                        optionType: anotherSellingPut.isCall ? "call" : "put"
                                    })?.required || 0) / 1000;
                                }
                            },
                        ]


                       

                       


                         const totalCostOfBEPS_RATIO = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBEPS_RATIO,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxLossOfBEPS_RATIO = Math.min(...strategyPositionsOfBEPS_RATIO.map(strategyPosition=>strategyPosition.strikePrice)) / 1.2;
                        const priceThatCauseMaxProfitOfBEPS_RATIO = sellingPut.optionDetails.strikePrice;
                        const priceThatCauseMinProfitOfBEPS_RATIO = Math.max(...strategyPositionsOfBEPS_RATIO.map(strategyPosition=>strategyPosition.strikePrice)) * 1.3;


                        



                        const maxLossOfBEPS_RATIO = totalCostOfBEPS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBEPS_RATIO, stockPrice:priceThatCauseMaxLossOfBEPS_RATIO});
                        const maxProfitOfBEPS_RATIO = totalCostOfBEPS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBEPS_RATIO, stockPrice:priceThatCauseMaxProfitOfBEPS_RATIO});
                        const minProfitOfBEPS_RATIO = totalCostOfBEPS_RATIO + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBEPS_RATIO, stockPrice:priceThatCauseMinProfitOfBEPS_RATIO});


                        const maxProfitPercentOfBEPS_RATIO = maxProfitOfBEPS_RATIO / Math.abs(totalCostOfBEPS_RATIO);
                        const minProfitPercentOfBEPS_RATIO = minProfitOfBEPS_RATIO / Math.abs(totalCostOfBEPS_RATIO);

                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBEPS_RATIO, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const breakeven = breakevenList[0];


                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && maxLossOfBEPS_RATIO>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return _allPossibleStrategies
                        }else{

                            stockPriceToSarBeSarPercent = (breakeven /anotherSellingPut.optionDetails.stockSymbolDetails.last ) - 1;

                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return _allPossibleStrategies
                        }







                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingPut
                            },
                            positions:[buyingPut, sellingPut, anotherSellingPut],
                            strategyTypeTitle: "BEPS_Ratio",
                            expectedProfitNotif,
                            minProfitToFilter,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBEPS_RATIO),
                            name: createStrategyName([buyingPut, sellingPut, anotherSellingPut]),
                            profitPercent: isFullBodyProfitable ? 10 : minProfitPercentOfBEPS_RATIO
                            // profitPercent: isFullBodyProfitable ? 1 : stockPriceToSarBeSarPercent
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingPut,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BEPS_Ratio",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BEPS_Ratio",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}




// مرید پوت مصنوعی
const calcBUPS_COLLARStrategies = (list, {priceType, expectedProfitPerMonth, 
    minProfitToFilter,
    settlementGainChoosePriceType="MIN", strategySubName, 
    BUPSOptionListIgnorer=generalConfig.BUPSOptionListIgnorer, 
    justIfWholeIsPofitable=false,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BUPSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option

                const optionPrice = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'BUY'
                });

                if(optionPrice===0) return option
               

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ط'))
                        return false
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return false
                    
                    return true

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, _option) => {

                    const _optionPrice = getPriceOfAsset({
                        asset: _option,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(_optionPrice===0) return _allPossibleStrategies


                    const callOptionWithSameStrike = optionListOfSameDate.find(optionOfSameDate => {
                        return optionOfSameDate.isCall && optionOfSameDate.bestSell > 0 && (optionOfSameDate.optionDetails?.strikePrice === _option.optionDetails?.strikePrice)
                    }
                    );

                    if (!callOptionWithSameStrike) {
                        return _allPossibleStrategies
                    }


                    const callOptionWithSameStrikePrice = getPriceOfAsset({
                        asset: callOptionWithSameStrike,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(callOptionWithSameStrikePrice===0) return _allPossibleStrategies


                    if (
                        hasGreaterRatio({
                            num1: Math.abs(_optionPrice -optionPrice) ,
                            num2: callOptionWithSameStrikePrice,
                            properRatio: 30
                        })
                    ) {
                        return _allPossibleStrategies
                    }

                    const stockPriceHigherStrikeRatio = (option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    if (stockPriceHigherStrikeRatio < minStockPriceDistanceInPercent || stockPriceHigherStrikeRatio > maxStockPriceDistanceInPercent)
                        return _allPossibleStrategies











                    const diffOfBUPS_Strikes = _option.optionDetails?.strikePrice - option.optionDetails?.strikePrice;



                    const strategyPositions = [
                        {
                            ...option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ..._option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => diffOfBUPS_Strikes
                        },
                        {
                            ...callOptionWithSameStrike,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                       
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });



                    const offsetPrice = Math.min(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))/ 1.2;



                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});

                    if(justIfWholeIsPofitable && profit<0) return _allPossibleStrategies


                    const profitPercent = profit / Math.abs(totalCost);



                    const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})
                    const profitOfSettlement = totalCost + settlementGain;
                    const profitPercentOfSettlement = profitOfSettlement / Math.abs(totalCost);

                    if(profitPercentOfSettlement<-0.20) return _allPossibleStrategies

                     


                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option,callOptionWithSameStrike],
                        strategyPositions,
                        currentStockPrice:option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        strategyTypeTitle: "BUPS_COLLAR",
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        isWholeProfitable : profit>=0,
                        name: createStrategyName([option, _option,callOptionWithSameStrike]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUPS_COLLAR",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_BES,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUPS_COLLAR",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}

const calcBUCS_COLLAR_Strategies = (list, {priceType, expectedProfitPerMonth, strategySubName, 
    BUCSSOptionListIgnorer=generalConfig.BUCSSOptionListIgnorer, 
    minProfitToFilter,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, 
    justIfWholeIsPofitable=false,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BUCSSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option


                const optionPrice = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'BUY'
                });

                if(optionPrice===0) return option

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ض') )
                        return
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return

                    if (!_option.optionDetails?.stockSymbolDetails?.last)
                        return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    return stockPriceHigherStrikeRatio > minStockPriceDistanceInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceInPercent

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, _option) => {


                    const _optionPrice = getPriceOfAsset({
                        asset: _option,
                        priceType,
                        sideType: 'SELL'
                    });

                    if (_optionPrice === 0) return _allPossibleStrategies

                    const putOptionWithSameStrike = optionListOfSameDate.find(optionOfSameDate => {
                        return optionOfSameDate.isPut && optionOfSameDate.bestSell > 0 && (optionOfSameDate.optionDetails?.strikePrice === _option.optionDetails?.strikePrice)
                    }
                    );

                    if (!putOptionWithSameStrike) {
                        return _allPossibleStrategies
                    }

                    const putOptionWithSameStrikePrice = getPriceOfAsset({
                        asset: putOptionWithSameStrike,
                        priceType,
                        sideType: 'BUY'
                    });

                    if (putOptionWithSameStrikePrice === 0) return _allPossibleStrategies


                    if (
                        hasGreaterRatio({
                            num1: Math.abs(optionPrice - _optionPrice) ,
                            num2: putOptionWithSameStrikePrice,
                            properRatio: 30
                        })
                    ) {
                        return _allPossibleStrategies
                    }


                    
                    const strategyPositions = [
                        {
                            ...option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ..._option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...putOptionWithSameStrike,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                       
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    const offsetPrice = Math.max(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;

                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});

                    const profitPercent = profit / Math.abs(totalCost);


                    if(justIfWholeIsPofitable && profit<0) return _allPossibleStrategies




                    const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})
                    const profitOfSettlement = totalCost + settlementGain;
                    const profitPercentOfSettlement = profitOfSettlement / Math.abs(totalCost);


                    if(profitPercentOfSettlement<-0.20) return _allPossibleStrategies



                    


                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option,putOptionWithSameStrike],

                        strategyPositions,
                        currentStockPrice:option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,


                        strategyTypeTitle: "BUCS_COLLAR",
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        isWholeProfitable : profit>=0,
                        name: createStrategyName([option, _option,putOptionWithSameStrike]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUCS_COLLAR",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_BES,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUCS_COLLAR",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}


const calcBEPS_COLLAR_Strategies = (list, {priceType, expectedProfitPerMonth, 
    strategySubName, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minProfitToFilter,
    filteredList,
            optionsGroupedByStock,
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, 
    justIfWholeIsPofitable=false,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.isPut )
                    return option


                const optionPrice = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'SELL'
                });

                if(optionPrice===0) return option

                const putListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === option.symbol || !_option.isPut )
                        return
                    if (_option.optionDetails?.strikePrice <= option.optionDetails?.strikePrice)
                        return

                    if(!_option.optionDetails?.stockSymbolDetails) return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    return stockPriceHigherStrikeRatio > minStockPriceDistanceInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceInPercent

                }
                );

                let allPossibleStrategies = putListWithHigherStrikePrice.reduce( (_allPossibleStrategies, buyingPut) => {

                    const buyingPutPrice = getPriceOfAsset({
                        asset: buyingPut,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(buyingPutPrice===0) return _allPossibleStrategies

                    const callWithSameStrikeOfSellingPut = optionListOfSameDate.find(optionOfSameDate => {
                        return optionOfSameDate.isCall && optionOfSameDate.bestSell > 0 && (optionOfSameDate.optionDetails?.strikePrice === option.optionDetails?.strikePrice)
                    }
                    );

                    if (!callWithSameStrikeOfSellingPut) {
                        return _allPossibleStrategies
                    }

                    const callWithSameStrikeOfSellingPutPrice = getPriceOfAsset({
                        asset: callWithSameStrikeOfSellingPut,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(callWithSameStrikeOfSellingPutPrice===0) return _allPossibleStrategies



                    if (
                        hasGreaterRatio({
                            num1: Math.abs(buyingPutPrice -optionPrice) ,
                            num2: callWithSameStrikeOfSellingPutPrice,
                            properRatio: 30
                        })
                    ) {
                        return _allPossibleStrategies
                    }



                    const strategyPositions = [
                        {
                            ...buyingPut,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...callWithSameStrikeOfSellingPut,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                       
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });



                    const offsetPrice = Math.min(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))/ 1.2;



                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});


                    const profitPercent = profit / Math.abs(totalCost);



                    if(justIfWholeIsPofitable && profit<0) return _allPossibleStrategies






                    const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})
                    const profitOfSettlement = totalCost + settlementGain;
                    const profitPercentOfSettlement = profitOfSettlement / Math.abs(totalCost);

                    if(profitPercentOfSettlement<-0.20) return _allPossibleStrategies


                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, buyingPut,callWithSameStrikeOfSellingPut],
                        strategyPositions,
                        currentStockPrice:option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        strategyTypeTitle: "BEPS_COLLAR",
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        isWholeProfitable : profit>=0,
                        name: createStrategyName([option, buyingPut,callWithSameStrikeOfSellingPut]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BEPS_COLLAR",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_BES,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BEPS_COLLAR",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}




const calcBECS_COLLAR_Strategies = (list, {priceType, expectedProfitPerMonth, 
    strategySubName, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minProfitToFilter,
    filteredList,
            optionsGroupedByStock,
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, 
    justIfWholeIsPofitable=false,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

  

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.isCall )
                    return option


                const optionPrice = getPriceOfAsset({
                    asset: option,
                    priceType,
                    sideType: 'SELL'
                });

                if(optionPrice===0) return option

                const callListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === option.symbol || !_option.isCall )
                        return
                    if (_option.optionDetails?.strikePrice <= option.optionDetails?.strikePrice)
                        return

                    if(!_option.optionDetails?.stockSymbolDetails) return false

                    const stockPriceHigherStrikeRatio = (_option.optionDetails.stockSymbolDetails.last / _option.optionDetails?.strikePrice) - 1;

                    return stockPriceHigherStrikeRatio > minStockPriceDistanceInPercent && stockPriceHigherStrikeRatio < maxStockPriceDistanceInPercent

                }
                );

                let allPossibleStrategies = callListWithHigherStrikePrice.reduce( (_allPossibleStrategies, buyingCall) => {

                    const buyingCallPrice = getPriceOfAsset({
                        asset: buyingCall,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(buyingCallPrice===0) return _allPossibleStrategies

                    const putWithSameStrikeOfSellingCall = optionListOfSameDate.find(optionOfSameDate => {
                        return optionOfSameDate.isPut && optionOfSameDate.bestSell > 0 && (optionOfSameDate.optionDetails?.strikePrice === option.optionDetails?.strikePrice)
                    }
                    );

                    if (!putWithSameStrikeOfSellingCall) {
                        return _allPossibleStrategies
                    }

                    const putWithSameStrikeOfSellingCallPrice = getPriceOfAsset({
                        asset: putWithSameStrikeOfSellingCall,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(putWithSameStrikeOfSellingCallPrice===0) return _allPossibleStrategies



                    if (
                        hasGreaterRatio({
                            num1: Math.abs(buyingCallPrice -optionPrice) ,
                            num2: putWithSameStrikeOfSellingCallPrice,
                            properRatio: 30
                        })
                    ) {
                        return _allPossibleStrategies
                    }


                     const diffOfBECS_Strikes = buyingCall.optionDetails?.strikePrice - option.optionDetails?.strikePrice;
                    const strategyPositions = [
                        {
                            ...buyingCall,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin:()=>diffOfBECS_Strikes
                        },
                        {
                            ...putWithSameStrikeOfSellingCall,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                       
                    ]



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });



                    const offsetPrice = Math.max(...strategyPositions.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;



                    const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice});


                    const profitPercent = profit / Math.abs(totalCost);



                    if(justIfWholeIsPofitable && profit<0) return _allPossibleStrategies






                    const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})
                    const profitOfSettlement = totalCost + settlementGain;
                    const profitPercentOfSettlement = profitOfSettlement / Math.abs(totalCost);

                    if(profitPercentOfSettlement<-0.20) return _allPossibleStrategies


                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, buyingCall,putWithSameStrikeOfSellingCall],
                        strategyPositions,
                        currentStockPrice:option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        strategyTypeTitle: "BECS_COLLAR",
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        isWholeProfitable: profit>=0,
                        name: createStrategyName([option, buyingCall,putWithSameStrikeOfSellingCall]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BECS_COLLAR",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_BES,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BECS_COLLAR",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}



const calcCOVEREDStrategies = (list, {priceType, expectedProfitPerMonth, 
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minProfitToFilter,
    filteredList,
            optionsGroupedByStock,
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionListOfStock] of Object.entries(optionsGroupedByStock)) {

        const _enrichedList = optionListOfStock.map(option => {

            if (!option.optionDetails?.stockSymbolDetails)
                return option

            if (!option.symbol.startsWith('ض'))
                return option

            const sellingOptionPrice = getPriceOfAsset({
                asset: option,
                priceType,
                sideType: 'SELL'
            });

            if (sellingOptionPrice === 0) return option


            const strategyPositions = [
                {
                    ...option.optionDetails?.stockSymbolDetails,
                    isBuy: true,
                    getQuantity: () => baseQuantity,
                    getRequiredMargin() { }
                },
                {
                    ...option,
                    isSell: true,
                    getQuantity: () => baseQuantity,
                    getRequiredMargin() { }
                },

            ]



            const totalCost = totalCostCalculatorCommon({
                strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            
            const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})

            const profit = totalCost + settlementGain;
            const profitPercent = profit / Math.abs(totalCost);



            const breakeven = option.optionDetails.stockSymbolDetails.last - sellingOptionPrice;
            const stockPriceToSarBeSarPercent = (breakeven /option.optionDetails.stockSymbolDetails.last ) - 1;

            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar) {
                return option
            }

           

            const strategyObj = {
                option: {
                    ...option
                },
                positions:[option.optionDetails?.stockSymbolDetails, option],
                strategyTypeTitle: "COVERED",
                minProfitToFilter,
                expectedProfitNotif,
                expectedProfitPerMonth,
                stockPriceToSarBeSarPercent,
                strategyPositions,
                breakeven,
                settlementTimeDiff : option.settlementTimeDiff,
                name: createStrategyName([option.optionDetails?.stockSymbolDetails, option]),
                profitPercent
            }

            return {
                ...option,
                allPossibleStrategies: [strategyObj]
            }

        }
        );

        enrichedList = enrichedList.concat(_enrichedList)

    }

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "COVERED",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "COVERED",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}


const calcCOVERED_BUY_PUT_Strategies = (list, { priceType, expectedProfitPerMonth,
    min_time_to_settlement = -Infinity, max_time_to_settlement = generalConfig.max_time_to_settlement,
    minProfitToFilter,
    coveredStrategyList,
    optionsGroupedByStock,
    minStockPriceDistanceInPercent = -Infinity, maxStockPriceDistanceInPercent = Infinity,
    minStockPriceToSarBeSar = -Infinity, maxStockPriceToSarBeSar = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {



    const enrichedList = coveredStrategyList.map(coveredStrategy => {

        if(coveredStrategy.profitPercent<=0) return coveredStrategy.option

        const coveredTotalCost = totalCostCalculatorCommon({
            strategyPositions: coveredStrategy.strategyPositions,
            getPrice: (strategyPosition) => getPriceOfAsset({
                asset: strategyPosition,
                priceType,
                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
            })
        });


        const coveredSettlementGain = settlementGainCalculator({ strategyPositions: coveredStrategy.strategyPositions, stockPrice: coveredStrategy.option.strikePrice * 1.2 })

        const coveredProfit = coveredTotalCost + coveredSettlementGain;



        const allStockOptions = optionsGroupedByStock[coveredStrategy.option.optionDetails.stockSymbol] || [];


        const allPutList = allStockOptions.filter(option => option.isPut &&  option.strikePrice > coveredStrategy.option.strikePrice  &&  option.settlementTimeDiff === coveredStrategy.settlementTimeDiff);



        const allPossibleStrategies = allPutList.reduce((_allPossibleStrategies, put) => {

            const buyingOptionPrice = getPriceOfAsset({
                asset: put,
                priceType,
                sideType: 'BUY'
            });

            if (buyingOptionPrice === 0) return _allPossibleStrategies

           



            const quantityFactorOfBuyingPut = Math.abs(coveredProfit / buyingOptionPrice) / 1.3;

            const strategyPositions = [
                ...coveredStrategy.strategyPositions,
                {
                    ...put,
                    isBuy: true,
                    getQuantity: () => quantityFactorOfBuyingPut,
                    getRequiredMargin() { }
                },

            ]


            const totalCost = totalCostCalculatorCommon({
                strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const settlementGain = settlementGainCalculator({ strategyPositions, stockPrice: put.optionDetails.stockSymbolDetails.last })
            const minSettlementGain = settlementGainCalculator({ strategyPositions, stockPrice: Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3 })

            const profit = totalCost + settlementGain;
            const minProfit = totalCost + minSettlementGain;

            const profitPercent = profit / Math.abs(totalCost);
            const minProfitPercent = minProfit / Math.abs(totalCost);


            const breakevenList = findBreakevenList({
                positions: strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const breakeven = breakevenList[0];



            const strategyObj = {
                // TODO:remove option prop
                option: {
                    ...put
                },
                positions: [coveredStrategy.option.optionDetails?.stockSymbolDetails, coveredStrategy.option, put],
                strategyTypeTitle: "COVERED_BUY_PUT",
                strategyPositions,
                currentStockPrice: put.optionDetails?.stockSymbolDetails?.last,
                totalCost,
                expectedProfitNotif,
                minProfitToFilter,
                expectedProfitPerMonth,
                breakeven,
                isWholeProfitable: (profitPercent>0 && !breakeven),
                settlementTimeDiff: put.settlementTimeDiff,
                name: createStrategyName([coveredStrategy.option.optionDetails?.stockSymbolDetails, coveredStrategy.option, put]),
                profitPercent,
                minProfitPercent
            }

            return _allPossibleStrategies.concat([strategyObj])



        }, []);

        return {
            ...coveredStrategy.option,
            allPossibleStrategies
        }


    });




    return {

        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "COVERED_BUY_PUT",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "COVERED_BUY_PUT",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}

const calcCOVERED_CONVERSION_Strategies = (list, {priceType, 
    minProfitToFilter,
    filteredList,
    optionsGroupedByStock,
    expectedProfitPerMonth, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {


    let enrichedList = [];
    for (let[stockSymbol,optionListOfStock] of Object.entries(optionsGroupedByStock)) {

        const _enrichedList = optionListOfStock.map(option => {

            if (!option.optionDetails?.stockSymbolDetails)
                return option


            const sellingOptionPrice = getPriceOfAsset({
                asset: option,
                priceType,
                sideType: 'SELL'
            });

            if (sellingOptionPrice === 0) return option


            const stockPriceStrikeRatio = (option.optionDetails.stockSymbolDetails.last / option.optionDetails?.strikePrice) - 1;

            if (!option.symbol.startsWith('ض')  || stockPriceStrikeRatio < minStockPriceDistanceInPercent || stockPriceStrikeRatio > maxStockPriceDistanceInPercent)
                return option

            const putOptionWithSameStrike = optionListOfStock.find(optionOfStock => {
                return optionOfStock.isPut && optionOfStock.optionDetails.date === option.optionDetails.date && optionOfStock.bestSell > 0 && (optionOfStock.optionDetails?.strikePrice === option.optionDetails?.strikePrice)
            }
            );

            

            if (!putOptionWithSameStrike) {
                return {
                    ...option,
                    allPossibleStrategies: []
                }
            }

            const buyingPutOptionPrice = getPriceOfAsset({
                asset: putOptionWithSameStrike,
                priceType,
                sideType: 'BUY'
            });

            if (buyingPutOptionPrice === 0) return option


            const strategyPositions = [
                {
                    ...option.optionDetails?.stockSymbolDetails,
                    isBuy: true,
                    getQuantity: () => baseQuantity,
                    getRequiredMargin() { }
                },
                {
                    ...option,
                    isSell: true,
                    getQuantity: () => baseQuantity,
                    getRequiredMargin() { }
                },
                {
                    ...putOptionWithSameStrike,
                    isBuy: true,
                    getQuantity: () => baseQuantity,
                    getRequiredMargin() { }
                },

            ]



            const totalCost = totalCostCalculatorCommon({
                strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            
            const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})

            const profit = totalCost + settlementGain;
            const profitPercent = profit / Math.abs(totalCost);



            const settlementTimeDiff = option.settlementTimeDiff;

                        

            
            const strategyObj = {
                option: {
                    ...option
                },
                minProfitToFilter,
                positions:[option.optionDetails?.stockSymbolDetails, option,putOptionWithSameStrike],
                strategyTypeTitle: "CONVERSION",
                currentStockPrice : option.optionDetails?.stockSymbolDetails.last,
                strategyPositions,
                totalCost,
                settlementTimeDiff,
                expectedProfitNotif,
                expectedProfitPerMonth,
                isWholeProfitable : profit>=0,
                name: createStrategyName([option.optionDetails?.stockSymbolDetails, option]),
                profitPercent
            }

            return {
                ...option,
                allPossibleStrategies: [strategyObj]
            }

        }
        );

        enrichedList = enrichedList.concat(_enrichedList)

    }

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "CONVERSION",
        strategyDirection: STRATEGY_DIRECTION.RISK_FREE_NUT,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "CONVERSION",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}

const calcCOVERED_COLLAR_Strategies = (list, {priceType, 
    minProfitToFilter,
    expectedProfitPerMonth, min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    const filteredList = list.filter(item => {
        if (!item.isOption)
            return
        const settlementTimeDiff = item.settlementTimeDiff;
        return settlementTimeDiff > min_time_to_settlement && settlementTimeDiff < max_time_to_settlement
    }
    )

    const optionsGroupedByStock = Object.groupBy(filteredList, ({optionDetails}) => optionDetails.stockSymbol);

    let enrichedList = [];
    for (let[stockSymbol,optionListOfStock] of Object.entries(optionsGroupedByStock)) {

        const _enrichedList = optionListOfStock.map(option => {

            if (!option.optionDetails?.stockSymbolDetails)
                return option


            const sellingOptionPrice = getPriceOfAsset({
                asset: option,
                priceType,
                sideType: 'SELL'
            });

            if (sellingOptionPrice === 0) return option

            

            

            const stockPriceStrikeRatio = (option.optionDetails.stockSymbolDetails.last / option.optionDetails?.strikePrice) - 1;

            if (!option.symbol.startsWith('ض')  || stockPriceStrikeRatio < minStockPriceDistanceInPercent || stockPriceStrikeRatio > maxStockPriceDistanceInPercent)
                return option




            const putOptionListWithLowerStrike = optionListOfStock.filter(put => {
                return put.isPut &&
                    put.optionDetails.date === option.optionDetails.date &&
                    put.optionDetails.strikePrice < option.optionDetails.strikePrice &&
                    getPriceOfAsset({
                        asset: put,
                        priceType,
                        sideType: 'BUY'
                    }) > 0;
            });

            if (!putOptionListWithLowerStrike.length) {
                return {
                    ...option,
                    allPossibleStrategies: []
                }
            }

            const allPossibleStrategies = putOptionListWithLowerStrike.map(putOptionWithLowerStrike => {


                

                const buyingPutOptionWithLowerStrikePrice = getPriceOfAsset({
                        asset: putOptionWithLowerStrike,
                        priceType,
                        sideType: 'BUY'
                });

                if(buyingPutOptionWithLowerStrikePrice===0) return putOptionWithLowerStrike


                


                
                const strategyPositions = [
                    {
                        ...option.optionDetails?.stockSymbolDetails,
                        isBuy: true,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin() { }
                    },
                    {
                        ...option,
                        isSell: true,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin() { }
                    },
                    {
                        ...putOptionWithLowerStrike,
                        isBuy: true,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin() { }
                    },

                ]



                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });

                const profit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: option.optionDetails.stockSymbolDetails.last });;
                const profitPercent = profit / Math.abs(totalCost);

                const breakevenList = findBreakevenList({
                    positions: strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });

                const breakeven = breakevenList[0];

                return strategyObj = {
                    option: {
                        ...option
                    },
                    positions:[option.optionDetails?.stockSymbolDetails, option, putOptionWithLowerStrike],
                    strategyTypeTitle: "COVERED_COLLAR",
                    expectedProfitNotif,
                    minProfitToFilter,
                    expectedProfitPerMonth,
                    strategyPositions,
                    currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                    totalCost,
                    breakeven,
                    settlementTimeDiff: option.settlementTimeDiff,
                    isWholeProfitable : !breakeven && profitPercent>=0 ,
                    name: createStrategyName([option.optionDetails?.stockSymbolDetails, option, putOptionWithLowerStrike]),
                    profitPercent
                }

            }
            )

            return {
                ...option,
                allPossibleStrategies
            }

        }
        );

        enrichedList = enrichedList.concat(_enrichedList)

    }

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "COVERED_COLLAR",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "COVERED_COLLAR",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}

const calcBEPSStrategies = (list, {priceType, expectedProfitPerMonth, 
    minProfitToFilter,
    settlementGainChoosePriceType="MAX",
     filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ط') ) {
                    return option
                }
                const stockPriceLowerStrikeRatio = (option.optionDetails.stockSymbolDetails.last / option.optionDetails?.strikePrice) - 1;

                if (stockPriceLowerStrikeRatio < minStockPriceToSarBeSar || stockPriceLowerStrikeRatio > maxStockPriceToSarBeSar) {
                    return option
                }

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ط'))
                        return false
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return false

                    return true

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, _option) => {



                    const strategyPositions = [
                        {
                            ..._option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                       
                    ]


                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });

                    const breakeven = breakevenList[0];



                    const stockPriceToSarBeSarPercent = (breakeven /option.optionDetails.stockSymbolDetails.last ) - 1;

                    if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar) {
                        return _allPossibleStrategies
                    }



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });




                    const settlementOn = settlementGainChoosePriceType === 'MIN' ? (option.strikePrice < option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : settlementGainChoosePriceType === 'MAX' ? (option.strikePrice > option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : "OPTION"
                    const offsetPrice = settlementOn === "OPTION" ? option.strikePrice/1.2 : option.optionDetails.stockSymbolDetails.last;




                    const priceThatCauseMaxProfit = Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.3;
                    const priceThatCauseMaxLoss = Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3;



                    const maxProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxProfit });
                    const maxLoss = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxLoss });


                    const profitLossRatio = maxProfit / (maxProfit - maxLoss);




                    const profitPercent = profitPercentCalculator(
                        {
                            costWithSign: totalCost, 
                            gainWithSign: calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice})
                        }) / 100



                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option],
                        strategyTypeTitle: "BEPS",
                        strategyPositions,
                        currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        minProfitToFilter,
                        expectedProfitNotif,
                        expectedProfitPerMonth,
                        isWholeProfitable: (profitPercent>0 && !breakeven),
                        stockPriceToSarBeSarPercent,
                        breakeven,
                        profitLossRatio,
                        settlementTimeDiff: option.settlementTimeDiff,
                        name: createStrategyName([option, _option]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BEPS",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BEPS",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}

const calcBECSStrategies = (list, {priceType, expectedProfitPerMonth, settlementGainChoosePriceType="MAX", 
    minProfitToFilter,
    strategySubName, BECSSOptionListIgnorer=generalConfig.BECSSOptionListIgnorer, 
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity,  maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (BECSSOptionListIgnorer({
                    option,
                    minVol
                }))
                    return option


              

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === option.symbol || !_option.symbol.startsWith('ض'))
                        return false
                    if (_option.optionDetails?.strikePrice < option.optionDetails?.strikePrice)
                        return false
                   
                    return true

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, _option) => {


                    const diffOfBECS_Strikes = _option.optionDetails?.strikePrice - option.optionDetails?.strikePrice;

                    const strategyPositions = [
                        {
                            ..._option,
                            isBuy: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin() { }
                        },
                        {
                            ...option,
                            isSell: true,
                            getQuantity: () => baseQuantity,
                            getRequiredMargin: () => diffOfBECS_Strikes
                        },
                       
                    ]


                    const breakevenList = findBreakevenList({
                        positions: strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });


                    const breakeven = breakevenList[0];


                    let stockPriceToSarBeSarPercent;
                    if (breakeven) {

                        stockPriceToSarBeSarPercent = (breakeven / option.optionDetails.stockSymbolDetails.last) - 1;

                        if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar) {
                            return _allPossibleStrategies
                        }
                    } else {

                    }


                   



                    const totalCost = totalCostCalculatorCommon({
                        strategyPositions,
                        getPrice: (strategyPosition) => getPriceOfAsset({
                            asset: strategyPosition,
                            priceType,
                            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                        })
                    });


                    const settlementOn = settlementGainChoosePriceType === 'MIN' ? (option.strikePrice < option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : settlementGainChoosePriceType === 'MAX' ? (option.strikePrice > option.optionDetails.stockSymbolDetails.last ? "OPTION" : "STOCK") : "OPTION"
                    const offsetPrice = settlementOn === "OPTION" ? option.strikePrice/1.2 : option.optionDetails.stockSymbolDetails.last;


                     const priceThatCauseMaxProfit = Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.3;
                    const priceThatCauseMaxLoss = Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3;



                    const maxProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxProfit });
                    const maxLoss = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxLoss });


                    const profitLossRatio = maxProfit / (maxProfit - maxLoss);





                     const offsetProfitPercent = profitPercentCalculator(
                        {
                            costWithSign:totalCost, 
                            gainWithSign: calcOffsetGainOfPositions({strategyPositions, stockPrice:offsetPrice})
                        }) / 100;


                    const settlementGain = settlementGainCalculator({ strategyPositions, stockPrice: option.optionDetails?.stockSymbolDetails?.close })
                    const profitAtSettlement = totalCost + settlementGain;
                    const profitPercentAtSettlement = profitAtSettlement / Math.abs(totalCost);


                    const profitPercent = Math.max(offsetProfitPercent,profitPercentAtSettlement)

                    const strategyObj = {
                        option: {
                            ...option
                        },
                        positions:[option, _option],
                        minProfitToFilter,
                        strategyTypeTitle: "BECS",
                        strategyPositions,
                        currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                        totalCost,
                        expectedProfitNotif,
                        expectedProfitPerMonth,
                        stockPriceToSarBeSarPercent,
                        breakeven,
                        profitLossRatio,
                        profitPercentAtSettlement,
                        isWholeProfitable: (profitPercent>0 && !breakeven),
                        name: createStrategyName([option, _option]),
                        profitPercent
                    }

                    if (Number.isNaN(strategyObj.profitPercent))
                        return _allPossibleStrategies

                    return _allPossibleStrategies.concat([strategyObj])

                }
                , []);

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BECS",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BECS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}
















const createAndCalcBUS_BES_Strategy = ({ buyingCall, sellingCall, buyingPut, sellingPut ,priceType,
    minStockPriceToSarBeSar,maxStockPriceToSarBeSar,
    priceThatCauseMaxProfitFn,priceThatCauseMaxLossFn}) => {



    const buyingPutPrice = getPriceOfAsset({
        asset: buyingPut,
        priceType,
        sideType: 'BUY'
    });
    const sellingPutPrice = getPriceOfAsset({
        asset: sellingPut,
        priceType,
        sideType: 'SELL'
    });
    const buyingCallPrice = getPriceOfAsset({
        asset: buyingCall,
        priceType,
        sideType: 'BUY'
    });
    const sellingCallPrice = getPriceOfAsset({
        asset: sellingCall,
        priceType,
        sideType: 'SELL'
    });

    

    const callTotalPrice = buyingCallPrice - sellingCallPrice;
    const putTotalPrice = buyingPutPrice - sellingPutPrice;

    if (
        hasGreaterRatio({
            num1: callTotalPrice,
            num2: putTotalPrice,
            properRatio: 15
        })
    ) {
        return null
    }




    const diffOfPuts_Strikes = sellingPut.optionDetails?.strikePrice - buyingPut.optionDetails?.strikePrice;
    const diffOfCalls_Strikes = buyingCall.optionDetails?.strikePrice - sellingCall.optionDetails?.strikePrice;
    const isBUCS = diffOfCalls_Strikes<0;

    const strategyPositions = [
        {
            ...buyingPut,
            isBuy: true,
            getQuantity: () => baseQuantity,
            getRequiredMargin() { }
        },
        {
            ...sellingPut,
            isSell: true,
            getQuantity: () => baseQuantity,
            getRequiredMargin: () => diffOfPuts_Strikes > 0 ? diffOfPuts_Strikes : 0
        },
        {
            ...sellingCall,
            isSell: true,
            getQuantity: () => baseQuantity,
            getRequiredMargin: () => diffOfCalls_Strikes > 0 ? diffOfCalls_Strikes : 0
        },
        {
            ...buyingCall,
            isBuy: true,
            getQuantity: () => baseQuantity,
            getRequiredMargin() { }
        }
    ]



    const totalCost = totalCostCalculatorCommon({
        strategyPositions,
        getPrice: (strategyPosition) => getPriceOfAsset({
            asset: strategyPosition,
            priceType,
            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
        })
    });

    const breakevenList = findBreakevenList({
        positions: strategyPositions,
        getPrice: (strategyPosition) => getPriceOfAsset({
            asset: strategyPosition,
            priceType,
            sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
        })
    });

    const breakeven = breakevenList[0];

    const priceThatCauseMaxProfit = priceThatCauseMaxProfitFn(strategyPositions);
    const priceThatCauseMaxLoss = priceThatCauseMaxLossFn(strategyPositions);
    const maxProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxProfit });
    const maxLoss = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: priceThatCauseMaxLoss });

    if (maxProfit <= 0) return null

    const currentPriceProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: buyingPut.optionDetails.stockSymbolDetails.last });
    let profitPercent;




    let stockPriceToSarBeSarPercent;
    if (breakeven) {

        stockPriceToSarBeSarPercent = (breakeven / buyingPut.optionDetails.stockSymbolDetails.last) - 1;

        if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
            return null
        
    } 

    profitPercent = currentPriceProfit / Math.abs(totalCost);






    const strategyObj = {
        option: {
            ...buyingCall
        },
        strategyPositions,
        positions: isBUCS ? [ buyingCall, sellingCall,buyingPut, sellingPut]:[buyingPut, sellingPut,buyingCall, sellingCall],
        isWholeProfitable: (profitPercent>0 && !breakeven),
        stockPriceToSarBeSarPercent,
        breakeven,
        
        maxProfit,
        maxLoss,
        name: createStrategyName(isBUCS ? [ buyingCall, sellingCall,buyingPut, sellingPut]:[buyingPut, sellingPut,buyingCall, sellingCall]),
        profitPercent
    }

    return strategyObj

}



const calcBUS_With_BUCS_BEPSStrategies = (list, {priceType, expectedProfitPerMonth, 
    minProfitToFilter,
    settlementGainChoosePriceType="MIN", strategySubName,  
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {


   
    

    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingCall => {

                if (!buyingCall.isCall )
                        return buyingCall


                const buyingCallPrice = getPriceOfAsset({
                        asset: buyingCall,
                        priceType,
                        sideType: 'BUY'
                });

                if(buyingCallPrice===0) return buyingCall


                const eligibleSellingCalls =   optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingCall.symbol || !_option.isCall )
                        return false
                    if (_option.optionDetails?.strikePrice <= buyingCall.optionDetails?.strikePrice)
                        return false

                    if(!_option.optionDetails.stockSymbolDetails) return false

                    return true
                }
                );

                
                

                
              

                let allPossibleStrategies = eligibleSellingCalls.reduce( (_allPossibleStrategies, sellingCall) => {


                    const sellingCallPrice = getPriceOfAsset({
                        asset: sellingCall,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sellingCallPrice===0) return _allPossibleStrategies

                    const sellingPutWithSameStrikeOfBuyingCall = optionListOfSameDate.find(_option=> _option.isPut &&  ( _option.optionDetails?.strikePrice === buyingCall.optionDetails?.strikePrice));


                    if(!sellingPutWithSameStrikeOfBuyingCall) return _allPossibleStrategies


                    const sellingPutWithSameStrikeOfBuyingCallPrice = getPriceOfAsset({
                        asset: sellingPutWithSameStrikeOfBuyingCall,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sellingPutWithSameStrikeOfBuyingCallPrice===0) return _allPossibleStrategies


                    const higherStrikePutsLowerThanSellingCall = optionListOfSameDate.filter(_option => {
                        if ( !_option.isPut)
                            return false
                        if (_option.optionDetails?.strikePrice <= sellingPutWithSameStrikeOfBuyingCall.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice >= sellingCall.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );
                   

                    const allPossibleStrategies1 = higherStrikePutsLowerThanSellingCall.reduce((_allPossibleStrategies, buyingPut) => {


                        const buyingPutPrice = getPriceOfAsset({
                            asset: buyingPut,
                            priceType,
                            sideType: 'BUY'
                        });

                        if(buyingPutPrice===0) return _allPossibleStrategies

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingCall,
                            sellingCall,
                            buyingPut,
                            sellingPut:sellingPutWithSameStrikeOfBuyingCall,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar
                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies


                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            optionListOfSameDate,
                            strategyTypeTitle: "BUS_With_BUCS_BEPS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                        }])

                    },[]);



                    const buyingPutWithSameStrikeOfSellingCall = optionListOfSameDate.find(_option=> _option.isPut &&  ( _option.optionDetails?.strikePrice === sellingCall.optionDetails?.strikePrice));


                    if(!buyingPutWithSameStrikeOfSellingCall) return _allPossibleStrategies


                    const buyingPutWithSameStrikeOfSellingCallPrice = getPriceOfAsset({
                        asset: buyingPutWithSameStrikeOfSellingCall,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(buyingPutWithSameStrikeOfSellingCallPrice===0) return _allPossibleStrategies


                    const lowerPutsHigherThanBuyingCall = optionListOfSameDate.filter(_option => {
                        if ( !_option.isPut)
                            return false
                        if (_option.optionDetails?.strikePrice >= buyingPutWithSameStrikeOfSellingCall.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice <= buyingCall.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );

                     const allPossibleStrategies2 = lowerPutsHigherThanBuyingCall.reduce((_allPossibleStrategies, sellingPut) => {


                        const sellingPutPrice = getPriceOfAsset({
                            asset: sellingPut,
                            priceType,
                            sideType: 'SELL'
                        });

                        if(sellingPutPrice===0) return _allPossibleStrategies

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingCall,
                            sellingCall,
                            buyingPut:buyingPutWithSameStrikeOfSellingCall,
                            sellingPut,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar
                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies

                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            optionListOfSameDate,
                            strategyTypeTitle: "BUS_With_BUCS_BEPS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                        }])

                    },[]);

                    

                   

                    

                    return _allPossibleStrategies.concat(allPossibleStrategies1).concat(allPossibleStrategies2)

                }
                , []);

                return {
                    ...buyingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUS_With_BUCS_BEPS",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUS_With_BUCS_BEPS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            },].filter(Boolean),
            minVol
        })
    }

}




const calcBUCS_BEPS_LongPutStrategies = ({ filteredBusList, priceType, strategySubName,
    minProfitToFilter,
    isProfitEnoughFn,
    min_time_to_settlement = -Infinity, max_time_to_settlement = Infinity,
    minStockPriceToSarBeSar = -Infinity, maxStockPriceToSarBeSar = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {

    const enrichedList = filteredBusList.map(bus => {


        const { optionListOfSameDate, strategyPositions, maxProfit: maxProfitOfBUS, positions: busPositions } = bus;




        const strikes = strategyPositions.map(strategyPosition => strategyPosition.strikePrice);

        // شمارش تعداد تکرار هر آیتم
        const countMap = strikes.reduce((acc, item) => {
            acc[item] = (acc[item] || 0) + 1;
            return acc;
        }, {});

       // فقط آیتم‌هایی که دقیقاً یک بار ظاهر شده‌اند
        const noRepeatedStrikes = strikes.filter(item => countMap[item] === 1);
        
        const maxStrikePrice = Math.max(...noRepeatedStrikes);

        const higherStrikePuts = optionListOfSameDate.filter(_option => {
            if (!_option.isPut)
                return false
            if (_option.optionDetails?.strikePrice < maxStrikePrice)
                return false

            if (!_option.optionDetails.stockSymbolDetails) return false

            return true
        }
        );


        const allPossibleStrategies = higherStrikePuts.reduce((_allPossibleStrategies, buyingPut) => {
            const buyingPutPrice = getPriceOfAsset({
                asset: buyingPut,
                priceType,
                sideType: 'BUY'
            });

            if (buyingPutPrice === 0) return _allPossibleStrategies

            const quantityFactorOfBuyingPut = Math.abs(maxProfitOfBUS / buyingPutPrice);

            const strategyPositionsOfBUCS_BEPS_LongPut = [
                ...strategyPositions,
                {
                    ...buyingPut,
                    isBuy: true,
                    getQuantity: () => 1 * quantityFactorOfBuyingPut / 1.3,
                    getRequiredMargin() { }
                },
            ]


            const totalCost = totalCostCalculatorCommon({
                strategyPositions:strategyPositionsOfBUCS_BEPS_LongPut,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const breakevenList = findBreakevenList({
                positions: strategyPositionsOfBUCS_BEPS_LongPut,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const breakeven = breakevenList.length ? Math.max(...breakevenList) : null;

            const priceThatCauseMinProfit = Math.max(...strategyPositionsOfBUCS_BEPS_LongPut.map(strategyPosition => strategyPosition.strikePrice)) * 1.2;
            const minProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions:strategyPositionsOfBUCS_BEPS_LongPut, stockPrice: priceThatCauseMinProfit });
            const minProfitPercent = minProfit / Math.abs(totalCost);

            let isFullBodyProfitable, stockPriceToSarBeSarPercent;
            if (!breakeven && quantityFactorOfBuyingPut > 0) {
                isFullBodyProfitable = true;
            } else if (!breakeven) {
                return _allPossibleStrategies
            }
            else {
                if (!buyingPut?.optionDetails?.stockSymbolDetails?.last) return _allPossibleStrategies

                stockPriceToSarBeSarPercent = (breakeven / buyingPut.optionDetails.stockSymbolDetails.last) - 1;
                if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                    return _allPossibleStrategies
            }



            return _allPossibleStrategies.concat([{
                option: {
                    ...buyingPut
                },
                positions: [...busPositions, buyingPut],
                strategyTypeTitle: "BUCS_BEPS_LongPut",
                expectedProfitNotif,
                minProfitToFilter,
                stockPriceToSarBeSarPercent,
                breakeven,
                isWholeProfitable: isFullBodyProfitable,
                isProfitEnough: isProfitEnoughFn && isProfitEnoughFn(minProfitPercent),
                name: createStrategyName([...busPositions, buyingPut],),
                // profitPercent: isFullBodyProfitable ? 1: -stockPriceToSarBeSarPercent 
                profitPercent: minProfitPercent
            }])




        }, []);

        return {
            ...strategyPositions[0],
            allPossibleStrategies
        }


    })

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUCS_BEPS_LongPut",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUCS_BEPS_LongPut",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }
}


const calcBESRatio_BY_BUS_BES_Strategies = ({ filteredBesList, priceType, strategySubName,
    minProfitToFilter,
    isProfitEnoughFn,
    min_time_to_settlement = -Infinity, max_time_to_settlement = Infinity,
    minStockPriceToSarBeSar = -Infinity, maxStockPriceToSarBeSar = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {

    const enrichedList = filteredBesList.map(bes => {


        const { optionListOfSameDate, strategyPositions, maxLoss: maxLossOfBES, positions: besPositions } = bes;

        
        const strikes = strategyPositions.map(strategyPosition => strategyPosition.strikePrice);

        // شمارش تعداد تکرار هر آیتم
        const countMap = strikes.reduce((acc, item) => {
            acc[item] = (acc[item] || 0) + 1;
            return acc;
        }, {});

       // فقط آیتم‌هایی که دقیقاً یک بار ظاهر شده‌اند
        const noRepeatedStrikes = strikes.filter(item => countMap[item] === 1);
        const maxStrikePrice = Math.max(...noRepeatedStrikes);
        const maxStrikeOption = strategyPositions.find(sp=>sp.strikePrice===maxStrikePrice);


        

        








        const lowerStrikePuts = optionListOfSameDate.filter(_option => {
            if (!_option.isPut)
                return false
            if (_option.optionDetails?.strikePrice > maxStrikePrice)
                return false
            if (_option.symbol ===maxStrikeOption.symbol && maxStrikeOption.isPut && maxStrikeOption.isBuy)
                return false

            if (!_option.optionDetails.stockSymbolDetails) return false

            return true
        }
        );


        const allPossibleStrategies = lowerStrikePuts.reduce((_allPossibleStrategies, sellingPut) => {
            const sellingPutPrice = getPriceOfAsset({
                asset: sellingPut,
                priceType,
                sideType: 'SELL'
            });

            if (sellingPutPrice === 0) return _allPossibleStrategies

            const quantityFactorOfsellingPut = Math.abs(maxLossOfBES / sellingPutPrice);


            const strategyPositionsOfBESRatio_BY_BUS_BES = [
                ...strategyPositions,
                {
                    ...sellingPut,
                    isSell: true,
                    getQuantity: () => 1 * quantityFactorOfsellingPut * 1.1,
                    getRequiredMargin: () => {
                        return (calculateOptionMargin({
                            priceSpot: sellingPut.optionDetails.stockSymbolDetails.last,
                            strikePrice: sellingPut.optionDetails.strikePrice,
                            contractSize: 1000,
                            optionPremium: sellingPut.last,
                            optionType: sellingPut.isCall ? "call" : "put"
                        })?.required || 0) / 1000;
                    }
                },
            ]


            const totalCost = totalCostCalculatorCommon({
                strategyPositions:strategyPositionsOfBESRatio_BY_BUS_BES,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const breakevenList = findBreakevenList({
                positions: strategyPositionsOfBESRatio_BY_BUS_BES,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const breakeven = breakevenList.length ? Math.max(...breakevenList) : null;

            const priceThatCauseMinProfit = Math.max(...strategyPositionsOfBESRatio_BY_BUS_BES.map(strategyPosition => strategyPosition.strikePrice)) * 1.2;
            const minProfit = totalCost + calcOffsetGainOfPositions({ strategyPositions:strategyPositionsOfBESRatio_BY_BUS_BES, stockPrice: priceThatCauseMinProfit });
            const minProfitPercent = minProfit / Math.abs(totalCost);

            let isFullBodyProfitable, stockPriceToSarBeSarPercent;
            if (!breakeven && quantityFactorOfsellingPut > 0) {
                isFullBodyProfitable = true;
            } else if (!breakeven) {
                return _allPossibleStrategies
            }
            else {
                if (!sellingPut?.optionDetails?.stockSymbolDetails?.last) return _allPossibleStrategies

                stockPriceToSarBeSarPercent = (breakeven / sellingPut.optionDetails.stockSymbolDetails.last) - 1;
                if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                    return _allPossibleStrategies
            }



            return _allPossibleStrategies.concat([{
                option: {
                    ...sellingPut
                },
                positions: [...besPositions, sellingPut],
                strategyTypeTitle: "BESRatio_BY_BUS_BES",
                expectedProfitNotif,
                minProfitToFilter,
                stockPriceToSarBeSarPercent,
                breakeven,
                isWholeProfitable: isFullBodyProfitable,
                isProfitEnough: isProfitEnoughFn && isProfitEnoughFn(minProfitPercent),
                name: createStrategyName([...besPositions, sellingPut],),
                // profitPercent: isFullBodyProfitable ? 1: -stockPriceToSarBeSarPercent 
                profitPercent: minProfitPercent
            }])




        }, []);

        return {
            ...strategyPositions[0],
            allPossibleStrategies
        }


    })

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BESRatio_BY_BUS_BES",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BESRatio_BY_BUS_BES",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }
}











const calcBUS_With_BUPS_BECSStrategies = (list, {priceType, expectedProfitPerMonth, 
    minProfitToFilter,
    settlementGainChoosePriceType="MIN", strategySubName,
    filteredList,
            optionsGroupedByStock,  
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {


   

    

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingPut => {

                if (!buyingPut.isPut )
                        return buyingPut


                const buyingPutPrice = getPriceOfAsset({
                        asset: buyingPut,
                        priceType,
                        sideType: 'BUY'
                });

                if(buyingPutPrice===0) return buyingPut


                const eligibleSellingPuts =   optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingPut.symbol || !_option.isPut )
                        return false
                    if (_option.optionDetails?.strikePrice <= buyingPut.optionDetails?.strikePrice)
                        return false

                    if(!_option.optionDetails.stockSymbolDetails) return false

                    return true
                }
                );

                
                

                
              

                let allPossibleStrategies = eligibleSellingPuts.reduce( (_allPossibleStrategies, sellingPut) => {


                    const sellingPutPrice = getPriceOfAsset({
                        asset: sellingPut,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sellingPutPrice===0) return _allPossibleStrategies

                    const sellingCallWithSameStrikeOfBuyingPut = optionListOfSameDate.find(_option=> _option.isCall &&  ( _option.optionDetails?.strikePrice === buyingPut.optionDetails?.strikePrice));


                    if(!sellingCallWithSameStrikeOfBuyingPut) return _allPossibleStrategies


                    const sellingCallWithSameStrikeOfBuyingPutPrice = getPriceOfAsset({
                        asset: sellingCallWithSameStrikeOfBuyingPut,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sellingCallWithSameStrikeOfBuyingPutPrice===0) return _allPossibleStrategies


                    const higherStrikeCallsLowerThanSellingPut = optionListOfSameDate.filter(_option => {
                        if ( !_option.isCall)
                            return false
                        if (_option.optionDetails?.strikePrice <= sellingCallWithSameStrikeOfBuyingPut.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice >= sellingPut.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );
                   

                    const allPossibleStrategies1 = higherStrikeCallsLowerThanSellingPut.reduce((_allPossibleStrategies, buyingCall) => {


                        const buyingCallPrice = getPriceOfAsset({
                            asset: buyingCall,
                            priceType,
                            sideType: 'BUY'
                        });

                        if(buyingCallPrice===0) return _allPossibleStrategies

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingPut,
                            sellingPut,
                            buyingCall,
                            sellingCall:sellingCallWithSameStrikeOfBuyingPut,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar
                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies

                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            strategyTypeTitle: "BUS_With_BUPS_BECS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                            optionListOfSameDate
                        }])

                    },[]);



                    const buyingCallWithSameStrikeOfSellingPut = optionListOfSameDate.find(_option=> _option.isCall &&  ( _option.optionDetails?.strikePrice === sellingPut.optionDetails?.strikePrice));


                    if(!buyingCallWithSameStrikeOfSellingPut) return _allPossibleStrategies


                    const buyingCallWithSameStrikeOfSellingPutPrice = getPriceOfAsset({
                        asset: buyingCallWithSameStrikeOfSellingPut,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(buyingCallWithSameStrikeOfSellingPutPrice===0) return _allPossibleStrategies


                    const lowerCallsHigherThanBuyingPut = optionListOfSameDate.filter(_option => {
                        if ( !_option.isCall)
                            return false
                        if (_option.optionDetails?.strikePrice >= buyingCallWithSameStrikeOfSellingPut.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice <= buyingPut.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );

                     const allPossibleStrategies2 = lowerCallsHigherThanBuyingPut.reduce((_allPossibleStrategies, sellingCall) => {


                        const sellingCallPrice = getPriceOfAsset({
                            asset: sellingCall,
                            priceType,
                            sideType: 'SELL'
                        });

                        if(sellingCallPrice===0) return _allPossibleStrategies

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingPut,
                            sellingPut,
                            buyingCall:buyingCallWithSameStrikeOfSellingPut,
                            sellingCall,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies

                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            strategyTypeTitle: "BUS_With_BUPS_BECS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                            optionListOfSameDate
                        }])

                    },[]);

                    

                   

                    

                    return _allPossibleStrategies.concat(allPossibleStrategies1).concat(allPossibleStrategies2)

                }
                , []);

                return {
                    ...buyingPut,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUS_With_BUPS_BECS",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUS_With_BUPS_BECS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            },].filter(Boolean),
            minVol
        })
    }

}



const calcBES_With_BUCS_BEPSStrategies = (list, {priceType, expectedProfitPerMonth, 
    minProfitToFilter,
    settlementGainChoosePriceType="MIN", strategySubName,  
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {


   
    


    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingCall => {

                if (!buyingCall.isCall )
                        return buyingCall


                const buyingCallPrice = getPriceOfAsset({
                        asset: buyingCall,
                        priceType,
                        sideType: 'BUY'
                });

                if(buyingCallPrice===0) return buyingCall


                const eligibleSellingCalls =   optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingCall.symbol || !_option.isCall )
                        return false
                    if (_option.optionDetails?.strikePrice <= buyingCall.optionDetails?.strikePrice)
                        return false

                    if(!_option.optionDetails.stockSymbolDetails) return false

                    return true
                }
                );

                
                

                
              

                let allPossibleStrategies = eligibleSellingCalls.reduce( (_allPossibleStrategies, sellingCall) => {


                    const sellingCallPrice = getPriceOfAsset({
                        asset: sellingCall,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sellingCallPrice===0) return _allPossibleStrategies

                    const sellingPutWithSameStrikeOfBuyingCall = optionListOfSameDate.find(_option=> _option.isPut &&  ( _option.optionDetails?.strikePrice === buyingCall.optionDetails?.strikePrice));


                    if(!sellingPutWithSameStrikeOfBuyingCall) return _allPossibleStrategies


                    const sellingPutWithSameStrikeOfBuyingCallPrice = getPriceOfAsset({
                        asset: sellingPutWithSameStrikeOfBuyingCall,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sellingPutWithSameStrikeOfBuyingCallPrice===0) return _allPossibleStrategies


                    const higherStrikePutsHigherThanSellingCall = optionListOfSameDate.filter(_option => {
                        if ( !_option.isPut)
                            return false
                        if (_option.optionDetails?.strikePrice <= sellingPutWithSameStrikeOfBuyingCall.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice <= sellingCall.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );
                   

                    const allPossibleStrategies1 = higherStrikePutsHigherThanSellingCall.reduce((_allPossibleStrategies, buyingPut) => {


                        const buyingPutPrice = getPriceOfAsset({
                            asset: buyingPut,
                            priceType,
                            sideType: 'BUY'
                        });

                        if(buyingPutPrice===0) return _allPossibleStrategies

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingCall,
                            sellingCall,
                            buyingPut,
                            sellingPut:sellingPutWithSameStrikeOfBuyingCall,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar
                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies


                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            strategyTypeTitle: "BES_With_BUCS_BEPS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                            optionListOfSameDate,
                        }])

                    },[]);



                    const buyingPutWithSameStrikeOfSellingCall = optionListOfSameDate.find(_option=> _option.isPut &&  ( _option.optionDetails?.strikePrice === sellingCall.optionDetails?.strikePrice));


                    if(!buyingPutWithSameStrikeOfSellingCall) return _allPossibleStrategies


                    const buyingPutWithSameStrikeOfSellingCallPrice = getPriceOfAsset({
                        asset: buyingPutWithSameStrikeOfSellingCall,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(buyingPutWithSameStrikeOfSellingCallPrice===0) return _allPossibleStrategies


                    const lowerPutsLowerThanBuyingCall = optionListOfSameDate.filter(_option => {
                        if ( !_option.isPut)
                            return false
                        if (_option.optionDetails?.strikePrice >= buyingPutWithSameStrikeOfSellingCall.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice >= buyingCall.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );

                     const allPossibleStrategies2 = lowerPutsLowerThanBuyingCall.reduce((_allPossibleStrategies, sellingPut) => {


                        const sellingPutPrice = getPriceOfAsset({
                            asset: sellingPut,
                            priceType,
                            sideType: 'SELL'
                        });

                        if(sellingPutPrice===0) return _allPossibleStrategies

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingCall,
                            sellingCall,
                            buyingPut:buyingPutWithSameStrikeOfSellingCall,
                            sellingPut,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar
                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies

                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            strategyTypeTitle: "BES_With_BUCS_BEPS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                            optionListOfSameDate,
                        }])

                    },[]);

                    

                   

                    

                    return _allPossibleStrategies.concat(allPossibleStrategies1).concat(allPossibleStrategies2)

                }
                , []);

                return {
                    ...buyingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BES_With_BUCS_BEPS",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BES_With_BUCS_BEPS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            },].filter(Boolean),
            minVol
        })
    }

}



const calcBES_With_BUPS_BECSStrategies = (list, {priceType, expectedProfitPerMonth, 
    minProfitToFilter,
    settlementGainChoosePriceType="MIN", strategySubName,  
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {



   

    

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingPut => {

                if (!buyingPut.isPut )
                        return buyingPut


                const buyingPutPrice = getPriceOfAsset({
                        asset: buyingPut,
                        priceType,
                        sideType: 'BUY'
                });

                if(buyingPutPrice===0) return buyingPut


                const eligibleSellingPuts =   optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingPut.symbol || !_option.isPut )
                        return false
                    if (_option.optionDetails?.strikePrice <= buyingPut.optionDetails?.strikePrice)
                        return false

                    if(!_option.optionDetails.stockSymbolDetails) return false

                    return true
                }
                );

                
                

                
              

                let allPossibleStrategies = eligibleSellingPuts.reduce( (_allPossibleStrategies, sellingPut) => {


                    const sellingPutPrice = getPriceOfAsset({
                        asset: sellingPut,
                        priceType,
                        sideType: 'SELL'
                    });
                   

                    if(sellingPutPrice===0) return _allPossibleStrategies

                    const sellingCallWithSameStrikeOfBuyingPut = optionListOfSameDate.find(_option=> _option.isCall &&  ( _option.optionDetails?.strikePrice === buyingPut.optionDetails?.strikePrice));


                  


                    if(!sellingCallWithSameStrikeOfBuyingPut) return _allPossibleStrategies


                    const sellingCallWithSameStrikeOfBuyingPutPrice = getPriceOfAsset({
                        asset: sellingCallWithSameStrikeOfBuyingPut,
                        priceType,
                        sideType: 'SELL'
                    });

                    if(sellingCallWithSameStrikeOfBuyingPutPrice===0) return _allPossibleStrategies

                    


                    const higherStrikeCallsHigherThanSellingPut = optionListOfSameDate.filter(_option => {
                        if ( !_option.isCall)
                            return false
                        if (_option.optionDetails?.strikePrice <= sellingCallWithSameStrikeOfBuyingPut.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice <= sellingPut.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );
                   

                    const allPossibleStrategies1 = higherStrikeCallsHigherThanSellingPut.reduce((_allPossibleStrategies, buyingCall) => {


                        const buyingCallPrice = getPriceOfAsset({
                            asset: buyingCall,
                            priceType,
                            sideType: 'BUY'
                        });

                        if(buyingCallPrice===0) return _allPossibleStrategies
                       

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingPut,
                            sellingPut,
                            buyingCall,
                            sellingCall:sellingCallWithSameStrikeOfBuyingPut,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar
                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies

                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            strategyTypeTitle: "BES_With_BUPS_BECS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                            optionListOfSameDate,
                        }])

                    },[]);



                    const buyingCallWithSameStrikeOfSellingPut = optionListOfSameDate.find(_option=> _option.isCall &&  ( _option.optionDetails?.strikePrice === sellingPut.optionDetails?.strikePrice));


                    if(!buyingCallWithSameStrikeOfSellingPut) return _allPossibleStrategies


                    const buyingCallWithSameStrikeOfSellingPutPrice = getPriceOfAsset({
                        asset: buyingCallWithSameStrikeOfSellingPut,
                        priceType,
                        sideType: 'BUY'
                    });

                    if(buyingCallWithSameStrikeOfSellingPutPrice===0) return _allPossibleStrategies


                    const lowerCallsLowerThanBuyingPut = optionListOfSameDate.filter(_option => {
                        if ( !_option.isCall)
                            return false
                        if (_option.optionDetails?.strikePrice >= buyingCallWithSameStrikeOfSellingPut.optionDetails?.strikePrice)
                            return false

                         if (_option.optionDetails?.strikePrice >= buyingPut.optionDetails?.strikePrice)
                            return false

                        if (!_option.optionDetails.stockSymbolDetails) return false

                        return true
                    }
                    );

                     const allPossibleStrategies2 = lowerCallsLowerThanBuyingPut.reduce((_allPossibleStrategies, sellingCall) => {


                        const sellingCallPrice = getPriceOfAsset({
                            asset: sellingCall,
                            priceType,
                            sideType: 'SELL'
                        });

                        if(sellingCallPrice===0) return _allPossibleStrategies

                        const strategyObj = createAndCalcBUS_BES_Strategy({
                            buyingPut,
                            sellingPut,
                            buyingCall:buyingCallWithSameStrikeOfSellingPut,
                            sellingCall,
                            priceThatCauseMaxProfitFn:(strategyPositions)=>Math.min(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) / 1.2,
                            priceThatCauseMaxLossFn:(strategyPositions)=>Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.2,
                            priceType,
                            minStockPriceToSarBeSar,maxStockPriceToSarBeSar                        });

                        if (!strategyObj || Number.isNaN(strategyObj.profitPercent))
                            return _allPossibleStrategies

                        return _allPossibleStrategies.concat([{
                            ...strategyObj,
                            strategyTypeTitle: "BES_With_BUPS_BECS",
                            expectedProfitNotif,
                            minProfitToFilter,
                            expectedProfitPerMonth,
                            optionListOfSameDate,
                        }])

                    },[]);

                    

                   

                    

                    return _allPossibleStrategies.concat(allPossibleStrategies1).concat(allPossibleStrategies2)

                }
                , []);

                return {
                    ...buyingPut,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BES_With_BUPS_BECS",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BES_With_BUPS_BECS",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [typeof minStockPriceToSarBeSar !== 'undefined' && minStockPriceToSarBeSar !== null && minStockPriceToSarBeSar !== 0 && {
                label: "minToSar",
                value: `${((minStockPriceToSarBeSar) * 100).toFixed(0)}%`
            }, typeof maxStockPriceToSarBeSar !== 'undefined' && maxStockPriceToSarBeSar !== null && maxStockPriceToSarBeSar !== Infinity && {
                label: "maxToSar",
                value: `${((maxStockPriceToSarBeSar) * 100).toFixed(0)}%`
            },].filter(Boolean),
            minVol
        })
    }

}




const calcBuyByCallNokoolGainStrategies = (list, {priceType, expectedProfitPerMonth,
    isProfitEnoughFn, 
    minProfitToFilter,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, minVol=CONSTS.DEFAULTS.MIN_VOL, 
    expectedProfitNotif=false, ...restConfig}) => {

    

    let enrichedList = []
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {


                if (!option.optionDetails?.stockSymbolDetails)
                    return option

                if(!option.optionDetails?.stockSymbolDetails?.close || !option.isCall) return option

                const optionPrice = getPriceOfAsset({
                        asset: option,
                        priceType,
                        sideType: option.isCall ? 'BUY' : 'SELL'
                });

                if(optionPrice===0) return option

                const buyingPriceOfStock = option.optionDetails.strikePrice + optionPrice;

                const currentStockPrice = option.optionDetails.stockSymbolDetails?.close;


                const percentDifference = ((currentStockPrice - buyingPriceOfStock) / buyingPriceOfStock)

                const maxStockCostDifference = 0.05;

                if (percentDifference < -maxStockCostDifference)
                    return option;
                
                
                const strategyPositions = [
                    {
                        ...option,
                        isBuy: true,
                        getQuantity: () => 1,
                        getRequiredMargin() { }
                    },
                    
                ]
                

               
                
                
                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });

                
                const someOfNokoolGain = someOfNokoolGainCalculator({nokoolQuantity:1, stockPrice:option.optionDetails.stockSymbolDetails?.close   ,strikePrice:option.optionDetails.strikePrice})


                if( (someOfNokoolGain + totalCost)<0 )
                    return option
                
              
                const profit = totalCost + someOfNokoolGain;
                const profitPercent = profit / Math.abs(totalCost);


               
               


               



                const strategyObj = {
                        // TODO:remove option prop
                        option: {
                            ...option
                        },
                        positions:[option],
                        strategyTypeTitle: "BuyByCallNokoolGain",
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        name: createStrategyName([option]),
                        isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(option),
                        // profitPercent : profitPercent
                        profitPercent : percentDifference
                    }

                return {
                    ...option,
                    allPossibleStrategies:[strategyObj]
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }
    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BuyByCallNokoolGain",
        // strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BuyByCallNokoolGain",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}



const calcBuyStockByPutStrategies = (list, {priceType, expectedProfitPerMonth,
    isProfitEnoughFn, 
    minProfitToFilter,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, minVol=CONSTS.DEFAULTS.MIN_VOL, 
    expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = []
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.optionDetails?.stockSymbolDetails)
                    return option

                if(!option.optionDetails?.stockSymbolDetails?.close || !option.isPut) return option

                const optionPrice = getPriceOfAsset({
                        asset: option,
                        priceType,
                        sideType: option.isCall ? 'BUY' : 'SELL'
                });

                if(optionPrice===0) return option

                const strategyPositions = [
                    {
                        ...option,
                        isBuy: false,
                        getQuantity: () => 1,
                        getRequiredMargin: () => {}
                    },

                ]

               
                
                
                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });

                const exerciseFee = COMMISSION_FACTOR.OPTION.SETTLEMENT.EXERCISE_FEE;
                const buyStockOption = strategyPositions[0];
                const buyingCostOfStock = -(buyStockOption.strikePrice + (buyStockOption.strikePrice * exerciseFee));

                const currentStockPrice = option.optionDetails?.stockSymbolDetails?.close;
                
                const calculateBuyingPrice = Math.abs(buyingCostOfStock + totalCost);

                const distanceCurrentPrice = (currentStockPrice / calculateBuyingPrice)-1;


                if(distanceCurrentPrice<-0.05 || distanceCurrentPrice>0.05 ) return option


                
                

                const strategyObj = {
                        // TODO:remove option prop
                        option: {
                            ...option
                        },
                        positions:[option],
                        strategyTypeTitle: "BuyStockByPut",
                        expectedProfitNotif,
                        minProfitToFilter,
                        expectedProfitPerMonth,
                        stockPriceToSarBeSarPercent:distanceCurrentPrice,
                        breakeven:calculateBuyingPrice,
                        name: createStrategyName([option]),
                        isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(option),
                        profitPercent : distanceCurrentPrice
                    }

                return {
                    ...option,
                    allPossibleStrategies:[strategyObj]
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }
    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BuyStockByPut",
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BuyStockByPut",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}


const calcARBITRAGE_PUTStrategies = (list, {priceType, expectedProfitPerMonth, 
    isProfitEnoughFn,
    filteredList,
    optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement,
    minProfitToFilter, 
    minStockPriceDistanceInPercent=-Infinity, maxStockPriceDistanceInPercent=Infinity, 
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    

    let enrichedList = [];
    for (let[stockSymbol,optionListOfStock] of Object.entries(optionsGroupedByStock)) {

        const _enrichedList = optionListOfStock.map(option => {

            if (!option.optionDetails?.stockSymbolDetails)
                return option


            if (!option.isPut )
                return option


            const optionPrice = getPriceOfAsset({
                asset: option,
                priceType,
                sideType: 'BUY'
            });

            if (optionPrice === 0) return option




            const strategyPositions = [
                {
                    ...option.optionDetails?.stockSymbolDetails,
                    isBuy: true,
                    getQuantity: () => baseQuantity,
                    getRequiredMargin() { }
                },
                {
                    ...option,
                    isBuy: true,
                    getQuantity: () => baseQuantity,
                    getRequiredMargin() { }
                },

            ]



            const totalCost = totalCostCalculatorCommon({
                strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const breakevenList = findBreakevenList({
                positions: strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });
            const breakeven = breakevenList[0];




            const settlementGain =  settlementGainCalculator({strategyPositions,stockPrice: option.optionDetails?.stockSymbolDetails?.last})

            const profit = totalCost + settlementGain;
            const profitPercentOfSettlement = profit / Math.abs(totalCost);



            const settlementTimeDiff = option.settlementTimeDiff;

           

            const strategyObj = {
                option: {
                    ...option
                },
                positions:[option.optionDetails?.stockSymbolDetails, option],
                strategyTypeTitle: "ARBITRAGE_PUT",
                totalCost,
                breakeven,
                currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                expectedProfitNotif,
                expectedProfitPerMonth,
                strategyPositions,
                isWholeProfitable:!breakeven,
                settlementTimeDiff,
                minProfitToFilter,
                name: createStrategyName([option.optionDetails?.stockSymbolDetails, option]),
                isProfitEnough: isProfitEnoughFn && isProfitEnoughFn(profitPercentOfSettlement,settlementTimeDiff,option),
                profitPercent:profitPercentOfSettlement,
            }

            return {
                ...option,
                allPossibleStrategies: [strategyObj]
            }

        }
        );

        enrichedList = enrichedList.concat(_enrichedList)

    }

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "ARBITRAGE_PUT",
        strategyDirection: STRATEGY_DIRECTION.NEUTRAL,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "ARBITRAGE_PUT",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}


const calcSellCallNokoolGainStrategies = (list, { priceType, expectedProfitPerMonth,
    minProfitToFilter,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement = -Infinity, max_time_to_settlement = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {

   

    let enrichedList = [];
    for (let [stockSymbol, optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({ optionDetails }) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap(([date, optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.optionDetails?.stockSymbolDetails || !option.isCall) {
                    return option
                }

                if (!isBuyQueue(option.optionDetails?.stockSymbolDetails)) return option


                const marginPerQuantity = option.calculatedRequiredMargin / 1000;

                const strategyPositions = [
                    {
                        ...option,
                        isBuy: false,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin: () => marginPerQuantity
                    },

                ]



                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });

                const stockPrice = option.optionDetails.stockSymbolDetails.close;

                const sumOfNokoool = someOfNokoolGainCalculator({ nokoolQuantity: baseQuantity, stockPrice, strikePrice : option.optionDetails?.strikePrice });

                const emalGains = (marginPerQuantity * baseQuantity) - sumOfNokoool;


                const profitPercent = profitPercentCalculator(
                    {
                        costWithSign: totalCost,
                        gainWithSign: emalGains
                    }) / 100



                const strategyObj = {
                    option: {
                        ...option
                    },
                    positions: [option,],
                    strategyTypeTitle: "SellCallNokoolGain",
                    minProfitToFilter,
                    expectedProfitNotif,
                    expectedProfitPerMonth,
                    name: createStrategyName([option]),
                    profitPercent
                }

                if (Number.isNaN(strategyObj.profitPercent))
                    return option


                let allPossibleStrategies = [strategyObj]

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "SellCallNokoolGain",
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "SellCallNokoolGain",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}



const calcBUCS_Long_PutStrategies = (list, {priceType, strategySubName, 
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity,maxStockPriceToSarBeSar=Infinity,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingCall => {

                if(!buyingCall.optionDetails?.stockSymbolDetails || !buyingCall.isCall  ) return buyingCall


                const buyingCallPrice = getPriceOfAsset({
                    asset: buyingCall,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingCallPrice===0) return buyingCall

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingCall.symbol || !_option.isCall )
                        return false
                    if (_option.optionDetails?.strikePrice <= buyingCall.optionDetails?.strikePrice)
                        return false


                    return true
                    

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, sellingCall) => {



                    
                    const sellingCallPrice = getPriceOfAsset({
                        asset: sellingCall,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingCallPrice===0) return _allPossibleStrategies



                    const putListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                        if (!_option.isPut)
                            return false
                        if (_option.optionDetails?.strikePrice <= sellingCall.optionDetails?.strikePrice)
                            return false

                        return true

                    }
                    );


                    let __allPossibleStrategies = putListWithHigherStrikePrice.reduce( (___allPossibleStrategies, buyingPut) => {


                        const buyingPutPrice = getPriceOfAsset({
                            asset: buyingPut,
                            priceType,
                            sideType: 'BUY'
                        });
                        if(buyingPutPrice===0) return ___allPossibleStrategies


                        const strategyPositionsOfBUCS = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                        ]
                        const totalCostOfBUCS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUCS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxPofitOfBUCS = Math.max(...strategyPositionsOfBUCS.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;



                        const maxProfitOfBUCS = totalCostOfBUCS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS, stockPrice:priceThatCauseMaxPofitOfBUCS});


                        if(maxProfitOfBUCS <=0) return  ___allPossibleStrategies

                        const priceThatCauseMaxLossOfBUCS = Math.min(...strategyPositionsOfBUCS.map(strategyPosition => strategyPosition.strikePrice)) / 1.2;
                        const maxLossOfBUCS = totalCostOfBUCS + calcOffsetGainOfPositions({ strategyPositions: strategyPositionsOfBUCS, stockPrice: priceThatCauseMaxLossOfBUCS });

                        const factorToCoverMaxLoss = Math.abs(maxLossOfBUCS) / (buyingPut.optionDetails?.strikePrice - buyingCall.optionDetails?.strikePrice);
                        const maxOfPossibleFactor = Math.abs(maxProfitOfBUCS / buyingPutPrice);


                        const quantityFactorOfBuyingPut = Math.min(factorToCoverMaxLoss, maxOfPossibleFactor);


                        if (quantityFactorOfBuyingPut < 0.2) {
                            return ___allPossibleStrategies
                        }


                        const strategyPositionsOfBUCS_Long_Put = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBuyingPut/1.2,
                                getRequiredMargin() { }
                            },
                        ]


                        const totalCostOfBUCS_Long_Put = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUCS_Long_Put,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                      
                        const currentStokPrice = buyingCall?.optionDetails?.stockSymbolDetails?.last;

                        const profitOfBUCS_Long_Put = totalCostOfBUCS_Long_Put + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS_Long_Put, stockPrice:currentStokPrice});
                        const minProfitOfBUCS_Long_Put = totalCostOfBUCS_Long_Put + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUCS_Long_Put, stockPrice:Math.max(...strategyPositionsOfBUCS_Long_Put.map(strategyPosition => strategyPosition.strikePrice)) * 1.3});

                        const profitPercentOfBUCS_Long_Put = profitOfBUCS_Long_Put / Math.abs(totalCostOfBUCS_Long_Put);
                        const minProfitPercentOfBUCS_Long_Put = minProfitOfBUCS_Long_Put / Math.abs(totalCostOfBUCS_Long_Put);

                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBUCS_Long_Put, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const breakeven = breakevenList.length? Math.max(...breakevenList) : null;



                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && quantityFactorOfBuyingPut>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return ___allPossibleStrategies
                        }
                        else{
                            if(!buyingCall?.optionDetails?.stockSymbolDetails?.last) return ___allPossibleStrategies

                            stockPriceToSarBeSarPercent = (breakeven /buyingCall.optionDetails.stockSymbolDetails.last ) - 1;

                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return ___allPossibleStrategies
                        }

                        

                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingCall
                            },
                            positions:[buyingCall, sellingCall, buyingPut],
                            strategyTypeTitle: "BUCS_LONG_PUT",
                            strategyPositions: strategyPositionsOfBUCS_Long_Put,
                            currentStockPrice: buyingCall.optionDetails?.stockSymbolDetails?.last,
                            totalCost: totalCostOfBUCS_Long_Put,
                            expectedProfitNotif,
                            minProfitToFilter,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            settlementTimeDiff: buyingCall.settlementTimeDiff,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBUCS_Long_Put),
                            name: createStrategyName([buyingCall, sellingCall, buyingPut]),
                            // profitPercent: isFullBodyProfitable ? 1: -stockPriceToSarBeSarPercent 
                            profitPercent: minProfitPercentOfBUCS_Long_Put 
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUCS_LONG_PUT",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUCS_LONG_PUT",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}


const calcBUCS_Long_Put_BESStrategies = (list, { priceType, expectedProfitPerMonth,
    min_time_to_settlement = -Infinity, max_time_to_settlement = generalConfig.max_time_to_settlement,
    minProfitToFilter,
    BUCS_Long_PutStrategies,
    optionsGroupedByStock,
    minStockPriceDistanceInPercent = -Infinity, maxStockPriceDistanceInPercent = Infinity,
    minStockPriceToSarBeSar = -Infinity, maxStockPriceToSarBeSar = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {



    

    const enrichedList = BUCS_Long_PutStrategies.map(BUCS_Long_PutStrategy => {

        if(BUCS_Long_PutStrategy.profitPercent<=0) return BUCS_Long_PutStrategy.option


        const allStockOptions = optionsGroupedByStock[BUCS_Long_PutStrategy.option.optionDetails.stockSymbol] || [];


        const buyingPut = BUCS_Long_PutStrategy.strategyPositions.find(sp=>sp.isPut);

        const buyingPutPrice = getPriceOfAsset({
            asset: buyingPut,
            priceType,
            sideType: 'BUY'
        });


        

        const putsLowerStrikePrice = allStockOptions.filter(_option => {
            if (_option.settlementTimeDiff !== BUCS_Long_PutStrategy.settlementTimeDiff) return false
            if (!_option.isPut)
                return false
            if (_option.optionDetails?.strikePrice >= buyingPut.optionDetails?.strikePrice)
                return false

            const sellingPutPrice = getPriceOfAsset({
                asset: _option,
                priceType,
                sideType: 'SELL'
            });
            if(sellingPutPrice===0) return false

            if (
                hasGreaterRatio({
                    num1: buyingPutPrice,
                    num2: sellingPutPrice,
                    properRatio: 20
                })
            ) {
                return false
            }

            return true
        }
        );


        
        
       


        const allPossibleStrategies = putsLowerStrikePrice.reduce((_allPossibleStrategies, sellingPut) => {


            const strategyPositions = [
                ...BUCS_Long_PutStrategy.strategyPositions,
                {
                    ...sellingPut,
                    isBuy: false,
                    getQuantity: () => buyingPut.getQuantity(),
                    getRequiredMargin() { }
                },

            ]


            const totalCost = totalCostCalculatorCommon({
                strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            
            const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:sellingPut.optionDetails.stockSymbolDetails.last});;
            const minProfit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3});;

            const profitPercent = profit / Math.abs(totalCost);
            const minProfitPercent = minProfit / Math.abs(totalCost);

            const breakevenList = findBreakevenList({
                positions: strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });


            const breakeven = findClosestPrice(
                breakevenList,
                sellingPut.optionDetails.stockSymbolDetails.last
            );



            const strategyObj = {
                // TODO:remove option prop
                option: {
                    ...sellingPut
                },
                positions: [...strategyPositions],
                strategyTypeTitle: "BUCS_Long_Put_BES",
                strategyPositions,
                currentStockPrice: sellingPut.optionDetails?.stockSymbolDetails?.last,
                totalCost,
                expectedProfitNotif,
                minProfitToFilter,
                expectedProfitPerMonth,
                breakeven,
                isWholeProfitable: (profitPercent>0 && !breakeven),
                settlementTimeDiff: sellingPut.settlementTimeDiff,
                name: createStrategyName([...strategyPositions]),
                profitPercent:minProfitPercent
            }

            return _allPossibleStrategies.concat([strategyObj])



        }, []);

        return {
            ...BUCS_Long_PutStrategy.option,
            allPossibleStrategies
        }


    });




    return {

        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUCS_Long_Put_BES",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUCS_Long_Put_BES",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}



const calcBECS_Long_CallStrategies = (list, {priceType, strategySubName, 
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity,maxStockPriceToSarBeSar=Infinity,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingCall => {

                if(!buyingCall.optionDetails?.stockSymbolDetails || !buyingCall.isCall  ) return buyingCall


                const buyingCallPrice = getPriceOfAsset({
                    asset: buyingCall,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingCallPrice===0) return buyingCall

                const optionListWithLowerStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingCall.symbol || !_option.isCall )
                        return false
                    if (_option.optionDetails?.strikePrice >= buyingCall.optionDetails?.strikePrice)
                        return false


                    return true
                    

                }
                );

                let allPossibleStrategies = optionListWithLowerStrikePrice.reduce( (_allPossibleStrategies, sellingCall) => {



                    
                    const sellingCallPrice = getPriceOfAsset({
                        asset: sellingCall,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingCallPrice===0) return _allPossibleStrategies



                    const callListWithLowerStrikePrice = optionListOfSameDate.filter(_option => {
                        if (!_option.isCall)
                            return false
                        if (_option.optionDetails?.strikePrice >= sellingCall.optionDetails?.strikePrice)
                            return false

                        return true

                    }
                    );


                    let __allPossibleStrategies = callListWithLowerStrikePrice.reduce( (___allPossibleStrategies, anotherBuyingCall) => {


                        const anotherBuyingCallPrice = getPriceOfAsset({
                            asset: anotherBuyingCall,
                            priceType,
                            sideType: 'BUY'
                        });
                        if(anotherBuyingCallPrice===0) return ___allPossibleStrategies


                        const diffOfBECS_Strikes = buyingCall.optionDetails?.strikePrice - sellingCall.optionDetails?.strikePrice;


                        const strategyPositionsOfBECS = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => { }
                            },
                        ]
                        const totalCostOfBECS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBECS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxPofitOfBECS = Math.min(...strategyPositionsOfBECS.map(strategyPosition=>strategyPosition.strikePrice))/ 1.2;



                        const maxProfitOfBECS = totalCostOfBECS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBECS, stockPrice:priceThatCauseMaxPofitOfBECS});



                        if(maxProfitOfBECS <=0) return  ___allPossibleStrategies

                        const priceThatCauseMaxLossOfBECS = Math.max(...strategyPositionsOfBECS.map(strategyPosition => strategyPosition.strikePrice)) * 1.2;
                        const maxLossOfBECS = totalCostOfBECS + calcOffsetGainOfPositions({ strategyPositions: strategyPositionsOfBECS, stockPrice: priceThatCauseMaxLossOfBECS });

                        const factorToCoverMaxLoss = Math.abs(maxLossOfBECS) / (buyingCall.optionDetails?.strikePrice - anotherBuyingCall.optionDetails?.strikePrice);
                        const maxOfPossibleFactor = Math.abs(maxProfitOfBECS / anotherBuyingCallPrice);


                        const quantityFactorOfBuyingCall = Math.min(factorToCoverMaxLoss, maxOfPossibleFactor);


                        if (quantityFactorOfBuyingCall < 0.2) {
                            return ___allPossibleStrategies
                        }


                        const strategyPositionsOfBECS_Long_Call = [
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingCall,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => diffOfBECS_Strikes
                            },
                            {
                                ...anotherBuyingCall,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBuyingCall/1.2,
                                getRequiredMargin() { }
                            },
                        ]


                        const totalCostOfBECS_Long_Call = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBECS_Long_Call,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const currentStokPrice = buyingCall?.optionDetails?.stockSymbolDetails?.last
                      

                        const profitOfBECS_Long_Call = totalCostOfBECS_Long_Call + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBECS_Long_Call, stockPrice:currentStokPrice});
                        const minProfitOfBECS_Long_Call = totalCostOfBECS_Long_Call + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBECS_Long_Call, stockPrice:Math.min(...strategyPositionsOfBECS_Long_Call.map(strategyPosition => strategyPosition.strikePrice)) / 1.3});

                        const profitPercentOfBECS_Long_Call = profitOfBECS_Long_Call / Math.abs(totalCostOfBECS_Long_Call);
                        const minProfitPercentOfBECS_Long_Call = minProfitOfBECS_Long_Call / Math.abs(totalCostOfBECS_Long_Call);

                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBECS_Long_Call, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const breakeven = breakevenList.length? Math.min(...breakevenList) : null;



                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && quantityFactorOfBuyingCall>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return ___allPossibleStrategies
                        }
                        else{
                            if(!buyingCall?.optionDetails?.stockSymbolDetails?.last) return ___allPossibleStrategies

                            stockPriceToSarBeSarPercent = (breakeven /buyingCall.optionDetails.stockSymbolDetails.last ) - 1;

                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return ___allPossibleStrategies
                        }

                        

                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingCall
                            },
                            positions:[buyingCall, sellingCall, anotherBuyingCall],
                            strategyTypeTitle: "BECS_LONG_CALL",
                            strategyPositions: strategyPositionsOfBECS_Long_Call,
                            currentStockPrice: buyingCall.optionDetails?.stockSymbolDetails?.last,
                            totalCost: totalCostOfBECS_Long_Call,
                            expectedProfitNotif,
                            minProfitToFilter,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBECS_Long_Call),
                            name: createStrategyName([buyingCall, sellingCall, anotherBuyingCall]),
                            // profitPercent: isFullBodyProfitable ? 1: -stockPriceToSarBeSarPercent 
                            profitPercent: minProfitPercentOfBECS_Long_Call 
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingCall,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BECS_LONG_CALL",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BECS_LONG_CALL",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}



const calcBEPS_Long_CallStrategies = (list, {priceType, strategySubName, 
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity,maxStockPriceToSarBeSar=Infinity,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

   

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingPut => {

                if(!buyingPut.optionDetails?.stockSymbolDetails || !buyingPut.isPut  ) return buyingPut


                const buyingPutPrice = getPriceOfAsset({
                    asset: buyingPut,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingPutPrice===0) return buyingPut

                const optionListWithLowerStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingPut.symbol || !_option.isPut )
                        return false
                    if (_option.optionDetails?.strikePrice >= buyingPut.optionDetails?.strikePrice)
                        return false


                    return true
                    

                }
                );

                let allPossibleStrategies = optionListWithLowerStrikePrice.reduce( (_allPossibleStrategies, sellingPut) => {



                    
                    const sellingPutPrice = getPriceOfAsset({
                        asset: sellingPut,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingPutPrice===0) return _allPossibleStrategies



                    const callListWithLowerStrikePrice = optionListOfSameDate.filter(_option => {
                        if (!_option.isCall)
                            return false
                        if (_option.optionDetails?.strikePrice > buyingPut.optionDetails?.strikePrice)
                            return false

                        return true

                    }
                    );


                    let __allPossibleStrategies = callListWithLowerStrikePrice.reduce( (___allPossibleStrategies, buyingCall) => {


                        const buyingCallPrice = getPriceOfAsset({
                            asset: buyingCall,
                            priceType,
                            sideType: 'BUY'
                        });
                        if(buyingCallPrice===0) return ___allPossibleStrategies



                        const strategyPositionsOfBEPS = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => { }
                            },
                        ]
                        const totalCostOfBEPS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBEPS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxPofitOfBEPS = Math.min(...strategyPositionsOfBEPS.map(strategyPosition=>strategyPosition.strikePrice))/ 1.2;



                        const maxProfitOfBEPS = totalCostOfBEPS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBEPS, stockPrice:priceThatCauseMaxPofitOfBEPS});





                        if(maxProfitOfBEPS <=0) return  ___allPossibleStrategies

                        const priceThatCauseMaxLossOfBEPS = Math.max(...strategyPositionsOfBEPS.map(strategyPosition => strategyPosition.strikePrice)) * 1.2;
                        const maxLossOfBEPS = totalCostOfBEPS + calcOffsetGainOfPositions({ strategyPositions: strategyPositionsOfBEPS, stockPrice: priceThatCauseMaxLossOfBEPS });

                        const factorToCoverMaxLoss = Math.abs(maxLossOfBEPS) / (buyingPut.optionDetails?.strikePrice - buyingCall.optionDetails?.strikePrice);
                        const maxOfPossibleFactor = Math.abs(maxProfitOfBEPS / buyingCallPrice);


                        const quantityFactorOfBuyingCall = Math.min(factorToCoverMaxLoss, maxOfPossibleFactor);


                        if (quantityFactorOfBuyingCall < 0.2) {
                            return ___allPossibleStrategies
                        }

                        const strategyPositionsOfBEPS_Long_Call = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...buyingCall,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBuyingCall/1.2,
                                getRequiredMargin() { }
                            },
                        ]


                        const totalCostOfBEPS_Long_Call = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBEPS_Long_Call,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                      
                        const currentStokPrice = buyingPut?.optionDetails?.stockSymbolDetails?.last;

                        const profitOfBEPS_Long_Call = totalCostOfBEPS_Long_Call + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBEPS_Long_Call, stockPrice:currentStokPrice});
                        const minProfitOfBEPS_Long_Call = totalCostOfBEPS_Long_Call + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBEPS_Long_Call, stockPrice:Math.min(...strategyPositionsOfBEPS_Long_Call.map(strategyPosition => strategyPosition.strikePrice)) / 1.3});

                        const profitPercentOfBEPS_Long_Call = profitOfBEPS_Long_Call / Math.abs(totalCostOfBEPS_Long_Call);
                        const minProfitPercentOfBEPS_Long_Call = minProfitOfBEPS_Long_Call / Math.abs(totalCostOfBEPS_Long_Call);

                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBEPS_Long_Call, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const breakeven = breakevenList.length? Math.min(...breakevenList) : null;



                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && quantityFactorOfBuyingCall>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return ___allPossibleStrategies
                        }
                        else{
                            if(!buyingPut?.optionDetails?.stockSymbolDetails?.last) return ___allPossibleStrategies

                            stockPriceToSarBeSarPercent = (breakeven /buyingPut.optionDetails.stockSymbolDetails.last ) - 1;

                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return ___allPossibleStrategies
                        }

                        

                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingPut
                            },
                            positions:[buyingPut, sellingPut, buyingCall],
                            strategyTypeTitle: "BEPS_LONG_CALL",
                            strategyPositions: strategyPositionsOfBEPS_Long_Call,
                            currentStockPrice: buyingPut.optionDetails?.stockSymbolDetails?.last,
                            totalCost: totalCostOfBEPS_Long_Call,
                            expectedProfitNotif,
                            minProfitToFilter,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBEPS_Long_Call),
                            name: createStrategyName([buyingPut, sellingPut, buyingCall]),
                            // profitPercent: isFullBodyProfitable ? 1: -stockPriceToSarBeSarPercent 
                            profitPercent:  minProfitPercentOfBEPS_Long_Call 
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingPut,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BEPS_LONG_CALL",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BEPS_LONG_CALL",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}



const calcBUPS_Long_PutStrategies = (list, {priceType, strategySubName, 
    minProfitToFilter,
    isProfitEnoughFn,
    filteredList,
            optionsGroupedByStock,
    min_time_to_settlement=-Infinity, max_time_to_settlement=generalConfig.max_time_to_settlement, 
    minStockPriceToSarBeSar=-Infinity,maxStockPriceToSarBeSar=Infinity,
    minVol=CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif=false, ...restConfig}) => {

    

    let enrichedList = [];
    for (let[stockSymbol,optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({optionDetails}) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap( ([date,optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(buyingPut => {

                if(!buyingPut.optionDetails?.stockSymbolDetails || !buyingPut.isPut  ) return buyingPut


                const buyingPutPrice = getPriceOfAsset({
                    asset: buyingPut,
                    priceType,
                    sideType: 'BUY'
                });
                if(buyingPutPrice===0) return buyingPut

                const optionListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                    if (_option.symbol === buyingPut.symbol || !_option.isPut )
                        return false
                    if (_option.optionDetails?.strikePrice <= buyingPut.optionDetails?.strikePrice)
                        return false


                    return true
                    

                }
                );

                let allPossibleStrategies = optionListWithHigherStrikePrice.reduce( (_allPossibleStrategies, sellingPut) => {



                    
                    const sellingPutPrice = getPriceOfAsset({
                        asset: sellingPut,
                        priceType,
                        sideType: 'SELL'
                    });
                    if(sellingPutPrice===0) return _allPossibleStrategies



                    const putListWithHigherStrikePrice = optionListOfSameDate.filter(_option => {
                        if (!_option.isPut)
                            return false
                        if (_option.optionDetails?.strikePrice <= sellingPut.optionDetails?.strikePrice)
                            return false

                        return true

                    }
                    );


                    let __allPossibleStrategies = putListWithHigherStrikePrice.reduce( (___allPossibleStrategies, anotherBuyingPut) => {


                        const anotherBuyingPutPrice = getPriceOfAsset({
                            asset: anotherBuyingPut,
                            priceType,
                            sideType: 'BUY'
                        });
                        if(anotherBuyingPutPrice===0) return ___allPossibleStrategies


                        const strategyPositionsOfBUPS = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                        ]
                        const totalCostOfBUPS = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUPS,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const priceThatCauseMaxPofitOfBUPS = Math.max(...strategyPositionsOfBUPS.map(strategyPosition=>strategyPosition.strikePrice))* 1.2;



                        const maxProfitOfBUPS = totalCostOfBUPS + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUPS, stockPrice:priceThatCauseMaxPofitOfBUPS});




                        if(maxProfitOfBUPS <=0) return  ___allPossibleStrategies

                        const priceThatCauseMaxLossOfBUPS = Math.min(...strategyPositionsOfBUPS.map(strategyPosition => strategyPosition.strikePrice)) / 1.2;
                        const maxLossOfBUPS = totalCostOfBUPS + calcOffsetGainOfPositions({ strategyPositions: strategyPositionsOfBUPS, stockPrice: priceThatCauseMaxLossOfBUPS });

                        const factorToCoverMaxLoss = Math.abs(maxLossOfBUPS) / (anotherBuyingPut.optionDetails?.strikePrice - buyingPut.optionDetails?.strikePrice);
                        const maxOfPossibleFactor = Math.abs(maxProfitOfBUPS / anotherBuyingPutPrice);


                        const quantityFactorOfBuyingPut = Math.min(factorToCoverMaxLoss, maxOfPossibleFactor);


                        if (quantityFactorOfBuyingPut < 0.2) {
                            return ___allPossibleStrategies
                        }


                        const diffOfBUPS_Strikes = sellingPut.optionDetails?.strikePrice - buyingPut.optionDetails?.strikePrice;



                        const strategyPositionsOfBUPS_Long_Put = [
                            {
                                ...buyingPut,
                                isBuy: true,
                                getQuantity: () => 1,
                                getRequiredMargin() { }
                            },
                            {
                                ...sellingPut,
                                isSell: true,
                                getQuantity: () => 1,
                                getRequiredMargin: () => diffOfBUPS_Strikes
                            },
                            {
                                ...anotherBuyingPut,
                                isBuy: true,
                                getQuantity: () => 1*quantityFactorOfBuyingPut/1.2,
                                getRequiredMargin() { }
                            },
                        ]


                        const totalCostOfBUPS_Long_Put = totalCostCalculatorCommon({
                            strategyPositions: strategyPositionsOfBUPS_Long_Put,
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                      
                        const currentStokPrice = buyingPut?.optionDetails?.stockSymbolDetails?.last;

                        const profitOfBUPS_Long_Put = totalCostOfBUPS_Long_Put + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUPS_Long_Put, stockPrice:currentStokPrice});
                        const minProfitOfBUPS_Long_Put = totalCostOfBUPS_Long_Put + calcOffsetGainOfPositions({strategyPositions:strategyPositionsOfBUPS_Long_Put, stockPrice:Math.max(...strategyPositionsOfBUPS_Long_Put.map(strategyPosition => strategyPosition.strikePrice)) * 1.3 });

                        const profitPercentOfBUPS_Long_Put = profitOfBUPS_Long_Put / Math.abs(totalCostOfBUPS_Long_Put);
                        const minProfitPercentOfBUPS_Long_Put = minProfitOfBUPS_Long_Put / Math.abs(totalCostOfBUPS_Long_Put);

                        const breakevenList = findBreakevenList({
                            positions:strategyPositionsOfBUPS_Long_Put, 
                            getPrice: (strategyPosition) => getPriceOfAsset({
                                asset: strategyPosition,
                                priceType,
                                sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                            })
                        });

                        const breakeven = breakevenList.length? Math.max(...breakevenList) : null;



                        let isFullBodyProfitable,stockPriceToSarBeSarPercent;
                        if(!breakeven && quantityFactorOfBuyingPut>0){
                            isFullBodyProfitable = true;
                        }else if(!breakeven){
                            return ___allPossibleStrategies
                        }
                        else{
                            if(!buyingPut?.optionDetails?.stockSymbolDetails?.last) return ___allPossibleStrategies

                            stockPriceToSarBeSarPercent = (breakeven /buyingPut.optionDetails.stockSymbolDetails.last ) - 1;

                        
                            if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                                return ___allPossibleStrategies
                        }

                        

                        return ___allPossibleStrategies.concat([{
                            option: {
                                ...buyingPut
                            },
                            positions:[buyingPut, sellingPut, anotherBuyingPut],
                            strategyTypeTitle: "BUPS_LONG_PUT",
                            strategyPositions: strategyPositionsOfBUPS_Long_Put,
                            currentStockPrice: buyingPut.optionDetails?.stockSymbolDetails?.last,
                            totalCost: totalCostOfBUPS_Long_Put,
                            expectedProfitNotif,
                            minProfitToFilter,
                            stockPriceToSarBeSarPercent,
                            breakeven,
                            settlementTimeDiff:buyingPut.settlementTimeDiff,
                            isWholeProfitable:isFullBodyProfitable,
                            isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(minProfitPercentOfBUPS_Long_Put),
                            name: createStrategyName([buyingPut, sellingPut, anotherBuyingPut]),
                            // profitPercent: isFullBodyProfitable ? 1: -stockPriceToSarBeSarPercent 
                            profitPercent: minProfitPercentOfBUPS_Long_Put 
                        }])
                    }
                    , []);

                    return _allPossibleStrategies.concat(__allPossibleStrategies)

                }
                , []);

                return {
                    ...buyingPut,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUPS_LONG_PUT",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minVol,
        expectedProfitNotif,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUPS_LONG_PUT",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minVol
        })
    }

}


const calcBUPS_Long_Put_BESStrategies = (list, { priceType, expectedProfitPerMonth,
    min_time_to_settlement = -Infinity, max_time_to_settlement = generalConfig.max_time_to_settlement,
    minProfitToFilter,
    BUPS_Long_PutStrategies,
    optionsGroupedByStock,
    minStockPriceDistanceInPercent = -Infinity, maxStockPriceDistanceInPercent = Infinity,
    minStockPriceToSarBeSar = -Infinity, maxStockPriceToSarBeSar = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {



    

    const enrichedList = BUPS_Long_PutStrategies.map(BUPS_Long_PutStrategy => {

        if(BUPS_Long_PutStrategy.profitPercent<=0) return BUPS_Long_PutStrategy.option


        const allStockOptions = optionsGroupedByStock[BUPS_Long_PutStrategy.option.optionDetails.stockSymbol] || [];


        const buyingPut = BUPS_Long_PutStrategy.strategyPositions.reduce((max, sp) =>
            sp.optionDetails.strikePrice > max.optionDetails.strikePrice ? sp : max
        ); 
        const otherPuts = BUPS_Long_PutStrategy.strategyPositions.filter(sp=>sp.symbol!==buyingPut.symbol);

        const buyingPutPrice = getPriceOfAsset({
            asset: buyingPut,
            priceType,
            sideType: 'BUY'
        });


        const otherPutsSymbols = otherPuts.map(put=>put.symbol);
        

        const putsLowerStrikePrice = allStockOptions.filter(_option => {
            if (_option.settlementTimeDiff !== BUPS_Long_PutStrategy.settlementTimeDiff) return false
            if (!_option.isPut)
                return false
            if (_option.optionDetails?.strikePrice >= buyingPut.optionDetails?.strikePrice)
                return false

            if(otherPutsSymbols.includes(_option.symbol)) return false

            const sellingPutPrice = getPriceOfAsset({
                asset: _option,
                priceType,
                sideType: 'SELL'
            });
            if(sellingPutPrice===0) return false

            if (
                hasGreaterRatio({
                    num1: buyingPutPrice,
                    num2: sellingPutPrice,
                    properRatio: 20
                })
            ) {
                return false
            }

            return true
        }
        );


        
        
       


        const allPossibleStrategies = putsLowerStrikePrice.reduce((_allPossibleStrategies, sellingPut) => {


            const strategyPositions = [
                ...BUPS_Long_PutStrategy.strategyPositions,
                {
                    ...sellingPut,
                    isBuy: false,
                    getQuantity: () => buyingPut.getQuantity(),
                    getRequiredMargin() { }
                },

            ]


            const totalCost = totalCostCalculatorCommon({
                strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            
            const profit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:sellingPut.optionDetails.stockSymbolDetails.last});;
            const minProfit = totalCost + calcOffsetGainOfPositions({strategyPositions, stockPrice:Math.max(...strategyPositions.map(strategyPosition => strategyPosition.strikePrice)) * 1.3 });;

            const profitPercent = profit / Math.abs(totalCost);
            const minProfitPercent = minProfit / Math.abs(totalCost);

            const breakevenList = findBreakevenList({
                positions: strategyPositions,
                getPrice: (strategyPosition) => getPriceOfAsset({
                    asset: strategyPosition,
                    priceType,
                    sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                })
            });

            const breakeven = findClosestPrice(
                breakevenList,
                sellingPut.optionDetails.stockSymbolDetails.last
            );



            const strategyObj = {
                // TODO:remove option prop
                option: {
                    ...sellingPut
                },
                positions: [...strategyPositions],
                strategyTypeTitle: "BUPS_Long_Put_BES",
                strategyPositions,
                currentStockPrice: sellingPut.optionDetails?.stockSymbolDetails?.last,
                totalCost,
                expectedProfitNotif,
                minProfitToFilter,
                expectedProfitPerMonth,
                breakeven,
                isWholeProfitable: (profitPercent>0 && !breakeven),
                settlementTimeDiff: sellingPut.settlementTimeDiff,
                name: createStrategyName([...strategyPositions]),
                profitPercent:minProfitPercent
            }

            return _allPossibleStrategies.concat([strategyObj])



        }, []);

        return {
            ...BUPS_Long_PutStrategy.option,
            allPossibleStrategies
        }


    });




    return {

        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "BUPS_Long_Put_BES",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceInPercent,
        maxStockPriceDistanceInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "BUPS_Long_Put_BES",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceDistanceInPercent,
            maxStockPriceDistanceInPercent,
            minVol
        })
    }

}


const calcSellCallStrategies = (list, { priceType, expectedProfitPerMonth,
    minProfitToFilter,
    filteredList,
    optionsGroupedByStock,
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity,
    min_time_to_settlement = -Infinity, max_time_to_settlement = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {

   

    let enrichedList = [];
    for (let [stockSymbol, optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({ optionDetails }) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap(([date, optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.optionDetails?.stockSymbolDetails || !option.isCall) {
                    return option
                }


                const marginPerQuantity = option.calculatedRequiredMargin / 1000;

                const strategyPositions = [
                    {
                        ...option,
                        isBuy: false,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin: () => marginPerQuantity
                    },

                ]



                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });


                const breakevenList = findBreakevenList({
                    positions: strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });

                const breakeven = breakevenList[0];



                const stockPriceToSarBeSarPercent = (breakeven / option.optionDetails.stockSymbolDetails.last) - 1;

                if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar) {
                    return option
                }


                const profit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: option.optionDetails.stockSymbolDetails.last });



               const profitPercent = profit / Math.abs(totalCost);



                const strategyObj = {
                    option: {
                        ...option
                    },
                    positions: [option],
                    strategyTypeTitle: "SellCall",
                    strategyPositions,
                    currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                    totalCost,
                    minProfitToFilter,
                    expectedProfitNotif,
                    stockPriceToSarBeSarPercent,
                    breakeven,
                    expectedProfitPerMonth,
                    name: createStrategyName([option]),
                    profitPercent
                }

                if (Number.isNaN(strategyObj.profitPercent))
                    return option


                let allPossibleStrategies = [strategyObj]

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "SellCall",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "SellCall",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}


const calcSellPutStrategies = (list, { priceType, expectedProfitPerMonth,
    minProfitToFilter,
    filteredList,
    optionsGroupedByStock,
    minStockPriceToSarBeSar=-Infinity, maxStockPriceToSarBeSar=Infinity,
    min_time_to_settlement = -Infinity, max_time_to_settlement = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL, expectedProfitNotif = false, ...restConfig }) => {

   

    let enrichedList = [];
    for (let [stockSymbol, optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(optionList, ({ optionDetails }) => optionDetails.date);

        let enrichedListOfStock = Object.entries(optionsGroupedByDate).flatMap(([date, optionListOfSameDate]) => {

            const _enrichedList = optionListOfSameDate.map(option => {

                if (!option.optionDetails?.stockSymbolDetails || !option.isPut) {
                    return option
                }


                const marginPerQuantity = option.calculatedRequiredMargin / 1000;

                const strategyPositions = [
                    {
                        ...option,
                        isBuy: false,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin: () => marginPerQuantity
                    },

                ]



                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });


                const breakevenList = findBreakevenList({
                    positions: strategyPositions,
                    getPrice: (strategyPosition) => getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    })
                });

                const breakeven = breakevenList[0];



                const stockPriceToSarBeSarPercent = (breakeven / option.optionDetails.stockSymbolDetails.last) - 1;

                if (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar || stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar) {
                    return option
                }

                

                const profit = totalCost + calcOffsetGainOfPositions({ strategyPositions, stockPrice: option.optionDetails.stockSymbolDetails.last });



               const profitPercent = profit / Math.abs(totalCost);



                const strategyObj = {
                    option: {
                        ...option
                    },
                    positions: [option],
                    strategyTypeTitle: "SellPut",
                    strategyPositions,
                    currentStockPrice: option.optionDetails?.stockSymbolDetails?.last,
                    totalCost,
                    minProfitToFilter,
                    expectedProfitNotif,
                    stockPriceToSarBeSarPercent,
                    breakeven,
                    expectedProfitPerMonth,
                    name: createStrategyName([option]),
                    profitPercent
                }

                if (Number.isNaN(strategyObj.profitPercent))
                    return option


                let allPossibleStrategies = [strategyObj]

                return {
                    ...option,
                    allPossibleStrategies
                }

            }
            );

            return _enrichedList

        }
        )

        enrichedList = enrichedList.concat(enrichedListOfStock)

    }

    

    return {
        
        allStrategies: enrichedList.flatMap(_option => _option.allPossibleStrategies).filter(Boolean),
        strategyName: "SellPut",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,
        htmlTitle: configsToHtmlTitle({
            strategyName: "SellPut",
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            minVol
        })
    }

}












const calcSyntheticBuyStrategies = (list, {
    priceType,
    minProfitToFilter,
    expectedProfitPerMonth,
    settlementGainChoosePriceType = "MIN",
    strategySubName,
    isProfitEnoughFn,
    BUCSSOptionListIgnorer = generalConfig.BUCSSOptionListIgnorer,
    min_time_to_settlement = -Infinity,
    max_time_to_settlement = generalConfig.max_time_to_settlement,
    filteredList,
    optionsGroupedByStock,
    minStockPriceDistanceFromHigherStrikeInPercent = -Infinity,
    maxStockPriceDistanceFromHigherStrikeInPercent = Infinity,
    minStockPriceToSarBeSar = -Infinity,
    maxStockPriceToSarBeSar = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL,
    expectedProfitNotif = false,
    ...restConfig
}) => {
    const enrichedList = [];

    for (const [stockSymbol, optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(
            optionList,
            ({ optionDetails }) => optionDetails.date
        );

        for (const [date, optionListOfSameDate] of Object.entries(optionsGroupedByDate)) {
            const callList = optionListOfSameDate.filter(option =>
                option.isCall &&
                Number.isFinite(option.optionDetails?.stockSymbolDetails?.last) &&
                option.optionDetails.stockSymbolDetails.last > 0
            );

            const enrichedListOfDate = callList.map(call => {

                const callPrice = getPriceOfAsset({
                    asset: call,
                    priceType,
                    sideType: 'BUY'
                });

                if (!Number.isFinite(callPrice) || callPrice <= 0) {
                    return call;
                }

                const sameStrikePut = optionListOfSameDate.find(
                    option => option.symbol === call.symbol.replace('ض', 'ط')
                );

                if (!sameStrikePut || sameStrikePut.isCall) {
                    return call;
                }

                const sameStrikePutPrice = getPriceOfAsset({
                    asset: sameStrikePut,
                    priceType,
                    sideType: 'SELL'
                });

                if (!Number.isFinite(sameStrikePutPrice) || sameStrikePutPrice < 0) {
                    return call;
                }

                const strategyPositions = [
                    {
                        ...call,
                        isBuy: true,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin() { }
                    },
                    {
                        ...sameStrikePut,
                        isSell: true,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin() { }
                    }
                ];

                const getPositionPrice = strategyPosition =>
                    getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    });

                const breakevenList = findBreakevenList({
                    positions: strategyPositions,
                    getPrice: getPositionPrice
                });

                const breakeven = breakevenList?.[0];
                const currentStockPrice = call.optionDetails.stockSymbolDetails.last;

                // مثل BUCS: اگر breakeven نبود، استراتژی حذف نمی‌شود (isWholeProfitable)
                const stockPriceToSarBeSarPercent = Number.isFinite(breakeven)
                    ? (breakeven / currentStockPrice) - 1
                    : NaN;

                if (
                    Number.isFinite(stockPriceToSarBeSarPercent) &&
                    (stockPriceToSarBeSarPercent < minStockPriceToSarBeSar ||
                        stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar)
                ) {
                    return call;
                }

                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: getPositionPrice
                });

                if (!Number.isFinite(totalCost) ) {
                    return call;
                }

             

                const strategyObj = {
                    option: { ...call },
                    positions: [call, sameStrikePut],
                    strategyTypeTitle: "SyntheticBuy",
                    strategyPositions,
                    currentStockPrice,
                    totalCost,
                    expectedProfitNotif,
                    minProfitToFilter,
                    expectedProfitPerMonth,
                    stockPriceToSarBeSarPercent,
                    breakeven,
                    settlementTimeDiff: call.settlementTimeDiff,
                    name: createStrategyName([call, sameStrikePut]),
                    isProfitEnough : isProfitEnoughFn && isProfitEnoughFn(call),
                    profitPercent : stockPriceToSarBeSarPercent
                };

                return {
                    ...call,
                    allPossibleStrategies: [strategyObj]
                };
            });

            enrichedList.push(...enrichedListOfDate);
        }
    }

    return {
        allStrategies: enrichedList
            .flatMap(option => option.allPossibleStrategies ?? [])
            .filter(Boolean),

        strategyName: "SyntheticBuy",
        strategyDirection: STRATEGY_DIRECTION.BULLISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,

        htmlTitle: configsToHtmlTitle({
            strategyName: "SyntheticBuy",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [
                minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                    label: "minToHigh",
                    value: `${(minStockPriceDistanceFromHigherStrikeInPercent * 100).toFixed(0)}%`
                },
                maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                    label: "maxToHigh",
                    value: `${(maxStockPriceDistanceFromHigherStrikeInPercent * 100).toFixed(0)}%`
                },
                minStockPriceToSarBeSar !== -Infinity && minStockPriceToSarBeSar !== 0 && {
                    label: "minToSar",
                    value: `${(minStockPriceToSarBeSar * 100).toFixed(0)}%`
                },
                maxStockPriceToSarBeSar !== Infinity && {
                    label: "maxToSar",
                    value: `${(maxStockPriceToSarBeSar * 100).toFixed(0)}%`
                }
            ].filter(Boolean),
            minVol
        })
    };
};


const calcSyntheticSellStrategies = (list, {
    priceType,
    minProfitToFilter,
    expectedProfitPerMonth,
    settlementGainChoosePriceType = "MIN",
    strategySubName,
    isProfitEnoughFn,
    min_time_to_settlement = -Infinity,
    max_time_to_settlement = generalConfig.max_time_to_settlement,
    filteredList,
    optionsGroupedByStock,
    minStockPriceDistanceFromHigherStrikeInPercent = -Infinity,
    maxStockPriceDistanceFromHigherStrikeInPercent = Infinity,
    minStockPriceToSarBeSar = -Infinity,
    maxStockPriceToSarBeSar = Infinity,
    minVol = CONSTS.DEFAULTS.MIN_VOL,
    expectedProfitNotif = false,
    ...restConfig
}) => {
    const enrichedList = [];

    for (const [stockSymbol, optionList] of Object.entries(optionsGroupedByStock)) {
        const optionsGroupedByDate = Object.groupBy(
            optionList,
            ({ optionDetails }) => optionDetails.date
        );

        for (const [date, optionListOfSameDate] of Object.entries(optionsGroupedByDate)) {
            const callList = optionListOfSameDate.filter(option =>
                option.isCall &&
                Number.isFinite(option.optionDetails?.stockSymbolDetails?.last) &&
                option.optionDetails.stockSymbolDetails.last > 0
            );

            const enrichedListOfDate = callList.map(call => {

                // فروش کال
                const callPrice = getPriceOfAsset({
                    asset: call,
                    priceType,
                    sideType: 'SELL'
                });

                if (!Number.isFinite(callPrice) || callPrice <= 0) {
                    return call;
                }

                const sameStrikePut = optionListOfSameDate.find(
                    option => option.symbol === call.symbol.replace('ض', 'ط')
                );

                if (!sameStrikePut || sameStrikePut.isCall) {
                    return call;
                }

                // خرید پوت
                const sameStrikePutPrice = getPriceOfAsset({
                    asset: sameStrikePut,
                    priceType,
                    sideType: 'BUY'
                });

                if (!Number.isFinite(sameStrikePutPrice) || sameStrikePutPrice < 0) {
                    return call;
                }

                const strategyPositions = [
                    {
                        ...call,
                        isSell: true,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin() { }
                    },
                    {
                        ...sameStrikePut,
                        isBuy: true,
                        getQuantity: () => baseQuantity,
                        getRequiredMargin() { }
                    }
                ];

                const getPositionPrice = strategyPosition =>
                    getPriceOfAsset({
                        asset: strategyPosition,
                        priceType,
                        sideType: strategyPosition.isBuy ? 'BUY' : 'SELL'
                    });

                const breakevenList = findBreakevenList({
                    positions: strategyPositions,
                    getPrice: getPositionPrice
                });

                const breakeven = breakevenList?.[0];

                if (!Number.isFinite(breakeven) || breakeven <= 0) {
                    return call;
                }

                const currentStockPrice = call.optionDetails.stockSymbolDetails.last;

                const stockPriceToSarBeSarPercent = (breakeven / currentStockPrice) - 1;

                if (
                    stockPriceToSarBeSarPercent < minStockPriceToSarBeSar ||
                    stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar
                ) {
                    return call;
                }

                const totalCost = totalCostCalculatorCommon({
                    strategyPositions,
                    getPrice: getPositionPrice
                });

                if (!Number.isFinite(totalCost)) {
                    return call;
                }


                const strategyObj = {
                    option: { ...call },
                    positions: [call, sameStrikePut],
                    strategyTypeTitle: "SyntheticSell",
                    strategyPositions,
                    currentStockPrice,
                    totalCost,
                    expectedProfitNotif,
                    minProfitToFilter,
                    expectedProfitPerMonth,
                    stockPriceToSarBeSarPercent,
                    breakeven,
                    settlementTimeDiff: call.settlementTimeDiff,
                    name: createStrategyName([call, sameStrikePut]),
                    isProfitEnough: isProfitEnoughFn && isProfitEnoughFn(call),
                    profitPercent: stockPriceToSarBeSarPercent
                };

                return {
                    ...call,
                    allPossibleStrategies: [strategyObj]
                };
            });

            enrichedList.push(...enrichedListOfDate);
        }
    }

    return {
        allStrategies: enrichedList
            .flatMap(option => option.allPossibleStrategies ?? [])
            .filter(Boolean),

        strategyName: "SyntheticSell",
        strategyDirection: STRATEGY_DIRECTION.BEARISH,
        priceType,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceDistanceFromHigherStrikeInPercent,
        maxStockPriceDistanceFromHigherStrikeInPercent,
        minVol,
        expectedProfitNotif,
        expectedProfitPerMonth,
        ...restConfig,

        htmlTitle: configsToHtmlTitle({
            strategyName: "SyntheticSell",
            strategySubName,
            priceType,
            min_time_to_settlement,
            max_time_to_settlement,
            customLabels: [
                minStockPriceDistanceFromHigherStrikeInPercent !== -Infinity && {
                    label: "minToHigh",
                    value: `${(minStockPriceDistanceFromHigherStrikeInPercent * 100).toFixed(0)}%`
                },
                maxStockPriceDistanceFromHigherStrikeInPercent !== Infinity && {
                    label: "maxToHigh",
                    value: `${(maxStockPriceDistanceFromHigherStrikeInPercent * 100).toFixed(0)}%`
                },
                minStockPriceToSarBeSar !== -Infinity && minStockPriceToSarBeSar !== 0 && {
                    label: "minToSar",
                    value: `${(minStockPriceToSarBeSar * 100).toFixed(0)}%`
                },
                maxStockPriceToSarBeSar !== Infinity && {
                    label: "maxToSar",
                    value: `${(maxStockPriceToSarBeSar * 100).toFixed(0)}%`
                }
            ].filter(Boolean),
            minVol
        })
    };
};

const filterStrategiesByConfig = ({
    strategies,
    strategyTypeTitle,
    min_time_to_settlement = -Infinity,
    max_time_to_settlement = generalConfig.max_time_to_settlement,
    minStockPriceToSarBeSar = -Infinity,
    maxStockPriceToSarBeSar = Infinity,
    minProfitLossRatio,
    isWholeProfitable,
    isProfitEnoughFn,
    expectedProfitNotif,
    minProfitToFilter,
    expectedProfitPerMonth,
    customFilterFn,
    nokoolOrNoRequestFactor = 0,
    minProfitPercentOfSettlement,

    strategyRules = [],

}) => {

    const calcProfitPercentOfSettlement = ({
        totalCost,
        strategyPositions,
        stockPrice,
        nokoolFactor
    }) => {

        const settlementGainWithNokool = settlementGainCalculator({
            strategyPositions,
            stockPrice,
            nokoolOrNoRequestFactor: nokoolFactor
        });

        const settlementGainWithoutNokool = settlementGainCalculator({
            strategyPositions,
            stockPrice,
            nokoolOrNoRequestFactor: 0
        });

        const profitWithNokool = totalCost + settlementGainWithNokool;
        const profitWithoutNokool = totalCost + settlementGainWithoutNokool;

        const costAbs = Math.abs(totalCost);

        return {
            withNokool: profitWithNokool / costAbs,
            withoutNokool: profitWithoutNokool / costAbs
        };
    };


    const isProfitPercentOfSettlementOk = ({
        totalCost,
        strategyPositions,
        stockPrice,
        nokoolOrNoRequestFactor,
        minProfitPercentOfSettlement
    }) => {

        const profitPercentOfSettlementResult = calcProfitPercentOfSettlement({
            totalCost,
            strategyPositions,
            stockPrice,
            nokoolOrNoRequestFactor
        });

        return profitPercentOfSettlementResult.withoutNokool>0 && (profitPercentOfSettlementResult.withNokool >= minProfitPercentOfSettlement);
    };


    // تنظیمات پیش‌فرض
    const defaultConfig = {
        strategyTypeTitle,
        min_time_to_settlement,
        max_time_to_settlement,
        minStockPriceToSarBeSar,
        maxStockPriceToSarBeSar,
        minProfitLossRatio,
        isWholeProfitable,
        isProfitEnoughFn,
        expectedProfitNotif,
        minProfitToFilter,
        expectedProfitPerMonth,
        nokoolOrNoRequestFactor,
        minProfitPercentOfSettlement,
    };


    // مرتب‌سازی قوانین بر اساس اولویت
    const sortedRules = (Array.isArray(strategyRules) ? strategyRules : [])
        .filter(rule => typeof rule.when === 'function')
        .map(rule => {
            const { when, priority = 0, ...config } = rule;

            return {
                when,
                priority,
                config
            };
        })
        .sort((a, b) => b.priority - a.priority);


    // نگهداری تنظیمات محاسبه‌شده برای هر استراتژی
    const strategyConfigCache = new WeakMap();


    const getStrategyConfig = strategy => {

        if (strategyConfigCache.has(strategy)) {
            return strategyConfigCache.get(strategy);
        }

        const matchedRule = sortedRules.find(rule =>
            rule.when(strategy)
        );

        const config = {
            ...defaultConfig,
            ...(matchedRule?.config || {})
        };

        strategyConfigCache.set(strategy, config);

        return config;
    };


    let allStrategies = strategies.allStrategies.filter(strategy => {

        const config = getStrategyConfig(strategy);

        const {
            min_time_to_settlement,
            max_time_to_settlement,
            minStockPriceToSarBeSar,
            maxStockPriceToSarBeSar,
            minProfitLossRatio,
            isWholeProfitable,
            nokoolOrNoRequestFactor,
            minProfitPercentOfSettlement,
        } = config;


        // Custom filter عمومی
        if (customFilterFn && !customFilterFn(strategy)) {
            return false;
        }


        // Custom filter اختصاصی Rule
        if (
            config.customFilterFn &&
            !config.customFilterFn(strategy)
        ) {
            return false;
        }


        // Settlement time
        const settlementTimeDiff = strategy.option.settlementTimeDiff;

        if (
            settlementTimeDiff < min_time_to_settlement ||
            settlementTimeDiff > max_time_to_settlement
        ) {
            return false;
        }


        // Stock price to breakeven
        if (
            strategy.stockPriceToSarBeSarPercent != null &&
            (
                strategy.stockPriceToSarBeSarPercent < minStockPriceToSarBeSar ||
                strategy.stockPriceToSarBeSarPercent > maxStockPriceToSarBeSar
            ) &&
            !strategy.isWholeProfitable
        ) {
            return false;
        }


        // Whole profitable
        if (isWholeProfitable === true && !strategy.isWholeProfitable) {
            return false;
        }

        if (isWholeProfitable === false && strategy.isWholeProfitable) {
            return false;
        }


        // Profit / Loss ratio
        if (
            minProfitLossRatio != null &&
            strategy.profitLossRatio < minProfitLossRatio
        ) {
            return false;
        }


        // Profit percent of settlement
        if (
            minProfitPercentOfSettlement != null &&
            !isProfitPercentOfSettlementOk({
                totalCost: strategy.totalCost,
                strategyPositions: strategy.strategyPositions,
                stockPrice: strategy.currentStockPrice,
                nokoolOrNoRequestFactor,
                minProfitPercentOfSettlement
            })
        ) {
            return false;
        }


        return true;

    });


    // آیا نیاز به تغییر اطلاعات خروجی استراتژی داریم؟
    const hasStrategyMetadata = allStrategies.some(strategy => {

        const config = getStrategyConfig(strategy);

        return (
            config.minProfitToFilter != null ||
            config.expectedProfitPerMonth != null ||
            config.isProfitEnoughFn != null ||
            config.expectedProfitNotif != null ||
            config.strategyTypeTitle != null
        );

    });


    // اعمال تنظیمات روی استراتژی‌ها
    if (hasStrategyMetadata) {

        allStrategies = allStrategies.map(strategy => {

            const config = getStrategyConfig(strategy);

            const newStrategy = { ...strategy };

            if (config.minProfitToFilter != null) {
                newStrategy.minProfitToFilter = config.minProfitToFilter;
            }

            if (config.expectedProfitPerMonth != null) {
                newStrategy.expectedProfitPerMonth = config.expectedProfitPerMonth;
            }

            if (config.isProfitEnoughFn != null) {
                newStrategy.isProfitEnough = config.isProfitEnoughFn(strategy);
            }

            if (config.expectedProfitNotif != null) {
                newStrategy.expectedProfitNotif = config.expectedProfitNotif;
            }

            if (config.strategyTypeTitle != null) {
                newStrategy.strategyTypeTitle = config.strategyTypeTitle;
            }

            return newStrategy;

        });

    }


    return {
        ...strategies,

        strategyName: strategyTypeTitle || strategies.strategyName,

        expectedProfitNotif: expectedProfitNotif != null
            ? expectedProfitNotif
            : strategies.expectedProfitNotif,

        expectedProfitPerMonth: expectedProfitPerMonth != null
            ? expectedProfitPerMonth
            : strategies.expectedProfitPerMonth,

        allStrategies,

        htmlTitle: configsToHtmlTitle({
            ...strategies,

            strategyName: strategyTypeTitle || strategies.strategyName,

            min_time_to_settlement,
            max_time_to_settlement,

            customLabels: [
                minStockPriceToSarBeSar != -Infinity && {
                    label: "minToSar",
                    value: `${(minStockPriceToSarBeSar * 100).toFixed(0)}%`
                },

                maxStockPriceToSarBeSar != Infinity && {
                    label: "maxToSar",
                    value: `${(maxStockPriceToSarBeSar * 100).toFixed(0)}%`
                },

                isWholeProfitable === true && {
                    label: "",
                    value: `همه سود`
                },

            ].filter(Boolean),
        })

    };

};


const createGroupedStrategiesHtml = (allStrategyListObject) => {

    const groups = {
        specialProfits: [],
        unknown: [],
        [STRATEGY_DIRECTION.RISK_FREE_BUS]: [],
        [STRATEGY_DIRECTION.RISK_FREE_BES]: [],
        [STRATEGY_DIRECTION.RISK_FREE_NUT]: [],
        [STRATEGY_DIRECTION.BULLISH]: [],
        [STRATEGY_DIRECTION.BEARISH]: [],
        [STRATEGY_DIRECTION.NEUTRAL]: [],
    };

    for (const strategyObj of allStrategyListObject) {

        if (!strategyObj.filteredStrategies?.length) continue;

        const specialStrategies = [];
        const normalStrategies = [];

        for (const strategy of strategyObj.filteredStrategies) {

            if (strategy.hasSpecialProfit || strategy.hasFreeRiskProfit) {
                specialStrategies.push(strategy);
            } else {
                normalStrategies.push(strategy);
            }
        }

        // موقعیت‌های عادی در گروه اصلی خودشان
        if (normalStrategies.length) {

            groups[strategyObj.strategyDirection] ??= groups.unknown;

            groups[strategyObj.strategyDirection].push({
                ...strategyObj,
                htmlContent: htmlStrategyListCreator({
                    strategyList: normalStrategies,
                    title: strategyObj.htmlTitle,
                    expectedProfitNotif: strategyObj.expectedProfitNotif
                }),
                filteredStrategies: normalStrategies
            });

        }

        // موقعیت‌های سود ویژه و فری‌ریسک در گروه مستقل
        if (specialStrategies.length) {

            groups.specialProfits.push({
                ...strategyObj,
                htmlContent: htmlStrategyListCreator({
                    strategyList: specialStrategies,
                    title: strategyObj.htmlTitle,
                    expectedProfitNotif: strategyObj.expectedProfitNotif
                }),
                filteredStrategies: specialStrategies
            });

        }
    }

    const groupTitles = {
        specialProfits: 'سود ویژه و فری‌ریسک',
        bullish: 'صعودی',
        bearish: 'نزولی',
        neutral: 'خنثی',
        riskFreeBUS: 'ریسک فری صعودی',
        riskFreeBES: 'ریسک فری نزولی',
        riskFreeNUT: 'ریسک فری خنثی',
        unknown: 'سایر',
    };

    return Object.entries(groups)
        .filter(([, strategies]) => strategies.length > 0)
        .map(([direction, strategies]) => `
            <section
                class="strategy-direction-group"
                data-direction="${direction}"
            >
                <h3 class="strategy-direction-title">
                    ${groupTitles[direction]}
                </h3>

                <div class="strategy-direction-items">
                    ${strategies
                        .map(strategyObj => strategyObj.htmlContent)
                        .join('')}
                </div>
            </section>
        `)
        .join('');
};



const calcPercentPerMoth = (strategy, profitPercent = strategy.profitPercent) => {
    const settlementTimeDiff = strategy.option.settlementTimeDiff;

    if (!settlementTimeDiff) return null;

    let daysToSettlement = Math.floor(
        settlementTimeDiff / (24 * 3600000)
    );

    daysToSettlement = daysToSettlement <= 0 ? 1 : daysToSettlement;

    const percentPerDay = Math.pow(
        1 + profitPercent,
        1 / daysToSettlement
    );

    return Math.pow(percentPerDay, 30) - 1;
};


const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

const ATTRACTIVE_PROFIT_CONFIG = {
    special: {
        default: strategy => (strategy.profitPercent > 1) || (strategy.profitPercentAtSettlement > 1),

        strategies: {
            BECS: null,
            BEPS: null,
            BUCS: null,
            BUPS: null
        }
    },

    freeRisk: {
        default: strategy => strategy.percentPerMonth > 0.06,

        strategies: {
            BOX: null,
            BOX_BUPS_BECS: null,
            BUCS_COLLAR: null,
            BEPS_COLLAR: null,
            BECS_COLLAR: null,
            BUPS_COLLAR: null,
            BUCS: strategy => strategy.percentPerMonth > 0.09,
            BUPS: strategy => strategy.percentPerMonth > 0.09,
            SHORT_STRANGLE:strategy => strategy.percentPerMonth > 0.20,
            SHORT_GUTS:strategy => strategy.percentPerMonth > 0.20,
            LongGUTS_STRANGLE: strategy => strategy.percentPerMonth > 0.07,
            CALL_BUTTERFLY: strategy => strategy.profitPercent > 0.1,
            PUT_BUTTERFLY: strategy => strategy.profitPercent > 0.1,
            CALL_BUTT_CONDOR: strategy => strategy.profitPercent > 0.05 && strategy.percentPerMonth > 0.10,
            PUT_BUTT_CONDOR: strategy => strategy.profitPercent > 0.05 && strategy.percentPerMonth > 0.10,
            IRON_BUTT_CONDOR_BUCS: strategy => strategy.profitPercent > 0.05 && strategy.percentPerMonth > 0.10,
            IRON_BUTT_CONDOR_BUPS: strategy => strategy.profitPercent > 0.05 && strategy.percentPerMonth > 0.10,
            ARBITRAGE_PUT: strategy => (strategy.settlementTimeDiff <= TWO_DAYS_MS && strategy.percentPerMonth > 0.05) || strategy.percentPerMonth > 0.07,
            CONVERSION: strategy => (strategy.settlementTimeDiff <= TWO_DAYS_MS && strategy.percentPerMonth > 0.05) || strategy.percentPerMonth > 0.07,
            COVERED: strategy => (strategy.settlementTimeDiff <= TWO_DAYS_MS && strategy.percentPerMonth > 0.05) || strategy.percentPerMonth > 0.085,
            COVERED_COLLAR: strategy =>{
                return  (strategy.settlementTimeDiff <= TWO_DAYS_MS && strategy.percentPerMonth > 0.05) || strategy.percentPerMonth > 0.085
            }
        }
    }
};


const enrichStrategiesWithProfitTypes = strategies => {
    return strategies.map(strategy => {
        const { strategyTypeTitle } = strategy;

        const enrichedStrategy = {
            ...strategy,
            percentPerMonth: calcPercentPerMoth(strategy)
        };

        const result = {
            ...enrichedStrategy,
            hasSpecialProfit: false,
            hasFreeRiskProfit: false
        };

        for (const [profitType, config] of Object.entries(ATTRACTIVE_PROFIT_CONFIG)) {
            // اگر استراتژی صراحتاً در این دسته تعریف نشده، رد شو
            if (!Object.hasOwn(config.strategies, strategyTypeTitle)) {
                continue;
            }


            const isAttractive = config.strategies[strategyTypeTitle]
                ? config.strategies[strategyTypeTitle](enrichedStrategy)
                : config.default(enrichedStrategy);

            if (isAttractive) {
                if (profitType === 'special') {
                    result.hasSpecialProfit = true;
                } else if (profitType === 'freeRisk') {
                    result.hasFreeRiskProfit = true;
                }
            }
        }

        return result;
    });
};


let syntheticMonitor;

const createListFilterContetnByList=(list)=>{


    // console.time('createListFilterContetnByList')




    const filteredList = [];
    const longTermFilteredList = [];

    for (let i = 0; i < list.length; i++) {
        const item = list[i];

        if (!item.isOption) continue;

        const settlementTimeDiff = item.settlementTimeDiff;

        const filteredItem = { ...item };

        if (settlementTimeDiff < generalConfig.max_time_to_settlement) {
            filteredList.push(filteredItem);
            
        }
        longTermFilteredList.push(filteredItem);
    }

    const optionsGroupedByStock = Object.groupBy(
        filteredList,
        ({ optionDetails }) => optionDetails.stockSymbol
    );

    const longTermOptionsGroupedByStock = Object.groupBy(
        longTermFilteredList,
        ({ optionDetails }) => optionDetails.stockSymbol
    );

    

    const CALL_BUTT_CONDORStrategies = calcCALL_BUTT_CONDORStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            BUCSSOptionListIgnorer: ({ option, minVol }) => {
                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض') )
                    return true

                return false
            }
            ,
            minProfitLossRatio: .95,
            isProfitEnoughFn({ minProfitPercent, profitLossRatio }) {
                return profitLossRatio >= .95
            },
            max_time_to_settlement : 40 * 24 * 3600000,
            expectedProfitNotif: true // minVol: 1000 * 1000 * 1000,
        })


        const PUT_BUTT_CONDORStrategies = calcPUT_BUTT_CONDORStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            BUCSSOptionListIgnorer: ({ option, minVol }) => {
                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ط'))
                    return true

                return false
            }
            ,
            minProfitLossRatio: .95,
            isProfitEnoughFn({ minProfitPercent, profitLossRatio }) {
                return profitLossRatio >= .95
            },
            max_time_to_settlement : 40 * 24 * 3600000,
            expectedProfitNotif: true // minVol: 1000 * 1000 * 1000,
        });




        const BUCSStrategies = calcBUCSStrategies(list, {
            filteredList,
            optionsGroupedByStock,
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            expectedProfitNotif: true
        });


        const BUPSStrategies = calcBUPSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true
        });

        const BEPSStrategies = calcBEPSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true
        });


        const BECSStrategies = calcBECSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true
        });


        const BES_With_BUCS_BEPSStrategies = calcBES_With_BUCS_BEPSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const BES_With_BUPS_BECSStrategies = calcBES_With_BUPS_BECSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const BUS_With_BUCS_BEPSStrategies = calcBUS_With_BUCS_BEPSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        

        
       

        const BUS_With_BUPS_BECSStrategies=  calcBUS_With_BUPS_BECSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const COVEREDStrategies = calcCOVEREDStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true
        });
        const COVERED_BUY_PUT_Strategies = calcCOVERED_BUY_PUT_Strategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            coveredStrategyList : COVEREDStrategies.allStrategies,
            optionsGroupedByStock,
            expectedProfitNotif: true
        });



        const SyntheticCoveredCallStrategies =  calcSyntheticCoveredCallStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true
        });


        const BECS_COLLAR_Strategies = calcBECS_COLLAR_Strategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList:longTermFilteredList,
            optionsGroupedByStock:longTermOptionsGroupedByStock,
            expectedProfitNotif: true 
        });
        
        



        // const BESRatio_BUCS_Strategies  = calcBESRatio_BY_BUS_BES_Strategies({
        //     priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
        //     strategyTypeTitle:"BESRatio_BUCS",
        //     filteredBesList: filterStrategiesByConfig({
        //         strategies: BES_With_BUCS_BEPSStrategies,
        //         minStockPriceToSarBeSar : 0.01
        //     }).allStrategies,
        //     expectedProfitNotif: true 
        // });


       
        // const BESRatio_BUPS_Strategies  = calcBESRatio_BY_BUS_BES_Strategies({
        //     priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
        //     strategyTypeTitle:"BESRatio_BUPS",
        //     filteredBesList: filterStrategiesByConfig({
        //         strategies: BES_With_BUPS_BECSStrategies,
        //         minStockPriceToSarBeSar : 0.01
        //     }).allStrategies,
        //     expectedProfitNotif: true 
        // });


        const BUCS_COLLAR_Strategies = calcBUCS_COLLAR_Strategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList:longTermFilteredList,
            optionsGroupedByStock:longTermOptionsGroupedByStock,
            expectedProfitNotif: true 
        });


        const  BUPS_COLLARStrategies = calcBUPS_COLLARStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList:longTermFilteredList,
            optionsGroupedByStock:longTermOptionsGroupedByStock,
            expectedProfitNotif: true 
        });



        const BEPS_COLLARStrategies = calcBEPS_COLLAR_Strategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList:longTermFilteredList,
            optionsGroupedByStock:longTermOptionsGroupedByStock,
            expectedProfitNotif: true 
        });


        const BUCS_Long_PutStrategies =  calcBUCS_Long_PutStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });

        const BUCS_Long_Put_BESStrategies =  calcBUCS_Long_Put_BESStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            BUCS_Long_PutStrategies:BUCS_Long_PutStrategies.allStrategies,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const BECS_Long_CallStrategies = calcBECS_Long_CallStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });

        const BEPS_Long_CallStrategies =  calcBEPS_Long_CallStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const BUPS_Long_PutStrategies = calcBUPS_Long_PutStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const BUPS_Long_Put_BESStrategies =  calcBUPS_Long_Put_BESStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            BUPS_Long_PutStrategies:BUPS_Long_PutStrategies.allStrategies,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });

        const LongGUTS_STRANGLEStrategies = calcLongGUTS_STRANGLEStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true
        });


        const BOXStrategies = calcBOXStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList:longTermFilteredList,
            optionsGroupedByStock:longTermOptionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const BOX_BUPS_BECSStrategies = calcBOX_BUPS_BECSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList:longTermFilteredList,
            optionsGroupedByStock:longTermOptionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const BUCSRatioStrategies = calcBUCSRatioStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            BUCSSOptionListIgnorer: ({ option, minVol }) => {
                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض') )
                    return true
                return false
            },
            expectedProfitNotif: true,
        });
        const BUPSRatioStrategies = calcBUPSRatioStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });

        const BECSRatioStrategies = calcBECSRatioStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });

        const BEPSRatioStrategies = calcBEPSRatioStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });





        const ARBITRAGE_PUTStrategies = calcARBITRAGE_PUTStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
            
        });


        const COVERED_CONVERSION_Strategies = calcCOVERED_CONVERSION_Strategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList:longTermFilteredList,
            optionsGroupedByStock:longTermOptionsGroupedByStock,
            expectedProfitNotif: true
        });

        



        const SellCallNokoolGainStrategies = calcSellCallNokoolGainStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true // minVol: 1000 * 1000 * 1000,
        });

         const BuyByCallNokoolGainStrategies = calcBuyByCallNokoolGainStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
            isProfitEnoughFn(){
                return true
            },
        });
        const BuyStockByPutStrategies = calcBuyStockByPutStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
            isProfitEnoughFn(){
                return true
            },
        });



        const SellCallStrategies = calcSellCallStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });
        const SellPutStrategies = calcSellPutStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const ShortGUTSStrategies = calcShortGUTSStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            callListIgnorer: ({ option, minVol }) => {
                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض')  || option.optionDetails?.strikePrice >= option.optionDetails.stockSymbolDetails.last)
                    return true
                return false
            },
            expectedProfitNotif: true
        });
        
        

        const ShortSTRANGLEStrategies = calcShortSTRANGLEStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            callListIgnorer: ({ option, minVol }) => {
                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض')  || option.optionDetails?.strikePrice <= option.optionDetails.stockSymbolDetails.last)
                    return true

                return false
            },
            expectedProfitNotif: true
        });

        const ShortStraddleStrategies = calcShortStraddleStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            expectedProfitNotif: true,
        });


        const SyntheticBuyStrategies = calcSyntheticBuyStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            isProfitEnoughFn(){
                return true
            },
            expectedProfitNotif: true,
        });
        const SyntheticSellStrategies = calcSyntheticSellStrategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            filteredList,
            optionsGroupedByStock,
            isProfitEnoughFn(){
                return true
            },
            expectedProfitNotif: true,
        });


        

    syntheticMonitor = syntheticMonitor || initSyntheticMarketMonitor({
        getPositions: () => [
            ...SyntheticBuyStrategies.allStrategies,
            ...SyntheticSellStrategies.allStrategies
        ],

        thresholdPercent: 5,
        maxAlternatives: 3,
        refreshInterval: 10000
    });




    const strategyMapList = [





        filterStrategiesByConfig({
            strategies: SyntheticBuyStrategies,
        }),
        filterStrategiesByConfig({
            strategies: SyntheticSellStrategies,
        }),


        

        filterStrategiesByConfig({
            strategies: SellCallNokoolGainStrategies,
            max_time_to_settlement: 1 * 3600000,
            minProfitToFilter: 0.005,
        }),
        

        isHourMinGreaterThan({houre:12,minutes:20}) && filterStrategiesByConfig({
            strategies: BuyByCallNokoolGainStrategies,
            max_time_to_settlement: 1 * 3600000,
            expectedProfitNotif: true,
            isProfitEnoughFn(){
                return true
            },
        }),


        ,
        isHourMinGreaterThan({houre:12,minutes:20}) && filterStrategiesByConfig({
            strategies: BuyStockByPutStrategies,
            max_time_to_settlement: 1 * 3600000,
            expectedProfitNotif: true,
            isProfitEnoughFn(){
                return true
            },
        }),



       







        
        filterStrategiesByConfig({
            strategies: SellCallStrategies,
            min_time_to_settlement : 6 * 24 * 3600000,
            max_time_to_settlement : 30 * 24 * 3600000,
             minProfitToFilter : 0.02
        }),
        filterStrategiesByConfig({
            strategies: SellCallStrategies,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement :  6 * 24 * 3600000,
            minProfitToFilter : 0.01
        }),
        filterStrategiesByConfig({
            strategies: SellCallStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.005,
        }),



        
       
        filterStrategiesByConfig({
            strategies: SellPutStrategies,
            min_time_to_settlement : 6 * 24 * 3600000,
            max_time_to_settlement : 30 * 24 * 3600000,
             minProfitToFilter : 0.02
        }),
        filterStrategiesByConfig({
            strategies: SellPutStrategies,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement :  6 * 24 * 3600000,
            minProfitToFilter : 0.01
        }),
        filterStrategiesByConfig({
            strategies: SellPutStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.005,
        }),


















        

        filterStrategiesByConfig({
            strategies: LongGUTS_STRANGLEStrategies,
            min_time_to_settlement: 2 * 24 * 3600000,
            minProfitToFilter : 0.03
        }),
        filterStrategiesByConfig({
            strategies: LongGUTS_STRANGLEStrategies,
            max_time_to_settlement: 2 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.2,
            minProfitPercentOfSettlement:-0.10
        }),



        filterStrategiesByConfig({
            strategies: ShortGUTSStrategies,
            max_time_to_settlement: 22 * 24 * 3600000,
            expectedProfitPerMonth: 0.07,
        }),


        filterStrategiesByConfig({
            strategies: ShortSTRANGLEStrategies,
            max_time_to_settlement: 22 * 24 * 3600000,
            expectedProfitPerMonth: 0.07,
        }),

        filterStrategiesByConfig({
            strategies: ShortStraddleStrategies,
            max_time_to_settlement: 22 * 24 * 3600000,
            expectedProfitPerMonth: 0.07,
        }),

        
        
       

        (()=>{
            const strategyName = "CALL_BUTTERFLY";

            return {
                ...CALL_BUTT_CONDORStrategies,
                strategyName,
                strategyDirection: STRATEGY_DIRECTION.RISK_FREE_NUT,
                htmlTitle: CALL_BUTT_CONDORStrategies.htmlTitle.replace("CALL_BUTT_CONDOR",strategyName),
                allStrategies: CALL_BUTT_CONDORStrategies.allStrategies.filter(st => st.isButterFly).map(strategy=>({...strategy,strategyTypeTitle:strategyName})),
            }
        })()
        , {
            ...CALL_BUTT_CONDORStrategies,
            allStrategies: CALL_BUTT_CONDORStrategies.allStrategies.filter(st => !st.isButterFly)
        },



        (()=>{
            const strategyName = "PUT_BUTTERFLY";

            return {
                ...PUT_BUTT_CONDORStrategies,
                strategyName,
                strategyDirection: STRATEGY_DIRECTION.RISK_FREE_NUT,
                htmlTitle: PUT_BUTT_CONDORStrategies.htmlTitle.replace("PUT_BUTT_CONDOR",strategyName),
                allStrategies: PUT_BUTT_CONDORStrategies.allStrategies.filter(st => st.isButterFly).map(strategy=>({...strategy,strategyTypeTitle:strategyName})),
            }
        })()



        , {
            ...PUT_BUTT_CONDORStrategies,
            allStrategies: PUT_BUTT_CONDORStrategies.allStrategies.filter(st => !st.isButterFly)
        } 

        

        , calcIRON_BUTT_CONDOR_BUCS_Strategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            
            // TODO: ignorer of option1
            BUCSSOptionListIgnorer: ({ option, minVol }) => {
                if (!option.optionDetails?.stockSymbolDetails || !option.symbol.startsWith('ض') )
                    return true

                const stockStrikeDistanceInPercent = (option.optionDetails.stockSymbolDetails.last / option.optionDetails?.strikePrice) - 1;
                // if (stockStrikeDistanceInPercent < -.06) return true
                // if (stockStrikeDistanceInPercent > .15) return true
                return false
            }
            ,
            minProfitLossRatio: .96,
            isProfitEnoughFn({ minProfitPercent, profitLossRatio }) {
                return profitLossRatio >= .96 && minProfitPercent>-0.01
            },
            expectedProfitNotif: true,
            BUCS_BEPS_COST_notProperRatio: 15,
            max_time_to_settlement: 40 * 24 * 3600000,
            // minVol: 1000 * 1000 * 1000,
            // minStockPriceDistanceFromHigherStrikeInPercent: .22,
        })

        
     
        , calcIRON_BUTT_CONDOR_BUPS_Strategies(list, {
            priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
            // MIN_BUCS_BECS_diffStrikesRatio:1,
            // MAX_BUCS_BECS_diffStrikesRatio:1,
            // maxStockStrike4DistanceInPercent:-0.05,
            // minStockMiddleDistanceInPercent:-0.06,
            // maxStockMiddleDistanceInPercent:0.06,
            minProfitLossRatio: .96,
            isProfitEnoughFn({ minProfitPercent, profitLossRatio }) {
                return profitLossRatio >= .96 && minProfitPercent>-0.01
            },
            max_time_to_settlement: 40 * 24 * 3600000,
            expectedProfitNotif: true // minVol: 1000 * 1000 * 1000,
        }),



        filterStrategiesByConfig({
            strategies: BUCSStrategies,
            min_time_to_settlement: 40 * 24 * 3600000,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.05
        }),

        filterStrategiesByConfig({
            strategies: BUCSStrategies,
            min_time_to_settlement: 15 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            minProfitToFilter : 0.03
        }),



        

        filterStrategiesByConfig({
            strategies: BUCSStrategies,
            min_time_to_settlement : 6 * 24 * 3600000,
            max_time_to_settlement : 15 * 24 * 3600000,
            minProfitToFilter : 0.02
        }),

        

        filterStrategiesByConfig({
            strategies: BUCSStrategies,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement :  6 * 24 * 3600000,
            minProfitToFilter : 0.01
        }),

     


        filterStrategiesByConfig({
            strategies: BUCSStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.005
        }),



        filterStrategiesByConfig({
            strategies: BUCSStrategies,
            minProfitLossRatio: 0.80,
            isProfitEnoughFn(strategy){
                return true
            },
            expectedProfitNotif:false,
            strategyTypeTitle:"BUCS_goodPL"
        }),
        filterStrategiesByConfig({
            strategies: BUCSStrategies,
            minProfitLossRatio: 0.80,
            isProfitEnoughFn(strategy){
                return strategy.profitPercent>0
            },
            expectedProfitNotif:true,
            strategyTypeTitle:"BUCS_goodPL"
        }),


        


        filterStrategiesByConfig({
            strategies: BUS_With_BUCS_BEPSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:false,
        }),


        


         filterStrategiesByConfig({
            strategies: BUS_With_BUCS_BEPSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:true,
        }),

        // calcBUCS_BEPS_LongPutStrategies({
        //     priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
        //     filteredBusList: filterStrategiesByConfig({
        //         strategies: BUS_With_BUCS_BEPSStrategies,
        //         maxStockPriceToSarBeSar : -0.01
        //     }).allStrategies,
        // }),



         
        


        // filterStrategiesByConfig({
        //     strategies: BESRatio_BUCS_Strategies,
        //     strategyTypeTitle:"BESRatio_BUCS",
        // }),

        // filterStrategiesByConfig({
        //     strategies: BESRatio_BUPS_Strategies,
        //     strategyTypeTitle:"BESRatio_BUPS",
        // }),

        


         filterStrategiesByConfig({
            strategies: BUS_With_BUPS_BECSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:false,
        }),


    

        filterStrategiesByConfig({
            strategies: BUS_With_BUPS_BECSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:true,
        }),


        


        filterStrategiesByConfig({
            strategies: BES_With_BUCS_BEPSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:false,
        }),

       


        filterStrategiesByConfig({
            strategies: BES_With_BUCS_BEPSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:true,
        }),





        filterStrategiesByConfig({
            strategies: BES_With_BUPS_BECSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:false,
        }),



        filterStrategiesByConfig({
            strategies: BES_With_BUPS_BECSStrategies,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.03,
            isWholeProfitable:true,
        }),























        filterStrategiesByConfig({
            strategies: BUPSStrategies,
            min_time_to_settlement: 40 * 24 * 3600000,
            max_time_to_settlement : 40 * 24 * 3600000,
            minProfitToFilter : 0.05
        }),
        filterStrategiesByConfig({
            strategies: BUPSStrategies,
            min_time_to_settlement: 15 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            minProfitToFilter : 0.03
        }),



        

        filterStrategiesByConfig({
            strategies: BUPSStrategies,
            min_time_to_settlement : 6 * 24 * 3600000,
            max_time_to_settlement : 15 * 24 * 3600000,
            minProfitToFilter : 0.02
        }),

        

        filterStrategiesByConfig({
            strategies: BUPSStrategies,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement :  6 * 24 * 3600000,
            minProfitToFilter : 0.01
        }),

     


        filterStrategiesByConfig({
            strategies: BUPSStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.01
        }),



        filterStrategiesByConfig({
            strategies: BUPSStrategies,
            minProfitLossRatio: 0.80,
            isProfitEnoughFn(strategy){
                return true
            },
            expectedProfitNotif:false,
            strategyTypeTitle:"BUPS_goodPL"
        }),





        filterStrategiesByConfig({
            strategies: BUPS_COLLARStrategies,
            min_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),


        filterStrategiesByConfig({
            strategies: BUPS_COLLARStrategies,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement : 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUPS_COLLARStrategies,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.05
        }),
        filterStrategiesByConfig({
            strategies: BUPS_COLLARStrategies,
            expectedProfitPerMonth: 0.07,
            min_time_to_settlement: 2 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
         filterStrategiesByConfig({
            strategies: BUPS_COLLARStrategies,
            expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 2 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),
        
       









       
        filterStrategiesByConfig({
            strategies: BUCS_COLLAR_Strategies,
            min_time_to_settlement: 40 * 24 * 3600000,
            expectedProfitPerMonth: 0.07,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.06,
                }
            ]
        }),

        filterStrategiesByConfig({
            strategies: BUCS_COLLAR_Strategies,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUCS_COLLAR_Strategies,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.04,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUCS_COLLAR_Strategies,
            expectedProfitPerMonth: 0.07,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.20,
            minProfitPercentOfSettlement:-0.10,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUCS_COLLAR_Strategies,
            expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.20,
            minProfitPercentOfSettlement:-0.05
        }),






        filterStrategiesByConfig({
            strategies: BEPS_COLLARStrategies,
            min_time_to_settlement: 20 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BEPS_COLLARStrategies,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.04,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BEPS_COLLARStrategies,
            expectedProfitPerMonth: 0.07,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
        filterStrategiesByConfig({
            strategies: BEPS_COLLARStrategies,
            expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),
        


        
        
       
        



        
        filterStrategiesByConfig({
            strategies: BECS_COLLAR_Strategies,
            min_time_to_settlement: 20 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BECS_COLLAR_Strategies,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.04,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BECS_COLLAR_Strategies,
            expectedProfitPerMonth: 0.07,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
         filterStrategiesByConfig({
            strategies: BECS_COLLAR_Strategies,
            expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),




        



// THISTHIS
        filterStrategiesByConfig({
            strategies: BUCS_Long_PutStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUCS_Long_PutStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.05,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUCS_Long_PutStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
        filterStrategiesByConfig({
            strategies: BUCS_Long_PutStrategies,
             expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),

        















        filterStrategiesByConfig({
            strategies: BUCS_Long_Put_BESStrategies,
            expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUCS_Long_Put_BESStrategies,
            expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.05,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUCS_Long_Put_BESStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
        filterStrategiesByConfig({
            strategies: BUCS_Long_Put_BESStrategies,
             expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),
        




        


        



        filterStrategiesByConfig({
            strategies: BECS_Long_CallStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BECS_Long_CallStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.05,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BECS_Long_CallStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
        filterStrategiesByConfig({
            strategies: BECS_Long_CallStrategies,
            expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),




       



        



        filterStrategiesByConfig({
            strategies: BEPS_Long_CallStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BEPS_Long_CallStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.05,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BEPS_Long_CallStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
        filterStrategiesByConfig({
            strategies: BEPS_Long_CallStrategies,
            expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),






        filterStrategiesByConfig({
            strategies: BUPS_Long_PutStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUPS_Long_PutStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.05,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUPS_Long_PutStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 1 * 24 * 3600000,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
        filterStrategiesByConfig({
            strategies: BUPS_Long_PutStrategies,
             expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),





















        filterStrategiesByConfig({
            strategies: BUPS_Long_Put_BESStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 20 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUPS_Long_Put_BESStrategies,
             expectedProfitPerMonth: 0.035,
            min_time_to_settlement: 10 * 24 * 3600000,
            max_time_to_settlement: 20 * 24 * 3600000,
            minProfitToFilter : 0.05,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                     expectedProfitPerMonth: 0.03,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BUPS_Long_Put_BESStrategies,
             expectedProfitPerMonth: 0.035,
            max_time_to_settlement: 10 * 24 * 3600000,
            minProfitToFilter : 0.04,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.10
        }),
        filterStrategiesByConfig({
            strategies: BUPS_Long_Put_BESStrategies,
           expectedProfitPerMonth: 0.08,
            max_time_to_settlement: 1 * 24 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:0.001
        }),


       








        
       

        filterStrategiesByConfig({
            strategies: BUCSRatioStrategies,
            expectedProfitPerMonth: 0.03,
            minProfitToFilter : 0.01,
            max_time_to_settlement: 30 * 24 * 3600000,
        }),

        filterStrategiesByConfig({
            strategies: BUPSRatioStrategies,
            expectedProfitPerMonth: 0.03,
            minProfitToFilter : 0.01,
            max_time_to_settlement: 30 * 24 * 3600000,
        }),

        filterStrategiesByConfig({
            strategies: BECSRatioStrategies,
            expectedProfitPerMonth: 0.03,
            minProfitToFilter : 0.01,
           max_time_to_settlement: 30 * 24 * 3600000,
        }),


        filterStrategiesByConfig({
            strategies: BEPSRatioStrategies,
            expectedProfitPerMonth: 0.03,
            minProfitToFilter : 0.01,
           max_time_to_settlement: 30 * 24 * 3600000,
        }),
        



        filterStrategiesByConfig({
            strategies: BOXStrategies,
            expectedProfitPerMonth: 0.07,
            min_time_to_settlement : 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.06,
                }
            ]
            
        }),
        filterStrategiesByConfig({
            strategies: BOXStrategies,
            minProfitToFilter: 0.02,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),

        filterStrategiesByConfig({
            strategies: BOXStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),



        filterStrategiesByConfig({
            strategies: BOX_BUPS_BECSStrategies,
            expectedProfitPerMonth: 0.07,
            min_time_to_settlement : 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.06,
                }
            ]
        }),

        filterStrategiesByConfig({
            strategies: BOX_BUPS_BECSStrategies,
            minProfitToFilter: 0.03,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            strategyRules: [
                {
                    when: strategy => strategy?.option?.symbol?.includes('هرم'),
                    expectedProfitPerMonth: 0.045,
                }
            ]
        }),
        filterStrategiesByConfig({
            strategies: BOX_BUPS_BECSStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.01,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),

        
        





        filterStrategiesByConfig({
            strategies: BECSStrategies,
            min_time_to_settlement: 15 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            minProfitToFilter : 0.03
        }),

        filterStrategiesByConfig({
            strategies: BECSStrategies,
            min_time_to_settlement : 6 * 24 * 3600000,
            max_time_to_settlement : 15 * 24 * 3600000,
            minProfitToFilter : 0.02
        }),

        

        filterStrategiesByConfig({
            strategies: BECSStrategies,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement :  6 * 24 * 3600000,
            minProfitToFilter : 0.01
        }),

     


        filterStrategiesByConfig({
            strategies: BECSStrategies,
            max_time_to_settlement: 1 * 27 * 3600000,
            minProfitToFilter: 0.005,
            // nokoolOrNoRequestFactor: 0.30,
            // minProfitPercentOfSettlement:0,
            isProfitEnoughFn: (strategy) => {
                const { totalCost, profitPercent, strategyPositions, currentStockPrice } = strategy;

                return (
                    isProfitEnough({ strategy, profitPercent }) ||
                    settlementGainCalculator({
                        strategyPositions,
                        stockPrice: currentStockPrice
                    }) + totalCost > 0
                );
            }

        }),



        filterStrategiesByConfig({
             strategies: BECSStrategies,
            minProfitLossRatio: 0.80,
            isProfitEnoughFn(strategy){
                return true
            },
            expectedProfitNotif:false,
            strategyTypeTitle:"BECS_goodPL"
        }),

        filterStrategiesByConfig({
            strategies: BECSStrategies,
            minProfitLossRatio: 0.80,
            isProfitEnoughFn(strategy){
                return strategy.profitPercent>0
            },
            expectedProfitNotif:true,
            strategyTypeTitle:"BECS_goodPL"
        }),






        

       

       






        






        filterStrategiesByConfig({
            strategies: SyntheticCoveredCallStrategies,
            min_time_to_settlement: 15 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            minProfitToFilter : 0.03
        }),



        

        filterStrategiesByConfig({
            strategies: SyntheticCoveredCallStrategies,
            min_time_to_settlement : 6 * 24 * 3600000,
            max_time_to_settlement : 15 * 24 * 3600000,
             minProfitToFilter : 0.02
        }),

        

        filterStrategiesByConfig({
            strategies: SyntheticCoveredCallStrategies,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement :  6 * 24 * 3600000,
             minProfitToFilter : 0.01
        }),

     


        filterStrategiesByConfig({
            strategies: SyntheticCoveredCallStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.005,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),
















        

        filterStrategiesByConfig({
            strategies: COVEREDStrategies,
            min_time_to_settlement: 15 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),

        filterStrategiesByConfig({
            strategies: COVEREDStrategies,
            min_time_to_settlement: 6 * 24 * 3600000,
            max_time_to_settlement: 15 * 24 * 3600000,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),
       
        filterStrategiesByConfig({
            strategies: COVEREDStrategies,
            min_time_to_settlement: 1 * 3 * 3600000,
            max_time_to_settlement: 6 * 24 * 3600000,
            minProfitToFilter: 0.01,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),

        // TODO: settlementGainChoosePriceType: "MIN",
        filterStrategiesByConfig({
            strategies: COVEREDStrategies,
            max_time_to_settlement: 1 * 3 * 3600000,
            minProfitToFilter: 0.003,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),





        filterStrategiesByConfig({
            strategies: COVERED_BUY_PUT_Strategies,
            min_time_to_settlement: 15 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
            expectedProfitPerMonth: 0.035,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),

        filterStrategiesByConfig({
            strategies: COVERED_BUY_PUT_Strategies,
            min_time_to_settlement: 6 * 24 * 3600000,
            max_time_to_settlement: 15 * 24 * 3600000,
            expectedProfitPerMonth: 0.035,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),
       
        filterStrategiesByConfig({
            strategies: COVERED_BUY_PUT_Strategies,
            min_time_to_settlement: 1 * 3 * 3600000,
            max_time_to_settlement: 6 * 24 * 3600000,
            expectedProfitPerMonth: 0.035,
            minProfitToFilter: 0.01,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),

        // TODO: settlementGainChoosePriceType: "MIN",
        filterStrategiesByConfig({
            strategies: COVERED_BUY_PUT_Strategies,
            max_time_to_settlement: 1 * 3 * 3600000,
            expectedProfitPerMonth: 0.035,
            minProfitToFilter: 0.003,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),







        filterStrategiesByConfig({
            strategies: calcCOVERED_COLLAR_Strategies(list, {
                priceType: CONSTS.PRICE_TYPE.BEST_PRICE,
                minProfitToFilter: 0.005,
                max_time_to_settlement: 40 * 24 * 3600000,
                expectedProfitNotif: true
            }),
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),












        filterStrategiesByConfig({
            strategies: COVERED_CONVERSION_Strategies,
            expectedProfitPerMonth: 0.07,
            min_time_to_settlement : 40 * 27 * 3600000,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),


        filterStrategiesByConfig({
            strategies: COVERED_CONVERSION_Strategies,
            minProfitToFilter: 0.004,
            min_time_to_settlement : 2 * 27 * 3600000,
            max_time_to_settlement : 40 * 27 * 3600000,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),
        filterStrategiesByConfig({
            strategies: COVERED_CONVERSION_Strategies,
            minProfitToFilter: 0.002,
            max_time_to_settlement : 2 * 27 * 3600000,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),






        filterStrategiesByConfig({
            strategies: ARBITRAGE_PUTStrategies,
            minProfitToFilter: 0.004,
            min_time_to_settlement: 2 * 27 * 3600000,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails)
        }),
        filterStrategiesByConfig({
            strategies: ARBITRAGE_PUTStrategies,
            minProfitToFilter: 0.002,
            max_time_to_settlement : 2 * 27 * 3600000,
            customFilterFn: strategy => !isBuyQueue(strategy.option.optionDetails?.stockSymbolDetails),
        }),

























        filterStrategiesByConfig({
            strategies: BEPSStrategies,
            min_time_to_settlement: 15 * 24 * 3600000,
            max_time_to_settlement: 40 * 24 * 3600000,
             minProfitToFilter : 0.03
        }),



        

        filterStrategiesByConfig({
            strategies: BEPSStrategies,
            min_time_to_settlement : 6 * 24 * 3600000,
            max_time_to_settlement : 15 * 24 * 3600000,
             minProfitToFilter : 0.02
        }),

        

        filterStrategiesByConfig({
            strategies: BEPSStrategies,
            min_time_to_settlement : 1 * 24 * 3600000,
            max_time_to_settlement :  6 * 24 * 3600000,
             minProfitToFilter : 0.01
        }),

     


        filterStrategiesByConfig({
            strategies: BEPSStrategies,
            max_time_to_settlement : 1 * 27 * 3600000,
            minProfitToFilter : 0.005,
            nokoolOrNoRequestFactor:0.30,
            minProfitPercentOfSettlement:-0.05
        }),



        filterStrategiesByConfig({
            strategies: BEPSStrategies,
            minProfitLossRatio: 0.80,
            isProfitEnoughFn(strategy){
                return true
            },
            expectedProfitNotif:false,
            strategyTypeTitle:"BEPS_goodPL"
        }),











        
        
    ].filter(Boolean);
    
    const filterSymbolList = getFilterSymbols();
    const ignoreStrategyList = getIgnoreStrategyNames();

    let allStrategyListObject = strategyMapList.map(({ strategyName,strategyDirection,allStrategies, htmlTitle, expectedProfitNotif }) => {
       
        let filteredStrategies = allStrategies.filter(strategy => {
            return isProfitEnough({ strategy, profitPercent: strategy.profitPercent , profitPercentAtSettlement:strategy.profitPercentAtSettlement });
        });
        

        filteredStrategies = filteredStrategies.filter(strategy => {
            if (filterSymbolList.length && !filterSymbolList.find(filteredSymbol => strategy.name.includes(filteredSymbol)))
                return false

            if (isStrategyIgnored(strategy, ignoreStrategyList))
                return false
            return true
        }
        );

        filteredStrategies = filteredStrategies.sort((strategyObjA, strategyObjB) => {
            if (strategyObjA.profitPercent < strategyObjB.profitPercent) {
                return 1;
            } else if (strategyObjA.profitPercent > strategyObjB.profitPercent) {
                return -1;
            }
            // a must be equal to b
            return 0;
        }
        );

        filteredStrategies = enrichStrategiesWithProfitTypes(filteredStrategies);

        const hasSpecialProfit = filteredStrategies.some(strategy => strategy.hasSpecialProfit);
        const hasFreeRiskProfit = filteredStrategies.some(strategy => strategy.hasFreeRiskProfit);


        return {
            strategyName,
            strategyDirection,
            htmlContent: htmlStrategyListCreator({
                strategyList: filteredStrategies,
                title: htmlTitle,
                expectedProfitNotif
            }),
            filteredStrategies,
            hasSpecialProfit,
            hasFreeRiskProfit,
            expectedProfitNotif,
            htmlTitle
        }


    }
    );
    checkProfitsAnNotif({
        sortedStrategies: allStrategyListObject.flatMap(strategyObj => strategyObj.filteredStrategies)
    });


    const htmlContent = createGroupedStrategiesHtml(allStrategyListObject)

    setFiltersContent(htmlContent);


    // htmlContent += allStrategyListObject.map(strategyObj => strategyObj.htmlContent).join('');

    // console.time('setFiltersContent')
    // setFiltersContent(htmlContent);
    // console.timeEnd('setFiltersContent')
    // console.timeEnd('createListFilterContetnByList')

}


function getAssetsFromHTML() {
    const rows = Array.from(
        document.querySelectorAll('#main [class="{c}"]')
    );

    return rows.map(row => {
        const symbolID = row.getAttribute('id');
        const cells = document.querySelectorAll(
            `[id='${symbolID}'] >div`
        );

        return {
            symbol: cells[0].querySelector('a').innerHTML.trim(),
            name: cells[1].querySelector('a').innerHTML,
            quantityOfTrades: convertStringToInt(cells[2].innerHTML),

            vol: parseStringToNumber(
                cells[4].querySelector('div').innerHTML
            ),
            beforeTodayPrice: convertStringToInt(cells[5].innerHTML),
            last: convertStringToInt(cells[7].innerHTML),
            close: convertStringToInt(cells[10].innerHTML),
            bestBuyQ: parseStringToNumber(
                cells[18].querySelector('div').innerHTML
            ),
            bestBuy: convertStringToInt(cells[19].innerHTML),
            bestSell: convertStringToInt(cells[20].innerHTML),
            bestSellQ: parseStringToNumber(
                cells[21].querySelector('div').innerHTML
            )
        };
    });
}


function normalizeAssets(rawAssets) {
    if (!rawAssets?.length) return [];


     let allStockSymbolDetailsMap = {};
    const now = Date.now();

    let list = rawAssets.map(asset => {


        const isOption = /اختیار[خف]|اختيار[خف]/.test(asset.name);


        const prevRecordObj = prevListSymbolMap[asset.symbol];


        const lastTradedTime = ( () => {
            if (!prevRecordObj || !prevRecordObj.quantityOfTrades || (asset.quantityOfTrades > prevRecordObj.quantityOfTrades)) {
                return now;
            }
            return prevRecordObj.lastTradedTime

        }
        )();
        const isCall = isOption && asset.symbol.startsWith('ض');
        const isPut = isOption && asset.symbol.startsWith('ط');
        let optionDetails,strikePrice,settlementTimeDiff;
        if (isOption) {
            let date = asset.name.split('-').pop();
            let dateArray = date.split('/');
            if(dateArray[0].length===2){
                dateArray[0] = '14' + dateArray[0];
                date = dateArray.join('/')
            }

            strikePrice = convertStringToInt(asset.name.split('-')[1]);
            const stockSymbol = asset.name
                .split('-')[0]
                .replace(/اختیار[خف]|اختيار[خف]/g, '')
                .trim();

            optionDetails = {
                date,
                stockSymbol,
                strikePrice
            }
            settlementTimeDiff = moment(
                optionDetails.date,
                'jYYYY/jMM/jDD'
            ).diff(now) ;
            if (settlementTimeDiff <= 0) {
                settlementTimeDiff = 1;
            }
        }


        prevListSymbolMap[asset.symbol] = {
            quantityOfTrades: asset.quantityOfTrades,
            lastTradedTime
        }




        const assetInfo ={
            ...asset,
            instrumentName:asset.symbol,
            isOption,
            isCall,
            lastTradedTime,
            isPut,
            isETF: isETF(asset.symbol),
            strikePrice,
            optionDetails,
            settlementTimeDiff,
        }
        return assetInfo
    }
    );

    list = list.map(listItem => {

        if (!listItem.isOption)
            return listItem
        allStockSymbolDetailsMap[listItem.optionDetails.stockSymbol] = allStockSymbolDetailsMap[listItem.optionDetails.stockSymbol] || list.find(_item => _item.symbol === listItem.optionDetails.stockSymbol);
        const stockSymbolDetails = allStockSymbolDetailsMap[listItem.optionDetails.stockSymbol]
        listItem.optionDetails.stockSymbolDetails = stockSymbolDetails


        if(listItem.optionDetails.stockSymbolDetails){

            const calculatedRequiredMargin = calculateOptionMargin({
                priceSpot: listItem.optionDetails.stockSymbolDetails.last,
                strikePrice: listItem.optionDetails.strikePrice,
                contractSize: 1000,
                optionPremium: listItem.last,
                optionType: listItem.isCall ? "call" : "put"
            })?.required || 0;
    
            listItem.calculatedRequiredMargin = calculatedRequiredMargin
        }


        return listItem
    }
    );

    return list

    
}

const createList = ()=>{

    return normalizeAssets(getAssetsFromHTML());

}

const createList2 = async ()=>{
    return normalizeAssets(await getAssetsFromTSETMCService());
}
const createList3 = async ()=>{
    return normalizeAssets(await getAssetsFromOLD_TSETMCService());
}
const createBourseKalaList = async ()=>{
    // return normalizeAssets(await getAssetsFromTadbirService());
    return normalizeAssets(await getKalaAssetsFromOmexService());
}

async function getKalaAssetsFromOmexService() {
    const assets = await getListOfTradedKalaAssetsFromOmex();

    return (assets || []).map(asset => {

        return {
            symbol: asset.contractSymbol,
            name: asset.description,
            quantityOfTrades: asset.tradesVolume,
            vol: asset.tradesValue,
            beforeTodayPrice: 0,
            last: asset.lastTradedPrice,
            close: asset.lastTradedPrice,
            bestBuyQ: asset.askVolume3,
            bestBuy: asset.askPrice3,
            bestSell: asset.bidPrice3,
            bestSellQ: asset.bidVolume3,
            isOption:asset.market==="Option",
            isCall:asset.optionType==="Call",
            isPut:asset.optionType==="Put",
        };
    });
}


async function getAssetsFromTadbirService() {
    const assets = await getListOfTradedAssetsFromTadbir();

    return (assets || []).map(asset => ({
        symbol: asset.sf,
        name: asset.cn,
        quantityOfTrades: asset.nt,
        vol: asset.tv,
        beforeTodayPrice: asset.rp,
        last: asset.ltp,
        close: asset.cp,
        bestBuyQ: asset.bbq,
        bestBuy: asset.bbp,
        bestSell: asset.bsp,
        bestSellQ: asset.bsq
    }));
}

async function getAssetsFromTSETMCService() {
    const assets = await getListOfTradedAssetsFromTSETMC();

    return (assets || []).map(asset => {
        const bestLimit = asset.blDs?.[0] || {};

        return {
            symbol: asset.lva,
            name: asset.lvc,
            quantityOfTrades: asset.ztt,
            vol: asset.qtc,
            beforeTodayPrice: asset.py,
            last: asset.pdv,
            close: asset.pcl,
            bestBuyQ: bestLimit.qmd,
            bestBuy: bestLimit.pmd,
            bestSell: bestLimit.pmo,
            bestSellQ: bestLimit.qmo,
        };
    });
}

async function getAssetsFromOLD_TSETMCService() {
    const assets = await getListOfTradedAssetsFromOLD_TSETMC();

    return (assets || []).map(asset => {
        const bestLimit = asset.blDs?.[0] || {};

        return {
            symbol: asset.lva,
            name: asset.lvc,
            quantityOfTrades: asset.ztt,
            vol: asset.qtc,
            beforeTodayPrice: asset.py,
            last: asset.pdv,
            close: asset.pcl,
            bestBuyQ: bestLimit.qmd,
            bestBuy: bestLimit.pmd,
            bestSell: bestLimit.pmo,
            bestSellQ: bestLimit.qmo
        };
    });
}





const getListOfTradedAssetsFromTadbir = async () => {
    const list = await fetch('https://core.tadbirrlc.com//StocksHandler?%7B%22Type%22:%22ALL21%22,%22la%22:%22Fa%22%7D&jsoncallback=').then(response => {
        if (!response.ok) {
            throw new Error('خطا در دریافت اطلاعات');
            alert('خطا در دریافت اطلاعات')
        }
        return response.json(); 
    });

    return list

}








const ignoreStrategyTemporary = (strategyName)=>{

    tempIgnoredNotifList.push(strategyName);


    setTimeout( () => {
        tempIgnoredNotifList = tempIgnoredNotifList.filter(_strategyName => strategyName !== _strategyName)
    }
    , 160000);

}



const getMainContainer = () => {

    const createCnt = () => {

        let mainContainer = document.createElement('div');

        mainContainer.classList.add('amin-main-cnt');

        mainContainer.style.cssText += `
            background: rgb(255, 255, 255);
            position: absolute;
            height: 100vh;
            top: 0px;
            z-index: 50000;
            overflow: auto;
            direction: rtl;
            left: 0px;
            right: 0px;
            display: flex;
            font-size: 20px;
        `;

        let contentPanel = document.createElement('div');
        let filtersCnt = document.createElement('div');

        contentPanel.classList.add('amin-status-cnt');

        contentPanel.style.cssText += `
         background: rgb(255, 255, 255);
        height: 100vh;
        width:100%;
        top: 0px;
        z-index: 50000;
        overflow: auto;
        direction: rtl;
        left: 0px;
        right: 0px;
        padding-right: 0px;
        padding-left: 0px;
        display: flex;
        font-size: 20px;
        flex-wrap: wrap;
        align-content: flex-start;
    `;

        filtersCnt.classList.add('amin-status-cnt__filters-cnt');

        filtersCnt.style.cssText += `
        display: flex;
        flex-wrap: wrap;
        align-content: flex-start;
        width:100%;
        min-height: 500vh;
    `;

        filtersCnt.addEventListener('click', (event) => {

            if (event.target.classList.contains('strategy-name')) {

                const strategyName = event.target.innerHTML;
                const strategyType = event.target.getAttribute("data-base-strategy-type");
                const strategyFullSymbolNames = event.target.getAttribute("data-base-strategy-full-symbol-names");

                navigator?.clipboard?.writeText(`${strategyType}@${strategyFullSymbolNames}`)

                ignoreStrategyTemporary(strategyName);
                
            }
        }
        )

        contentPanel.appendChild(filtersCnt);

        mainContainer.append(contentPanel);

        let silentButton = document.createElement('button');


        silentButton.style.cssText += `
                position: absolute;
                left: 7px;
                width: auto;
                cursor: pointer;
                z-index: 500000;
                height: auto;
                padding: 7px;
                font-size: large;
                font-weight: bold;
        `;

        silentButton.appendChild(document.createTextNode("سکوت موقت"))

 
        let silentButtonTimeoutID;
        silentButton.addEventListener('click', (event) => {
            clearTimeout(silentButtonTimeoutID);

            isSilentModeActive = true;

            silentButtonTimeoutID = setTimeout( () => {
                isSilentModeActive = false;
            }
            , 160000);

           
        });


        mainContainer.append(silentButton);

        return mainContainer

    }

    const mainCnt = document.querySelector('.amin-main-cnt') || createCnt();
    if (!document.querySelector('.amin-main-cnt')) {
        document.body.append(mainCnt);
    }

    return mainCnt

}

const setFiltersContent = (htmlContent) => {

    const mainContent = getMainContainer();

    const filtersCnt = mainContent.querySelector('.amin-status-cnt__filters-cnt');
    filtersCnt.innerHTML = htmlContent;
}

const getGeneralIgnoreText = ()=> document.querySelector('.amin-filter-cnt textarea.amin-ignoreList.amin-ignoreList--general').value
const setGeneralIgnoreText = (value)=> document.querySelector('.amin-filter-cnt textarea.amin-ignoreList.amin-ignoreList--general').value = value;


const handleMultipleIgnoreRuleConfig = ({ rulConfigs }) => {

    return  rulConfigs.reduce((ruleConfigObj, rulConfig) => {
        if (rulConfig?.includes('=')) {
            const [configName, configValue] = rulConfig.split('=');
            ruleConfigObj[configName] = configValue != null ? parseFloat(configValue) : null;
        }else {
            ruleConfigObj.val = rulConfig != null ? parseFloat(rulConfig) : null;
        }
        return ruleConfigObj
    }, {});

}







const getFilterSymbols = () => {
    const ignoreListText = document.querySelector('.amin-filter-cnt textarea.amin-filterList').value;
    const ignoreListTextWithoutSpaces = ignoreListText.replace(/\s+/g, '*');
    let ignoreStrategyNames = ignoreListTextWithoutSpaces.split('*');
    return ignoreStrategyNames.filter(Boolean);

}

const createFilterPanel = () => {

    let mainCnt = getMainContainer();

    let cnt = document.createElement('div');

    cnt.classList.add('amin-filter-cnt');

    cnt.style.cssText += `
        width: 260px;
        height: 100vh;
        display: flex;
        flex-direction: column;
    `;

    cnt.innerHTML = `
        <textarea class="amin-ignoreList amin-ignoreList--private"  style="width: 95%; min-width: 122px; height: 299px; font-size: 12px;direction:ltr;"></textarea>
        <textarea class="amin-ignoreList amin-ignoreList--general"  style="width: 95%; min-width: 122px; height: 299px; font-size: 12px;direction:ltr;"></textarea>
        <textarea class="amin-filterList"  style="width: 170px; min-width: 122px; height: 53px; font-size: 12px;"></textarea>`;

        
    mainCnt.prepend(cnt);

}



let senderToBackgroundPort;
function connectToBackground() {
    try {
        senderToBackgroundPort = chrome.runtime.connect({
            name: "sender"
        });

        senderToBackgroundPort.onDisconnect.addListener(() => {
            console.warn("Sender port disconnected");

            senderToBackgroundPort = null;
        });

    } catch (err) {
        console.error("Cannot connect to background:", err);

        senderToBackgroundPort = null;

        showNotification({
            title: 'Cannot connect to background',
            body: 'Cannot connect to background',
            tag: 'cannotConnectToBackground'
        });
    }
}

const sendToBackGround = (list)=>{

    try {

        if (!senderToBackgroundPort) {
            connectToBackground();
        }

        if (!senderToBackgroundPort) {
            return;
        }

        senderToBackgroundPort.postMessage({ list });

    } catch (err) {

        console.error("Error sending list to background:", err);

    }

}


const interval = async () => {


    try {

        // const list = createList();
        const list = await createList2();
        // const list = await createList3();
        // const list = await createBourseKalaList();

         
        sendToBackGround(list);

        if (list?.length > 0) {
            createListFilterContetnByList(list);

            const generalIgnoreText = getGeneralIgnoreText();
            newTabList.forEach(childWindowTab => {
                if (childWindowTab.document.readyState === "complete") {
                    //notifiedStrategyList=[]
                    childWindowTab.postMessage({
                        list,
                        generalIgnoreText,
                        $tempIgnoredNotifList: tempIgnoredNotifList,
                        $notifiedStrategyList: notifiedStrategyList
                    }, "*");

                    
                }
            });


            // chrome?.runtime?.sendMessage && chrome.runtime.sendMessage({
            //     type: "FROM_FILTER_TAB",
            //     payload: {
            //         list,
            //         generalIgnoreText,
            //         $tempIgnoredNotifList: tempIgnoredNotifList,
            //         $notifiedStrategyList: notifiedStrategyList
            //     }
            // });
        }
        
    } catch (error) {
        console.error(error)

        showNotification({
            title: 'خطا در interval',
            body: 'interval error',
            tag: `interval_issue`
        });
        
    } finally {
        setTimeout(interval, 2000)
    }
    

    
}

let newTabList =[];

export const openNewTab = ()=>{

    const newWin = window.open("option-filter-child.html", "_blank");

    newTabList.push(newWin);

}


export const openPortfolioWatcher = ()=>{

    const portfolioWatcherWin = window.open("portfolio-watcher.html", "_blank");
}

const injectStyles = ()=>{

    const css = `
    
        body {
            font-family: Tahoma;
        }

        @supports not selector(::-webkit-scrollbar) {
            *{
                scrollbar-width: thin;
                scrollbar-color: #939191;

            }
        }
        @supports selector(::-webkit-scrollbar) {

            ::-webkit-scrollbar-thumb {
                background-color:#939191
            }
            
            ::-webkit-scrollbar {
                width: 0.25rem;
                height: 0.25rem;
            }

            .kateb-scroll-gray::-webkit-scrollbar-thumb{
                background-color:#939191
            }
        }

        .strategy-filter-list-cnt{
            height: 38vh;
            min-width: 200px;
            display: flex;
            flex-direction: column;
        }




        .strategy-direction-group {
            display: flex;
            flex-direction: column;
            gap: 10px;
            margin-bottom: 20px;
        }

        .strategy-direction-title {
            margin: 0;
            padding: 8px 12px;
            border-bottom: 2px solid #999;
        }

        .strategy-direction-items {
            display: flex;
            flex-wrap: wrap;
            align-items: stretch;
            gap: 10px;
        }


        .strategy-filter-list-title {
            padding: 5px 10px;
            height: 50px;
            flex-shrink: 0;
        }

        .strategy-filter-list-title.expected-profit-title {
            color: green;
        }

        .strategy-filter-list-content {
            display: flex;
            flex-direction: column;
            row-gap: 10px;
            overflow: auto;
            padding: 5px;
            border: 1px solid;
            flex-grow: 1;
        }

        .strategy-filter-list-content.expected-profit-content {
            background: #f4fdf4;
        }

        .strategy-filter-list-content.has-expected-profit-border {
            border: 7px solid #00d820;
        }

        .strategy-item {
            display: flex;
            column-gap: 5px;
            font-size: 16px;
        }

        .strategy-profit {
            margin-right: auto;
        }

        .strategy-profit.profit-positive {
            color: #005d00;
        }

        .strategy-profit.profit-negative {
            color: red;
        }


        .strategy-filter-list-content.has-special-profit,
        .strategy-filter-list-content.has-free-risk-profit {
            border: 7px solid #5a43fe;
        }
    `;

    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
}



const listenToBackgroundMessages = () => {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        try {

            if (message.type === "portfolioList") {
                console.log(message.payload);
                const {portfolioList} = message.payload;
                setPrivateIgnoreListText(portfolioList.map(instrumentInfo=>`ALL@${instrumentInfo.instrumentName}`).join(' '));

            }


        } catch (error) {
            console.error(`[tse ERROR]`, error);

            const message =
                error instanceof Error
                    ? `${error.message}\n${error.stack || ''}`
                    : String(error);

            showNotification({
                title: '❌ خطا در Watcher',
                body: `${message}`.slice(0, 500),
                tag: `tse-error`
            });

        }
    });
}




export const RUN = () => {

    document.title = 'کاوشگر استراتژی'

    
    // var momentJalaliScriptTag = document.createElement('script');
    // momentJalaliScriptTag.src = "https://cdn.jsdelivr.net/npm/jalali-moment@3.2.3/dist/jalali-moment.browser.js";
    // document.head.appendChild(momentJalaliScriptTag);

    // momentJalaliScriptTag.onload = function () {

    // console.log(moment('1403/11/3', 'jYYYY/jM/jD HH:mm').format('YYYY-M-D HH:mm:ss'))
    createFilterPanel();

    // alert('حجم')
    interval()
    // } ;

    if (!moment) alert('moment  error');


    injectStyles();

    window.addEventListener("message", (event) => {
        const { list ,generalIgnoreText='' ,$tempIgnoredNotifList=[],$notifiedStrategyList=[] } = event.data;
        if(!list?.length) return 


        const notifiedStrategyNameList = $notifiedStrategyList.map(s=>s.name);
        

        $tempIgnoredNotifList.concat(notifiedStrategyNameList).forEach(_strategyName=> !tempIgnoredNotifList.includes(_strategyName) &&  ignoreStrategyTemporary(_strategyName))


        setGeneralIgnoreText(generalIgnoreText)



        createListFilterContetnByList(list);
    });


    window.addEventListener('beforeunload', function (e) {
        e.preventDefault();
        e.returnValue = '';
        return 'آیا مطمئن هستید که می‌خواهید صفحه را ترک کنید؟';
    });


    listenToBackgroundMessages();


    // chrome.runtime.sendMessage({ type: "FROM_FILTER_TAB", payload: {a:"23"} });

}

// RUN();






