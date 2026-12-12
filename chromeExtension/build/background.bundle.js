/******/ var __webpack_modules__ = ({

/***/ 1:
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   getOmexTab: () => (/* binding */ getOmexTab),
/* harmony export */   getPortfolioOptionList: () => (/* binding */ getPortfolioOptionList),
/* harmony export */   getPortfolioStockList: () => (/* binding */ getPortfolioStockList),
/* harmony export */   requestScreenshot: () => (/* binding */ requestScreenshot),
/* harmony export */   sendMessageToFilter: () => (/* binding */ sendMessageToFilter),
/* harmony export */   simpleNotifyError: () => (/* binding */ simpleNotifyError),
/* harmony export */   takeScreenshot: () => (/* binding */ takeScreenshot),
/* harmony export */   tellPortfolioOptionsToFilter: () => (/* binding */ tellPortfolioOptionsToFilter)
/* harmony export */ });
const getPortfolioOptionList = async (tabId) => {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    func: async () => {
      return await window.omexLib?.OMEXApi?.getOptionPortfolioList() || null;
    },
    world: "MAIN"
  });

  return result[0]?.result;
};

const getPortfolioStockList = async (tabId) => {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    func: async () => {
      return await window.omexLib?.OMEXApi?.getStockPortfolioList() || null;
    },
    world: "MAIN"
  });

  return result[0]?.result;
};



const sendMessageToFilter = async (msg) => {
    const tabs = await chrome.tabs.query({
        url: [
            "*://*.tsetmc.com/*"
        ]
    });

    await Promise.all(
        tabs
            .filter(tab => tab.id)
            .map(tab =>
                chrome.tabs.sendMessage(tab.id, msg).catch(error => {
                    console.error(`خطا در ارسال به تب ${tab.id}:`, error);

                    simpleNotifyError(
                        error,
                        `ارسال پیام به فیلتر (${tab.id})`
                    );
                })
            )
    );
};



let omexTabId = null;

const getOmexTab = async () => {

  if (omexTabId) {
    try {
      const tab = await chrome.tabs.get(omexTabId);

      if (tab?.id) {
        const result = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: 'MAIN',
          func: () => !!window.omexLib
        });

        if (result?.[0]?.result) {
          return tab;
        } else {
          omexTabId = null;
        }
      }
    } catch (e) {
      omexTabId = null;
    }
  }

  // اگر cache معتبر نبود، دوباره پیدا کن
  const tabs = await chrome.tabs.query({
    url: '*://khobregan.tsetab.ir//*'
  });

  for (const tab of tabs) {
    if (!tab.id) continue;

    try {
      const result = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        func: () => !!window.omexLib
      });

      if (result?.[0]?.result === true) {
        omexTabId = tab.id;
        return tab;
      }

    } catch (e) {
      // ignore
    }
  }

  return null;
};



const simpleNotifyError = (error, context = '') => {
  console.error(`[Extension Error] ${context}`, error);

  let message;

  if (error instanceof Error) {
    message = `${error.message}\n${error.stack || ''}`;
  } else if (typeof error === 'object' && error !== null) {
    try {
      message = JSON.stringify(error, null, 2);
    } catch {
      message = String(error);
    }
  } else {
    message = String(error);
  }

  const options = {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icon.png'),
    title: '❌ Extension Error',
    message: `${context ? context + ': ' : ''}${message}`.slice(0, 500)
  };

  chrome.notifications.create(
    `notification-${Date.now()}`,
    options,
    (notificationId) => {
      const error = chrome.runtime.lastError;

      if (error) {
        console.error('[Notification API Error]', error.message);
        return;
      }

      console.log('[Notification Created Successfully]', notificationId);
    }
  );
};




async function tellPortfolioOptionsToFilter() {
  const tab = await getOmexTab();

  if (!tab?.id) {
    throw new Error("تب OMEX پیدا نشد");
  }

  const [portfolioOptionList, portfolioStockList] = await Promise.all([
    getPortfolioOptionList(tab.id),
    getPortfolioStockList(tab.id)
  ]);

  const portfolioList = [
    ...(portfolioOptionList || []),
    ...(portfolioStockList || [])
  ];

  if (!portfolioList.length) return;

  await sendMessageToFilter({
    type: "portfolioList",
    payload: {
      portfolioList,
      tabId: tab.id,
      url: tab.url,
      title: tab.title
    }
  });
}


