export const withTimeout = (promise, ms, fallback = null) => new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    Promise.resolve(promise).then(
        (value) => { clearTimeout(timer); resolve(value); },
        () => { clearTimeout(timer); resolve(fallback); }
    );
});

export const createLimiter = (concurrency = 8, maxQueue = 300, priorityMax = 24) => {
    let active = 0;
    let priorityActive = 0;
    const queue = [];

    const run = (task, onDone) => {
        Promise.resolve()
            .then(task)
            .catch(() => {})
            .finally(onDone);
    };

    const pump = () => {
        while (active < concurrency && queue.length) {
            const task = queue.shift();
            active++;
            run(task, () => {
                active--;
                pump();
            });
        }
    };

    const push = (task, priority = false) => {
        if (priority && priorityActive < priorityMax) {
            priorityActive++;
            run(task, () => { priorityActive--; });
            return;
        }
        if (queue.length >= maxQueue) queue.shift();
        queue.push(task);
        pump();
    };

    push.stats = () => ({ active, priorityActive, queued: queue.length });
    return push;
};

export const isLikelyCommand = (raw) => {
    const message = raw?.message;
    if (!message) return false;
    const text = message.conversation
        || message.extendedTextMessage?.text
        || message.imageMessage?.caption
        || message.videoMessage?.caption
        || '';
    if (!text) return Boolean(message.interactiveResponseMessage || message.templateButtonReplyMessage || message.listResponseMessage);
    const first = text.charCodeAt(0);
    return first === 46 || first === 35 || first === 47 || first === 33;
};

export const handlerQueue = createLimiter(
    Math.max(1, Number(process.env.HANDLER_CONCURRENCY) || 8),
    Math.max(50, Number(process.env.HANDLER_QUEUE) || 300),
    Math.max(4, Number(process.env.HANDLER_PRIORITY) || 24)
);
