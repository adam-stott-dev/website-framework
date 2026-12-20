/** Throw from a handler to send a specific status and error code to the caller. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = 'HttpError';
  }

  static badRequest(message: string, code = 'bad_request') {
    return new HttpError(400, code, message);
  }
  static unauthorized(message = 'Sign in to continue') {
    return new HttpError(401, 'unauthorized', message);
  }
  static forbidden(message = 'Not allowed') {
    return new HttpError(403, 'forbidden', message);
  }
  static notFound(message = 'Not found') {
    return new HttpError(404, 'not_found', message);
  }
  static tooMany(message = 'Too many requests, please try again shortly') {
    return new HttpError(429, 'rate_limited', message);
  }
}