async function takeScreenshot() {
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(null, {
      format: 'png'
    });


    await chrome.downloads.download({
      url:dataUrl ,
      filename: `screenshot-${Date.now()}.png`,
      saveAs: false
    });


  } catch (error) {
    console.error('Screenshot error:', error);
    throw error; // مهم برای اینکه بیرون تابع هم بتوانی خطا را بگیری
  }
}



function requestScreenshot() {
    return new Promise((resolve, reject) => {

        chrome.runtime.sendMessage(
            { type: 'TAKE_SCREENSHOT' },
            (response) => {

                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                    return;
                }

                if (!response?.success) {
                    reject(new Error(response?.error || 'Screenshot failed'));
                    return;
                }

                resolve(response);
            }
        );
    });
}

/***/ }),

/***/ 12:
/***/ (() => {


const CONFIG = {
    storageKey: "omexNotificationQueue",
    windowIdKey: "omexNotificationWindowId",

    width: 400,
    height: 560,

    left: 30,
    top: 70,

    maxNotifications: 50,
    normalDuration: 6000
};


let queueOperation = Promise.resolve();
let creatingWindowPromise = null;


// --------------------------------------------------
// Queue
// --------------------------------------------------

async function getQueue() {

    const result = await chrome.storage.local.get(CONFIG.storageKey);

    return result[CONFIG.storageKey] || [];
}


async function saveQueue(queue) {

    await chrome.storage.local.set({
        [CONFIG.storageKey]: queue
    });
}


function withQueueLock(callback) {

    const operation = queueOperation.then(callback, callback);

    queueOperation = operation.catch(console.error);

    return operation;
}


async function broadcastQueue(queue) {

    try {

        await chrome.runtime.sendMessage({
            type: "OMEX_QUEUE_UPDATED",
            queue
        });

    } catch (error) {
        // پنجره ممکن است بسته باشد.
    }
}


// --------------------------------------------------
// Window
// --------------------------------------------------

async function ensureWindow() {

    if (creatingWindowPromise) {
        return creatingWindowPromise;
    }

    creatingWindowPromise = (async () => {

        const stored = await chrome.storage.session.get(
            CONFIG.windowIdKey
        );

        const oldId = stored[CONFIG.windowIdKey];

        if (oldId != null) {

            try {

                const oldWindow = await chrome.windows.get(oldId);

                if (oldWindow.state === "minimized") {

                    await chrome.windows.update(oldId, {
                        state: "normal",
                        focused: false
                    });

                }

                return oldId;

            } catch (error) {
                // پنجره قبلی بسته شده است.
            }
        }

        const win = await chrome.windows.create({

            url: chrome.runtime.getURL(
                "modules/notification-manager/notification.html"
            ),

            type: "popup",

            width: CONFIG.width,
            height: CONFIG.height,

            left: CONFIG.left,
            top: CONFIG.top,

            focused: false

        });

        await chrome.storage.session.set({
            [CONFIG.windowIdKey]: win.id
        });

        return win.id;

    })();

    try {

        return await creatingWindowPromise;

    } finally {

        creatingWindowPromise = null;

    }
}


// --------------------------------------------------
// Add
// --------------------------------------------------

async function add(data, sender) {

    if (!sender.tab?.id) {
        return { success: false };
    }

    return withQueueLock(async () => {

        let queue = await getQueue();

        const notification = {

            id: data.id || crypto.randomUUID(),

            title: data.title || "OMEX",
            body: data.body || "",

            tag: data.tag || null,

            requireInteraction: !!data.requireInteraction,

            copyToClipboardText: data.copyToClipboardText ?? null,

            sourceTabId: sender.tab.id,
            sourceWindowId: sender.tab.windowId,

            createdAt: Date.now(),

            expiresAt: data.requireInteraction
                ? null
                : Date.now() + CONFIG.normalDuration

        };


        // Tag replacement

        if (notification.tag) {

            queue = queue.filter(item =>
                item.tag !== notification.tag
            );

        }


        queue.unshift(notification);

        queue = queue.slice(0, CONFIG.maxNotifications);

        await saveQueue(queue);

        await ensureWindow();

        await broadcastQueue(queue);

        return {
            success: true,
            id: notification.id
        };

    });

}


// --------------------------------------------------
// Remove
// --------------------------------------------------

async function remove(id) {

    return withQueueLock(async () => {

        const queue = await getQueue();

        const updated = queue.filter(item => item.id !== id);

        await saveQueue(updated);

        await broadcastQueue(updated);

        return { success: true };

    });

}


// --------------------------------------------------
// Clear
// --------------------------------------------------

async function clear() {

    return withQueueLock(async () => {

        await saveQueue([]);

        await broadcastQueue([]);

        return { success: true };

    });

}


// --------------------------------------------------
// Open source tab
// --------------------------------------------------

async function openSource(data) {

    try {

        const tab = await chrome.tabs.get(data.sourceTabId);

        await chrome.windows.update(tab.windowId, {
            focused: true
        });

        await chrome.tabs.update(tab.id, {
            active: true
        });

        return { success: true };

    } catch (error) {

        console.error("OMEX notification navigation:", error);

        return { success: false };

    }

}


// --------------------------------------------------
// Message handler
// --------------------------------------------------

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    let promise;

    switch (message.type) {

        case "OMEX_SHOW_NOTIFICATION":
            promise = add(message.data, sender);
            break;

        case "OMEX_GET_QUEUE":
            promise = getQueue().then(queue => ({
                success: true,
                queue
            }));
            break;

        case "OMEX_DISMISS_NOTIFICATION":
            promise = remove(message.id);
            break;

        case "OMEX_CLEAR_ALL":
            promise = clear();
            break;

        case "OMEX_OPEN_SOURCE_TAB":
            promise = openSource(message.data);
            break;

        case "OMEX_OPEN_CENTER":
            promise = ensureWindow().then(() => ({
                success: true
            }));
            break;

        default:
            return;
    }

    promise
        .then(sendResponse)
        .catch(error => {

            console.error("OMEX Notification Manager:", error);

            sendResponse({
                success: false,
                error: error.message
            });

        });

    return true;

});


