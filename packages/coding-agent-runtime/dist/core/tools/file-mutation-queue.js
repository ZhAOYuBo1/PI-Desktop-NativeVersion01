import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { getPathComparisonKey } from "../../utils/paths.js";
const fileMutationQueues = new Map();
let registrationQueue = Promise.resolve();
function isMissingPathError(error) {
    return (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error.code === "ENOENT" || error.code === "ENOTDIR"));
}
// Platform casing too: a file that does not exist yet has no real path, so on
// Windows `a.txt` and `A.txt` would otherwise get separate queues for one file.
async function getMutationQueueKey(filePath) {
    const resolvedPath = resolve(filePath);
    try {
        return getPathComparisonKey(await realpath(resolvedPath));
    }
    catch (error) {
        if (isMissingPathError(error)) {
            return getPathComparisonKey(resolvedPath);
        }
        throw error;
    }
}
/**
 * Serialize file mutation operations targeting the same file.
 * Operations for different files still run in parallel.
 */
export async function withFileMutationQueue(filePath, fn) {
    const registration = registrationQueue.then(async () => {
        const key = await getMutationQueueKey(filePath);
        const currentQueue = fileMutationQueues.get(key) ?? Promise.resolve();
        let releaseNext;
        const nextQueue = new Promise((resolveQueue) => {
            releaseNext = resolveQueue;
        });
        const chainedQueue = currentQueue.then(() => nextQueue);
        fileMutationQueues.set(key, chainedQueue);
        return { key, currentQueue, chainedQueue, releaseNext };
    });
    registrationQueue = registration.then(() => undefined, () => undefined);
    const { key, currentQueue, chainedQueue, releaseNext } = await registration;
    await currentQueue;
    try {
        return await fn();
    }
    finally {
        releaseNext();
        if (fileMutationQueues.get(key) === chainedQueue) {
            fileMutationQueues.delete(key);
        }
    }
}
//# sourceMappingURL=file-mutation-queue.js.map