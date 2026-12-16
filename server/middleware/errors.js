import { ApiError } from '../services/errors.js';

export function apiNotFound(req, res, next) {
  next(new ApiError(404, 'not_found', 'API endpoint not found.'));
}

/** One error format for the whole API. Internal details are logged, never sent. */
export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let error = err;
  if (err.type === 'entity.parse.failed') error = new ApiError(400, 'bad_json', 'The request body is not valid JSON.');
  else if (err.type === 'entity.too.large') error = new ApiError(413, 'too_large', 'The request is too large.');
  else if (err.code === 11000) error = new ApiError(409, 'conflict', 'That record already exists.');
  else if (err.name === 'ValidationError') error = new ApiError(422, 'validation_failed', 'Please check the values you entered.');
  else if (err.name === 'CastError') error = new ApiError(400, 'invalid_id', 'That ID is not valid.');

  if (!(error instanceof ApiError)) {
    console.error(err);
    error = new ApiError(500, 'server_error', 'Something went wrong on the server. Please try again.');
  }
  res.status(error.status).json({ error: { code: error.code, message: error.message, ...(error.fields ? { fields: error.fields } : {}) } });
}
