/** An error that is safe to show to the client. */
export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
export const notFound = (what) => new ApiError(404, 'not_found', `${what} not found.`);
export const conflict = (message, fields) => new ApiError(409, 'conflict', message, fields);
export const forbidden = (message = 'You are not allowed to do that.') => new ApiError(403, 'forbidden', message);
