/**
 * Reloads the page when a server re-render never reaches the screen.
 *
 * In production (React 19.3 / Next 15.5) a router refresh, or the refreshed
 * page a Server Action sends back, sometimes never commits: the response
 * arrives but React keeps the old tree, depending on how the RSC stream is
 * split over the network. The root layout renders <ServerRenderStamp> with a
 * new id on every server render; after a mutation, if no new id commits within
 * the timeout, the page reloads so the user never acts on stale data.
 */

let committed: string | null = null;

/** Called by <ServerRenderStamp> when a server render commits. */
export function markServerRender(stamp: string) {
    committed = stamp;
}

/** Call right after starting a refresh, or after a Server Action that revalidated the page. */
export function expectServerRender(timeout = 3000) {
    if (typeof window === 'undefined' || committed === null) return;
    const before = committed;
    window.setTimeout(() => {
        if (committed === before) window.location.reload();
    }, timeout);
}

/** `router.refresh()`, reloading the page if the refreshed data never shows up. */
export function refreshServerData(router: { refresh(): void }) {
    router.refresh();
    expectServerRender();
}