// --------------------------------------------------
// Window lifecycle
// --------------------------------------------------

chrome.windows.onRemoved.addListener(async windowId => {

    const stored = await chrome.storage.session.get(
        CONFIG.windowIdKey
    );

    if (stored[CONFIG.windowIdKey] === windowId) {

        await chrome.storage.session.remove(
            CONFIG.windowIdKey
        );

    }

});


// --------------------------------------------------
// Toolbar click
// --------------------------------------------------

chrome.action.onClicked.addListener(() => {

    ensureWindow().catch(console.error);

});


/***/ })

/******/ });
/************************************************************************/
/******/ // The module cache
/******/ var __webpack_module_cache__ = {};
/******/ 
/******/ // The require function
/******/ function __webpack_require__(moduleId) {
/******/ 	// Check if module is in cache
/******/ 	var cachedModule = __webpack_module_cache__[moduleId];
/******/ 	if (cachedModule !== undefined) {
/******/ 		return cachedModule.exports;
/******/ 	}
/******/ 	// Create a new module (and put it into the cache)
/******/ 	var module = __webpack_module_cache__[moduleId] = {
/******/ 		// no module.id needed
/******/ 		// no module.loaded needed
/******/ 		exports: {}
/******/ 	};
/******/ 
/******/ 	// Execute the module function
/******/ 	__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 
/******/ 	// Return the exports of the module
/******/ 	return module.exports;
/******/ }
/******/ 
/************************************************************************/
/******/ /* webpack/runtime/compat get default export */
/******/ (() => {
/******/ 	// getDefaultExport function for compatibility with non-harmony modules
/******/ 	__webpack_require__.n = (module) => {
/******/ 		var getter = module && module.__esModule ?
/******/ 			() => (module['default']) :
/******/ 			() => (module);
/******/ 		__webpack_require__.d(getter, { a: getter });
/******/ 		return getter;
/******/ 	};
/******/ })();
/******/ 
/******/ /* webpack/runtime/define property getters */
/******/ (() => {
/******/ 	// define getter functions for harmony exports
/******/ 	__webpack_require__.d = (exports, definition) => {
/******/ 		for(var key in definition) {
/******/ 			if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 				Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 			}
/******/ 		}
/******/ 	};
/******/ })();
/******/ 
/******/ /* webpack/runtime/hasOwnProperty shorthand */
/******/ (() => {
/******/ 	__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ })();
/******/ 
/******/ /* webpack/runtime/make namespace object */
/******/ (() => {
/******/ 	// define __esModule on exports
/******/ 	__webpack_require__.r = (exports) => {
/******/ 		if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 			Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 		}
/******/ 		Object.defineProperty(exports, '__esModule', { value: true });
/******/ 	};
/******/ })();
/******/ 
/************************************************************************/
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be isolated against other modules in the chunk.
(() => {
__webpack_require__.r(__webpack_exports__);
/* harmony import */ var _background_utils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(1);
/* harmony import */ var _modules_notification_manager_index_js__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(12);
/* harmony import */ var _modules_notification_manager_index_js__WEBPACK_IMPORTED_MODULE_1___default = /*#__PURE__*/__webpack_require__.n(_modules_notification_manager_index_js__WEBPACK_IMPORTED_MODULE_1__);



const childPortsByTab = new Map();

// نگهداری پورت‌های باز
let senderPort = null;
let receiverPorts = new Set();

// وقتی یک تب می‌خواد وصل بشه
chrome.runtime.onConnect.addListener((port) => {
  console.log("پورت جدید باز شد:", port.name);
  
  if (port.name === "sender") {
    // پورت فرستنده
    senderPort = port;
    
    port.onMessage.addListener((data) => {
      console.log("داده از فرستنده:");
      
      // ارسال به همه گیرنده‌ها
      receiverPorts.forEach(receiverPort => {
        try {
          receiverPort.postMessage(data);
        } catch (e) {
          console.log("گیرنده قطع شده");
          receiverPorts.delete(receiverPort);
        }
      });
    });
    
    port.onDisconnect.addListener(() => {
      console.log("فرستنده قطع شد");
      senderPort = null;
    });
  }
  
  if (port.name === "receiver") {
    // پورت گیرنده
    receiverPorts.add(port);
    
    port.onDisconnect.addListener(() => {
      console.log("گیرنده قطع شد");
      receiverPorts.delete(port);
    });
  }
});


const AVERAGE_ALARM = 'average-monitoring';

async function startAverageMonitoring() {

    const existingAlarm = await chrome.alarms.get(AVERAGE_ALARM);

    // اگر قبلاً از یکی از تب‌ها شروع شده، دوباره ایجاد نکن
    if (existingAlarm) {
        return;
    }

    chrome.alarms.create(AVERAGE_ALARM, {
        periodInMinutes: 30
    });
    await checkOMEXCalculatedAvgPriceMismatchForAll();
}





async function checkOMEXCalculatedAvgPriceMismatchForAll() {
  const tab = await (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.getOmexTab)();

  if (!tab?.id) {
    (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.simpleNotifyError)(
      new Error("تب OMEX پیدا نشد"),
      "بررسی مغایرت قیمت میانگین"
    );
    return;
  }


  const result = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: async() => {
      return await window.omexLib?.checkCalculatedAvgPriceMismatchForAll();
    }
  });


  return result
}


