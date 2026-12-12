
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
