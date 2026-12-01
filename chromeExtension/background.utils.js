export const getPortfolioOptionList = async (tabId) => {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    func: async () => {
      return await window.omexLib?.OMEXApi?.getOptionPortfolioList() || null;
    },
    world: "MAIN"
  });

  return result[0]?.result;
};

export const getPortfolioStockList = async (tabId) => {
  const result = await chrome.scripting.executeScript({
    target: { tabId },
    func: async () => {
      return await window.omexLib?.OMEXApi?.getStockPortfolioList() || null;
    },
    world: "MAIN"
  });

  return result[0]?.result;
};



export const sendMessageToFilter = async (msg) => {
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

export const getOmexTab = async () => {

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



export const simpleNotifyError = (error, context = '') => {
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




export async function tellPortfolioOptionsToFilter() {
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


export async function takeScreenshot() {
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



export function requestScreenshot() {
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