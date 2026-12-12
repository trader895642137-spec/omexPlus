
const list = document.getElementById("notificationList");
const count = document.getElementById("notificationCount");
const empty = document.getElementById("emptyState");
const clearButton = document.getElementById("clearAll");

let currentQueue = [];
let expiryTimers = new Map();


function sendMessage(message) {
    return chrome.runtime.sendMessage(message);
}


function render(queue) {

    currentQueue = queue || [];

    for (const timer of expiryTimers.values()) {
        clearTimeout(timer);
    }

    expiryTimers.clear();

    list.replaceChildren();

    count.textContent = currentQueue.length;

    empty.style.display = currentQueue.length ? "none" : "flex";


    currentQueue.forEach(item => {

        const card = document.createElement("div");

        card.className = "notification";

        if (item.requireInteraction) {
            card.classList.add("important");
        }


        const header = document.createElement("div");
        header.className = "notification-header";

        const title = document.createElement("div");
        title.className = "notification-title";
        title.textContent = item.title;

        const badge = document.createElement("span");
        badge.className = "notification-badge";
        badge.textContent = item.requireInteraction ? "مهم" : "";

        header.append(title, badge);


        const body = document.createElement("div");
        body.className = "notification-body";
        body.textContent = item.body;


        const footer = document.createElement("div");
        footer.className = "notification-footer";

        const time = document.createElement("span");

        time.textContent = new Date(
            item.createdAt
        ).toLocaleTimeString("fa-IR");


        const close = document.createElement("button");
        close.className = "notification-close";
        close.textContent = "×";
        close.title = "بستن اعلان";

        footer.append(time, close);

        card.append(header, body, footer);

        list.append(card);


        close.addEventListener("click", event => {
            event.stopPropagation();
            dismiss(item.id);
        });


        card.addEventListener("click", () => {
            openSource(item);
        });


        if (!item.requireInteraction && item.expiresAt) {

            const remaining = item.expiresAt - Date.now();

            if (remaining <= 0) {

                dismiss(item.id);

            } else {

                const timer = setTimeout(() => {
                    dismiss(item.id);
                }, remaining);

                expiryTimers.set(item.id, timer);

            }

        }

    });

}


async function dismiss(id) {

    await sendMessage({
        type: "OMEX_DISMISS_NOTIFICATION",
        id
    });

}


async function openSource(item) {

    if (item.copyToClipboardText != null) {

        try {

            await navigator.clipboard.writeText(
                item.copyToClipboardText
            );

        } catch (error) {

            console.warn("Clipboard error:", error);

        }

    }

    const result = await sendMessage({

        type: "OMEX_OPEN_SOURCE_TAB",

        data: {
            sourceTabId: item.sourceTabId,
            sourceWindowId: item.sourceWindowId
        }

    });

    if (result?.success) {
        await dismiss(item.id);
    }

}


clearButton.addEventListener("click", async () => {

    await sendMessage({
        type: "OMEX_CLEAR_ALL"
    });

});


chrome.runtime.onMessage.addListener(message => {

    if (message.type === "OMEX_QUEUE_UPDATED") {
        render(message.queue);
    }

});


async function initialize() {

    const result = await sendMessage({
        type: "OMEX_GET_QUEUE"
    });

    if (result?.success) {
        render(result.queue);
    }

}


initialize();
