'use strict';
const { ApiError } = require('./supabase');
const PASSWORD_RULE = 'Password must be 10 to 72 characters and include a letter and a number.';

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 10 || password.length > 72) {
    throw new ApiError(400, PASSWORD_RULE);
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new ApiError(400, PASSWORD_RULE);
  }
  return password;
}

module.exports = { checkPassword, PASSWORD_RULE };
