import type { Instrumentation } from 'next';
import { requestErrorLogLine } from '@/lib/request-error-log';

/** Logs every unhandled server error with its digest (see request-error-log.ts). */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
    console.error(requestErrorLogLine(error, request.method, context));
};
