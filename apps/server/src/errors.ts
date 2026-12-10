/** An expected failure with a status code and a message safe to show the user. */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const notFound = (what: string) => new HttpError(404, 'not_found', `That ${what} does not exist.`);
export const forbidden = () => new HttpError(403, 'forbidden', 'The delete token does not match.');
