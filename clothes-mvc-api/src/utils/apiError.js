export class ApiError extends Error {
  constructor(status, errorKey, message, errors, details) {
    super(message);
    Object.assign(this, { status, errorKey, errors, details });
  }
}

export const fail = (status, key, message, field) => {
  throw new ApiError(status, key, message, field ? { [field]: message } : undefined);
};

export default { ApiError, fail };
