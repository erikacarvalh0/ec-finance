'use client';

import { useEffect } from 'react';
import { markServerRender } from './watchdog';

/** Records each committed server render (see watchdog.ts). Renders nothing. */
export function ServerRenderStamp({ stamp }: { stamp: string }) {
    useEffect(() => {
        markServerRender(stamp);
    }, [stamp]);
    return null;
}