const TELLING_PORTFOLIO_ALARM = 'telling-portfolio-alarm';

async function startTellingLoopPortfolioToFilter() {

  const tellingPortfolioAlarm = await chrome.alarms.get(TELLING_PORTFOLIO_ALARM);

  if (tellingPortfolioAlarm) {
    return;
  }

  chrome.alarms.create(TELLING_PORTFOLIO_ALARM, {
    periodInMinutes: 5
  });
  try {
    await (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.tellPortfolioOptionsToFilter)();
  } catch (error) {
    (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.simpleNotifyError)(error, "اعلام پرتفوی به فیلتر");
  }
}











const LONG_ORDER_ALARM = 'long-order-monitoring';

// حداقل زمان انتظار برای هشدار
const LONG_ORDER_THRESHOLD_MINUTES = 5;

// جلوگیری از شروع هم‌زمان توسط چند تب
let longOrderMonitoringStarting = false;

async function startLongOrderMonitoring() {

  if (longOrderMonitoringStarting) {
    return;
  }

  longOrderMonitoringStarting = true;

  try {
    const existingAlarm = await chrome.alarms.get(LONG_ORDER_ALARM);

    if (existingAlarm) {
      return;
    }

    chrome.alarms.create(LONG_ORDER_ALARM, {
      periodInMinutes: 1
    });

    // اولین بررسی بلافاصله انجام شود
    await checkLongOpenOrders();

  } finally {
    longOrderMonitoringStarting = false;
  }
}


async function getTodayOpenOrdersFromOMEX() {

  const tab = await (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.getOmexTab)();

  if (!tab?.id) {
    throw new Error("تب OMEX پیدا نشد");
  }

  const result = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: async () => {
      return await window.omexLib?.OMEXApi?.getTodayOpenOrders();
    }
  });

  return result?.[0]?.result || [];
}


