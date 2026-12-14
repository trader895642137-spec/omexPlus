import { getOmexTab, getPortfolioOptionList, sendMessageToFilter, simpleNotifyError, takeScreenshot, tellPortfolioOptionsToFilter } from "./background.utils";


const childPortsByTab = new Map();

// نگهداری پورت‌های باز

let senderPort = null;
const receiverPorts = new Set();

chrome.runtime.onConnect.addListener((port) => {

    console.log("[BACKGROUND] Connected:", port.name);

    if (port.name === "sender") {

        senderPort = port;

        port.onMessage.addListener((data) => {

            receiverPorts.forEach(receiverPort => {

                try {
                    receiverPort.postMessage(data);
                } catch (error) {
                    // حذف نکن؛ onDisconnect مسئول پاک‌سازی است
                    console.warn(
                        "[BACKGROUND] Receiver send failed:",
                        error
                    );
                }

            });

        });

        port.onDisconnect.addListener(() => {

            if (senderPort === port) {
                senderPort = null;
            }

        });

    }

    if (port.name === "receiver") {

        receiverPorts.add(port);

        port.onDisconnect.addListener(() => {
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
  const tab = await getOmexTab();

  if (!tab?.id) {
    simpleNotifyError(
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
    await tellPortfolioOptionsToFilter();
  } catch (error) {
    simpleNotifyError(error, "اعلام پرتفوی به فیلتر");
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

  const tab = await getOmexTab();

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
       simpleNotifyError('⚠️ سفارش طولانی‌شده', [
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
        await tellPortfolioOptionsToFilter();
      } catch (error) {
        simpleNotifyError(error, "اعلام پرتفوی به فیلتر");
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
        simpleNotifyError(error, "بررسی سفارش‌های طولانی‌شده");
      }

      return;
    }


  } catch (error) {
    console.error("Alarm error:", error);
    simpleNotifyError(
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

        await sendMessageToFilter(msg);
      }

      if (msg.type === 'TAKE_SCREENSHOT') {

        try {
          await takeScreenshot();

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

      simpleNotifyError(error, "خطای Background");
      sendResponse({ error: error?.message || String(error) });

    }
  })();

  return true;

});

