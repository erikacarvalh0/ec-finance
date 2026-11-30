// Client-facing domain errors. Routes map them to HTTP statuses by type
// (see toErrorResponse), so their messages can change without changing status.

/** A resource does not exist or is not owned by the current user (404). */
export class NotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'NotFoundError';
    }
}

/** The request conflicts with the current state of a resource (409). */
export class ConflictError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ConflictError';
    }
}

/** The request is well-formed but its values are not acceptable (400). */
export class ValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ValidationError';
    }
}