function formatOrderWaitingTime(minutes) {

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0) {
    return `${hours} ساعت و ${remainingMinutes} دقیقه`;
  }

  return `${remainingMinutes} دقیقه`;
}


async function checkLongOpenOrders() {

  const orders = await getTodayOpenOrdersFromOMEX();

  if (!Array.isArray(orders)) {
    return;
  }

  const now = Date.now();

  // سفارش‌هایی که هنوز باز هستند
  const openOrders = orders.filter(order =>
    !order.hasError &&
    Number(order.remainingQuantity) > 0 &&
    order.createdDate
  );

  // شناسه سفارش‌هایی که در حال حاضر باز هستند
  const currentOrderIds = new Set(
    openOrders.map(order => String(order.id))
  );

  

  

  for (const order of openOrders) {

    const createdTime = new Date(order.createdDate).getTime();

    if (!Number.isFinite(createdTime)) {
      continue;
    }

    const waitingMinutes = (now - createdTime) / 60000;

    if (waitingMinutes < LONG_ORDER_THRESHOLD_MINUTES) {
      continue;
    }

    const side = order.orderSide === 'Buy' ? 'خرید' : 'فروش';

    try {
       (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.simpleNotifyError)('⚠️ سفارش طولانی‌شده', [
          `نماد: ${order.instrumentId}`,
          `نوع سفارش: ${side}`,
          `قیمت: ${order.orderPrice}`,
          `حجم باقی‌مانده: ${order.remainingQuantity}`,
          `مدت انتظار: ${formatOrderWaitingTime(Math.floor(waitingMinutes))}`
        ].join('\n'));

      
    } catch (error) {
      console.error('Long order notification failed:', order.id, error);
    }
  }

  
}



chrome.alarms.onAlarm.addListener(async alarm => {

  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();

  const isBetween8To1230 =
    minutes >= 8 * 60 &&
    minutes < 12 * 60 + 30;

  try {

    if (alarm.name === AVERAGE_ALARM) {

      if (!isBetween8To1230) {
        await chrome.alarms.clear(AVERAGE_ALARM);
        return;
      }

      await checkOMEXCalculatedAvgPriceMismatchForAll();
      return;
    }

    if (alarm.name === TELLING_PORTFOLIO_ALARM) {

      if (!isBetween8To1230) {
        await chrome.alarms.clear(TELLING_PORTFOLIO_ALARM);
        return;
      }

      try {
        await (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.tellPortfolioOptionsToFilter)();
      } catch (error) {
        (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.simpleNotifyError)(error, "اعلام پرتفوی به فیلتر");
      }
      return;
    }


    if (alarm.name === LONG_ORDER_ALARM) {

      if (!isBetween8To1230) {
        await chrome.alarms.clear(LONG_ORDER_ALARM);
        return;
      }

      try {
        await checkLongOpenOrders();
      } catch (error) {
        (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.simpleNotifyError)(error, "بررسی سفارش‌های طولانی‌شده");
      }

      return;
    }


  } catch (error) {
    console.error("Alarm error:", error);
    (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.simpleNotifyError)(
      error,
      `خطا در Alarm: ${alarm.name}`
    );
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {

      if (msg.type === "FROM_FILTER_TAB") {
        for (const port of childPortsByTab.values()) {
          port.postMessage(msg.payload);
        }
      }


      if (msg.type === 'START_AVERAGE_MONITORING') {
        await startAverageMonitoring();
      }
      if (msg.type === 'START_TELLING_LOOP_PORTFOLIO_TO_FILTER') {
        await startTellingLoopPortfolioToFilter();
      }
      if (msg.type === 'START_LONG_ORDER_MONITORING') {
        await startLongOrderMonitoring();
      }

      if (msg.type === "portfolioList") {

        await (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.sendMessageToFilter)(msg);
      }

      if (msg.type === 'TAKE_SCREENSHOT') {

        try {
          await (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.takeScreenshot)();

          sendResponse({
            success: true
          });

        } catch (error) {
          console.error('❌ Screenshot error:', error);

          sendResponse({
            success: false,
            error: error?.message || String(error)
          });
        }

        return true;
      }
      



    } catch (error) {

      (0,_background_utils__WEBPACK_IMPORTED_MODULE_0__.simpleNotifyError)(error, "خطای Background");
      sendResponse({ error: error?.message || String(error) });

    }
  })();

  return true;

});


})();

